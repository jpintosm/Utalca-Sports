import { Response, NextFunction } from "express";
import EspacioService from "../services/espacio.service";
import { AuthRequest } from "../middlewares/auth.middleware";
import { UnauthorizedError } from "../errors";

class EspacioController {
  private readonly service = new EspacioService();

  getAll = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) throw new UnauthorizedError("Usuario no autenticado");
      res.status(200).json(await this.service.getEspacios(req.user.role));
    } catch (error) { next(error); }
  };

  getEspacio = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) throw new UnauthorizedError("Usuario no autenticado");
      res.status(200).json(await this.service.getEspacio(req.params.id, req.user.role));
    } catch (error) { next(error); }
  };

  getTipos = async (_req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try { res.status(200).json(await this.service.getTipos()); }
    catch (error) { next(error); }
  };

  crearEspacio = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try { res.status(201).json(await this.service.crearEspacio(req.body)); }
    catch (error) { next(error); }
  };

  editarEspacio = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try { res.status(200).json(await this.service.editarEspacio(req.params.id, req.body)); }
    catch (error) { next(error); }
  };

  cambiarEstado = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try { res.status(200).json(await this.service.cambiarEstado(req.params.id, req.body)); }
    catch (error) { next(error); }
  };
}

export default EspacioController;
