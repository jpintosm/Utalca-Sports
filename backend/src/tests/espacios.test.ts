
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { Server } from "node:http";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";

import app from "../../app";
import pool from "../database/db";
import { getJwtSecret } from "../config/env";
import { hashPassword } from "../utils/password";

import type {
  EspacioDeportivoDetalle,
} from "../models/espacio";

// =====================================
// CONFIGURACIÓN
// =====================================

let server: Server | undefined;
let baseUrl: string;

let adminToken: string;
let userToken: string;
let tokenRolNoAutorizado: string;

let fixture: {
  idTipo: number;
  idUsuario: number;
  idHabilitado: number;
  idDeshabilitado: number;
  nombreTipo: string;
  nombreHabilitado: string;
  nombreDeshabilitado: string;
  fechaHorario: string;
} | undefined;

function datos() {
  assert.ok(
    fixture,
    "Datos de prueba no inicializados"
  );

  return fixture;
}

// =====================================
// FUNCIONES AUXILIARES
// =====================================

async function login(
  correo: string,
  contrasena: string
): Promise<string> {
  const response = await fetch(
    `${baseUrl}/api/auth/login`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        correo,
        contrasena,
      }),
      signal: AbortSignal.timeout(15000),
    }
  );

  assert.equal(response.status, 200);

  const body = await response.json() as {
    token: string;
  };

  assert.ok(
    typeof body.token === "string" &&
    body.token.length > 0
  );

  return body.token;
}

async function get(
  ruta: string,
  token?: string
) {
  const headers: Record<string, string> = {};

  if (token !== undefined) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(
    `${baseUrl}${ruta}`,
    {
      headers,
      signal: AbortSignal.timeout(15000),
    }
  );

  return {
    status: response.status,
    body: await response.json() as unknown,
  };
}

// =====================================
// PREPARAR DATOS TEMPORALES
// =====================================

