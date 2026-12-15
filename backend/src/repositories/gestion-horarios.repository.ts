import { and, eq, sql } from "drizzle-orm";
import { type DbTransaction } from "../database/db";
import { horario, reserva, bloqueo } from "../database/schema";

export type DatosHorario = Pick<typeof horario.$inferInsert, "fecha" | "hora_inicio" | "hora_fin" | "estado">;

export default class GestionHorariosRepository {
  async esFuturo(datos: DatosHorario, tx: DbTransaction): Promise<boolean> {
    const result = await tx.execute(sql`SELECT
      (${datos.fecha}::date + ${datos.hora_inicio}::time) >
      (clock_timestamp() AT TIME ZONE 'America/Santiago') AS futuro`);
    return result.rows[0]?.futuro === true;
  }

  async crear(idEspacio: number, datos: DatosHorario, tx: DbTransaction) {
    const [nuevo] = await tx.insert(horario)
      .values({ id_espacio: idEspacio, ...datos }).returning();
    return nuevo;
  }

  async actualizar(idHorario: number, datos: DatosHorario, tx: DbTransaction) {
    const [actualizado] = await tx.update(horario).set(datos)
      .where(eq(horario.id_horario, idHorario)).returning();
    return actualizado;
  }

  async tieneReservas(idHorario: number, soloActivas: boolean, tx: DbTransaction): Promise<boolean> {
    const rows = await tx.select({ id: reserva.id_reserva }).from(reserva)
      .where(and(eq(reserva.id_horario, idHorario), soloActivas ? eq(reserva.estado, "Activa") : undefined)).limit(1);
    return rows.length > 0;
  }

  async tieneBloqueos(idHorario: number, tx: DbTransaction): Promise<boolean> {
    const rows = await tx.select({ id: bloqueo.id_bloqueo }).from(bloqueo)
      .where(eq(bloqueo.id_horario, idHorario)).limit(1);
    return rows.length > 0;
  }
}
