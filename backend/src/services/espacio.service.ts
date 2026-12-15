import EspacioRepository, { type CambiosEspacio } from "../repositories/espacio.repository";
import { drizzleDb } from "../database/db";
import { ValidationError, NotFoundError } from "../errors";

const CAMPOS = ["id_tipo", "nombre", "ubicacion", "descripcion", "precio", "estado"];

function objeto(body: unknown): Record<string, unknown> {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new ValidationError("El cuerpo debe ser un objeto JSON");
  }
  return body as Record<string, unknown>;
}

function camposPermitidos(body: Record<string, unknown>, permitidos: string[]) {
  if (Object.keys(body).some(k => !permitidos.includes(k))) {
    throw new ValidationError("El cuerpo contiene campos no permitidos");
  }
}

function texto(value: unknown, campo: string, max: number, nullable = false): string | null {
  if (nullable && value === null) return null;
  if (typeof value !== "string" || !value.trim() || value.includes("\0") || [...value.trim()].length > max) {
    throw new ValidationError(`El campo ${campo} debe contener entre 1 y ${max} caracteres${nullable ? " o ser null" : ""}`);
  }
  return value.trim();
}

function estado(value: unknown): "Habilitado" | "Deshabilitado" {
  if (value !== "Habilitado" && value !== "Deshabilitado") {
    throw new ValidationError("El estado debe ser Habilitado o Deshabilitado");
  }
  return value;
}

function tipo(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0 || value > 2147483647) {
    throw new ValidationError("El id del tipo de espacio no es válido");
  }
  return value;
}

function precio(value: unknown): number | null {
  if (value === null) return null;
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 99999999.99 || !/^\d+(\.\d{1,2})?$/.test(String(value))) {
    throw new ValidationError("El precio debe ser no negativo, con máximo dos decimales y dentro del rango permitido");
  }
  return value;
}

function validarCambios(body: unknown): CambiosEspacio {
  const datos = objeto(body);
  camposPermitidos(datos, CAMPOS);
  if (Object.keys(datos).length === 0) throw new ValidationError("Debe indicar al menos un campo");
  const cambios: CambiosEspacio = {};
  if ("id_tipo" in datos) cambios.id_tipo = tipo(datos.id_tipo);
  if ("nombre" in datos) cambios.nombre = texto(datos.nombre, "nombre", 150)!;
  if ("ubicacion" in datos) cambios.ubicacion = texto(datos.ubicacion, "ubicacion", 200, true);
  if ("descripcion" in datos) cambios.descripcion = texto(datos.descripcion, "descripcion", 5000, true);
  if ("precio" in datos) cambios.precio = precio(datos.precio);
  if ("estado" in datos) cambios.estado = estado(datos.estado);
  return cambios;
}

class EspacioService {
  private readonly repository = new EspacioRepository();

  private validarIdEspacio(idEspacio: unknown): number {
    if (typeof idEspacio !== "string" || !/^[1-9]\d*$/.test(idEspacio)) {
      throw new ValidationError("El id del espacio no es válido");
    }
    const id = Number(idEspacio);
    if (!Number.isSafeInteger(id) || id <= 0 || id > 2147483647) {
      throw new ValidationError("El id del espacio no es válido");
    }
    return id;
  }

  async getEspacios(rolUsuario: string) {
    return await this.repository.findAll(rolUsuario === "Administrador");
  }

  async getEspacio(idEspacio: unknown, rolUsuario: string) {
    const id = this.validarIdEspacio(idEspacio);
    const espacio = await this.repository.findById(id, rolUsuario === "Administrador");
    if (!espacio) throw new NotFoundError("Espacio deportivo no encontrado");
    return espacio;
  }

  async getTipos() {
    return await this.repository.findTipos();
  }

  async crearEspacio(body: unknown) {
    const cambios = validarCambios(body);
    const { id_tipo, nombre } = cambios;
    if (id_tipo === undefined || nombre === undefined) {
      throw new ValidationError("El nombre y el tipo de espacio son requeridos");
    }
    return await drizzleDb.transaction(async tx => {
      if (!(await this.repository.existeTipo(id_tipo, tx))) {
        throw new ValidationError("El tipo de espacio no existe");
      }
      const fila = await this.repository.create({
        id_tipo, nombre,
        ubicacion: cambios.ubicacion ?? null,
        descripcion: cambios.descripcion ?? null,
        precio: cambios.precio ?? null,
        estado: cambios.estado ?? "Habilitado",
      }, tx);
      return (await this.repository.findById(fila.id_espacio, true, tx))!;
    });
  }

  async editarEspacio(idEspacio: unknown, body: unknown) {
    const id = this.validarIdEspacio(idEspacio);
    const cambios = validarCambios(body);
    return await drizzleDb.transaction(async tx => {
      if (cambios.id_tipo !== undefined && !(await this.repository.existeTipo(cambios.id_tipo, tx))) {
        throw new ValidationError("El tipo de espacio no existe");
      }
      // UPDATE adquiere un bloqueo de fila incompatible con FOR SHARE de las reservas.
      const fila = await this.repository.update(id, cambios, tx);
      if (!fila) throw new NotFoundError("Espacio deportivo no encontrado");
      return (await this.repository.findById(id, true, tx))!;
    });
  }

  async cambiarEstado(idEspacio: unknown, body: unknown) {
    const datos = objeto(body);
    camposPermitidos(datos, ["estado"]);
    return await this.editarEspacio(idEspacio, { estado: estado(datos.estado) });
  }
}

export default EspacioService;