before(async () => {
  if (
    process.env.RUN_DB_WRITE_TESTS !== "1" ||
    process.env.NODE_ENV === "production"
  ) {
    throw new Error(
      "Las pruebas requieren una base de desarrollo y RUN_DB_WRITE_TESTS=1"
    );
  }

  const adminEmail = process.env.ADMIN_EMAIL;
  const adminPassword = process.env.ADMIN_PASSWORD;

  assert.ok(adminEmail);
  assert.ok(adminPassword);

  const marca = randomBytes(8).toString("hex");

  const correo =
    `test-hu0203-${marca}@example.invalid`;

  const password =
    randomBytes(24).toString("hex");

  const passwordHash =
    await hashPassword(password);

  const nombreTipo =
    `TEST-HU0203-${marca}`;

  const nombreHabilitado =
    `TEST-HU0203-A-${marca}`;

  const nombreDeshabilitado =
    `TEST-HU0203-B-${marca}`;

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Obtener rol Usuario.

    const roles = await client.query<{
      id_rol: number;
    }>(
      `SELECT id_rol
       FROM rol
       WHERE nombre = 'Usuario'
       ORDER BY id_rol
       LIMIT 1`
    );

    assert.equal(
      roles.rowCount,
      1,
      "Debe existir el rol Usuario"
    );

    // Crear usuario temporal.

    const usuarios = await client.query<{
      id_usuario: number;
    }>(
      `INSERT INTO usuario
        (
          nombre,
          apellido,
          correo,
          contrasena,
          id_rol,
          estado
        )
       VALUES ($1, $2, $3, $4, $5, 'Activo')
       RETURNING id_usuario`,
      [
        "Usuario",
        "Prueba HU0203",
        correo,
        passwordHash,
        roles.rows[0].id_rol,
      ]
    );

    const idUsuario =
      usuarios.rows[0].id_usuario;

    // Crear tipo de espacio temporal.

    const tipos = await client.query<{
      id_tipo: number;
    }>(
      `INSERT INTO tipo_espacio (nombre)
       VALUES ($1)
       RETURNING id_tipo`,
      [nombreTipo]
    );

    const idTipo =
      tipos.rows[0].id_tipo;

    // Crear espacio habilitado.

    const habilitados = await client.query<{
      id_espacio: number;
    }>(
      `INSERT INTO espacio_deportivo
        (
          id_tipo,
          nombre,
          ubicacion,
          descripcion,
          precio,
          estado
        )
       VALUES (
         $1,
         $2,
         'Campus Talca',
         'Espacio habilitado de prueba',
         5000,
         'Habilitado'
       )
       RETURNING id_espacio`,
      [idTipo, nombreHabilitado]
    );

    // Crear espacio deshabilitado.

    const deshabilitados = await client.query<{
      id_espacio: number;
    }>(
      `INSERT INTO espacio_deportivo
        (
          id_tipo,
          nombre,
          ubicacion,
          descripcion,
          precio,
          estado
        )
       VALUES (
         $1,
         $2,
         'Campus Talca',
         'Espacio deshabilitado de prueba',
         5000,
         'Deshabilitado'
       )
       RETURNING id_espacio`,
      [idTipo, nombreDeshabilitado]
    );

    const idHabilitado =
      habilitados.rows[0].id_espacio;

    const idDeshabilitado =
      deshabilitados.rows[0].id_espacio;

    // Crear horarios para ambos espacios.

    const horarios = await client.query<{
      fecha: string;
    }>(
      `INSERT INTO horario
        (
          id_espacio,
          fecha,
          hora_inicio,
          hora_fin,
          estado
        )
       SELECT
         e.id_espacio,
         (
           CURRENT_TIMESTAMP
           AT TIME ZONE 'America/Santiago'
         )::date + 2,
         '10:00:00'::time,
         '11:00:00'::time,
         'Habilitado'
       FROM unnest($1::int[]) AS e(id_espacio)
       RETURNING fecha::text AS fecha`,
      [[idHabilitado, idDeshabilitado]]
    );

    assert.equal(horarios.rowCount, 2);

    const nuevosDatos = {
      idTipo,
      idUsuario,
      idHabilitado,
      idDeshabilitado,
      nombreTipo,
      nombreHabilitado,
      nombreDeshabilitado,
      fechaHorario: horarios.rows[0].fecha,
    };

    await client.query("COMMIT");

    fixture = nuevosDatos;

  } catch (error) {
    await client.query("ROLLBACK");
    throw error;

  } finally {
    client.release();
  }

  // Iniciar servidor temporal.

  server = app.listen(0, "127.0.0.1");

  await once(server, "listening");

  const address = server.address();

  assert.ok(
    address &&
    typeof address !== "string"
  );

  baseUrl =
    `http://127.0.0.1:${address.port}`;

  // Obtener tokens mediante login real.

  adminToken = await login(
    adminEmail,
    adminPassword
  );

  userToken = await login(
    correo,
    password
  );

  // Token artificial para probar roles inválidos.

  tokenRolNoAutorizado = jwt.sign(
    {
      userId: datos().idUsuario,
      role: "RolDePrueba",
    },
    getJwtSecret(),
    {
      algorithm: "HS256",
      expiresIn: "5m",
    }
  );
});

// =====================================
// PRUEBA 1: LISTADO ADMINISTRADOR
// =====================================

test(
  "Administrador visualiza espacios habilitados y deshabilitados",
  async () => {
    const resultado = await get(
      "/api/espacios",
      adminToken
    );

    assert.equal(resultado.status, 200);
    assert.ok(Array.isArray(resultado.body));

    const espacios =
      resultado.body as EspacioDeportivoDetalle[];

    const habilitado = espacios.find(
      (item) =>
        item.id_espacio === datos().idHabilitado
    );

    const deshabilitado = espacios.find(
      (item) =>
        item.id_espacio === datos().idDeshabilitado
    );

    assert.ok(habilitado);
    assert.ok(deshabilitado);

    assert.equal(
      habilitado.estado,
      "Habilitado"
    );

    assert.equal(
      deshabilitado.estado,
      "Deshabilitado"
    );
  }
);

