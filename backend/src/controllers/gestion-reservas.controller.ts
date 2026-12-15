import type { Response, NextFunction } from "express";
import type { AuthRequest } from "../middlewares/auth.middleware";
import GestionReservasService from "../services/gestion-reservas.service";
import { UnauthorizedError } from "../errors";

export default class GestionReservasController {
  private readonly service = new GestionReservasService();
  listar = async (req: AuthRequest, res: Response, next: NextFunction) => {
    try { res.status(200).json(await this.service.listar(req.query.estado)); } catch (error) { next(error); }
  };
  historial = async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      if (!req.user) throw new UnauthorizedError("Usuario no autenticado");
      res.status(200).json(await this.service.historial(req.user.userId));
    } catch (error) { next(error); }
  };
  reprogramar = async (req: AuthRequest, res: Response, next: NextFunction) => {
    try { res.status(200).json(await this.service.reprogramar(req.params.id, req.body)); } catch (error) { next(error); }
  };
  cancelar = async (req: AuthRequest, res: Response, next: NextFunction) => {
    try { res.status(200).json(await this.service.cambiarEstado(req.params.id, "Cancelada")); } catch (error) { next(error); }
  };
  finalizar = async (req: AuthRequest, res: Response, next: NextFunction) => {
    try { res.status(200).json(await this.service.cambiarEstado(req.params.id, "Finalizada")); } catch (error) { next(error); }
  };
}
