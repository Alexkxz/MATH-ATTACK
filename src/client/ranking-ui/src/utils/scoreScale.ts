// Escala única de colores para cualquier porcentaje de aciertos, en pruebas y en juego.
export type ScoreLevel = 'blue' | 'green' | 'yellow' | 'orange' | 'red';

export const SCORE_SCALE: Array<{ level: ScoreLevel; min: number; label: string; range: string }> = [
  { level: 'blue', min: 100, label: 'Excelente', range: '100%' },
  { level: 'green', min: 85, label: 'Muy bien', range: '85–99%' },
  { level: 'yellow', min: 70, label: 'En proceso', range: '70–84%' },
  { level: 'orange', min: 50, label: 'Necesita práctica', range: '50–69%' },
  { level: 'red', min: 0, label: 'Requiere apoyo', range: '0–49%' },
];

export const scoreLevel = (pct: number): ScoreLevel => SCORE_SCALE.find((step) => pct >= step.min)?.level ?? 'red';

export const SCORE_HEX: Record<ScoreLevel, string> = { blue: '#60a5fa', green: '#34d399', yellow: '#facc15', orange: '#fb923c', red: '#fb7185' };
const TEXT: Record<ScoreLevel, string> = { blue: 'text-blue-300', green: 'text-emerald-300', yellow: 'text-yellow-300', orange: 'text-orange-300', red: 'text-rose-300' };
const FILL: Record<ScoreLevel, string> = { blue: 'bg-blue-400', green: 'bg-emerald-400', yellow: 'bg-yellow-400', orange: 'bg-orange-400', red: 'bg-rose-400' };
const CELL: Record<ScoreLevel, string> = {
  blue: 'bg-blue-500/20 border-blue-500/35', green: 'bg-emerald-500/20 border-emerald-500/30', yellow: 'bg-yellow-500/20 border-yellow-500/30',
  orange: 'bg-orange-500/20 border-orange-500/35', red: 'bg-rose-500/20 border-rose-500/35',
};
const BADGE: Record<ScoreLevel, string> = {
  blue: 'text-blue-300 bg-blue-500/15 border-blue-500/30', green: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30', yellow: 'text-yellow-300 bg-yellow-500/15 border-yellow-500/30',
  orange: 'text-orange-300 bg-orange-500/15 border-orange-500/30', red: 'text-rose-300 bg-rose-500/15 border-rose-500/30',
};

export const scoreText = (pct: number) => TEXT[scoreLevel(pct)];
export const scoreFill = (pct: number) => FILL[scoreLevel(pct)];
export const scoreCell = (pct: number) => CELL[scoreLevel(pct)];
export const scoreBadge = (pct: number) => BADGE[scoreLevel(pct)];
export const scoreHex = (pct: number) => SCORE_HEX[scoreLevel(pct)];
export const LEVEL_CLASSES = { text: TEXT, fill: FILL, badge: BADGE };