// =====================================
// PRUEBA 2: LISTADO USUARIO
// =====================================

test(
  "Usuario visualiza únicamente espacios habilitados",
  async () => {
    const resultado = await get(
      "/api/espacios",
      userToken
    );

    assert.equal(resultado.status, 200);
    assert.ok(Array.isArray(resultado.body));

    const espacios =
      resultado.body as EspacioDeportivoDetalle[];

    assert.ok(
      espacios.some(
        (item) =>
          item.id_espacio === datos().idHabilitado
      )
    );

    assert.ok(
      !espacios.some(
        (item) =>
          item.id_espacio === datos().idDeshabilitado
      )
    );

    assert.ok(
      espacios.every(
        (item) =>
          item.estado === "Habilitado"
      )
    );
  }
);

// =====================================
// PRUEBA 3: DETALLE ADMINISTRADOR
// =====================================

test(
  "Administrador consulta espacio habilitado",
  async () => {
    const resultado = await get(
      `/api/espacios/${datos().idHabilitado}`,
      adminToken
    );

    assert.equal(resultado.status, 200);

    const espacio =
      resultado.body as EspacioDeportivoDetalle;

    assert.equal(
      espacio.id_espacio,
      datos().idHabilitado
    );

    assert.equal(
      espacio.nombre,
      datos().nombreHabilitado
    );

    assert.equal(
      espacio.id_tipo,
      datos().idTipo
    );

    assert.equal(
      espacio.tipo,
      datos().nombreTipo
    );

    assert.equal(
      espacio.ubicacion,
      "Campus Talca"
    );

    assert.equal(
      espacio.descripcion,
      "Espacio habilitado de prueba"
    );

    assert.equal(espacio.precio, 5000);

    assert.equal(
      espacio.estado,
      "Habilitado"
    );
  }
);

// =====================================
// PRUEBA 4: ADMINISTRADOR DESHABILITADO
// =====================================

test(
  "Administrador consulta espacio deshabilitado",
  async () => {
    const resultado = await get(
      `/api/espacios/${datos().idDeshabilitado}`,
      adminToken
    );

    assert.equal(resultado.status, 200);

    const espacio =
      resultado.body as EspacioDeportivoDetalle;

    assert.equal(
      espacio.id_espacio,
      datos().idDeshabilitado
    );

    assert.equal(
      espacio.estado,
      "Deshabilitado"
    );
  }
);

// =====================================
// PRUEBA 5: DETALLE USUARIO
// =====================================

test(
  "Usuario consulta espacio habilitado",
  async () => {
    const resultado = await get(
      `/api/espacios/${datos().idHabilitado}`,
      userToken
    );

    assert.equal(resultado.status, 200);

    const espacio =
      resultado.body as EspacioDeportivoDetalle;

    assert.equal(
      espacio.id_espacio,
      datos().idHabilitado
    );

    assert.equal(
      espacio.estado,
      "Habilitado"
    );
  }
);

// =====================================
// PRUEBA 6: ESPACIO NO VISIBLE
// =====================================

test(
  "Usuario no consulta espacio deshabilitado",
  async () => {
    const resultado = await get(
      `/api/espacios/${datos().idDeshabilitado}`,
      userToken
    );

    assert.equal(resultado.status, 404);

    assert.deepEqual(resultado.body, {
      message: "Espacio deportivo no encontrado",
    });
  }
);

// =====================================
// PRUEBA 7: ESPACIO INEXISTENTE
// =====================================

