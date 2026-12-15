
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { Server } from "node:http";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";

import { eq, inArray, sql } from "drizzle-orm";

import app from "../../app";
import pool, { drizzleDb } from "../database/db";
import { hashPassword } from "../utils/password";
import { getJwtSecret } from "../config/env";

import {
  rol,
  usuario,
  tipoEspacio,
  espacioDeportivo,
  horario,
  reserva,
  bloqueo,
} from "../database/schema";

import type {
  Reserva,
  ReservaDetalle,
} from "../models/reserva";

// =====================================
// CONFIGURACIÓN
// =====================================

let server: Server | undefined;
let baseUrl: string;

let tokenA: string;
let tokenB: string;
let tokenC: string;
let adminToken: string;
let tokenRolInvalido: string;

const casos = [
  "normal",
  "liberacion",
  "cancelada",
  "finalizada",
  "ajena",
  "pasada",
  "concurrente",
  "deshabilitada",
  "carrera",
] as const;

type Caso = typeof casos[number];

type RegistroPrueba = {
  idReserva: number;
  idHorario: number;
  fecha: string;
};

type Fixture = {
  idTipo: number;
  idEspacio: number;
  usuarios: number[];
  registros: Map<Caso, RegistroPrueba>;
};

let fixture: Fixture | undefined;

function datos(): Fixture {
  assert.ok(
    fixture,
    "Datos de prueba no inicializados"
  );

  return fixture;
}

function registro(caso: Caso): RegistroPrueba {
  const item = datos().registros.get(caso);

  assert.ok(item);

  return item;
}

// =====================================
// FUNCIONES AUXILIARES
// =====================================

async function request<T = unknown>(
  metodo: "GET" | "POST" | "PATCH",
  ruta: string,
  token?: string,
  body?: object
) {
  const headers: Record<string, string> = {};

  if (token !== undefined) {
    headers.Authorization = `Bearer ${token}`;
  }

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(
    `${baseUrl}${ruta}`,
    {
      method: metodo,
      headers,
      body:
        body === undefined
          ? undefined
          : JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    }
  );

  return {
    status: response.status,
    body: await response.json() as T,
  };
}

async function login(
  correo: string,
  contrasena: string
): Promise<string> {
  const resultado = await request<{
    token: string;
  }>(
    "POST",
    "/api/auth/login",
    undefined,
    {
      correo,
      contrasena,
    }
  );

  assert.equal(resultado.status, 200);
  assert.ok(resultado.body.token);

  return resultado.body.token;
}

function rutaReserva(id: number | string) {
  return `/api/reservas/${id}`;
}

function rutaCancelar(id: number | string) {
  return `${rutaReserva(id)}/cancelar`;
}

async function consultarEstado(
  idReserva: number
): Promise<string> {
  const [resultado] = await drizzleDb
    .select({
      estado: reserva.estado,
    })
    .from(reserva)
    .where(eq(reserva.id_reserva, idReserva));

  assert.ok(resultado);

  return resultado.estado;
}

async function consultarDisponibilidad(
  caso: Caso
) {
  const item = registro(caso);

  const resultado = await request<Array<{
    id_horario: number;
    disponible: boolean;
    disponibilidad: string;
  }>>(
    "GET",
    `/api/espacios/${datos().idEspacio}/disponibilidad?fecha=${item.fecha}`,
    tokenA
  );

  assert.equal(resultado.status, 200);
  assert.ok(Array.isArray(resultado.body));

  const disponibilidad = resultado.body.find(
    (fila) => fila.id_horario === item.idHorario
  );

  assert.ok(disponibilidad);

  return disponibilidad;
}

