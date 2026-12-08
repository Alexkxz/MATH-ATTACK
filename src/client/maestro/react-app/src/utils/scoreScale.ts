// Escala única de colores para porcentajes de aciertos (igual a la del Ranking y el juego).
export type ScoreLevel = 'blue' | 'green' | 'yellow' | 'orange' | 'red';

export const scoreLevel = (pct: number): ScoreLevel => (pct >= 100 ? 'blue' : pct >= 85 ? 'green' : pct >= 70 ? 'yellow' : pct >= 50 ? 'orange' : 'red');

export const SCORE_HEX: Record<ScoreLevel, string> = { blue: '#60a5fa', green: '#34d399', yellow: '#facc15', orange: '#fb923c', red: '#fb7185' };
const TEXT: Record<ScoreLevel, string> = { blue: 'text-blue-300', green: 'text-emerald-300', yellow: 'text-yellow-300', orange: 'text-orange-300', red: 'text-rose-300' };
const BADGE: Record<ScoreLevel, string> = {
  blue: 'text-blue-300 bg-blue-500/15 border-blue-500/30', green: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30', yellow: 'text-yellow-300 bg-yellow-500/15 border-yellow-500/30',
  orange: 'text-orange-300 bg-orange-500/15 border-orange-500/30', red: 'text-rose-300 bg-rose-500/15 border-rose-500/30',
};

export const scoreHex = (pct: number) => SCORE_HEX[scoreLevel(pct)];
export const scoreText = (pct: number) => TEXT[scoreLevel(pct)];
export const scoreBadge = (pct: number) => BADGE[scoreLevel(pct)];
