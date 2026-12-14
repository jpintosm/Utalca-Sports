
import {
  Response,
  NextFunction,
} from "express";

import HorarioService from "../services/horario.service";

import {
  AuthRequest,
} from "../middlewares/auth.middleware";

import {
  UnauthorizedError,
} from "../errors";

class HorarioController {
  private readonly service: HorarioService;

  constructor() {
    this.service = new HorarioService();
  }

  // =====================================
  // OBTENER HORARIOS
  // =====================================

  getByEspacio = async (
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

      const horarios =
        await this.service.getHorariosByEspacio(
          req.params.id,
          req.user.role
        );

      res.status(200).json(horarios);

    } catch (error) {
      next(error);
    }
  };

  // =====================================
  // CONSULTAR DISPONIBILIDAD
  // =====================================

  getByEspacioAndFecha = async (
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

      const horarios =
        await this.service.getHorariosByEspacioAndFecha(
          req.params.id,
          req.query.fecha,
          req.user.role
        );

      res.status(200).json(horarios);

    } catch (error) {
      next(error);
    }
  };
}

export default HorarioController;
