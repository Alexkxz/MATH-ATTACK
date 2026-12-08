import { RankingRow } from '../types/ranking';
import { rankingRowTimestamp } from './rowTimestamp';

export interface Period { mode: 'general' | 'fechas'; from: string; to: string }

export const GENERAL_PERIOD: Period = { mode: 'general', from: '', to: '' };

// Fechas locales en el formato AAAA-MM-DD que usa el calendario.
export const dayKey = (time: number) => { const d = new Date(time); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const dayLabel = (key: string) => key.split('-').reverse().join('/');
export const rowDay = (row: RankingRow) => dayKey(rankingRowTimestamp(row));

export function periodBounds(rows: RankingRow[], period: Period) {
  const days = rows.map(rowDay).sort();
  const first = days[0] || dayKey(Date.now());
  const last = days[days.length - 1] || first;
  return { days, first, last, start: period.from || first, end: period.to || dayKey(Date.now()) };
}

export function filterByPeriod(rows: RankingRow[], period: Period, start: string, end: string) {
  if (period.mode === 'general') return rows;
  return rows.filter((row) => { const day = rowDay(row); return day >= start && day <= end; });
}
