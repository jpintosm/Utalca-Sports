
import {
  and,
  eq,
  exists,
  sql,
} from "drizzle-orm";

import {
  drizzleDb,
  type DbExecutor,
  type DbTransaction,
} from "../database/db";

import {
  reserva,
  horario,
  espacioDeportivo,
} from "../database/schema";

import {
  Reserva,
  ReservaDetalle,
} from "../models/reserva";

class ReservaRepository {

  // =====================================
  // BUSCAR RESERVA POR ID
  // =====================================

  async findById(
    idReserva: string | number
  ): Promise<Reserva | undefined> {

    const result = await drizzleDb
      .select()
      .from(reserva)
      .where(
        eq(reserva.id_reserva, Number(idReserva))
      )
      .limit(1);

    return result[0];
  }

  // =====================================
  // BUSCAR RESERVA PROPIA
  // =====================================

  async findByIdForUsuario(
    idReserva: number,
    idUsuario: number,
    db: DbExecutor = drizzleDb
  ): Promise<Reserva | undefined> {

    const result = await db
      .select()
      .from(reserva)
      .where(
        and(
          eq(reserva.id_reserva, idReserva),
          eq(reserva.id_usuario, idUsuario)
        )
      )
      .limit(1);

    return result[0];
  }

  // =====================================
  // BUSCAR RESERVA ACTIVA POR HORARIO
  // =====================================

  async findActivaByHorario(
    idHorario: string | number,
    db: DbExecutor = drizzleDb
  ): Promise<Reserva | undefined> {

    const result = await db
      .select()
      .from(reserva)
      .where(
        and(
          eq(reserva.id_horario, Number(idHorario)),
          eq(reserva.estado, "Activa")
        )
      )
      .limit(1);

    return result[0];
  }

  // =====================================
  // OBTENER RESERVAS ACTIVAS DEL USUARIO
  // =====================================

  async findByUsuario(
    idUsuario: string | number
  ): Promise<ReservaDetalle[]> {

    const result = await drizzleDb
      .select({
        id_reserva: reserva.id_reserva,
        id_usuario: reserva.id_usuario,
        id_horario: reserva.id_horario,
        estado: reserva.estado,
        fecha_creacion: reserva.fecha_creacion,
        nombre_espacio: espacioDeportivo.nombre,
        ubicacion: espacioDeportivo.ubicacion,
        fecha: horario.fecha,
        hora_inicio: horario.hora_inicio,
        hora_fin: horario.hora_fin,
      })

      .from(reserva)

      .innerJoin(
        horario,
        eq(reserva.id_horario, horario.id_horario)
      )

      .innerJoin(
        espacioDeportivo,
        eq(horario.id_espacio, espacioDeportivo.id_espacio)
      )

      .where(
        and(
          eq(reserva.id_usuario, Number(idUsuario)),
          eq(reserva.estado, "Activa")
        )
      )

      .orderBy(
        horario.fecha,
        horario.hora_inicio,
        reserva.id_reserva
      );

    return result;
  }

  // =====================================
  // CREAR RESERVA
  // =====================================

  async create(
    idUsuario: number,
    idHorario: number,
    db: DbExecutor = drizzleDb
  ): Promise<Reserva> {

    const result = await db
      .insert(reserva)
      .values({
        id_usuario: idUsuario,
        id_horario: idHorario,
        estado: "Activa",
        fecha_creacion: sql`CURRENT_TIMESTAMP`,
      })
      .returning();

    return result[0];
  }

  // =====================================
  // CANCELAR RESERVA PROPIA
  // =====================================

  async cancel(
    idReserva: number,
    idUsuario: number,
    idHorario: number,
    tx: DbTransaction
  ): Promise<Reserva | undefined> {

    const horarioFuturo = tx
      .select({
        id_horario: horario.id_horario,
      })
      .from(horario)
      .where(
        and(
          eq(horario.id_horario, idHorario),
          sql`
            (${horario.fecha} + ${horario.hora_inicio})
            >
            (clock_timestamp() AT TIME ZONE 'America/Santiago')
          `
        )
      );

    const result = await tx
      .update(reserva)
      .set({
        estado: "Cancelada",
      })
      .where(
        and(
          eq(reserva.id_reserva, idReserva),
          eq(reserva.id_usuario, idUsuario),
          eq(reserva.id_horario, idHorario),
          eq(reserva.estado, "Activa"),
          exists(horarioFuturo)
        )
      )
      .returning();

    return result[0];
  }
}

export default ReservaRepository;
