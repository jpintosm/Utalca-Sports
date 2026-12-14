
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import type { PoolClient } from "pg";

import pool from "../database/db";
import { hashPassword } from "../utils/password";

// =====================================
// CONFIGURACIÓN
// =====================================

const fecha = "2099-01-15";
const fechaAlternativa = "2099-01-16";

let fixture: {
  idTipo: number;
  idUsuario: number;
  idEspacio: number;
  idEspacioAlternativo: number;
  idHorario: number;
} | undefined;

function datos() {
  assert.ok(fixture, "Datos de prueba no inicializados");
  return fixture;
}

// =====================================
// TRANSACCIONES TEMPORALES
// =====================================

async function conRollback(
  ejecutar: (client: PoolClient) => Promise<void>
) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    await ejecutar(client);

  } finally {
    try {
      await client.query("ROLLBACK");
    } finally {
      client.release();
    }
  }
}

// =====================================
// FUNCIONES AUXILIARES
// =====================================

async function insertarHorario(
  client: PoolClient,
  idEspacio: number,
  inicio: string,
  fin: string,
  estado = "Habilitado",
  dia = fecha
) {
  return await client.query<{ id_horario: number }>(
    `INSERT INTO horario
      (id_espacio, fecha, hora_inicio, hora_fin, estado)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id_horario`,
    [idEspacio, dia, inicio, fin, estado]
  );
}

// =====================================
// PREPARAR DATOS DE PRUEBA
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

  const identificador = randomBytes(8).toString("hex");

  const passwordHash = await hashPassword(
    randomBytes(24).toString("hex")
  );

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const roles = await client.query<{ id_rol: number }>(
      `SELECT id_rol
       FROM rol
       WHERE nombre = 'Usuario'
       LIMIT 1`
    );

    assert.equal(
      roles.rowCount,
      1,
      "Debe existir el rol Usuario"
    );

    const usuarios = await client.query<{
      id_usuario: number;
    }>(
      `INSERT INTO usuario
        (nombre, apellido, correo, contrasena, id_rol, estado)
       VALUES ($1, $2, $3, $4, $5, 'Activo')
       RETURNING id_usuario`,
      [
        "Usuario",
        "Prueba TECH-02",
        `tech02-${identificador}@example.invalid`,
        passwordHash,
        roles.rows[0].id_rol,
      ]
    );

    const tipos = await client.query<{ id_tipo: number }>(
      `INSERT INTO tipo_espacio (nombre)
       VALUES ($1)
       RETURNING id_tipo`,
      [`TEST-TECH02-${identificador}`]
    );

    const idTipo = tipos.rows[0].id_tipo;

    const espacios = await client.query<{
      id_espacio: number;
    }>(
      `INSERT INTO espacio_deportivo
        (id_tipo, nombre, precio, estado)
       VALUES
        ($1, $2, 10000, 'Habilitado'),
        ($1, $3, 10000, 'Habilitado')
       RETURNING id_espacio`,
      [
        idTipo,
        `TEST-TECH02-A-${identificador}`,
        `TEST-TECH02-B-${identificador}`,
      ]
    );

    const idEspacio = espacios.rows[0].id_espacio;
    const idEspacioAlternativo = espacios.rows[1].id_espacio;

    const horarios = await insertarHorario(
      client,
      idEspacio,
      "10:00:00",
      "11:00:00"
    );

    const nuevosDatos = {
      idTipo,
      idUsuario: usuarios.rows[0].id_usuario,
      idEspacio,
      idEspacioAlternativo,
      idHorario: horarios.rows[0].id_horario,
    };

    await client.query("COMMIT");

    fixture = nuevosDatos;

  } catch (error) {
    await client.query("ROLLBACK");
    throw error;

  } finally {
    client.release();
  }
});

// =====================================
// PRUEBA 1: ESTADO DE USUARIO
// =====================================

test("Rechaza estados inválidos de usuarios", async () => {
  await conRollback(async (client) => {
    await assert.rejects(
      () => client.query(
        `UPDATE usuario
         SET estado = 'Pendiente'
         WHERE id_usuario = $1`,
        [datos().idUsuario]
      ),
      {
        code: "23514",
        constraint: "usuario_estado_check",
      }
    );
  });
});

// =====================================
// PRUEBA 2: ESTADO DE ESPACIO
// =====================================

test("Rechaza estados inválidos de espacios", async () => {
  await conRollback(async (client) => {
    await assert.rejects(
      () => client.query(
        `UPDATE espacio_deportivo
         SET estado = 'Activo'
         WHERE id_espacio = $1`,
        [datos().idEspacio]
      ),
      {
        code: "23514",
        constraint: "espacio_estado_check",
      }
    );
  });
});

// =====================================
// PRUEBAS 3 Y 4: PRECIOS INVÁLIDOS
// =====================================

