
import ReservaRepository from "../repositories/reserva.repository";
import HorarioRepository from "../repositories/horario.repository";
import BloqueoRepository from "../repositories/bloqueo.repository";
import EspacioRepository from "../repositories/espacio.repository";

import { drizzleDb } from "../database/db";

import {
  ValidationError,
  NotFoundError,
  ConflictError,
} from "../errors";

class ReservaService {

  private readonly reservaRepository: ReservaRepository;
  private readonly horarioRepository: HorarioRepository;
  private readonly bloqueoRepository: BloqueoRepository;
  private readonly espacioRepository: EspacioRepository;

  constructor() {
    this.reservaRepository = new ReservaRepository();
    this.horarioRepository = new HorarioRepository();
    this.bloqueoRepository = new BloqueoRepository();
    this.espacioRepository = new EspacioRepository();
  }

  // =====================================
  // OBTENER RESERVAS DEL USUARIO
  // =====================================

  async getReservasByUsuario(idUsuario: number) {

    if (!idUsuario) {
      throw new ValidationError(
        "El usuario es requerido"
      );
    }

    return await this.reservaRepository
      .findByUsuario(idUsuario);
  }

  // =====================================
  // OBTENER RESERVA POR ID
  // =====================================

  async getReserva(
    idReserva: string,
    idUsuario: number
  ) {

    if (!idReserva) {
      throw new ValidationError(
        "El id de la reserva es requerido"
      );
    }

    const reserva =
      await this.reservaRepository.findById(
        idReserva
      );

    if (!reserva) {
      throw new NotFoundError(
        "Reserva no encontrada"
      );
    }

    if (reserva.id_usuario !== idUsuario) {
      throw new NotFoundError(
        "Reserva no encontrada"
      );
    }

    return reserva;
  }

  // =====================================
  // CREAR RESERVA
  // =====================================

  async createReserva(
    idUsuario: number,
    idHorario: unknown
  ) {

    // 1. Validar identificadores.

    if (
      !Number.isSafeInteger(idUsuario) ||
      idUsuario <= 0 ||
      idUsuario > 2147483647
    ) {
      throw new ValidationError(
        "El usuario no es válido"
      );
    }

    if (
      typeof idHorario !== "number" ||
      !Number.isSafeInteger(idHorario) ||
      idHorario <= 0 ||
      idHorario > 2147483647
    ) {
      throw new ValidationError(
        "El horario no es válido"
      );
    }

    return await drizzleDb.transaction(
      async (tx) => {

        // 2. Bloquear la fila del horario.

        const horario =
          await this.horarioRepository
            .findByIdForUpdate(
              idHorario,
              tx
            );

        if (!horario) {
          throw new NotFoundError(
            "Horario no encontrado"
          );
        }

        // 3. Verificar estado del horario.

        if (horario.estado !== "Habilitado") {
          throw new ConflictError(
            "El horario no está habilitado"
          );
        }

        // 4. Verificar estado del espacio deportivo.

        const estadoEspacio =
          await this.espacioRepository
            .findEstadoForShare(
              horario.id_espacio,
              tx
            );

        if (estadoEspacio !== "Habilitado") {
          throw new ConflictError(
            "El espacio deportivo no está habilitado"
          );
        }

        // 5. Verificar fecha y hora.

        const horarioFuturo =
          await this.horarioRepository.isFuture(
            idHorario,
            tx
          );

        if (!horarioFuturo) {
          throw new ConflictError(
            "No se puede reservar un horario pasado o iniciado"
          );
        }

        // 6. Verificar bloqueos existentes.

        const bloqueo =
          await this.bloqueoRepository.findByHorario(
            idHorario,
            tx
          );

        if (bloqueo) {
          throw new ConflictError(
            "El horario se encuentra bloqueado"
          );
        }

        // 7. Verificar reservas activas.

        const reservaActiva =
          await this.reservaRepository
            .findActivaByHorario(
              idHorario,
              tx
            );

        if (reservaActiva) {
          throw new ConflictError(
            "El horario ya se encuentra reservado"
          );
        }

        // 8. Crear la reserva.

        return await this.reservaRepository.create(
          idUsuario,
          idHorario,
          tx
        );

      },
      {
        isolationLevel: "read committed",
      }
    );
  }

  // =====================================
  // CANCELAR RESERVA
  // =====================================

  async cancelReserva(
    idReserva: string,
    idUsuario: number
  ) {

    if (!idReserva) {
      throw new ValidationError(
        "El id de la reserva es requerido"
      );
    }

    const reserva =
      await this.reservaRepository.findById(
        idReserva
      );

    if (!reserva) {
      throw new NotFoundError(
        "Reserva no encontrada"
      );
    }

    if (reserva.id_usuario !== idUsuario) {
      throw new ValidationError(
        "No puede cancelar una reserva de otro usuario"
      );
    }

    if (reserva.estado !== "Activa") {
      throw new ValidationError(
        "La reserva no se encuentra activa"
      );
    }

    const reservaCancelada =
      await this.reservaRepository.cancel(
        idReserva,
        idUsuario
      );

    if (!reservaCancelada) {
      throw new ValidationError(
        "No fue posible cancelar la reserva"
      );
    }

    return reservaCancelada;
  }
}

export default ReservaService;
