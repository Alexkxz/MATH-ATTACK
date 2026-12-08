import React, { useEffect, useRef, useState } from 'react';
import { selectClass } from './compare';

interface DateFieldProps {
  label: string;
  value: string; // AAAA-MM-DD
  min: string;
  max: string;
  marked: Set<string>; // días con partidas
  onChange: (value: string) => void;
}

const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const WEEKDAYS = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'];
const pad = (n: number) => String(n).padStart(2, '0');
const toKey = (year: number, month: number, day: number) => `${year}-${pad(month + 1)}-${pad(day)}`;
const monthOf = (key: string) => { const [y, m] = key.split('-').map(Number); return { year: y, month: m - 1 }; };
const navClass = 'h-8 w-8 rounded-lg border border-slate-700 text-slate-300 hover:border-cyan-400 hover:text-cyan-300 disabled:pointer-events-none disabled:opacity-30';

export const DateField: React.FC<DateFieldProps> = ({ label, value, min, max, marked, onChange }) => {
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(() => monthOf(value));
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, [open]);

  const { year, month } = shown;
  const blanks = (new Date(year, month, 1).getDay() + 6) % 7;
  const total = new Date(year, month + 1, 0).getDate();
  const move = (step: number) => { const d = new Date(year, month + step, 1); setShown({ year: d.getFullYear(), month: d.getMonth() }); };

  return (
    <div ref={root} className="flex items-center gap-2 text-xs text-slate-400 sm:relative">
      <span>{label}</span>
      <button type="button" aria-label={label} aria-haspopup="dialog" aria-expanded={open} onClick={() => { setShown(monthOf(value)); setOpen(!open); }} className={`${selectClass} flex items-center gap-2 tabular-nums`}>
        {value.split('-').reverse().join('/')}<span aria-hidden="true">📅</span>
      </button>
      {open && (
        <div role="dialog" aria-label={`Calendario: ${label}`} className="absolute left-1/2 z-40 mt-2 w-[17rem] -translate-x-1/2 rounded-2xl border border-slate-700 bg-slate-900 p-3 shadow-2xl shadow-black/50 top-auto sm:left-0 sm:top-full sm:translate-x-0">
          <div className="flex items-center justify-between">
            <button type="button" aria-label="Mes anterior" disabled={toKey(year, month, 1) <= min} onClick={() => move(-1)} className={navClass}>‹</button>
            <strong className="text-sm font-bold text-slate-100">{MONTHS[month]} {year}</strong>
            <button type="button" aria-label="Mes siguiente" disabled={toKey(year, month, total) >= max} onClick={() => move(1)} className={navClass}>›</button>
          </div>
          <div className="mt-2 grid grid-cols-7 gap-1 text-center">
            {WEEKDAYS.map(day => <span key={day} className="py-1 text-[10px] font-bold uppercase text-slate-500">{day}</span>)}
            {Array.from({ length: blanks }, (_, i) => <span key={`b${i}`} />)}
            {Array.from({ length: total }, (_, i) => {
              const key = toKey(year, month, i + 1);
              const selected = key === value;
              return (
                <button key={key} type="button" disabled={key < min || key > max} aria-pressed={selected} title={marked.has(key) ? 'Hay partidas' : undefined} onClick={() => { onChange(key); setOpen(false); }}
                  className={`relative h-8 rounded-lg text-xs font-semibold tabular-nums disabled:pointer-events-none disabled:opacity-25 ${selected ? 'bg-cyan-500/25 text-cyan-300 ring-1 ring-cyan-400' : 'text-slate-200 hover:bg-slate-800'}`}>
                  {i + 1}
                  {marked.has(key) && <span aria-hidden="true" className="absolute bottom-1 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-cyan-400" />}
                </button>
              );
            })}
          </div>
          <p className="mt-2 flex items-center gap-1.5 text-[10px] text-slate-500"><span className="h-1.5 w-1.5 rounded-full bg-cyan-400" />Días con partidas</p>
        </div>
      )}
    </div>
  );
};