for (const precio of ["-5000", "NaN"]) {
  test(`Rechaza el precio inválido ${precio}`, async () => {
    await conRollback(async (client) => {
      await assert.rejects(
        () => client.query(
          `UPDATE espacio_deportivo
           SET precio = $1::numeric
           WHERE id_espacio = $2`,
          [precio, datos().idEspacio]
        ),
        {
          code: "23514",
          constraint: "espacio_precio_check",
        }
      );
    });
  });
}

// =====================================
// PRUEBAS 5 Y 6: PRECIOS PERMITIDOS
// =====================================

for (const precio of [0, null]) {
  test(`Permite el precio ${precio}`, async () => {
    await conRollback(async (client) => {
      const resultado = await client.query<{
        precio: string | null;
      }>(
        `UPDATE espacio_deportivo
         SET precio = $1
         WHERE id_espacio = $2
         RETURNING precio`,
        [precio, datos().idEspacio]
      );

      assert.equal(resultado.rowCount, 1);

      const almacenado = resultado.rows[0].precio;

      if (precio === null) {
        assert.equal(almacenado, null);
      } else {
        assert.notEqual(almacenado, null);
        assert.equal(Number(almacenado), precio);
      }
    });
  });
}

// =====================================
// PRUEBA 7: ESTADO DE HORARIO
// =====================================

test("Rechaza estados inválidos de horarios", async () => {
  await conRollback(async (client) => {
    await assert.rejects(
      () => insertarHorario(
        client,
        datos().idEspacio,
        "14:00:00",
        "15:00:00",
        "Ocupado"
      ),
      {
        code: "23514",
        constraint: "horario_estado_check",
      }
    );
  });
});

// =====================================
// PRUEBAS 8 Y 9: COHERENCIA TEMPORAL
// =====================================

for (const [inicio, fin] of [
  ["15:00:00", "14:00:00"],
  ["14:00:00", "14:00:00"],
]) {
  test(`Rechaza el intervalo ${inicio} - ${fin}`, async () => {
    await conRollback(async (client) => {
      await assert.rejects(
        () => insertarHorario(
          client,
          datos().idEspacio,
          inicio,
          fin
        ),
        {
          code: "23514",
          constraint: "horario_horas_check",
        }
      );
    });
  });
}

// =====================================
// PRUEBA 10: ESTADO DE RESERVA
// =====================================

test("Rechaza estados inválidos de reservas", async () => {
  await conRollback(async (client) => {
    await assert.rejects(
      () => client.query(
        `INSERT INTO reserva
          (id_usuario, id_horario, estado, fecha_creacion)
         VALUES ($1, $2, 'Pendiente', CURRENT_TIMESTAMP)`,
        [
          datos().idUsuario,
          datos().idHorario,
        ]
      ),
      {
        code: "23514",
        constraint: "reserva_estado_check",
      }
    );
  });
});

// =====================================
// PRUEBA 11: HORARIOS DUPLICADOS
// =====================================

test("Rechaza horarios duplicados", async () => {
  await conRollback(async (client) => {
    await assert.rejects(
      () => insertarHorario(
        client,
        datos().idEspacio,
        "10:00:00",
        "11:00:00"
      ),
      {
        code: "23P01",
        constraint: "horario_sin_solapamiento",
      }
    );
  });
});

// =====================================
// PRUEBA 12: HORARIOS SUPERPUESTOS
// =====================================

test("Rechaza horarios superpuestos", async () => {
  await conRollback(async (client) => {
    await assert.rejects(
      () => insertarHorario(
        client,
        datos().idEspacio,
        "10:30:00",
        "11:30:00"
      ),
      {
        code: "23P01",
        constraint: "horario_sin_solapamiento",
      }
    );
  });
});

// =====================================
// PRUEBA 13: HORARIOS CONSECUTIVOS
// =====================================

test("Permite horarios consecutivos", async () => {
  await conRollback(async (client) => {
    const resultado = await insertarHorario(
      client,
      datos().idEspacio,
      "11:00:00",
      "12:00:00"
    );

    assert.equal(resultado.rowCount, 1);
  });
});

// =====================================
// PRUEBA 14: DISTINTOS ESPACIOS
// =====================================

test("Permite horarios iguales en distintos espacios", async () => {
  await conRollback(async (client) => {
    const resultado = await insertarHorario(
      client,
      datos().idEspacioAlternativo,
      "10:00:00",
      "11:00:00"
    );

    assert.equal(resultado.rowCount, 1);
  });
});

// =====================================
// PRUEBA 15: DISTINTAS FECHAS
// =====================================

test("Permite horarios iguales en distintas fechas", async () => {
  await conRollback(async (client) => {
    const resultado = await insertarHorario(
      client,
      datos().idEspacio,
      "10:00:00",
      "11:00:00",
      "Habilitado",
      fechaAlternativa
    );

    assert.equal(resultado.rowCount, 1);
  });
});

// =====================================
// PRUEBA 16: HORARIOS DESHABILITADOS
// =====================================

