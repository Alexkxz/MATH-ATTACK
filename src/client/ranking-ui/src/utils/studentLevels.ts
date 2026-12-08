import { LEVEL_CLASSES, ScoreLevel, scoreLevel } from './scoreScale';
import { PlayerAccount, RankingRow } from '../types/ranking';
import { ratio } from '../components/compare';

export type Status = 'apoyo' | 'practica' | 'progreso' | 'domina' | 'excelente' | 'inactivo';

export const STATUS: Record<Status, { label: string; badge: string; bar: string }> = {
  apoyo: { label: 'Requiere apoyo', badge: LEVEL_CLASSES.badge.red, bar: LEVEL_CLASSES.fill.red },
  practica: { label: 'Necesita práctica', badge: LEVEL_CLASSES.badge.orange, bar: LEVEL_CLASSES.fill.orange },
  progreso: { label: 'En proceso', badge: LEVEL_CLASSES.badge.yellow, bar: LEVEL_CLASSES.fill.yellow },
  domina: { label: 'Muy bien', badge: LEVEL_CLASSES.badge.green, bar: LEVEL_CLASSES.fill.green },
  excelente: { label: 'Excelente', badge: LEVEL_CLASSES.badge.blue, bar: LEVEL_CLASSES.fill.blue },
  inactivo: { label: 'Sin partidas', badge: 'text-slate-400 bg-slate-800/80 border-slate-700', bar: 'bg-slate-600' }
};
export const STATUS_ORDER: Status[] = ['apoyo', 'practica', 'progreso', 'domina', 'excelente', 'inactivo'];
const STATUS_BY_LEVEL: Record<ScoreLevel, Status> = { blue: 'excelente', green: 'domina', yellow: 'progreso', orange: 'practica', red: 'apoyo' };
export const NO_GRADE = 'Sin grado asignado';

export interface Student {
  name: string;
  grade: string;
  status: Status;
  pct: number | null;
  games: number;
  trend: number | null;
  last: RankingRow | undefined;
  lastIndex: number | null;
}

export const mean = (values: number[]) => (values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null);

/** Nivel, precisión y tendencia de cada alumno registrado. Lo usan Mi Salón y Alumnos. */
export function buildStudentLevels(players: PlayerAccount[], rankingRows: RankingRow[]): Student[] {
  // rankingRows llega de la partida más reciente a la más antigua.
  const history = new Map<string, Array<{ row: RankingRow; index: number }>>();
  rankingRows.forEach((row, index) => {
    const key = row.name.toLowerCase();
    if (!history.has(key)) history.set(key, []);
    history.get(key)!.push({ row, index });
  });
  return players.map(player => {
    const games = history.get(player.name.toLowerCase()) || [];
    const last = games[0]?.row;
    const hasGames = (player.gamesPlayed || 0) > 0 || !!last;
    const totals = games.reduce((acc, { row }) => {
      acc.correct += Number(row.correct) || 0;
      acc.total += Number(row.total) || (Number(row.correct) || 0) + (Number(row.wrong) || 0) + (Number(row.timeout) || 0);
      return acc;
    }, { correct: 0, total: 0 });
    const pct = !hasGames ? null : ratio(totals.correct, totals.total) ?? player.avgPct ?? last?.pct ?? 0;
    const recent = mean(games.slice(0, 3).map(g => g.row.pct));
    const previous = mean(games.slice(3, 6).map(g => g.row.pct));
    return {
      name: player.name,
      grade: player.grade || NO_GRADE,
      status: pct === null ? 'inactivo' : STATUS_BY_LEVEL[scoreLevel(pct)],
      pct,
      games: player.gamesPlayed || games.length,
      trend: recent !== null && previous !== null ? recent - previous : null,
      last,
      lastIndex: games[0]?.index ?? null
    } as Student;
  });
}

export function versusGrade(students: Student[]) {
  const averages = new Map<string, number | null>();
  new Set(students.map(s => s.grade)).forEach(grade => averages.set(grade, mean(students.filter(s => s.grade === grade && s.pct !== null).map(s => s.pct!))));
  return (s: Student) => {
    const average = averages.get(s.grade);
    return s.pct === null || average === null || average === undefined ? null : s.pct - average;
  };
}
