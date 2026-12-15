import type { Sesion } from '../types/api';
const KEY = 'utalca-sports-session';
export const SESSION_EXPIRED = 'utalca:session-expired';
// sessionStorage is a simple academic solution; it is readable by JavaScript.
export function expiresAt(token: string): number {
  try { const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); return typeof payload.exp === 'number' ? payload.exp * 1000 : 0; } catch { return 0; }
}
export function readSession(): Sesion | null {
  try { const s = JSON.parse(sessionStorage.getItem(KEY) || 'null') as Sesion | null;
    if (s && typeof s.token === 'string' && expiresAt(s.token) > Date.now() && s.usuario && ['Usuario', 'Administrador'].includes(s.usuario.rol)) return s;
  } catch { /* invalid local data */ }
  sessionStorage.removeItem(KEY); return null;
}
export function saveSession(s: Sesion) { sessionStorage.setItem(KEY, JSON.stringify(s)); }
export function clearSession() { sessionStorage.removeItem(KEY); }
