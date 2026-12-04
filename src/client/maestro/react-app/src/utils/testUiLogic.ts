// Lógica pura (sin React ni DOM) del centro de pruebas; verificada por scripts/check-fix-ui-logic.js.
// Solo sintaxis TypeScript borrable para poder ejecutarla con --experimental-strip-types.

export type IntParse = { ok: true; value: number } | { ok: false; error: string };

/** Entero estricto en [min,max]: rechaza vacío, decimales, negativos y texto. */
export function parseBoundedInt(text: string, min: number, max: number, label: string): IntParse {
  const raw = String(text ?? '').trim();
  if (!raw) return { ok: false, error: `${label}: escribe un número entre ${min} y ${max}.` };
  if (!/^\d+$/.test(raw)) return { ok: false, error: `${label}: usa un número entero entre ${min} y ${max} (sin decimales ni negativos).` };
  const value = Number(raw);
  if (value < min || value > max) return { ok: false, error: `${label}: debe estar entre ${min} y ${max}.` };
  return { ok: true, value };
}

/** Guarda de peticiones: solo la última petición emitida (o la vigente) puede aplicar su respuesta. */
export function createRequestGuard() {
  let counter = 0;
  return {
    next(): number { return ++counter; },
    isCurrent(token: number): boolean { return token === counter; },
    invalidate(): void { counter++; },
  };
}

/** Valida apertura/cierre programados. Tolerancia de 2 min para apertura en el pasado. */
export function scheduleWindowError(startsAtIso: string, closesAtIso: string, now = Date.now(), toleranceMs = 2 * 60_000): string {
  const start = Date.parse(startsAtIso), close = Date.parse(closesAtIso);
  if (!Number.isFinite(start) || !Number.isFinite(close)) return 'Revisa las fechas y horas.';
  if (start < now - toleranceMs) return 'La apertura ya pasó. Elige una fecha y hora futuras (o usa “Abrir ahora”).';
  if (close <= now) return 'El cierre ya pasó. Elige una fecha y hora futuras.';
  if (close <= start) return 'La fecha y hora de cierre debe ser posterior a la apertura.';
  return '';
}
