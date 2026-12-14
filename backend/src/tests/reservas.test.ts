
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { Server } from "node:http";
import { once } from "node:events";
import { randomBytes } from "node:crypto";

import { eq, and, inArray, sql } from "drizzle-orm";

import app from "../../app";
import pool, { drizzleDb } from "../database/db";
import { hashPassword } from "../utils/password";

import {
  rol,
  usuario,
  tipoEspacio,
  espacioDeportivo,
  horario,
  reserva,
  bloqueo,
} from "../database/schema";

// =====================================
// CONFIGURACIÓN
// =====================================

let server: Server | undefined;
let baseUrl: string;

let adminToken: string;
let userToken: string;

let fixture: {
  idTipo: number;
  idEspacio: number;
  idUsuario: number;
  horarios: number[];
} | undefined;

// =====================================
// FUNCIONES AUXILIARES
// =====================================

function getFixture() {
  assert.ok(fixture, "Datos de prueba no inicializados");
  return fixture;
}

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

  const data = await response.json() as {
    token: string;
  };

  assert.ok(data.token);

  return data.token;
}

async function post(
  ruta: string,
  token: string,
  body: object
): Promise<number> {

  const response = await fetch(
    `${baseUrl}${ruta}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    }
  );

  await response.text();

  return response.status;
}

async function consultarOcupacion(
  idHorario: number
) {

  const reservas = await drizzleDb
    .select()
    .from(reserva)
    .where(
      and(
        eq(reserva.id_horario, idHorario),
        eq(reserva.estado, "Activa")
      )
    );

  const bloqueos = await drizzleDb
    .select()
    .from(bloqueo)
    .where(
      eq(bloqueo.id_horario, idHorario)
    );

  return {
    reservas: reservas.length,
    bloqueos: bloqueos.length,
  };
}

function esViolacionUnique(
  error: unknown,
  indice: string
): boolean {

  let current = error;

  for (let i = 0; i < 5; i++) {

    if (
      typeof current !== "object" ||
      current === null
    ) {
      return false;
    }

    const dbError = current as {
      code?: string;
      constraint?: string;
      cause?: unknown;
    };

    if (
      dbError.code === "23505" &&
      dbError.constraint === indice
    ) {
      return true;
    }

    current = dbError.cause;
  }

  return false;
}

// =====================================
// PREPARAR DATOS DE PRUEBA
// =====================================

before(async () => {

  if (process.env.RUN_DB_WRITE_TESTS !== "1") {
    throw new Error(
      "Las pruebas de escritura requieren RUN_DB_WRITE_TESTS=1"
    );
  }

  const adminEmail = process.env.ADMIN_EMAIL;
  const adminPassword = process.env.ADMIN_PASSWORD;

  assert.ok(adminEmail);
  assert.ok(adminPassword);

  const identificador =
    randomBytes(8).toString("hex");

  const correoPrueba =
    `test-${identificador}@example.invalid`;

  const passwordPrueba =
    randomBytes(24).toString("hex");

  const passwordHash =
    await hashPassword(passwordPrueba);

  // Crear datos independientes de los reales.

  fixture = await drizzleDb.transaction(
    async (tx) => {

      const [rolUsuario] = await tx
        .select()
        .from(rol)
        .where(eq(rol.nombre, "Usuario"))
        .limit(1);

      assert.ok(
        rolUsuario,
        "Debe existir el rol Usuario"
      );

      const [usuarioPrueba] = await tx
        .insert(usuario)
        .values({
          nombre: "Usuario",
          apellido: "Prueba",
          correo: correoPrueba,
          contrasena: passwordHash,
          id_rol: rolUsuario.id_rol,
          estado: "Activo",
        })
        .returning();

      const [tipoPrueba] = await tx
        .insert(tipoEspacio)
        .values({
          nombre: `TEST-${identificador}`,
        })
        .returning();

      const [espacioPrueba] = await tx
        .insert(espacioDeportivo)
        .values({
          id_tipo: tipoPrueba.id_tipo,
          nombre: `Espacio TEST-${identificador}`,
          ubicacion: "Pruebas automatizadas",
          descripcion: "Espacio temporal",
          precio: 0,
          estado: "Habilitado",
        })
        .returning();

      const fechaFutura = sql<string>`
        (clock_timestamp() AT TIME ZONE 'America/Santiago')::date + 2
      `;

      const horariosPrueba = await tx
        .insert(horario)
        .values(
          [
            ["09:00:00", "10:00:00"],
            ["10:00:00", "11:00:00"],
            ["11:00:00", "12:00:00"],
            ["12:00:00", "13:00:00"],
            ["13:00:00", "14:00:00"],
          ].map(([inicio, fin]) => ({
            id_espacio: espacioPrueba.id_espacio,
            fecha: fechaFutura,
            hora_inicio: inicio,
            hora_fin: fin,
            estado: "Habilitado",
          }))
        )
        .returning();

      return {
        idTipo: tipoPrueba.id_tipo,
        idEspacio: espacioPrueba.id_espacio,
        idUsuario: usuarioPrueba.id_usuario,
        horarios: horariosPrueba.map(
          (item) => item.id_horario
        ),
      };
    }
  );

  // Iniciar servidor en un puerto temporal.

  server = app.listen(0, "127.0.0.1");

  await once(server, "listening");

  const address = server.address();

  assert.ok(
    address && typeof address !== "string"
  );

  baseUrl = `http://127.0.0.1:${address.port}`;

  adminToken = await login(
    adminEmail,
    adminPassword
  );

  userToken = await login(
    correoPrueba,
    passwordPrueba
  );
});