test(
  "Retorna 404 cuando el espacio no existe",
  async () => {
    const idInexistente = 2147483647;

    const comprobacion = await pool.query(
      `SELECT id_espacio
       FROM espacio_deportivo
       WHERE id_espacio = $1`,
      [idInexistente]
    );

    assert.equal(comprobacion.rowCount, 0);

    const resultado = await get(
      `/api/espacios/${idInexistente}`,
      adminToken
    );

    assert.equal(resultado.status, 404);

    assert.deepEqual(resultado.body, {
      message: "Espacio deportivo no encontrado",
    });
  }
);

// =====================================
// PRUEBAS 8 A 13: IDENTIFICADORES
// =====================================

for (const id of [
  "abc",
  "-1",
  "1.5",
  "2147483648",
  "0",
  "1e3",
]) {
  test(
    `Rechaza identificador inválido ${id}`,
    async () => {
      const resultado = await get(
        `/api/espacios/${id}`,
        adminToken
      );

      assert.equal(resultado.status, 400);

      assert.deepEqual(resultado.body, {
        message: "El id del espacio no es válido",
      });
    }
  );
}

// =====================================
// PRUEBA 14: SIN AUTENTICACIÓN
// =====================================

test(
  "Rechaza consultas sin autenticación",
  async () => {
    const resultado = await get(
      "/api/espacios"
    );

    assert.equal(resultado.status, 401);
  }
);

// =====================================
// PRUEBA 15: TOKEN INVÁLIDO
// =====================================

test(
  "Rechaza consultas con token inválido",
  async () => {
    const resultado = await get(
      "/api/espacios",
      "token-invalido"
    );

    assert.equal(resultado.status, 401);
  }
);

// =====================================
// PRUEBA 16: ESCALAMIENTO DE PRIVILEGIOS
// =====================================

test(
  "Ignora intentos de modificar el rol mediante parámetros",
  async () => {
    const resultado = await get(
      "/api/espacios?role=Administrador",
      userToken
    );

    assert.equal(resultado.status, 200);
    assert.ok(Array.isArray(resultado.body));

    const espacios =
      resultado.body as EspacioDeportivoDetalle[];

    assert.ok(
      espacios.some(
        (item) =>
          item.id_espacio === datos().idHabilitado
      )
    );

    assert.ok(
      !espacios.some(
        (item) =>
          item.id_espacio === datos().idDeshabilitado
      )
    );

    assert.ok(
      espacios.every(
        (item) =>
          item.estado === "Habilitado"
      )
    );
  }
);

// =====================================
// PRUEBAS 17 Y 18: ROLES NO AUTORIZADOS
// =====================================

test(
  "Rechaza listado para roles no autorizados",
  async () => {
    const resultado = await get(
      "/api/espacios",
      tokenRolNoAutorizado
    );

    assert.equal(resultado.status, 403);
  }
);

test(
  "Rechaza detalle para roles no autorizados",
  async () => {
    const resultado = await get(
      `/api/espacios/${datos().idHabilitado}`,
      tokenRolNoAutorizado
    );

    assert.equal(resultado.status, 403);
  }
);

// =====================================
// PRUEBAS 19 A 30:
// HORARIOS Y DISPONIBILIDAD
// =====================================

