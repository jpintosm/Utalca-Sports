import type { Response, NextFunction } from "express";
import type { AuthRequest } from "../middlewares/auth.middleware";
import GestionHorariosService from "../services/gestion-horarios.service";

export default class GestionHorariosController {
  private readonly service = new GestionHorariosService();

  crear = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      res.status(201).json(await this.service.crear(req.params.id, req.body));
    } catch (error) { next(error); }
  };

  actualizar = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      res.status(200).json(await this.service.actualizar(req.params.id, req.params.idHorario, req.body));
    } catch (error) { next(error); }
  };
}
