
import {
  and,
  eq,
  sql,
} from "drizzle-orm";

import {
  drizzleDb,
  type DbTransaction,
} from "../database/db";

import {
  horario,
  reserva,
  bloqueo,
  espacioDeportivo,
} from "../database/schema";

import {
  Horario,
  DisponibilidadHorario,
} from "../models/horario";

class HorarioRepository {

  // =====================================
  // BUSCAR HORARIO POR ID
  // =====================================

  async findById(
    idHorario: string | number
  ): Promise<Horario | undefined> {

    const result = await drizzleDb
      .select()
      .from(horario)
      .where(
        eq(horario.id_horario, Number(idHorario))
      )
      .limit(1);

    return result[0];
  }

  // =====================================
  // BLOQUEAR HORARIO DURANTE TRANSACCIÓN
  // =====================================

  async findByIdForUpdate(
    idHorario: number,
    tx: DbTransaction
  ): Promise<Horario | undefined> {

    const result = await tx
      .select()
      .from(horario)
      .where(
        eq(horario.id_horario, idHorario)
      )
      .for("update");

    return result[0];
  }

  // =====================================
  // VERIFICAR SI EL HORARIO ES FUTURO
  // =====================================

  async isFuture(
    idHorario: number,
    tx: DbTransaction
  ): Promise<boolean> {

    const result = await tx
      .select({
        futuro: sql<boolean>`
          (${horario.fecha} + ${horario.hora_inicio})
          >
          (clock_timestamp() AT TIME ZONE 'America/Santiago')
        `,
      })
      .from(horario)
      .where(
        eq(horario.id_horario, idHorario)
      )
      .limit(1);

    return result[0]?.futuro === true;
  }

  // =====================================
  // OBTENER HORARIOS DE UN ESPACIO
  // =====================================

  async findByEspacio(
    idEspacio: string | number
  ): Promise<Horario[]> {

    const result = await drizzleDb
      .select()
      .from(horario)
      .where(
        eq(horario.id_espacio, Number(idEspacio))
      )
      .orderBy(
        horario.fecha,
        horario.hora_inicio
      );

    return result;
  }

  // =====================================
  // DISPONIBILIDAD POR ESPACIO Y FECHA
  // =====================================

  async findByEspacioAndFecha(
    idEspacio: string | number,
    fecha: string
  ): Promise<DisponibilidadHorario[]> {

    // Reservas activas por horario.

    const reservasActivas = drizzleDb
      .select({
        id_horario: reserva.id_horario,
      })
      .from(reserva)
      .where(
        eq(reserva.estado, "Activa")
      )
      .groupBy(reserva.id_horario)
      .as("reservas_activas");

    // Bloqueos existentes por horario.

    const bloqueosExistentes = drizzleDb
      .select({
        id_horario: bloqueo.id_horario,
      })
      .from(bloqueo)
      .groupBy(bloqueo.id_horario)
      .as("bloqueos_existentes");

    // Consultar horarios y sus condiciones.

    const result = await drizzleDb
      .select({
        id_horario: horario.id_horario,
        id_espacio: horario.id_espacio,
        fecha: horario.fecha,
        hora_inicio: horario.hora_inicio,
        hora_fin: horario.hora_fin,
        estado: horario.estado,

        estado_espacio: espacioDeportivo.estado,

        id_reserva_activa:
          reservasActivas.id_horario,

        id_bloqueo:
          bloqueosExistentes.id_horario,

        futuro: sql<boolean>`
          (${horario.fecha} + ${horario.hora_inicio})
          >
          (clock_timestamp() AT TIME ZONE 'America/Santiago')
        `,
      })
      .from(horario)

      .innerJoin(
        espacioDeportivo,
        eq(
          horario.id_espacio,
          espacioDeportivo.id_espacio
        )
      )

      .leftJoin(
        reservasActivas,
        eq(
          horario.id_horario,
          reservasActivas.id_horario
        )
      )

      .leftJoin(
        bloqueosExistentes,
        eq(
          horario.id_horario,
          bloqueosExistentes.id_horario
        )
      )

      .where(
        and(
          eq(
            horario.id_espacio,
            Number(idEspacio)
          ),
          eq(horario.fecha, fecha)
        )
      )

      .orderBy(horario.hora_inicio);

    // Determinar disponibilidad.

    return result.map((item) => {

      let disponibilidad = "Disponible";

      if (
        item.estado !== "Habilitado" ||
        item.estado_espacio !== "Habilitado"
      ) {
        disponibilidad = "Deshabilitado";
      }

      else if (
        item.id_reserva_activa !== null
      ) {
        disponibilidad = "Reservado";
      }

      else if (
        item.id_bloqueo !== null
      ) {
        disponibilidad = "Bloqueado";
      }

      else if (!item.futuro) {
        disponibilidad = "Pasado";
      }

      return {
        id_horario: item.id_horario,
        id_espacio: item.id_espacio,
        fecha: item.fecha,
        hora_inicio: item.hora_inicio,
        hora_fin: item.hora_fin,
        estado: item.estado,

        disponible:
          disponibilidad === "Disponible",

        disponibilidad,
      };
    });
  }

  // =====================================
  // ALIAS PARA COMPATIBILIDAD
  // =====================================

  async findDisponibilidad(
    idEspacio: string | number,
    fecha: string
  ): Promise<DisponibilidadHorario[]> {

    return await this.findByEspacioAndFecha(
      idEspacio,
      fecha
    );
  }
}

export default HorarioRepository;
