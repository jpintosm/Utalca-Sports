
import {
  Request,
  Response,
  NextFunction,
} from "express";

import {
  ValidationError,
  NotFoundError,
  UnauthorizedError,
  ConflictError,
} from "../errors";

// =====================================
// TIPOS DE ERRORES DE POSTGRESQL
// =====================================

type DatabaseErrorResponse = {
  status: number;
  message: string;
};

const databaseErrors: Record<
  string,
  DatabaseErrorResponse
> = {

  // Índices únicos.

  "23505:reserva_activa_horario_unique": {
    status: 409,
    message: "El horario ya se encuentra reservado",
  },

  "23505:bloqueo_horario_unique": {
    status: 409,
    message: "El horario ya se encuentra bloqueado",
  },

  // Restricciones CHECK.

  "23514:usuario_estado_check": {
    status: 400,
    message: "El estado del usuario no es válido",
  },

  "23514:espacio_estado_check": {
    status: 400,
    message: "El estado del espacio deportivo no es válido",
  },

  "23514:espacio_precio_check": {
    status: 400,
    message: "El precio debe ser un valor no negativo y válido",
  },

  "23514:horario_estado_check": {
    status: 400,
    message: "El estado del horario no es válido",
  },

  "23514:horario_horas_check": {
    status: 400,
    message: "La hora de inicio debe ser anterior a la hora de término",
  },

  "23514:reserva_estado_check": {
    status: 400,
    message: "El estado de la reserva no es válido",
  },

  // Restricciones de exclusión.

  "23P01:horario_sin_solapamiento": {
    status: 409,
    message: "El horario se superpone con otro horario existente",
  },
};

// =====================================
// IDENTIFICAR ERRORES DE POSTGRESQL
// =====================================

function getDatabaseError(
  error: unknown
): DatabaseErrorResponse | undefined {

  let current = error;

  // Drizzle puede encapsular el error original
  // dentro de la propiedad cause.

  for (let depth = 0; depth < 5; depth++) {

    if (
      typeof current !== "object" ||
      current === null
    ) {
      return undefined;
    }

    const dbError = current as {
      code?: string;
      constraint?: string;
      cause?: unknown;
    };

    if (
      typeof dbError.code === "string" &&
      typeof dbError.constraint === "string"
    ) {

      const key =
        `${dbError.code}:${dbError.constraint}`;

      const response = databaseErrors[key];

      if (response) {
        return response;
      }
    }

    current = dbError.cause;
  }

  return undefined;
}

// =====================================
// MIDDLEWARE CENTRALIZADO DE ERRORES
// =====================================

export function errorHandler(
  error: Error,
  req: Request,
  res: Response,
  next: NextFunction
) {

  if (res.headersSent) {
    next(error);
    return;
  }

  // 400 - Solicitud inválida.

  if (error instanceof ValidationError) {
    res.status(400).json({
      message: error.message,
    });
    return;
  }

  // 401 - No autorizado.

  if (error instanceof UnauthorizedError) {
    res.status(401).json({
      message: error.message,
    });
    return;
  }

  // 404 - Recurso no encontrado.

  if (error instanceof NotFoundError) {
    res.status(404).json({
      message: error.message,
    });
    return;
  }

  // 409 - Conflicto de reglas de negocio.

  if (error instanceof ConflictError) {
    res.status(409).json({
      message: error.message,
    });
    return;
  }

  // Errores conocidos de PostgreSQL.

  const databaseError = getDatabaseError(error);

  if (databaseError) {
    res.status(databaseError.status).json({
      message: databaseError.message,
    });
    return;
  }

  // 400 - JSON inválido.

  const parserError = error as Error & {
    type?: string;
  };

  if (parserError.type === "entity.parse.failed") {
    res.status(400).json({
      message: "El cuerpo JSON no es válido",
    });
    return;
  }

  // 500 - Error interno no controlado.

  console.error(
    "Error interno:",
    error.name
  );

  res.status(500).json({
    message: "Error interno del servidor",
  });
}