for (const endpoint of [
  "horarios",
  "disponibilidad",
] as const) {

  function ruta(id: number | string) {
    const base =
      `/api/espacios/${id}/${endpoint}`;

    if (endpoint === "disponibilidad") {
      return `${base}?fecha=${datos().fechaHorario}`;
    }

    return base;
  }

  const casos = [
    {
      nombre: "Usuario consulta espacio habilitado",
      administrador: false,
      deshabilitado: false,
    },
    {
      nombre: "Administrador consulta espacio habilitado",
      administrador: true,
      deshabilitado: false,
    },
    {
      nombre: "Administrador consulta espacio deshabilitado",
      administrador: true,
      deshabilitado: true,
    },
  ];

  for (const caso of casos) {
    test(
      `${endpoint}: ${caso.nombre}`,
      async () => {
        const id = caso.deshabilitado
          ? datos().idDeshabilitado
          : datos().idHabilitado;

        const token = caso.administrador
          ? adminToken
          : userToken;

        const resultado = await get(
          ruta(id),
          token
        );

        assert.equal(resultado.status, 200);
        assert.ok(Array.isArray(resultado.body));
        assert.equal(resultado.body.length, 1);

        const item = resultado.body[0];

        assert.equal(item.id_espacio, id);

        if (endpoint === "disponibilidad") {
          assert.equal(
            item.disponible,
            !caso.deshabilitado
          );

          assert.equal(
            item.disponibilidad,
            caso.deshabilitado
              ? "Deshabilitado"
              : "Disponible"
          );
        }
      }
    );
  }

  test(
    `${endpoint}: Usuario no consulta espacio deshabilitado`,
    async () => {
      const resultado = await get(
        ruta(datos().idDeshabilitado),
        userToken
      );

      assert.equal(resultado.status, 404);

      assert.deepEqual(resultado.body, {
        message: "Espacio deportivo no encontrado",
      });
    }
  );

  test(
    `${endpoint}: Rechaza rol no autorizado`,
    async () => {
      const resultado = await get(
        ruta(datos().idHabilitado),
        tokenRolNoAutorizado
      );

      assert.equal(resultado.status, 403);
    }
  );

  test(
    `${endpoint}: Rechaza solicitudes sin token`,
    async () => {
      const resultado = await get(
        ruta(datos().idHabilitado)
      );

      assert.equal(resultado.status, 401);
    }
  );
}

// =====================================
// PRUEBA 31: ID INVÁLIDO
// =====================================

test(
  "Horarios rechaza identificadores inválidos",
  async () => {
    const resultado = await get(
      "/api/espacios/abc/horarios",
      adminToken
    );

    assert.equal(resultado.status, 400);
  }
);

// =====================================
// PRUEBA 32: FECHA INEXISTENTE
// =====================================

test(
  "Disponibilidad rechaza fechas inexistentes",
  async () => {
    const resultado = await get(
      `/api/espacios/${datos().idHabilitado}/disponibilidad?fecha=2026-02-30`,
      adminToken
    );

    assert.equal(resultado.status, 400);
  }
);

// =====================================
// PRUEBA 33: FECHA AUSENTE
// =====================================

test(
  "Disponibilidad rechaza solicitudes sin fecha",
  async () => {
    const resultado = await get(
      `/api/espacios/${datos().idHabilitado}/disponibilidad`,
      adminToken
    );

    assert.equal(resultado.status, 400);
  }
);

// =====================================
// LIMPIEZA DE DATOS TEMPORALES
// =====================================

after(async () => {
  try {
    if (server) {
      const activeServer = server;

      await new Promise<void>(
        (resolve, reject) => {
          activeServer.close((error) => {
            if (error) {
              reject(error);
            } else {
              resolve();
            }
          });

          activeServer.closeAllConnections();
        }
      );
    }

  } finally {
    try {
      if (fixture) {
        const client = await pool.connect();

        try {
          await client.query("BEGIN");

          const ids = [
            fixture.idHabilitado,
            fixture.idDeshabilitado,
          ];

          // Eliminar primero los horarios.

          await client.query(
            `DELETE FROM horario
             WHERE id_espacio = ANY($1::int[])`,
            [ids]
          );

          // Eliminar los espacios temporales.

          await client.query(
            `DELETE FROM espacio_deportivo
             WHERE id_espacio = ANY($1::int[])`,
            [ids]
          );

          await client.query(
            `DELETE FROM tipo_espacio
             WHERE id_tipo = $1`,
            [fixture.idTipo]
          );

          await client.query(
            `DELETE FROM usuario
             WHERE id_usuario = $1`,
            [fixture.idUsuario]
          );

          await client.query("COMMIT");

        } catch (error) {
          await client.query("ROLLBACK");
          throw error;

        } finally {
          client.release();
        }
      }

    } finally {
      await pool.end();
    }
  }
});