async function reservasDelHorario(
  idHorario: number
) {
  return await drizzleDb
    .select()
    .from(reserva)
    .where(eq(reserva.id_horario, idHorario));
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
      "Estas pruebas requieren una base local de desarrollo y RUN_DB_WRITE_TESTS=1"
    );
  }

  const adminEmail = process.env.ADMIN_EMAIL;
  const adminPassword = process.env.ADMIN_PASSWORD;

  assert.ok(adminEmail);
  assert.ok(adminPassword);

  const marca = randomBytes(8).toString("hex");
  const password = randomBytes(24).toString("hex");
  const passwordHash = await hashPassword(password);

  const correos = [
    `hu0607-a-${marca}@example.invalid`,
    `hu0607-b-${marca}@example.invalid`,
    `hu0607-c-${marca}@example.invalid`,
  ];

  fixture = await drizzleDb.transaction(
    async (tx) => {
      // Obtener el rol Usuario.

      const [rolUsuario] = await tx
        .select()
        .from(rol)
        .where(eq(rol.nombre, "Usuario"))
        .limit(1);

      assert.ok(rolUsuario);

      // Crear tres usuarios temporales.

      const usuariosPrueba: number[] = [];

      for (const correo of correos) {
        const [nuevoUsuario] = await tx
          .insert(usuario)
          .values({
            nombre: "Usuario",
            apellido: "Prueba HU0607",
            correo,
            contrasena: passwordHash,
            id_rol: rolUsuario.id_rol,
            estado: "Activo",
          })
          .returning();

        usuariosPrueba.push(
          nuevoUsuario.id_usuario
        );
      }

      // Crear tipo de espacio.

      const [tipo] = await tx
        .insert(tipoEspacio)
        .values({
          nombre: `TEST-HU0607-${marca}`,
        })
        .returning();

      // Crear espacio deportivo.

      const [espacio] = await tx
        .insert(espacioDeportivo)
        .values({
          id_tipo: tipo.id_tipo,
          nombre: `Espacio TEST-HU0607-${marca}`,
          ubicacion: "Campus Talca",
          descripcion: "Espacio temporal",
          precio: 5000,
          estado: "Habilitado",
        })
        .returning();

      const registros =
        new Map<Caso, RegistroPrueba>();

      // Crear horarios y reservas independientes.

      for (let i = 0; i < casos.length; i++) {
        const caso = casos[i];

        const inicio =
          String(9 + i).padStart(2, "0");

        const fin =
          String(10 + i).padStart(2, "0");

        const fecha = caso === "pasada"
          ? sql<string>`
              (clock_timestamp()
                AT TIME ZONE 'America/Santiago')::date - 2
            `
          : sql<string>`
              (clock_timestamp()
                AT TIME ZONE 'America/Santiago')::date + 2
            `;

        const [nuevoHorario] = await tx
          .insert(horario)
          .values({
            id_espacio: espacio.id_espacio,
            fecha,
            hora_inicio: `${inicio}:00:00`,
            hora_fin: `${fin}:00:00`,
            estado:
              caso === "deshabilitada"
                ? "Deshabilitado"
                : "Habilitado",
          })
          .returning();

        let estado = "Activa";

        if (caso === "cancelada") {
          estado = "Cancelada";
        }

        if (caso === "finalizada") {
          estado = "Finalizada";
        }

        const [nuevaReserva] = await tx
          .insert(reserva)
          .values({
            id_usuario:
              caso === "ajena"
                ? usuariosPrueba[1]
                : usuariosPrueba[0],

            id_horario:
              nuevoHorario.id_horario,

            estado,

            fecha_creacion:
              sql`CURRENT_TIMESTAMP`,
          })
          .returning();

        registros.set(caso, {
          idReserva: nuevaReserva.id_reserva,
          idHorario: nuevoHorario.id_horario,
          fecha: nuevoHorario.fecha,
        });
      }

      return {
        idTipo: tipo.id_tipo,
        idEspacio: espacio.id_espacio,
        usuarios: usuariosPrueba,
        registros,
      };
    }
  );

  // Iniciar servidor HTTP temporal.

  server = app.listen(0, "127.0.0.1");

  await once(server, "listening");

  const address = server.address();

  assert.ok(
    address &&
    typeof address !== "string"
  );

  baseUrl =
    `http://127.0.0.1:${address.port}`;

  // Obtener tokens reales.

  tokenA = await login(correos[0], password);
  tokenB = await login(correos[1], password);
  tokenC = await login(correos[2], password);

  adminToken = await login(
    adminEmail,
    adminPassword
  );

  // Token artificial para probar roles
  // no autorizados.

  tokenRolInvalido = jwt.sign(
    {
      userId: datos().usuarios[0],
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
// PRUEBA 1: LISTADO DE RESERVAS ACTIVAS
// =====================================

test(
  "Lista únicamente reservas activas propias y ordenadas",
  async () => {
    const resultado = await request<ReservaDetalle[]>(
      "GET",
      "/api/reservas/mias",
      tokenA
    );

    assert.equal(resultado.status, 200);
    assert.ok(Array.isArray(resultado.body));

    const esperadas: Caso[] = [
      "pasada",
      "normal",
      "liberacion",
      "concurrente",
      "deshabilitada",
      "carrera",
    ];

    assert.deepEqual(
      resultado.body.map(
        (item) => item.id_reserva
      ),
      esperadas.map(
        (caso) => registro(caso).idReserva
      )
    );

    for (const item of resultado.body) {
      assert.equal(
        item.id_usuario,
        datos().usuarios[0]
      );

      assert.equal(item.estado, "Activa");
      assert.ok(item.nombre_espacio);
      assert.ok(item.fecha);
      assert.ok(item.hora_inicio);
      assert.ok(item.hora_fin);
    }

    // El usuario no puede elegir el propietario
    // mediante parámetros de consulta.

    const intento = await request<ReservaDetalle[]>(
      "GET",
      `/api/reservas/mias?id_usuario=${datos().usuarios[1]}`,
      tokenA
    );

    assert.equal(intento.status, 200);
    assert.deepEqual(intento.body, resultado.body);
  }
);

// =====================================
// PRUEBA 2: LISTADO VACÍO
// =====================================

test(
  "Retorna un arreglo vacío si el usuario no tiene reservas activas",
  async () => {
    const resultado = await request(
      "GET",
      "/api/reservas/mias",
      tokenC
    );

    assert.equal(resultado.status, 200);
    assert.deepEqual(resultado.body, []);
  }
);

// =====================================
// PRUEBA 3: CONSULTAR RESERVA PROPIA
// =====================================

test(
  "Permite consultar una reserva activa propia",
  async () => {
    const resultado = await request<Reserva>(
      "GET",
      rutaReserva(registro("normal").idReserva),
      tokenA
    );

    assert.equal(resultado.status, 200);

    assert.equal(
      resultado.body.id_reserva,
      registro("normal").idReserva
    );

    assert.equal(
      resultado.body.id_usuario,
      datos().usuarios[0]
    );

    assert.equal(resultado.body.estado, "Activa");
  }
);

// =====================================
// PRUEBA 4: CONSULTAR RESERVA CANCELADA
// =====================================

test(
  "Permite consultar una reserva propia cancelada",
  async () => {
    const resultado = await request<Reserva>(
      "GET",
      rutaReserva(registro("cancelada").idReserva),
      tokenA
    );

    assert.equal(resultado.status, 200);

    assert.equal(
      resultado.body.estado,
      "Cancelada"
    );
  }
);

// =====================================
// PRUEBA 5: CONSULTAR RESERVA AJENA
// =====================================

test(
  "Impide consultar reservas de otros usuarios",
  async () => {
    const resultado = await request(
      "GET",
      rutaReserva(registro("ajena").idReserva),
      tokenA
    );

    assert.equal(resultado.status, 404);

    assert.deepEqual(resultado.body, {
      message: "Reserva no encontrada",
    });
  }
);

// =====================================
// PRUEBA 6: CANCELAR RESERVA AJENA
// =====================================

test(
  "Impide cancelar reservas de otros usuarios",
  async () => {
    const id = registro("ajena").idReserva;

    const resultado = await request(
      "PATCH",
      rutaCancelar(id),
      tokenA,
      {
        id_usuario: datos().usuarios[1],
      }
    );

    assert.equal(resultado.status, 404);

    assert.deepEqual(resultado.body, {
      message: "Reserva no encontrada",
    });

    assert.equal(
      await consultarEstado(id),
      "Activa"
    );
  }
);

// =====================================
// PRUEBA 7: ADMINISTRADOR
// =====================================

test(
  "Los endpoints de reservas propias no permiten al administrador acceder a reservas ajenas",
  async () => {
    const id = registro("normal").idReserva;

    const consulta = await request(
      "GET",
      rutaReserva(id),
      adminToken
    );

    const cancelacion = await request(
      "PATCH",
      rutaCancelar(id),
      adminToken
    );

    assert.equal(consulta.status, 404);
    assert.equal(cancelacion.status, 404);

    assert.equal(
      await consultarEstado(id),
      "Activa"
    );
  }
);

// =====================================
// PRUEBAS 8 Y 9: RESERVA INEXISTENTE
// =====================================

for (const metodo of ["GET", "PATCH"] as const) {
  test(
    `${metodo}: retorna 404 para una reserva inexistente`,
    async () => {
      const id = 2147483647;

      const existente = await drizzleDb
        .select()
        .from(reserva)
        .where(eq(reserva.id_reserva, id));

      assert.equal(existente.length, 0);

      const ruta = metodo === "GET"
        ? rutaReserva(id)
        : rutaCancelar(id);

      const resultado = await request(
        metodo,
        ruta,
        tokenA
      );

      assert.equal(resultado.status, 404);

      assert.deepEqual(resultado.body, {
        message: "Reserva no encontrada",
      });
    }
  );
}

// =====================================
// PRUEBAS 10 A 21:
// IDENTIFICADORES INVÁLIDOS
// =====================================

for (const id of [
  "abc",
  "-1",
  "0",
  "1.5",
  "1e3",
  "2147483648",
]) {
  for (const metodo of ["GET", "PATCH"] as const) {
    test(
      `${metodo}: rechaza el identificador inválido ${id}`,
      async () => {
        const ruta = metodo === "GET"
          ? rutaReserva(id)
          : rutaCancelar(id);

        const resultado = await request(
          metodo,
          ruta,
          tokenA
        );

        assert.equal(resultado.status, 400);

        assert.deepEqual(resultado.body, {
          message:
            "El id de la reserva no es válido",
        });
      }
    );
  }
}

// =====================================
// PRUEBAS 22 A 30:
// AUTENTICACIÓN Y AUTORIZACIÓN
// =====================================

const operaciones = [
  {
    nombre: "Listado",
    metodo: "GET",
    ruta: () => "/api/reservas/mias",
  },
  {
    nombre: "Detalle",
    metodo: "GET",
    ruta: () =>
      rutaReserva(registro("normal").idReserva),
  },
  {
    nombre: "Cancelación",
    metodo: "PATCH",
    ruta: () =>
      rutaCancelar(registro("normal").idReserva),
  },
] as const;

for (const operacion of operaciones) {
  test(
    `${operacion.nombre}: rechaza solicitudes sin token`,
    async () => {
      const resultado = await request(
        operacion.metodo,
        operacion.ruta()
      );

      assert.equal(resultado.status, 401);
    }
  );

  test(
    `${operacion.nombre}: rechaza un token inválido`,
    async () => {
      const resultado = await request(
        operacion.metodo,
        operacion.ruta(),
        "token-invalido"
      );

      assert.equal(resultado.status, 401);
    }
  );

  test(
    `${operacion.nombre}: rechaza roles no autorizados`,
    async () => {
      const resultado = await request(
        operacion.metodo,
        operacion.ruta(),
        tokenRolInvalido
      );

      assert.equal(resultado.status, 403);
    }
  );
}

// =====================================
// PRUEBA 31: CANCELADA PREVIAMENTE
// =====================================

test(
  "Impide cancelar una reserva previamente cancelada",
  async () => {
    const id = registro("cancelada").idReserva;

    const resultado = await request(
      "PATCH",
      rutaCancelar(id),
      tokenA
    );

    assert.equal(resultado.status, 409);

    assert.equal(
      await consultarEstado(id),
      "Cancelada"
    );
  }
);

// =====================================
// PRUEBA 32: RESERVA FINALIZADA
// =====================================

test(
  "Impide cancelar una reserva finalizada",
  async () => {
    const id = registro("finalizada").idReserva;

    const resultado = await request(
      "PATCH",
      rutaCancelar(id),
      tokenA
    );

    assert.equal(resultado.status, 409);

    assert.equal(
      await consultarEstado(id),
      "Finalizada"
    );
  }
);

// =====================================
// PRUEBA 33: HORARIO PASADO
// =====================================

test(
  "Impide cancelar reservas cuyo horario ya comenzó",
  async () => {
    const id = registro("pasada").idReserva;

    const resultado = await request(
      "PATCH",
      rutaCancelar(id),
      tokenA
    );

    assert.equal(resultado.status, 409);

    assert.deepEqual(resultado.body, {
      message:
        "No se puede cancelar una reserva cuyo horario ya comenzó",
    });

    assert.equal(
      await consultarEstado(id),
      "Activa"
    );
  }
);

// =====================================
// PRUEBA 34:
// CANCELACIÓN Y LIBERACIÓN DEL HORARIO
// =====================================

test(
  "Cancela una reserva, conserva el historial y permite reservar nuevamente",
  async () => {
    const item = registro("liberacion");

    const antes =
      await consultarDisponibilidad("liberacion");

    assert.equal(antes.disponible, false);

    assert.equal(
      antes.disponibilidad,
      "Reservado"
    );

    const cancelacion = await request<Reserva>(
      "PATCH",
      rutaCancelar(item.idReserva),
      tokenA
    );

    assert.equal(cancelacion.status, 200);

    assert.equal(
      cancelacion.body.estado,
      "Cancelada"
    );

    assert.equal(
      await consultarEstado(item.idReserva),
      "Cancelada"
    );

    const despues =
      await consultarDisponibilidad("liberacion");

    assert.equal(despues.disponible, true);

    assert.equal(
      despues.disponibilidad,
      "Disponible"
    );

    // La reserva cancelada no aparece
    // en el listado de reservas activas.

    const listado = await request<ReservaDetalle[]>(
      "GET",
      "/api/reservas/mias",
      tokenA
    );

    assert.equal(listado.status, 200);
    assert.ok(Array.isArray(listado.body));

    assert.ok(
      !listado.body.some(
        (fila) =>
          fila.id_reserva === item.idReserva
      )
    );

    // Otro usuario puede reservar el horario.

    const nuevaReserva = await request<Reserva>(
      "POST",
      "/api/reservas",
      tokenB,
      {
        id_horario: item.idHorario,
      }
    );

    assert.equal(nuevaReserva.status, 201);

    assert.equal(
      nuevaReserva.body.estado,
      "Activa"
    );

    assert.equal(
      nuevaReserva.body.id_usuario,
      datos().usuarios[1]
    );

    const registros =
      await reservasDelHorario(item.idHorario);

    assert.equal(registros.length, 2);

    assert.equal(
      registros.filter(
        (fila) => fila.estado === "Activa"
      ).length,
      1
    );

    assert.equal(
      registros.filter(
        (fila) => fila.estado === "Cancelada"
      ).length,
      1
    );
  }
);

// =====================================
// PRUEBA 35: CANCELACIONES SIMULTÁNEAS
// =====================================

test(
  "Permite una sola cancelación ante dos solicitudes simultáneas",
  async () => {
    const item = registro("concurrente");

    const resultados = await Promise.all([
      request(
        "PATCH",
        rutaCancelar(item.idReserva),
        tokenA
      ),
      request(
        "PATCH",
        rutaCancelar(item.idReserva),
        tokenA
      ),
    ]);

    assert.deepEqual(
      resultados
        .map((resultado) => resultado.status)
        .sort((a, b) => a - b),
      [200, 409]
    );

    assert.equal(
      await consultarEstado(item.idReserva),
      "Cancelada"
    );

    const disponibilidad =
      await consultarDisponibilidad("concurrente");

    assert.equal(
      disponibilidad.disponible,
      true
    );
  }
);

// =====================================
// PRUEBA 36: HORARIO DESHABILITADO
// =====================================

test(
  "Cancelar una reserva no habilita un horario deshabilitado",
  async () => {
    const item = registro("deshabilitada");

    const resultado = await request<Reserva>(
      "PATCH",
      rutaCancelar(item.idReserva),
      tokenA
    );

    assert.equal(resultado.status, 200);

    assert.equal(
      resultado.body.estado,
      "Cancelada"
    );

    const disponibilidad =
      await consultarDisponibilidad("deshabilitada");

    assert.equal(
      disponibilidad.disponible,
      false
    );

    assert.equal(
      disponibilidad.disponibilidad,
      "Deshabilitado"
    );

    const nuevaReserva = await request(
      "POST",
      "/api/reservas",
      tokenB,
      {
        id_horario: item.idHorario,
      }
    );

    assert.equal(nuevaReserva.status, 409);
  }
);

// =====================================
// PRUEBA 37:
// CANCELACIÓN Y NUEVA RESERVA SIMULTÁNEAS
// =====================================

test(
  "Mantiene la integridad ante una cancelación y una nueva reserva simultáneas",
  async () => {
    const item = registro("carrera");

    const [cancelacion, nuevaReserva] =
      await Promise.all([
        request(
          "PATCH",
          rutaCancelar(item.idReserva),
          tokenA
        ),
        request(
          "POST",
          "/api/reservas",
          tokenB,
          {
            id_horario: item.idHorario,
          }
        ),
      ]);

    assert.equal(cancelacion.status, 200);

    assert.ok(
      [201, 409].includes(nuevaReserva.status)
    );

    const registros =
      await reservasDelHorario(item.idHorario);

    const activas = registros.filter(
      (fila) => fila.estado === "Activa"
    );

    const canceladas = registros.filter(
      (fila) => fila.estado === "Cancelada"
    );

    assert.equal(canceladas.length, 1);

    assert.equal(
      activas.length,
      nuevaReserva.status === 201 ? 1 : 0
    );

    if (activas.length === 1) {
      assert.equal(
        activas[0].id_usuario,
        datos().usuarios[1]
      );
    }
  }
);

// =====================================
// LIMPIAR DATOS TEMPORALES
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
        const datosPrueba = fixture;

        const idsHorarios = Array.from(
          datosPrueba.registros.values()
        ).map(
          (item) => item.idHorario
        );

        await drizzleDb.transaction(
          async (tx) => {
            // Eliminar reservas.

            await tx
              .delete(reserva)
              .where(
                inArray(
                  reserva.id_horario,
                  idsHorarios
                )
              );

            // Eliminar posibles bloqueos.

            await tx
              .delete(bloqueo)
              .where(
                inArray(
                  bloqueo.id_horario,
                  idsHorarios
                )
              );

            // Eliminar horarios.

            await tx
              .delete(horario)
              .where(
                inArray(
                  horario.id_horario,
                  idsHorarios
                )
              );

            // Eliminar espacio temporal.

            await tx
              .delete(espacioDeportivo)
              .where(
                eq(
                  espacioDeportivo.id_espacio,
                  datosPrueba.idEspacio
                )
              );

            // Eliminar tipo temporal.

            await tx
              .delete(tipoEspacio)
              .where(
                eq(
                  tipoEspacio.id_tipo,
                  datosPrueba.idTipo
                )
              );

            // Eliminar usuarios temporales.

            await tx
              .delete(usuario)
              .where(
                inArray(
                  usuario.id_usuario,
                  datosPrueba.usuarios
                )
              );
          }
        );
      }

    } finally {
      await pool.end();
    }
  }
});