import React from 'react';
import { Segmented, selectClass } from './compare';

const DEFAULT_GAMES = 10;
const QUICK = [5, 10, 20];

/** Elige si las tarjetas resumen todo el historial o solo las últimas partidas de cada alumno. */
export const CardScope: React.FC<{ value: number | ''; onChange: (value: number | '') => void }> = ({ value, onChange }) => (
  <div className="flex flex-wrap items-center justify-center gap-3 text-xs text-slate-400">
    <Segmented<'general' | 'ultimas'> value={value === '' ? 'general' : 'ultimas'} onChange={(mode) => onChange(mode === 'general' ? '' : DEFAULT_GAMES)} options={[{ value: 'general', label: 'General' }, { value: 'ultimas', label: 'Últimas partidas' }]} />
    {value !== '' && (
      <>
        <Segmented<string> value={String(value)} onChange={(next) => onChange(Number(next))} options={QUICK.map((n) => ({ value: String(n), label: String(n) }))} />
        <label className="flex items-center gap-2">Otra cantidad
          <input type="number" min="1" step="1" value={value} onChange={(e) => onChange(Math.max(1, parseInt(e.target.value, 10) || 1))} className={`${selectClass} w-20`} />
        </label>
      </>
    )}
    <span role="status">{value === '' ? 'Todo el historial de cada alumno' : `Las últimas ${value} partidas de cada alumno`}</span>
  </div>
);
