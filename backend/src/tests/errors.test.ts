
import { test } from "node:test";
import assert from "node:assert/strict";

import type {
  Request,
  Response,
  NextFunction,
} from "express";

import { errorHandler } from "../middlewares/error.middleware";

// =====================================
// SIMULAR RESPUESTA HTTP
// =====================================

function ejecutarMiddleware(error: Error) {
  let codigo = 0;
  let cuerpo: unknown;

  let nextInvocado = false;

  const req = {} as Request;

  const res = {
    headersSent: false,

    status(statusCode: number) {
      codigo = statusCode;
      return this;
    },

    json(data: unknown) {
      cuerpo = data;
      return this;
    },
  } as unknown as Response;

  const next: NextFunction = () => {
    nextInvocado = true;
  };

  errorHandler(error, req, res, next);

  return {
    codigo,
    cuerpo,
    nextInvocado,
  };
}

// =====================================
// SIMULAR ERROR DE POSTGRESQL
// =====================================

function crearError(
  code: string,
  constraint: string
): Error {
  return Object.assign(
    new Error("Detalle interno de PostgreSQL"),
    { code, constraint }
  );
}

// =====================================
// PRUEBAS 1 A 9:
// RESTRICCIONES DE POSTGRESQL
// =====================================

const casos = [
  {
    code: "23505",
    constraint: "reserva_activa_horario_unique",
    status: 409,
    message: "El horario ya se encuentra reservado",
  },
  {
    code: "23505",
    constraint: "bloqueo_horario_unique",
    status: 409,
    message: "El horario ya se encuentra bloqueado",
  },
  {
    code: "23514",
    constraint: "usuario_estado_check",
    status: 400,
    message: "El estado del usuario no es válido",
  },
  {
    code: "23514",
    constraint: "espacio_estado_check",
    status: 400,
    message: "El estado del espacio deportivo no es válido",
  },
  {
    code: "23514",
    constraint: "espacio_precio_check",
    status: 400,
    message: "El precio debe ser un valor no negativo y válido",
  },
  {
    code: "23514",
    constraint: "horario_estado_check",
    status: 400,
    message: "El estado del horario no es válido",
  },
  {
    code: "23514",
    constraint: "horario_horas_check",
    status: 400,
    message: "La hora de inicio debe ser anterior a la hora de término",
  },
  {
    code: "23514",
    constraint: "reserva_estado_check",
    status: 400,
    message: "El estado de la reserva no es válido",
  },
  {
    code: "23P01",
    constraint: "horario_sin_solapamiento",
    status: 409,
    message: "El horario se superpone con otro horario existente",
  },
];

for (const caso of casos) {
  test(
    `Traduce ${caso.constraint} a HTTP ${caso.status}`,
    () => {
      const error = crearError(
        caso.code,
        caso.constraint
      );

      const resultado = ejecutarMiddleware(error);

      assert.equal(resultado.codigo, caso.status);

      assert.deepEqual(resultado.cuerpo, {
        message: caso.message,
      });

      assert.equal(resultado.nextInvocado, false);
    }
  );
}

// =====================================
// PRUEBA 10: ERROR ENCAPSULADO
// =====================================

test("Reconoce errores encapsulados mediante cause", () => {
  const dbError = crearError(
    "23P01",
    "horario_sin_solapamiento"
  );

  const errorIntermedio = new Error(
    "Error intermedio",
    { cause: dbError }
  );

  const error = new Error(
    "Error de Drizzle",
    { cause: errorIntermedio }
  );

  const resultado = ejecutarMiddleware(error);

  assert.equal(resultado.codigo, 409);

  assert.deepEqual(resultado.cuerpo, {
    message: "El horario se superpone con otro horario existente",
  });
});

// =====================================
// PRUEBA 11: ERROR DESCONOCIDO
// =====================================

test("No expone detalles de restricciones desconocidas", () => {
  const error = crearError(
    "23514",
    "restriccion_desconocida"
  );

  const resultado = ejecutarMiddleware(error);

  assert.equal(resultado.codigo, 500);

  assert.deepEqual(resultado.cuerpo, {
    message: "Error interno del servidor",
  });
});

// =====================================
// PRUEBA 12: JSON INVÁLIDO
// =====================================

test("Mantiene el tratamiento de JSON inválido", () => {
  const error = Object.assign(
    new SyntaxError("JSON incorrecto"),
    {
      type: "entity.parse.failed",
    }
  );

  const resultado = ejecutarMiddleware(error);

  assert.equal(resultado.codigo, 400);

  assert.deepEqual(resultado.cuerpo, {
    message: "El cuerpo JSON no es válido",
  });
});
