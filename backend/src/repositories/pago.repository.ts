import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { drizzleDb, type DbTransaction } from '../database/db';
import { pago, reserva, horario, espacioDeportivo } from '../database/schema';
import { ConflictError } from '../errors';
export type Pago = typeof pago.$inferSelect;
export type EstadoPago = 'Iniciando' | 'Pendiente' | 'Aprobado' | 'Rechazado' | 'Anulado' | 'Expirado' | 'EnRevision';
const sinResolver = ['Iniciando', 'Pendiente', 'EnRevision'];
const vigentes = [...sinResolver, 'Aprobado'];
export function pagoPublico(p: Pago) {
  return { id_pago: p.id_pago, id_reserva: p.id_reserva, monto: p.monto, moneda: p.moneda, estado: p.estado, proveedor: p.proveedor, orden_compra: p.orden_compra, codigo_respuesta: p.codigo_respuesta, fecha_creacion: p.fecha_creacion, fecha_actualizacion: p.fecha_actualizacion, fecha_confirmacion: p.fecha_confirmacion };
}
// Se llama después de bloquear el horario, igual que al iniciar el pago.
export async function protegerReservaPagada(id: number, tx: DbTransaction, finalizando = false) {
  const rows = await tx.select({ id: pago.id_pago }).from(pago).where(and(eq(pago.id_reserva, id), inArray(pago.estado, finalizando ? sinResolver : vigentes))).limit(1);
  if (rows.length) throw new ConflictError('La reserva tiene un pago aprobado o sin resolver; requiere revisión administrativa');
}
export default class PagoRepository {
  async reservaPropia(id: number, user: number, tx: DbTransaction) {
    const [r] = await tx.select({ reserva, espacio: espacioDeportivo, horario }).from(reserva)
      .innerJoin(horario, eq(reserva.id_horario, horario.id_horario))
      .innerJoin(espacioDeportivo, eq(horario.id_espacio, espacioDeportivo.id_espacio))
      .where(and(eq(reserva.id_reserva, id), eq(reserva.id_usuario, user))).limit(1);
    return r;
  }
  async listar(id: number, user: number) {
    const rows = await drizzleDb.select({ pago }).from(pago).innerJoin(reserva, eq(pago.id_reserva, reserva.id_reserva))
      .where(and(eq(pago.id_reserva, id), eq(reserva.id_usuario, user))).orderBy(desc(pago.id_pago));
    return rows.map(r => pagoPublico(r.pago));
  }
  async crear(datos: Pick<Pago,'id_reserva'|'monto'|'orden_compra'|'session_id'>, tx: DbTransaction) {
    const [p] = await tx.insert(pago).values(datos).returning(); return p;
  }
  async guardarCreacion(id: number, token: string, url: string) {
    const [p] = await drizzleDb.update(pago).set({ estado: 'Pendiente', token, url_pago: url, fecha_actualizacion: sql`now()` })
      .where(and(eq(pago.id_pago, id), eq(pago.estado, 'Iniciando'))).returning();
    return p;
  }
  async marcarIncierto(id: number) {
    const [p] = await drizzleDb.update(pago).set({ estado: 'EnRevision', fecha_actualizacion: sql`now()` })
      .where(and(eq(pago.id_pago, id), eq(pago.estado, 'Iniciando'))).returning();
    return p;
  }
  async buscarToken(token: string) {
    const [p] = await drizzleDb.select().from(pago).where(eq(pago.token, token)).limit(1); return p;
  }
  async buscarOrden(orden: string, sesion: string) {
    const [p] = await drizzleDb.select().from(pago).where(and(eq(pago.orden_compra, orden), eq(pago.session_id, sesion))).limit(1); return p;
  }
  async buscarPropio(id: number, user: number) {
    const [r] = await drizzleDb.select({ pago }).from(pago).innerJoin(reserva, eq(pago.id_reserva,reserva.id_reserva))
      .where(and(eq(pago.id_pago,id),eq(reserva.id_usuario,user))).limit(1); return r?.pago;
  }
  async bloquear(id: number, tx: DbTransaction) {
    const [p] = await tx.select().from(pago).where(eq(pago.id_pago,id)).for('update'); return p;
  }
  async actualizar(id: number, estado: EstadoPago, codigo: number|null, tx: DbTransaction) {
    const [p] = await tx.update(pago).set({ estado, codigo_respuesta: codigo, fecha_actualizacion: sql`now()`, ...(estado === 'Aprobado' ? {fecha_confirmacion: sql`now()`}: {}) }).where(eq(pago.id_pago,id)).returning(); return p;
  }
}
