import { and, desc, eq, exists, inArray, sql } from "drizzle-orm";
import { drizzleDb, type DbTransaction } from "../database/db";
import { reserva, horario, espacioDeportivo, usuario } from "../database/schema";
import type { ReservaDetalle } from "../models/reserva";

export type EstadoReserva = "Activa" | "Cancelada" | "Finalizada";
const detalle = {
  id_reserva: reserva.id_reserva, id_usuario: reserva.id_usuario,
  id_horario: reserva.id_horario, estado: reserva.estado,
  fecha_creacion: reserva.fecha_creacion, nombre_espacio: espacioDeportivo.nombre,
  ubicacion: espacioDeportivo.ubicacion, fecha: horario.fecha,
  hora_inicio: horario.hora_inicio, hora_fin: horario.hora_fin,
};

export default class GestionReservasRepository {
  async listar(estado?: EstadoReserva) {
    return await drizzleDb.select({ ...detalle, id_espacio: espacioDeportivo.id_espacio,
      nombre_usuario: usuario.nombre, apellido_usuario: usuario.apellido })
      .from(reserva).innerJoin(horario, eq(reserva.id_horario, horario.id_horario))
      .innerJoin(espacioDeportivo, eq(horario.id_espacio, espacioDeportivo.id_espacio))
      .innerJoin(usuario, eq(reserva.id_usuario, usuario.id_usuario))
      .where(estado === undefined ? undefined : eq(reserva.estado, estado))
      .orderBy(desc(horario.fecha), desc(horario.hora_inicio), desc(reserva.id_reserva));
  }

  async historial(idUsuario: number): Promise<ReservaDetalle[]> {
    return await drizzleDb.select(detalle).from(reserva)
      .innerJoin(horario, eq(reserva.id_horario, horario.id_horario))
      .innerJoin(espacioDeportivo, eq(horario.id_espacio, espacioDeportivo.id_espacio))
      .where(and(eq(reserva.id_usuario, idUsuario), inArray(reserva.estado, ["Cancelada", "Finalizada"])))
      .orderBy(desc(horario.fecha), desc(horario.hora_inicio), desc(reserva.id_reserva));
  }

  async buscar(id: number, tx: DbTransaction) {
    const [fila] = await tx.select().from(reserva).where(eq(reserva.id_reserva, id)).limit(1);
    return fila;
  }

  private futuro(id: number, tx: DbTransaction) {
    return tx.select({ id: horario.id_horario }).from(horario).where(and(
      eq(horario.id_horario, id),
      sql`(${horario.fecha} + ${horario.hora_inicio}) > (clock_timestamp() AT TIME ZONE 'America/Santiago')`));
  }

  async mover(id: number, anterior: number, nuevo: number, tx: DbTransaction) {
    const [fila] = await tx.update(reserva).set({ id_horario: nuevo })
      .where(and(eq(reserva.id_reserva, id), eq(reserva.id_horario, anterior), eq(reserva.estado, "Activa"),
        exists(this.futuro(anterior, tx)), exists(this.futuro(nuevo, tx))))
      .returning();
    return fila;
  }

  async cambiarEstado(id: number, idHorario: number, estado: "Cancelada" | "Finalizada", tx: DbTransaction) {
    const terminado = tx.select({ id: horario.id_horario }).from(horario).where(and(
      eq(horario.id_horario, idHorario),
      sql`(${horario.fecha} + ${horario.hora_fin}) <= (clock_timestamp() AT TIME ZONE 'America/Santiago')`));
    const [fila] = await tx.update(reserva).set({ estado }).where(and(
      eq(reserva.id_reserva, id), eq(reserva.id_horario, idHorario), eq(reserva.estado, "Activa"),
      estado === "Finalizada" ? exists(terminado) : undefined)).returning();
    return fila;
  }
}
