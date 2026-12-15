import { readSession, clearSession, SESSION_EXPIRED } from './session';
const API_URL = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');
export class ApiError extends Error { constructor(public status: number, message: string) { super(message); this.name = 'ApiError'; } }
interface Options extends Omit<RequestInit, 'body'> { body?: unknown; publicRequest?: boolean }
export async function api<T>(path: string, options: Options = {}): Promise<T> {
  const { body, publicRequest = false, ...rest } = options;
  const headers = new Headers(rest.headers);
  headers.set('Accept', 'application/json');
  if (body !== undefined) headers.set('Content-Type', 'application/json');
  const session = publicRequest ? null : readSession();
  if (session) headers.set('Authorization', `Bearer ${session.token}`);
  if (!publicRequest && !session) { window.dispatchEvent(new Event(SESSION_EXPIRED)); throw new ApiError(401, 'Tu sesión expiró. Inicia sesión nuevamente.'); }
  let response: Response;
  try { response = await fetch(`${API_URL}${path}`, { ...rest, headers, body: body === undefined ? undefined : JSON.stringify(body) }); }
  catch (error) { if (rest.signal?.aborted) throw error; throw new Error('No fue posible conectar con el servidor. Verifica que el backend esté iniciado.'); }
  if (response.status === 401 && !publicRequest && readSession()?.token === session?.token) { clearSession(); window.dispatchEvent(new Event(SESSION_EXPIRED)); }
  if (response.status === 204) return undefined as T;
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) { const message = data && typeof data === 'object' && 'message' in data && typeof data.message === 'string' ? data.message : `Error HTTP ${response.status}`; throw new ApiError(response.status, message); }
  if (data === null) throw new Error('El servidor no devolvió una respuesta JSON válida.');
  return data as T;
}
