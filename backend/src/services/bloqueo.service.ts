import BloqueoRepository from "../repositories/bloqueo.repository";
import HorarioRepository from "../repositories/horario.repository";
import ReservaRepository from "../repositories/reserva.repository";
import { drizzleDb } from "../database/db";

import {
  ValidationError,
  NotFoundError,
  ConflictError,
} from "../errors";

class BloqueoService {
  private readonly bloqueoRepository: BloqueoRepository;
  private readonly horarioRepository: HorarioRepository;
  private readonly reservaRepository: ReservaRepository;

  constructor() {
    this.bloqueoRepository = new BloqueoRepository();
    this.horarioRepository = new HorarioRepository();
    this.reservaRepository = new ReservaRepository();
  }

  async getBloqueo(idBloqueo: string) {
    if (!idBloqueo) {
      throw new ValidationError(
        "El id del bloqueo es requerido"
      );
    }

    const bloqueo =
      await this.bloqueoRepository.findById(
        idBloqueo
      );

    if (!bloqueo) {
      throw new NotFoundError(
        "Bloqueo no encontrado"
      );
    }

    return bloqueo;
  }

async createBloqueo(
  idHorario: unknown,
  motivo: string,
  descripcion: string | null
) {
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

  if (
    typeof motivo !== "string" ||
    !motivo.trim() ||
    motivo.trim().length > 100
  ) {
    throw new ValidationError(
      "El motivo no es válido"
    );
  }

  if (
    descripcion !== null &&
    typeof descripcion !== "string"
  ) {
    throw new ValidationError(
      "La descripción no es válida"
    );
  }

  return await drizzleDb.transaction(async (tx) => {

    // 1. Bloquear la fila del horario.
    const horario =
      await this.horarioRepository.findByIdForUpdate(
        idHorario,
        tx
      );

    if (!horario) {
      throw new NotFoundError(
        "Horario no encontrado"
      );
    }

    // 2. Verificar bloqueos existentes.
    const bloqueoExistente =
      await this.bloqueoRepository.findByHorario(
        idHorario,
        tx
      );

    if (bloqueoExistente) {
      throw new ConflictError(
        "El horario ya se encuentra bloqueado"
      );
    }

    // 3. Verificar reservas activas.
    const reservaActiva =
      await this.reservaRepository.findActivaByHorario(
        idHorario,
        tx
      );

    if (reservaActiva) {
      throw new ConflictError(
        "No se puede bloquear un horario con una reserva activa"
      );
    }

    // 4. Crear el bloqueo.
    return await this.bloqueoRepository.create(
      idHorario,
      motivo.trim(),
      descripcion?.trim() || null,
      tx
    );

  }, {
    isolationLevel: "read committed",
  });
}

  async removeBloqueo(idBloqueo: string) {
    if (!idBloqueo) {
      throw new ValidationError(
        "El id del bloqueo es requerido"
      );
    }

    const bloqueo =
      await this.bloqueoRepository.findById(
        idBloqueo
      );

    if (!bloqueo) {
      throw new NotFoundError(
        "Bloqueo no encontrado"
      );
    }

    return await this.bloqueoRepository.remove(
      idBloqueo
    );
  }
}

export default BloqueoService;