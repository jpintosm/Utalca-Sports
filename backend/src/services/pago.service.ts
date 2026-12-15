import { randomBytes } from 'node:crypto';
import { drizzleDb } from '../database/db';
import PagoRepository, { pagoPublico, protegerReservaPagada, type Pago, type EstadoPago } from '../repositories/pago.repository';
import HorarioRepository from '../repositories/horario.repository';
import EspacioRepository from '../repositories/espacio.repository';
import { ConflictError, NotFoundError, ValidationError } from '../errors';
import WebpayService, { tokenValido, type PasarelaPago, type ResultadoWebpay } from './webpay.service';
function idValido(v: unknown) {
  if (typeof v !== 'string' || !/^[1-9]\d*$/.test(v) || !Number.isSafeInteger(Number(v)) || Number(v) > 2147483647) throw new ValidationError('Identificador no válido');
  return Number(v);
}
export function interpretar(p: Pago, r: ResultadoWebpay): EstadoPago {
  if (r.buy_order !== p.orden_compra || r.session_id !== p.session_id || r.amount !== p.monto) return 'EnRevision';
  if (r.status === 'AUTHORIZED' && r.response_code === 0) return 'Aprobado';
  if (r.status === 'FAILED') return 'Rechazado';
  if (r.status === 'REVERSED' || r.status === 'NULLIFIED') return 'Anulado';
  if (r.status === 'INITIALIZED') return 'Pendiente';
  return 'EnRevision';
}
export default class PagoService {
  private repo = new PagoRepository();
  private horarios = new HorarioRepository();
  private espacios = new EspacioRepository();
  constructor(private readonly webpay: PasarelaPago = new WebpayService()) {}
  async iniciar(id: unknown, user: number) {
    const idR = idValido(id);
    this.webpay.validarConfiguracion();
    // Persistir el intento ANTES de salir a la red. No repetir automáticamente create.
    const intento = await drizzleDb.transaction(async tx => {
      const inicial = await this.repo.reservaPropia(idR,user,tx);
      if (!inicial) throw new NotFoundError('Reserva no encontrada');
      const h = await this.horarios.findByIdForUpdate(inicial.reserva.id_horario,tx);
      const actual = await this.repo.reservaPropia(idR,user,tx);
      if (!h || !actual || actual.reserva.id_horario !== h.id_horario || actual.reserva.estado !== 'Activa') throw new ConflictError('La reserva no está activa o cambió');
      await protegerReservaPagada(idR,tx);
      if (h.estado !== 'Habilitado' || await this.espacios.findEstadoForShare(h.id_espacio,tx) !== 'Habilitado' || !(await this.horarios.isFuture(h.id_horario,tx))) throw new ConflictError('La reserva no admite pagos en su estado actual');
      // Releer el precio una vez adquirido el bloqueo compartido del espacio.
      const dato = await this.repo.reservaPropia(idR,user,tx);
      const monto = dato?.espacio.precio;
      if (typeof monto !== 'number' || !Number.isSafeInteger(monto) || monto <= 0 || monto > 2147483647) throw new ConflictError('El precio debe ser un monto entero positivo en CLP');
      return this.repo.crear({ id_reserva:idR, monto, orden_compra:randomBytes(13).toString('hex'), session_id:randomBytes(24).toString('hex') },tx);
    },{isolationLevel:'read committed'});
    try {
      const r = await this.webpay.crear({buy_order:intento.orden_compra,session_id:intento.session_id,amount:intento.monto});
      const p = await this.repo.guardarCreacion(intento.id_pago,r.token,r.url);
      if (!p) throw new Error('Intento no actualizable');
      return { ...pagoPublico(p), token_ws:r.token, url_pago:r.url };
    } catch {
      const p = await this.repo.marcarIncierto(intento.id_pago);
      // No liberar un intento cuyo resultado externo es incierto.
      return pagoPublico(p ?? intento);
    }
  }
  async listar(id: unknown, user: number) {
    const idR = idValido(id);
    await drizzleDb.transaction(async tx => { if (!(await this.repo.reservaPropia(idR,user,tx))) throw new NotFoundError('Reserva no encontrada'); });
    return this.repo.listar(idR,user);
  }
  private async resolver(id: number, confirmar: boolean) {
    return drizzleDb.transaction(async tx => {
      // Serializar retornos repetidos. No hay bloqueo de horario en este flujo.
      const p = await this.repo.bloquear(id,tx);
      if (!p) throw new NotFoundError('Pago no encontrado');
      if (['Aprobado','Rechazado','Anulado','Expirado'].includes(p.estado) || !p.token) return pagoPublico(p);
      try {
        let r = await this.webpay.consultar(p.token);
        let estado = interpretar(p,r);
        if (confirmar && estado === 'Pendiente') {
          r = await this.webpay.confirmar(p.token);
          estado = interpretar(p,r);
        }
        // Si una confirmación anterior es incierta, no liberar ni repetir por una mera consulta INITIALIZED.
        if (p.estado === 'EnRevision' && estado === 'Pendiente') estado = 'EnRevision';
        const codigo = typeof r.response_code === 'number' && Number.isInteger(r.response_code) && Math.abs(r.response_code) <= 2147483647 ? r.response_code : null;
        return pagoPublico(await this.repo.actualizar(id,estado,codigo,tx));
      } catch {
        return pagoPublico(await this.repo.actualizar(id,'EnRevision',null,tx));
      }
    },{isolationLevel:'read committed'});
  }
  async retorno(datos: Record<string,unknown>) {
    // El navegador no decide monto, estado ni aprobación. TBK_TOKEN implica aborto, no commit.
    const normal = datos.token_ws, abortado = datos.TBK_TOKEN;
    let p: Pago|undefined;
    if (normal !== undefined && abortado !== undefined) throw new ValidationError('Retorno ambiguo');
    if (normal !== undefined || abortado !== undefined) {
      const token = normal ?? abortado;
      if (!tokenValido(token)) throw new ValidationError('Token de pago inválido');
      p = await this.repo.buscarToken(token);
    } else if (typeof datos.TBK_ORDEN_COMPRA === 'string' && typeof datos.TBK_ID_SESION === 'string' && datos.TBK_ORDEN_COMPRA.length <= 26 && datos.TBK_ID_SESION.length <= 61) {
      p = await this.repo.buscarOrden(datos.TBK_ORDEN_COMPRA,datos.TBK_ID_SESION);
    } else throw new ValidationError('Retorno de pago inválido');
    if (!p) throw new NotFoundError('Pago no encontrado');
    const resultado = await this.resolver(p.id_pago,normal !== undefined);
    return {estado:resultado.estado};
  }
  async reconciliar(id: unknown,user:number) {
    const p = await this.repo.buscarPropio(idValido(id),user);
    if (!p) throw new NotFoundError('Pago no encontrado');
    return this.resolver(p.id_pago,false);
  }
}
