import { api } from './api';
import type { Espacio, Horario, Disponibilidad } from '../types/api';
export const getEspacios = (signal?: AbortSignal) => api<Espacio[]>('/espacios', { signal });
export const getEspacio = (id: number, signal?: AbortSignal) => api<Espacio>(`/espacios/${id}`, { signal });
export const getHorarios = (id: number, signal?: AbortSignal) => api<Horario[]>(`/espacios/${id}/horarios`, { signal });
export const getDisponibilidad = (id: number, fecha: string, signal?: AbortSignal) => api<Disponibilidad[]>(`/espacios/${id}/disponibilidad?${new URLSearchParams({fecha})}`, { signal });
