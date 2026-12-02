
import HorarioRepository from "../repositories/horario.repository";
import EspacioRepository from "../repositories/espacio.repository";

import {
  ValidationError,
  NotFoundError,
} from "../errors";

class HorarioService {

  private readonly horarioRepository: HorarioRepository;
  private readonly espacioRepository: EspacioRepository;

  constructor() {
    this.horarioRepository = new HorarioRepository();
    this.espacioRepository = new EspacioRepository();
  }

  // =====================================
  // VALIDAR IDENTIFICADOR
  // =====================================

  private validarIdEspacio(
    idEspacio: string
  ): void {

    if (
      typeof idEspacio !== "string" ||
      !/^[1-9]\d*$/.test(idEspacio) ||
      !Number.isSafeInteger(Number(idEspacio)) ||
      Number(idEspacio) > 2147483647
    ) {
      throw new ValidationError(
        "El id del espacio no es válido"
      );
    }
  }

  // =====================================
  // VALIDAR FECHA
  // =====================================

  private validarFecha(
    fecha: unknown
  ): asserts fecha is string {

    if (
      typeof fecha !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(fecha) ||
      fecha.startsWith("0000")
    ) {
      throw new ValidationError(
        "La fecha debe tener formato YYYY-MM-DD"
      );
    }

    const fechaParseada = new Date(
      `${fecha}T00:00:00.000Z`
    );

    if (
      Number.isNaN(fechaParseada.getTime()) ||
      fechaParseada.toISOString().slice(0, 10) !== fecha
    ) {
      throw new ValidationError(
        "La fecha ingresada no es válida"
      );
    }
  }

  // =====================================
  // OBTENER HORARIOS DE UN ESPACIO
  // =====================================

  async getHorariosByEspacio(
    idEspacio: string
  ) {

    this.validarIdEspacio(idEspacio);

    const espacio =
      await this.espacioRepository.findById(
        idEspacio
      );

    if (!espacio) {
      throw new NotFoundError(
        "Espacio deportivo no encontrado"
      );
    }

    return await this.horarioRepository
      .findByEspacio(idEspacio);
  }

  // =====================================
  // CONSULTAR DISPONIBILIDAD POR FECHA
  // =====================================

  async getHorariosByEspacioAndFecha(
    idEspacio: string,
    fecha: unknown
  ) {

    this.validarIdEspacio(idEspacio);
    this.validarFecha(fecha);

    const espacio =
      await this.espacioRepository.findById(
        idEspacio
      );

    if (!espacio) {
      throw new NotFoundError(
        "Espacio deportivo no encontrado"
      );
    }

    return await this.horarioRepository
      .findByEspacioAndFecha(
        idEspacio,
        fecha
      );
  }
}

export default HorarioService;
