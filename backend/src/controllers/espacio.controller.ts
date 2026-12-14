
import {
  Response,
  NextFunction,
} from "express";

import EspacioService from "../services/espacio.service";

import {
  AuthRequest,
} from "../middlewares/auth.middleware";

import {
  UnauthorizedError,
} from "../errors";

class EspacioController {

  private readonly service: EspacioService;

  constructor() {
    this.service = new EspacioService();
  }

  // =====================================
  // OBTENER ESPACIOS DEPORTIVOS
  // =====================================

  getAll = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {

    try {

      if (!req.user) {
        throw new UnauthorizedError(
          "Usuario no autenticado"
        );
      }

      const espacios =
        await this.service.getEspacios(
          req.user.role
        );

      res.status(200).json(espacios);

    } catch (error) {
      next(error);
    }
  };

  // =====================================
  // CONSULTAR ESPACIO POR ID
  // =====================================

  getEspacio = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {

    try {

      if (!req.user) {
        throw new UnauthorizedError(
          "Usuario no autenticado"
        );
      }

      const id = req.params.id;

      const espacio =
        await this.service.getEspacio(
          id,
          req.user.role
        );

      res.status(200).json(espacio);

    } catch (error) {
      next(error);
    }
  };
}

export default EspacioController;
