import { api } from './api';
import type { Reserva, ReservaDetalle } from '../types/api';
export const crearReserva = (id_horario: number) => api<Reserva>('/reservas', { method:'POST', body:{id_horario} });
export const getMisReservas = (signal?: AbortSignal) => api<ReservaDetalle[]>('/reservas/mias', { signal });
export const getHistorial = (signal?: AbortSignal) => api<ReservaDetalle[]>('/reservas/historial', { signal });
export const cancelarReserva = (id: number) => api<Reserva>(`/reservas/${id}/cancelar`, { method:'PATCH' });
