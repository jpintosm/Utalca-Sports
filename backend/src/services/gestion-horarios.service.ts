import { drizzleDb } from "../database/db";
import EspacioRepository from "../repositories/espacio.repository";
import HorarioRepository from "../repositories/horario.repository";
import GestionHorariosRepository, { type DatosHorario } from "../repositories/gestion-horarios.repository";
import { ValidationError, NotFoundError, ConflictError } from "../errors";

function idValido(value: unknown, nombre: string): number {
  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value)) throw new ValidationError(`El id del ${nombre} no es válido`);
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id > 2147483647) throw new ValidationError(`El id del ${nombre} no es válido`);
  return id;
}

function fechaValida(value: unknown): string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) {
    throw new ValidationError("La fecha debe tener formato YYYY-MM-DD");
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new ValidationError("La fecha ingresada no es válida");
  }
  return value;
}

function horaValida(value: unknown, campo: string): string {
  if (typeof value !== "string" || !/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(value)) {
    throw new ValidationError(`${campo} debe tener formato HH:mm o HH:mm:ss`);
  }
  return value.length === 5 ? `${value}:00` : value;
}

function estadoValido(value: unknown): string {
  if (value !== "Habilitado" && value !== "Deshabilitado") throw new ValidationError("El estado debe ser Habilitado o Deshabilitado");
  return value;
}

function cambiosValidos(body: unknown): Partial<DatosHorario> {
  if (typeof body !== "object" || body === null || Array.isArray(body)) throw new ValidationError("El cuerpo debe ser un objeto JSON");
  const datos = body as Record<string, unknown>;
  const keys = Object.keys(datos);
  if (!keys.length || keys.some(k => !["fecha", "hora_inicio", "hora_fin", "estado"].includes(k))) throw new ValidationError("Debe indicar campos válidos del horario");
  const cambios: Partial<DatosHorario> = {};
  if ("fecha" in datos) cambios.fecha = fechaValida(datos.fecha);
  if ("hora_inicio" in datos) cambios.hora_inicio = horaValida(datos.hora_inicio, "hora_inicio");
  if ("hora_fin" in datos) cambios.hora_fin = horaValida(datos.hora_fin, "hora_fin");
  if ("estado" in datos) cambios.estado = estadoValido(datos.estado);
  return cambios;
}

function validarIntervalo(datos: DatosHorario) {
  if (datos.hora_inicio >= datos.hora_fin) throw new ValidationError("La hora de inicio debe ser anterior a la hora de término");
}

export default class GestionHorariosService {
  private readonly repo = new GestionHorariosRepository();
  private readonly horarios = new HorarioRepository();
  private readonly espacios = new EspacioRepository();

  async crear(idEspacio: unknown, body: unknown) {
    const id = idValido(idEspacio, "espacio");
    const cambios = cambiosValidos(body);
    if (cambios.fecha === undefined || cambios.hora_inicio === undefined || cambios.hora_fin === undefined) {
      throw new ValidationError("La fecha, hora de inicio y hora de término son requeridas");
    }
    const datos: DatosHorario = { fecha: cambios.fecha, hora_inicio: cambios.hora_inicio, hora_fin: cambios.hora_fin, estado: cambios.estado ?? "Habilitado" };
    validarIntervalo(datos);
    return await drizzleDb.transaction(async tx => {
      if (await this.espacios.findEstadoForShare(id, tx) === undefined) throw new NotFoundError("Espacio deportivo no encontrado");
      if (!(await this.repo.esFuturo(datos, tx))) throw new ValidationError("El horario debe comenzar en el futuro");
      // La restricción EXCLUDE de PostgreSQL también protege solicitudes concurrentes.
      const nuevo = await this.repo.crear(id, datos, tx);
      if (!(await this.horarios.isFuture(nuevo.id_horario, tx))) throw new ValidationError("El horario debe comenzar en el futuro");
      return nuevo;
    }, { isolationLevel: "read committed" });
  }

  async actualizar(idEspacio: unknown, idHorario: unknown, body: unknown) {
    const id = idValido(idEspacio, "espacio");
    const idH = idValido(idHorario, "horario");
    const cambios = cambiosValidos(body);
    return await drizzleDb.transaction(async tx => {
      // Mismo orden de bloqueo que reservas y bloqueos: primero el horario.
      const actual = await this.horarios.findByIdForUpdate(idH, tx);
      if (!actual || actual.id_espacio !== id) throw new NotFoundError("Horario no encontrado");
      const datos: DatosHorario = {
        fecha: cambios.fecha ?? actual.fecha,
        hora_inicio: cambios.hora_inicio ?? actual.hora_inicio,
        hora_fin: cambios.hora_fin ?? actual.hora_fin,
        estado: cambios.estado ?? actual.estado,
      };
      validarIntervalo(datos);
      const cambioIntervalo = datos.fecha !== actual.fecha || datos.hora_inicio !== actual.hora_inicio || datos.hora_fin !== actual.hora_fin;
      if (!cambioIntervalo && datos.estado === actual.estado) return actual;
      if (!(await this.horarios.isFuture(idH, tx))) throw new ConflictError("No se puede modificar un horario pasado o iniciado");
      if (await this.repo.tieneReservas(idH, true, tx)) throw new ConflictError("El horario tiene una reserva activa");
      if (await this.repo.tieneBloqueos(idH, tx)) throw new ConflictError("El horario se encuentra bloqueado");
      // Conservar fecha y horas históricas: las reservas referencian el horario directamente.
      if (cambioIntervalo && await this.repo.tieneReservas(idH, false, tx)) throw new ConflictError("No se puede cambiar la fecha u horas de un horario con historial de reservas");
      if (!(await this.repo.esFuturo(datos, tx))) throw new ValidationError("El horario debe comenzar en el futuro");
      const actualizado = await this.repo.actualizar(idH, datos, tx);
      if (!(await this.horarios.isFuture(idH, tx))) throw new ValidationError("El horario debe comenzar en el futuro");
      return actualizado;
    }, { isolationLevel: "read committed" });
  }
}
