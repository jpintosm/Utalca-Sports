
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
// IDENTIFICAR CONFLICTOS DE POSTGRESQL
// =====================================

function getDatabaseConflict(
  error: unknown
): string | undefined {

  let current = error;

  // Drizzle puede encapsular el error original
  // de PostgreSQL dentro de la propiedad cause.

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

    if (dbError.code === "23505") {

      if (
        dbError.constraint ===
        "reserva_activa_horario_unique"
      ) {
        return "El horario ya se encuentra reservado";
      }

      if (
        dbError.constraint ===
        "bloqueo_horario_unique"
      ) {
        return "El horario ya se encuentra bloqueado";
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

  // 409 - Conflicto de integridad en PostgreSQL.

  const databaseConflict =
    getDatabaseConflict(error);

  if (databaseConflict) {
    res.status(409).json({
      message: databaseConflict,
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
