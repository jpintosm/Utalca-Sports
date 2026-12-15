// Adaptador REST exclusivo del ambiente de integración de Transbank.
export type OrdenWebpay = { buy_order: string; session_id: string; amount: number };
export type ResultadoWebpay = { buy_order?: unknown; session_id?: unknown; amount?: unknown; status?: unknown; response_code?: unknown };
export interface PasarelaPago {
  validarConfiguracion(): void;
  crear(orden: OrdenWebpay): Promise<{ token: string; url: string }>;
  confirmar(token: string): Promise<ResultadoWebpay>;
  consultar(token: string): Promise<ResultadoWebpay>;
}
const BASE = 'https://webpay3gint.transbank.cl/rswebpaytransaction/api/webpay/v1.2/transactions';
export function tokenValido(v: unknown): v is string {
  return typeof v === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(v);
}
export default class WebpayService implements PasarelaPago {
  private config() {
    const codigo = process.env.WEBPAY_COMMERCE_CODE;
    const clave = process.env.WEBPAY_API_KEY;
    const retorno = process.env.WEBPAY_RETURN_URL;
    if (!codigo || !clave || !retorno) throw new Error('Configuración Webpay incompleta');
    const url = new URL(retorno);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.pathname !== '/api/pagos/retorno') throw new Error('WEBPAY_RETURN_URL no válida');
    return { codigo, clave, retorno };
  }
  validarConfiguracion() { this.config(); }
  private async request(method: string, token?: string, body?: object): Promise<Record<string, unknown>> {
    const { codigo, clave } = this.config();
    const response = await fetch(token ? `${BASE}/${encodeURIComponent(token)}` : BASE, {
      method, headers: { 'Tbk-Api-Key-Id': codigo, 'Tbk-Api-Key-Secret': clave, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined, redirect: 'error', signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) throw new Error('Respuesta no exitosa de Webpay');
    const data: unknown = await response.json();
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Respuesta Webpay inválida');
    return data as Record<string, unknown>;
  }
  async crear(orden: OrdenWebpay) {
    const data = await this.request('POST', undefined, { ...orden, return_url: this.config().retorno });
    if (!tokenValido(data.token) || typeof data.url !== 'string') throw new Error('Transacción Webpay incompleta');
    const url = new URL(data.url);
    if (url.origin !== 'https://webpay3gint.transbank.cl' || url.username || url.password) throw new Error('URL de Webpay inesperada');
    return { token: data.token, url: url.href };
  }
  async confirmar(token: string) { return this.request('PUT', token); }
  async consultar(token: string) { return this.request('GET', token); }
}
