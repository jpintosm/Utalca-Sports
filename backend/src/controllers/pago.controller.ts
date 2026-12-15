import type { Response, NextFunction } from 'express';
import { type AuthRequest } from '../middlewares/auth.middleware';
import { UnauthorizedError, ValidationError } from '../errors';
import PagoService from '../services/pago.service';
export default class PagoController {
  constructor(private service = new PagoService()) {}
  private usuario(req: AuthRequest) { if (!req.user) throw new UnauthorizedError('Usuario no autenticado'); return req.user.userId; }
  iniciar = async (req: AuthRequest,res: Response,next: NextFunction) => {
    try {
      if (req.body !== undefined && (req.body === null || typeof req.body !== 'object' || Array.isArray(req.body) || Object.keys(req.body).length)) throw new ValidationError('El monto lo determina el servidor; no debe enviar un cuerpo');
      const resultado = await this.service.iniciar(req.params.id,this.usuario(req));
      res.status(resultado.estado === 'Pendiente' ? 201 : 202).json(resultado);
    } catch(e) {next(e);}
  };
  listar = async (req: AuthRequest,res: Response,next: NextFunction) => { try { res.json(await this.service.listar(req.params.id,this.usuario(req))); } catch(e) {next(e);} };
  reconciliar = async (req: AuthRequest,res: Response,next: NextFunction) => { try {res.json(await this.service.reconciliar(req.params.id,this.usuario(req)));} catch(e) {next(e);} };
  retorno = async (req: AuthRequest,res: Response,next: NextFunction) => {
    try {
      // GET o POST de la pasarela; no se acepta una mezcla de ambos.
      const datos = req.method === 'GET' ? req.query : req.body;
      if (!datos || typeof datos !== 'object' || Array.isArray(datos)) throw new ValidationError('Retorno de pago inválido');
      res.set('Cache-Control','no-store');
      res.json(await this.service.retorno(datos));
    } catch(e) {next(e);}
  };
}
