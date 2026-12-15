import { api } from './api';
import type { Sesion } from '../types/api';
export const login = (correo: string, contrasena: string) => api<Sesion>('/auth/login', {method:'POST', body:{correo, contrasena}, publicRequest:true});
