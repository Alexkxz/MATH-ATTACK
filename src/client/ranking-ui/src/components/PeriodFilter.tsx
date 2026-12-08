import React from 'react';
import { Period, dayKey, dayLabel, periodBounds } from '../utils/period';
import { RankingRow } from '../types/ranking';
import { DateField } from './DateField';
import { Segmented, panelClass } from './compare';

interface PeriodFilterProps {
  rows: RankingRow[]; // todas, sin filtrar
  shown: number;
  period: Period;
  onChange: (period: Period) => void;
}

export const PeriodFilter: React.FC<PeriodFilterProps> = ({ rows, shown, period, onChange }) => {
  const { days, first, last, start, end } = periodBounds(rows, period);
  const marked = new Set(days);
  return (
    <div className={`${panelClass} relative z-20 flex flex-wrap items-center justify-center gap-3 p-4`}>
      <Segmented<Period['mode']> value={period.mode} onChange={(mode) => onChange({ ...period, mode })} options={[{ value: 'general', label: 'General' }, { value: 'fechas', label: 'Por fechas' }]} />
      {period.mode === 'fechas' && (
        <>
          <DateField label="Desde" value={start} min={first} max={end} marked={marked} onChange={(from) => onChange({ ...period, from })} />
          <DateField label="Hasta" value={end} min={start} max={dayKey(Date.now())} marked={marked} onChange={(to) => onChange({ ...period, to })} />
        </>
      )}
      <span className="text-xs text-slate-400" role="status">
        {shown} {shown === 1 ? 'partida' : 'partidas'} · {period.mode === 'general' ? `todo el historial, del ${dayLabel(first)} al ${dayLabel(last)}` : `del ${dayLabel(start)} al ${dayLabel(end)}`}
      </span>
    </div>
  );
};
