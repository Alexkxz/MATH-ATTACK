import React, { useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';

/** Piezas compartidas para las vistas comparativas (Mi Salón, Mapa de Calor y Problemas). */
export const MIN_SAMPLE = 5;

export const ratio = (correct: number, total: number): number | null => (total ? Math.round((correct / total) * 100) : null);

export const pctText = (pct: number | null) => (pct === null ? 'text-slate-500' : pct >= 80 ? 'text-emerald-300' : pct >= 50 ? 'text-amber-300' : 'text-rose-300');
export const pctFill = (pct: number | null) => (pct === null ? 'bg-slate-700' : pct >= 80 ? 'bg-emerald-400' : pct >= 50 ? 'bg-amber-400' : 'bg-rose-400');
export const pctCell = (pct: number | null) => (pct === null ? 'bg-slate-900/40 border-slate-800' : pct >= 80 ? 'bg-emerald-500/20 border-emerald-500/30' : pct >= 50 ? 'bg-amber-500/20 border-amber-500/30' : 'bg-rose-500/20 border-rose-500/35');

export const selectClass = 'rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-200';
export const panelClass = 'rounded-2xl border border-cyan-500/15 bg-slate-900/80 shadow-lg shadow-black/20';

export const PctBar: React.FC<{ pct: number | null; detail?: string }> = ({ pct, detail }) => (
  <div className="cmp-pct min-w-[110px]">
    <div className="flex items-baseline justify-between gap-2">
      <b className={`font-mono text-sm tabular-nums ${pctText(pct)}`}>{pct === null ? '—' : `${pct}%`}</b>
      {detail && <span className="font-mono text-[10px] text-slate-500">{detail}</span>}
    </div>
    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-800"><div className={`h-full rounded-full ${pctFill(pct)}`} style={{ width: `${pct ?? 0}%` }} /></div>
  </div>
);

export const Delta: React.FC<{ value: number | null }> = ({ value }) => {
  if (value === null) return <span className="text-slate-600">—</span>;
  const tone = value > 0 ? 'text-emerald-300' : value < 0 ? 'text-rose-300' : 'text-slate-400';
  return <span className={`whitespace-nowrap font-mono text-xs font-bold tabular-nums ${tone}`}>{value > 0 ? '▲ +' : value < 0 ? '▼ ' : '= '}{value} pts</span>;
};

export const Stat: React.FC<{ label: string; value: React.ReactNode; hint?: string; tone?: string }> = ({ label, value, hint, tone = 'text-cyan-300' }) => (
  <article className={`${panelClass} p-4`}>
    <div className="text-xs font-medium text-slate-400">{label}</div>
    <div className={`mt-2 text-2xl font-extrabold tabular-nums ${tone}`}>{value}</div>
    {hint && <div className="mt-1 text-[11px] text-slate-500">{hint}</div>}
  </article>
);

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: Array<{ value: T; label: string }>; onChange: (value: T) => void }) {
  return (
    <div className="inline-flex flex-wrap gap-1 rounded-xl border border-slate-800 bg-slate-950/70 p-1">
      {options.map(option => <button key={option.value} type="button" aria-pressed={value === option.value} onClick={() => onChange(option.value)} className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${value === option.value ? 'border-cyan-400/40 bg-cyan-500/20 text-cyan-300' : 'border-transparent text-slate-400 hover:text-slate-200'}`}>{option.label}</button>)}
    </div>
  );
}

export interface SortState { key: string; dir: 1 | -1 }

export function useSort(initial: SortState) {
  const [sort, setSort] = useState<SortState>(initial);
  const toggle = (key: string, firstDir: 1 | -1 = 1) => setSort(current => (current.key === key ? { key, dir: current.dir === 1 ? -1 : 1 } : { key, dir: firstDir }));
  return { sort, toggle };
}

/** Los valores vacíos quedan siempre al final, sin importar la dirección. */
export function sortBy<T>(items: T[], sort: SortState, value: (item: T, key: string) => string | number | null): T[] {
  return [...items].sort((a, b) => {
    const left = value(a, sort.key);
    const right = value(b, sort.key);
    if (left === null || right === null) return left === right ? 0 : left === null ? 1 : -1;
    const result = typeof left === 'string' ? left.localeCompare(String(right), 'es', { numeric: true }) : left - Number(right);
    return result * sort.dir;
  });
}

export const SortTh: React.FC<{ label: string; sortKey: string; sort: SortState; onSort: (key: string, firstDir?: 1 | -1) => void; firstDir?: 1 | -1; className?: string }> = ({ label, sortKey, sort, onSort, firstDir = 1, className = '' }) => {
  const active = sort.key === sortKey;
  const Icon = !active ? ArrowUpDown : sort.dir === 1 ? ArrowUp : ArrowDown;
  return (
    <th className={`px-3 py-3 ${className}`} aria-sort={active ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
      <button type="button" onClick={() => onSort(sortKey, firstDir)} className={`inline-flex items-center gap-1 font-bold uppercase tracking-wide ${active ? 'text-cyan-300' : 'hover:text-slate-200'}`}>{label}<Icon className="h-3 w-3" aria-hidden="true" /></button>
    </th>
  );
};