// =====================================
// PRUEBA 1: RESERVAS SIMULTÁNEAS
// =====================================

test(
  "Impide dos reservas simultáneas para un mismo horario",
  async () => {

    const idHorario =
      getFixture().horarios[0];

    const resultados = await Promise.all([
      post(
        "/api/reservas",
        adminToken,
        { id_horario: idHorario }
      ),
      post(
        "/api/reservas",
        userToken,
        { id_horario: idHorario }
      ),
    ]);

    assert.deepEqual(
      resultados.sort((a, b) => a - b),
      [201, 409]
    );

    const ocupacion =
      await consultarOcupacion(idHorario);

    assert.equal(ocupacion.reservas, 1);
    assert.equal(ocupacion.bloqueos, 0);
  }
);

// =====================================
// PRUEBA 2: BLOQUEOS SIMULTÁNEOS
// =====================================

test(
  "Impide dos bloqueos simultáneos para un mismo horario",
  async () => {

    const idHorario =
      getFixture().horarios[1];

    const resultados = await Promise.all([
      post(
        "/api/bloqueos",
        adminToken,
        {
          id_horario: idHorario,
          motivo: "Mantención A",
        }
      ),
      post(
        "/api/bloqueos",
        adminToken,
        {
          id_horario: idHorario,
          motivo: "Mantención B",
        }
      ),
    ]);

    assert.deepEqual(
      resultados.sort((a, b) => a - b),
      [201, 409]
    );

    const ocupacion =
      await consultarOcupacion(idHorario);

    assert.equal(ocupacion.reservas, 0);
    assert.equal(ocupacion.bloqueos, 1);
  }
);

// =====================================
// PRUEBA 3: RESERVA Y BLOQUEO
// SIMULTÁNEOS
// =====================================

test(
  "Impide reservar y bloquear simultáneamente un horario",
  async () => {

    const idHorario =
      getFixture().horarios[2];

    const resultados = await Promise.all([
      post(
        "/api/reservas",
        userToken,
        {
          id_horario: idHorario,
        }
      ),
      post(
        "/api/bloqueos",
        adminToken,
        {
          id_horario: idHorario,
          motivo: "Mantención concurrente",
        }
      ),
    ]);

    assert.deepEqual(
      resultados.sort((a, b) => a - b),
      [201, 409]
    );

    const ocupacion =
      await consultarOcupacion(idHorario);

    assert.equal(
      ocupacion.reservas + ocupacion.bloqueos,
      1
    );
  }
);

// =====================================
// PRUEBA 4: ÍNDICE ÚNICO DE RESERVAS
// =====================================

test(
  "PostgreSQL rechaza reservas activas duplicadas",
  async () => {

    const datos = getFixture();
    const idHorario = datos.horarios[3];

    const nuevaReserva = {
      id_usuario: datos.idUsuario,
      id_horario: idHorario,
      estado: "Activa",
      fecha_creacion: sql`CURRENT_TIMESTAMP`,
    };

    await drizzleDb
      .insert(reserva)
      .values(nuevaReserva);

    await assert.rejects(
      async () => {
        await drizzleDb
          .insert(reserva)
          .values(nuevaReserva);
      },
      (error: unknown) =>
        esViolacionUnique(
          error,
          "reserva_activa_horario_unique"
        )
    );

    // Una reserva histórica cancelada sí debe
    // poder coexistir con una reserva activa.

    await drizzleDb
      .insert(reserva)
      .values({
        ...nuevaReserva,
        estado: "Cancelada",
      });

    const ocupacion =
      await consultarOcupacion(idHorario);

    assert.equal(ocupacion.reservas, 1);
  }
);

// =====================================
// PRUEBA 5: ÍNDICE ÚNICO DE BLOQUEOS
// =====================================

test(
  "PostgreSQL rechaza bloqueos duplicados",
  async () => {

    const idHorario =
      getFixture().horarios[4];

    const nuevoBloqueo = {
      id_horario: idHorario,
      motivo: "Mantención de prueba",
      descripcion: null,
      fecha_creacion: sql`CURRENT_TIMESTAMP`,
    };

    await drizzleDb
      .insert(bloqueo)
      .values(nuevoBloqueo);

    await assert.rejects(
      async () => {
        await drizzleDb
          .insert(bloqueo)
          .values(nuevoBloqueo);
      },
      (error: unknown) =>
        esViolacionUnique(
          error,
          "bloqueo_horario_unique"
        )
    );

    const ocupacion =
      await consultarOcupacion(idHorario);

    assert.equal(ocupacion.bloqueos, 1);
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

        const datos = fixture;

        await drizzleDb.transaction(
          async (tx) => {

            await tx
              .delete(reserva)
              .where(
                inArray(
                  reserva.id_horario,
                  datos.horarios
                )
              );

            await tx
              .delete(bloqueo)
              .where(
                inArray(
                  bloqueo.id_horario,
                  datos.horarios
                )
              );

            await tx
              .delete(horario)
              .where(
                inArray(
                  horario.id_horario,
                  datos.horarios
                )
              );

            await tx
              .delete(espacioDeportivo)
              .where(
                eq(
                  espacioDeportivo.id_espacio,
                  datos.idEspacio
                )
              );

            await tx
              .delete(tipoEspacio)
              .where(
                eq(
                  tipoEspacio.id_tipo,
                  datos.idTipo
                )
              );

            await tx
              .delete(usuario)
              .where(
                eq(
                  usuario.id_usuario,
                  datos.idUsuario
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
