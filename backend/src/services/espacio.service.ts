
import EspacioRepository from "../repositories/espacio.repository";

import {
  ValidationError,
  NotFoundError,
} from "../errors";

class EspacioService {

  private readonly repository: EspacioRepository;

  constructor() {
    this.repository = new EspacioRepository();
  }

  // =====================================
  // VALIDAR IDENTIFICADOR
  // =====================================

  private validarIdEspacio(
    idEspacio: unknown
  ): number {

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
  // OBTENER ESPACIOS DEPORTIVOS
  // =====================================

  async getEspacios(
    rolUsuario: string
  ) {

    const esAdministrador =
      rolUsuario === "Administrador";

    return await this.repository.findAll(
      esAdministrador
    );
  }

  // =====================================
  // CONSULTAR ESPACIO POR ID
  // =====================================

  async getEspacio(
    idEspacio: unknown,
    rolUsuario: string
  ) {

    const id = this.validarIdEspacio(
      idEspacio
    );

    const esAdministrador =
      rolUsuario === "Administrador";

    const espacio =
      await this.repository.findById(
        id,
        esAdministrador
      );

    if (!espacio) {
      throw new NotFoundError(
        "Espacio deportivo no encontrado"
      );
    }

    return espacio;
  }
}

export default EspacioService;
