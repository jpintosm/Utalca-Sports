import { drizzleDb, type DbTransaction } from "../database/db";
import GestionReservasRepository, { type EstadoReserva } from "../repositories/gestion-reservas.repository";
import HorarioRepository from "../repositories/horario.repository";
import EspacioRepository from "../repositories/espacio.repository";
import BloqueoRepository from "../repositories/bloqueo.repository";
import ReservaRepository from "../repositories/reserva.repository";
import { protegerReservaPagada } from "../repositories/pago.repository";
import { ValidationError, NotFoundError, ConflictError } from "../errors";

function idReserva(valor: unknown): number {
  if (typeof valor !== "string" || !/^[1-9]\d*$/.test(valor)) throw new ValidationError("El id de la reserva no es válido");
  const n = Number(valor);
  if (!Number.isSafeInteger(n) || n > 2147483647) throw new ValidationError("El id de la reserva no es válido");
  return n;
}
function idValido(valor: unknown): valor is number {
  return typeof valor === "number" && Number.isSafeInteger(valor) && valor > 0 && valor <= 2147483647;
}
function destinoValido(body: unknown): number {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new ValidationError("Debe indicar id_horario");
  const datos = body as Record<string, unknown>;
  if (Object.keys(datos).length !== 1 || !idValido(datos.id_horario)) throw new ValidationError("Debe indicar únicamente un id_horario válido");
  return datos.id_horario;
}

export default class GestionReservasService {
  private readonly repo = new GestionReservasRepository();
  private readonly horarios = new HorarioRepository();
  private readonly espacios = new EspacioRepository();
  private readonly bloqueos = new BloqueoRepository();
  private readonly reservas = new ReservaRepository();

  async listar(estado: unknown) {
    if (estado !== undefined && estado !== "Activa" && estado !== "Cancelada" && estado !== "Finalizada") {
      throw new ValidationError("El estado debe ser Activa, Cancelada o Finalizada");
    }
    return this.repo.listar(estado as EstadoReserva | undefined);
  }

  async historial(idUsuario: number) {
    if (!idValido(idUsuario)) throw new ValidationError("El usuario no es válido");
    return this.repo.historial(idUsuario);
  }

  private async comprobarActual(id: number, anterior: number, tx: DbTransaction) {
    const actual = await this.repo.buscar(id, tx);
    if (!actual) throw new NotFoundError("Reserva no encontrada");
    if (actual.id_horario !== anterior) throw new ConflictError("La reserva fue modificada durante la operación");
    if (actual.estado !== "Activa") throw new ConflictError("La reserva no se encuentra activa");
    return actual;
  }

  async reprogramar(id: unknown, body: unknown) {
    const identificador = idReserva(id), nuevo = destinoValido(body);
    return drizzleDb.transaction(async tx => {
      const inicial = await this.repo.buscar(identificador, tx);
      if (!inicial) throw new NotFoundError("Reserva no encontrada");
      const anterior = inicial.id_horario;
      if (anterior === nuevo) throw new ConflictError("El nuevo horario debe ser diferente al actual");
      // Orden ascendente para evitar interbloqueos entre reprogramaciones.
      const menor = Math.min(anterior, nuevo), mayor = Math.max(anterior, nuevo);
      const primero = await this.horarios.findByIdForUpdate(menor, tx);
      const segundo = await this.horarios.findByIdForUpdate(mayor, tx);
      const origen = anterior === menor ? primero : segundo;
      const destino = nuevo === menor ? primero : segundo;
      if (!origen || !destino) throw new NotFoundError("Horario no encontrado");
      await this.comprobarActual(identificador, anterior, tx);
      await protegerReservaPagada(identificador, tx);
      if (origen.id_espacio !== destino.id_espacio) throw new ConflictError("El nuevo horario debe pertenecer al mismo espacio deportivo");
      if (!(await this.horarios.isFuture(anterior, tx))) throw new ConflictError("No se puede reprogramar una reserva cuyo horario ya comenzó");
      if (destino.estado !== "Habilitado") throw new ConflictError("El horario no está habilitado");
      if (await this.espacios.findEstadoForShare(destino.id_espacio, tx) !== "Habilitado") throw new ConflictError("El espacio deportivo no está habilitado");
      if (!(await this.horarios.isFuture(nuevo, tx))) throw new ConflictError("El nuevo horario debe comenzar en el futuro");
      if (await this.bloqueos.findByHorario(nuevo, tx)) throw new ConflictError("El horario se encuentra bloqueado");
      if (await this.reservas.findActivaByHorario(nuevo, tx)) throw new ConflictError("El horario ya se encuentra reservado");
      const actualizada = await this.repo.mover(identificador, anterior, nuevo, tx);
      if (!actualizada) throw new ConflictError("No fue posible reprogramar la reserva porque su estado u horario cambió");
      return actualizada;
    }, { isolationLevel: "read committed" });
  }

  async cambiarEstado(id: unknown, estado: "Cancelada" | "Finalizada") {
    const identificador = idReserva(id);
    return drizzleDb.transaction(async tx => {
      const inicial = await this.repo.buscar(identificador, tx);
      if (!inicial) throw new NotFoundError("Reserva no encontrada");
      const horario = await this.horarios.findByIdForUpdate(inicial.id_horario, tx);
      if (!horario) throw new NotFoundError("Horario no encontrado");
      await this.comprobarActual(identificador, inicial.id_horario, tx);
      await protegerReservaPagada(identificador, tx, estado === "Finalizada");
      const actualizada = await this.repo.cambiarEstado(identificador, inicial.id_horario, estado, tx);
      if (!actualizada) throw new ConflictError(estado === "Finalizada" ? "Solo se puede finalizar una reserva cuyo horario terminó" : "No fue posible cancelar la reserva");
      return actualizada;
    }, { isolationLevel: "read committed" });
  }
}