test("Impide superposiciones incluso con horarios deshabilitados", async () => {
  await conRollback(async (client) => {
    await assert.rejects(
      () => insertarHorario(
        client,
        datos().idEspacio,
        "10:00:00",
        "11:00:00",
        "Deshabilitado"
      ),
      {
        code: "23P01",
        constraint: "horario_sin_solapamiento",
      }
    );
  });
});

// =====================================
// PRUEBA 17: MODIFICACIÓN DE HORARIOS
// =====================================

test("Impide modificar un horario generando superposiciones", async () => {
  await conRollback(async (client) => {
    const creado = await insertarHorario(
      client,
      datos().idEspacio,
      "11:00:00",
      "12:00:00"
    );

    const idHorario = creado.rows[0].id_horario;

    await assert.rejects(
      () => client.query(
        `UPDATE horario
         SET hora_inicio = '10:30:00'
         WHERE id_horario = $1`,
        [idHorario]
      ),
      {
        code: "23P01",
        constraint: "horario_sin_solapamiento",
      }
    );
  });
});

// =====================================
// PRUEBA 18: CONCURRENCIA
// =====================================

test("Impide insertar horarios superpuestos concurrentemente", async () => {
  const clientA = await pool.connect();

  let clientB: PoolClient | undefined;

  let pendiente: Promise<
    | { ok: true }
    | { ok: false; error: unknown }
  > | undefined;

  try {
    clientB = await pool.connect();

    await clientB.query("SET statement_timeout = '15s'");

    const pidA = await clientA.query<{ pid: number }>(
      "SELECT pg_backend_pid() AS pid"
    );

    const pidB = await clientB.query<{ pid: number }>(
      "SELECT pg_backend_pid() AS pid"
    );

    await clientA.query("BEGIN");

    // La primera conexión inserta un horario
    // sin confirmar todavía la transacción.

    await insertarHorario(
      clientA,
      datos().idEspacio,
      "16:00:00",
      "17:00:00"
    );

    // La segunda intenta insertar un horario
    // incompatible mientras A sigue abierta.

    pendiente = insertarHorario(
      clientB,
      datos().idEspacio,
      "16:30:00",
      "17:30:00"
    ).then(
      () => ({ ok: true as const }),
      (error: unknown) => ({
        ok: false as const,
        error,
      })
    );

    // Verificar que B esté esperando realmente
    // por la transacción de A.

    let bloqueado = false;
    const limite = Date.now() + 5000;

    while (Date.now() < limite) {
      const resultado = await clientA.query<{
        bloqueado: boolean;
      }>(
        `SELECT $1::int = ANY(
           pg_blocking_pids($2::int)
         ) AS bloqueado`,
        [pidA.rows[0].pid, pidB.rows[0].pid]
      );

      if (resultado.rows[0].bloqueado) {
        bloqueado = true;
        break;
      }

      await new Promise<void>(
        (resolve) => setTimeout(resolve, 25)
      );
    }

    assert.equal(
      bloqueado,
      true,
      "La segunda conexión debe esperar a la primera"
    );

    await clientA.query("COMMIT");

    const resultadoB = await pendiente;

    assert.ok(!resultadoB.ok);

    const error = resultadoB.error as {
      code?: string;
      constraint?: string;
    };

    assert.equal(error.code, "23P01");
    assert.equal(
      error.constraint,
      "horario_sin_solapamiento"
    );

    const resultado = await clientA.query<{
      cantidad: number;
    }>(
      `SELECT COUNT(*)::int AS cantidad
       FROM horario
       WHERE id_espacio = $1
         AND fecha = $2
         AND hora_inicio < '17:30:00'
         AND hora_fin > '16:00:00'`,
      [datos().idEspacio, fecha]
    );

    assert.equal(resultado.rows[0].cantidad, 1);

  } finally {
    try {
      await clientA.query("ROLLBACK");
    } finally {
      try {
        if (pendiente) {
          await pendiente;
        }

        if (clientB) {
          await clientB.query("RESET statement_timeout");
        }
      } finally {
        clientB?.release();
        clientA.release();
      }
    }
  }
});

// =====================================
// LIMPIEZA DE DATOS TEMPORALES
// =====================================

after(async () => {
  try {
    if (fixture) {
      const client = await pool.connect();

      try {
        await client.query("BEGIN");

        const ids = [
          fixture.idEspacio,
          fixture.idEspacioAlternativo,
        ];

        await client.query(
          `DELETE FROM bloqueo
           WHERE id_horario IN (
             SELECT id_horario
             FROM horario
             WHERE id_espacio = ANY($1::int[])
           )`,
          [ids]
        );

        await client.query(
          `DELETE FROM reserva
           WHERE id_usuario = $1
              OR id_horario IN (
                SELECT id_horario
                FROM horario
                WHERE id_espacio = ANY($2::int[])
              )`,
          [fixture.idUsuario, ids]
        );

        await client.query(
          `DELETE FROM horario
           WHERE id_espacio = ANY($1::int[])`,
          [ids]
        );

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
});
