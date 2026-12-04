import { Player } from '../types/maestro';

const password = () => sessionStorage.getItem('maestroPwd') || '';
const REQUEST_TIMEOUT_MS = 30_000;

export async function adminRequest<T = any>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  headers.set('X-Admin-Password', password());
  if (options.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const controller = new AbortController();
  const outer = options.signal;
  const onOuterAbort = () => controller.abort();
  if (outer) { if (outer.aborted) controller.abort(); else outer.addEventListener('abort', onOuterAbort, { once: true }); }
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, REQUEST_TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(url, { ...options, headers, signal: controller.signal });
  } catch (e: any) {
    if (timedOut) throw new Error('El servidor tardó demasiado en responder (más de 30 s). Revisa la conexión e inténtalo de nuevo.');
    if (e?.name === 'AbortError') throw e;
    throw new Error('No se pudo conectar con el servidor. Revisa la conexión e inténtalo de nuevo.');
  } finally {
    clearTimeout(timer);
    outer?.removeEventListener('abort', onOuterAbort);
  }
  const text = await response.text().catch(() => '');
  let data: any = null;
  try { data = text ? JSON.parse(text) : {}; } catch { data = null; }
  if (response.status === 401) throw new Error('La sesión del Maestro venció o la contraseña ya no es válida. Vuelve a ingresar la contraseña del panel y repite la acción.');
  if (data === null) {
    throw new Error(response.ok
      ? 'El servidor respondió con un formato inesperado.'
      : `El servidor no está disponible o devolvió una respuesta no válida (error ${response.status}). Inténtalo de nuevo en unos segundos.`);
  }
  if (!response.ok || data?.ok === false) throw new Error(data?.error || `Error ${response.status}`);
  return data as T;
}

export function mapPlayer(raw: any): Player {
  return {
    ...raw,
    id: String(raw.id),
    passwordConfigured: Boolean(raw.passwordConfigured),
    experience: Number(raw.experiencia ?? raw.experience ?? 0),
    inventory: raw.inventory || {},
    achievements: raw.achievements || [],
  };
}
