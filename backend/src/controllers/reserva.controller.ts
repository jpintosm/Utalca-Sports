
import {
  Response,
  NextFunction,
} from "express";

import ReservaService from "../services/reserva.service";

import {
  AuthRequest,
} from "../middlewares/auth.middleware";

import {
  UnauthorizedError,
} from "../errors";

class ReservaController {

  private readonly service: ReservaService;

  constructor() {
    this.service = new ReservaService();
  }

  // =====================================
  // OBTENER USUARIO AUTENTICADO
  // =====================================

  private obtenerIdUsuario(
    req: AuthRequest
  ): number {

    if (!req.user) {
      throw new UnauthorizedError(
        "Usuario no autenticado"
      );
    }

    return req.user.userId;
  }

  // =====================================
  // OBTENER MIS RESERVAS ACTIVAS
  // =====================================

  getMisReservas = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {

    try {

      const idUsuario =
        this.obtenerIdUsuario(req);

      const reservas =
        await this.service.getReservasByUsuario(
          idUsuario
        );

      res.status(200).json(reservas);

    } catch (error) {
      next(error);
    }
  };

  // =====================================
  // OBTENER RESERVA PROPIA
  // =====================================

  getReserva = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {

    try {

      const idUsuario =
        this.obtenerIdUsuario(req);

      const reserva =
        await this.service.getReserva(
          req.params.id,
          idUsuario
        );

      res.status(200).json(reserva);

    } catch (error) {
      next(error);
    }
  };

  // =====================================
  // CREAR RESERVA
  // =====================================

  createReserva = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {

    try {

      const idUsuario =
        this.obtenerIdUsuario(req);

      const idHorario =
        req.body?.id_horario;

      const reserva =
        await this.service.createReserva(
          idUsuario,
          idHorario
        );

      res.status(201).json(reserva);

    } catch (error) {
      next(error);
    }
  };

  // =====================================
  // CANCELAR RESERVA PROPIA
  // =====================================

  cancelReserva = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {

    try {

      const idUsuario =
        this.obtenerIdUsuario(req);

      const reserva =
        await this.service.cancelReserva(
          req.params.id,
          idUsuario
        );

      res.status(200).json(reserva);

    } catch (error) {
      next(error);
    }
  };
}

export default ReservaController;
