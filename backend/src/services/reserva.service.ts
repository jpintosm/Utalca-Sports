
import ReservaRepository from "../repositories/reserva.repository";
import { protegerReservaPagada } from "../repositories/pago.repository";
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
  // VALIDAR IDENTIFICADOR DEL USUARIO
  // =====================================

  private validarIdUsuario(idUsuario: number): void {

    if (
      !Number.isSafeInteger(idUsuario) ||
      idUsuario <= 0 ||
      idUsuario > 2147483647
    ) {
      throw new ValidationError(
        "El usuario no es válido"
      );
    }
  }

  // =====================================
  // VALIDAR IDENTIFICADOR DE RESERVA
  // =====================================

  private validarIdReserva(
    idReserva: unknown
  ): number {

    if (
      typeof idReserva !== "string" ||
      !/^[1-9]\d*$/.test(idReserva)
    ) {
      throw new ValidationError(
        "El id de la reserva no es válido"
      );
    }

    const id = Number(idReserva);

    if (
      !Number.isSafeInteger(id) ||
      id <= 0 ||
      id > 2147483647
    ) {
      throw new ValidationError(
        "El id de la reserva no es válido"
      );
    }

    return id;
  }

  // =====================================
  // OBTENER RESERVAS ACTIVAS DEL USUARIO
  // =====================================

  async getReservasByUsuario(
    idUsuario: number
  ) {

    this.validarIdUsuario(idUsuario);

    return await this.reservaRepository
      .findByUsuario(idUsuario);
  }

  // =====================================
  // OBTENER RESERVA PROPIA POR ID
  // =====================================

  async getReserva(
    idReserva: unknown,
    idUsuario: number
  ) {

    this.validarIdUsuario(idUsuario);

    const id = this.validarIdReserva(
      idReserva
    );

    const reserva =
      await this.reservaRepository
        .findByIdForUsuario(
          id,
          idUsuario
        );

    if (!reserva) {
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

    this.validarIdUsuario(idUsuario);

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

        // Bloquear la fila del horario.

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

        // Verificar estado del horario.

        if (horario.estado !== "Habilitado") {
          throw new ConflictError(
            "El horario no está habilitado"
          );
        }

        // Verificar estado del espacio.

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

        // Verificar fecha y hora.

        const horarioFuturo =
          await this.horarioRepository
            .isFuture(
              idHorario,
              tx
            );

        if (!horarioFuturo) {
          throw new ConflictError(
            "No se puede reservar un horario pasado o iniciado"
          );
        }

        // Verificar bloqueos.

        const bloqueo =
          await this.bloqueoRepository
            .findByHorario(
              idHorario,
              tx
            );

        if (bloqueo) {
          throw new ConflictError(
            "El horario se encuentra bloqueado"
          );
        }

        // Verificar reservas activas.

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

        // Crear la reserva.

        return await this.reservaRepository
          .create(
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
  // CANCELAR RESERVA PROPIA
  // =====================================

  async cancelReserva(
    idReserva: unknown,
    idUsuario: number
  ) {

    this.validarIdUsuario(idUsuario);

    const id = this.validarIdReserva(
      idReserva
    );

    return await drizzleDb.transaction(
      async (tx) => {

        // 1. Verificar existencia y propiedad.

        const reservaInicial =
          await this.reservaRepository
            .findByIdForUsuario(
              id,
              idUsuario,
              tx
            );

        if (!reservaInicial) {
          throw new NotFoundError(
            "Reserva no encontrada"
          );
        }

        // 2. Bloquear la fila del horario.

        const horario =
          await this.horarioRepository
            .findByIdForUpdate(
              reservaInicial.id_horario,
              tx
            );

        if (!horario) {
          throw new ConflictError(
            "No fue posible consultar el horario de la reserva"
          );
        }

        // 3. Consultar nuevamente la reserva.
        // Evita trabajar con un estado desactualizado.

        const reservaActual =
          await this.reservaRepository
            .findByIdForUsuario(
              id,
              idUsuario,
              tx
            );

        if (!reservaActual) {
          throw new NotFoundError(
            "Reserva no encontrada"
          );
        }

        if (
          reservaActual.id_horario !==
          reservaInicial.id_horario
        ) {
          throw new ConflictError(
            "La reserva fue modificada durante la operación"
          );
        }

        // 4. Verificar que siga activa.

        if (reservaActual.estado !== "Activa") {
          throw new ConflictError(
            "La reserva no se encuentra activa"
          );
        }

        await protegerReservaPagada(id, tx);

        // 5. Verificar que el horario no haya comenzado.

        const horarioFuturo =
          await this.horarioRepository
            .isFuture(
              reservaActual.id_horario,
              tx
            );

        if (!horarioFuturo) {
          throw new ConflictError(
            "No se puede cancelar una reserva cuyo horario ya comenzó"
          );
        }

        // 6. Cancelar de manera condicional.

        const reservaCancelada =
          await this.reservaRepository
            .cancel(
              id,
              idUsuario,
              reservaActual.id_horario,
              tx
            );

        if (!reservaCancelada) {
          throw new ConflictError(
            "No fue posible cancelar la reserva porque su estado u horario cambió"
          );
        }

        return reservaCancelada;
      },
      {
        isolationLevel: "read committed",
      }
    );
  }
}

export default ReservaService;
