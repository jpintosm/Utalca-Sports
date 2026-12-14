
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

  private validarIdEspacio(idEspacio: unknown): number {
    if (
      typeof idEspacio !== "string" ||
      !/^[1-9]\d*$/.test(idEspacio)
    ) {
      throw new ValidationError(
        "El id del espacio no es válido"
      );
    }

    const id = Number(idEspacio);

    if (
      !Number.isSafeInteger(id) ||
      id <= 0 ||
      id > 2147483647
    ) {
      throw new ValidationError(
        "El id del espacio no es válido"
      );
    }

    return id;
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
  // VERIFICAR VISIBILIDAD DEL ESPACIO
  // =====================================

  private async verificarEspacioVisible(
    idEspacio: number,
    rolUsuario: string
  ): Promise<void> {
    const esAdministrador =
      rolUsuario === "Administrador";

    const espacio =
      await this.espacioRepository.findById(
        idEspacio,
        esAdministrador
      );

    if (!espacio) {
      throw new NotFoundError(
        "Espacio deportivo no encontrado"
      );
    }
  }

  // =====================================
  // OBTENER HORARIOS
  // =====================================

  async getHorariosByEspacio(
    idEspacio: unknown,
    rolUsuario: string
  ) {
    const id = this.validarIdEspacio(idEspacio);

    await this.verificarEspacioVisible(
      id,
      rolUsuario
    );

    return await this.horarioRepository
      .findByEspacio(id);
  }

  // =====================================
  // CONSULTAR DISPONIBILIDAD
  // =====================================

  async getHorariosByEspacioAndFecha(
    idEspacio: unknown,
    fecha: unknown,
    rolUsuario: string
  ) {
    const id = this.validarIdEspacio(idEspacio);

    this.validarFecha(fecha);

    await this.verificarEspacioVisible(
      id,
      rolUsuario
    );

    return await this.horarioRepository
      .findByEspacioAndFecha(id, fecha);
  }
}

export default HorarioService;
