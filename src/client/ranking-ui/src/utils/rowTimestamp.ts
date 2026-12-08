import { RankingRow } from '../types/ranking';

export function rankingRowTimestamp(row: RankingRow): number {
  const explicit = Date.parse(row.publishedAt || row.createdAt || '');
  if (Number.isFinite(explicit)) return explicit;
  const date = String(row.date || '').match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (date) {
    const time = String(row.time || '').trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(a\.?\s*m\.?|p\.?\s*m\.?)?$/i);
    let hour = time ? Number(time[1]) : 0;
    if (time?.[4]) { hour %= 12; if (/^p/i.test(time[4])) hour += 12; }
    return new Date(Number(date[3]), Number(date[2]) - 1, Number(date[1]), hour, Number(time?.[2] || 0), Number(time?.[3] || 0)).getTime();
  }
  const parsedDate = Date.parse(row.date || '');
  return Number.isFinite(parsedDate) ? parsedDate : Number(row.id) || 0;
}
