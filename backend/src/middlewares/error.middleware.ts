import {
  Request,
  Response,
  NextFunction,
} from "express";

import {
  ValidationError,
  NotFoundError,
  UnauthorizedError,
} from "../errors";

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

  if (error instanceof ValidationError) {
    res.status(400).json({
      message: error.message,
    });
    return;
  }

  if (error instanceof UnauthorizedError) {
    res.status(401).json({
      message: error.message,
    });
    return;
  }

  if (error instanceof NotFoundError) {
    res.status(404).json({
      message: error.message,
    });
    return;
  }

  const parserError = error as Error & {
    type?: string;
  };

  if (parserError.type === "entity.parse.failed") {
    res.status(400).json({
      message: "El cuerpo JSON no es válido",
    });
    return;
  }

  console.error("Error interno:", error.name);

  res.status(500).json({
    message: "Error interno del servidor",
  });
}