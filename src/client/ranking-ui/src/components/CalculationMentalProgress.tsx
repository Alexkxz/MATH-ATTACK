import { scoreText } from '../utils/scoreScale';
import React from 'react';
import { ArrowDownRight, ArrowUpRight, Minus, TrendingUp } from 'lucide-react';
import { RankingRow } from '../types/ranking';

interface CalculationMentalProgressProps {
  games: RankingRow[];
}

interface Snapshot {
  game: RankingRow;
  correct: number;
  total: number;
  pct: number;
}

interface ProgressComparison {
  first: Snapshot;
  latest: Snapshot;
}

interface ResultCounts {
  correct?: number;
  wrong?: number;
  timeout?: number;
  total?: number;
}

const OPERATION_DEFINITIONS = [
  { key: '+', label: 'Suma' },
  { key: '−', label: 'Resta' },
  { key: '×', label: 'Multiplicación' },
  { key: '÷', label: 'División' },
] as const;

function getSnapshot(game: RankingRow, result: ResultCounts): Snapshot {
  const correct = Number(result.correct) || 0;
  const total = Number(result.total) || correct + (Number(result.wrong) || 0) + (Number(result.timeout) || 0);
  return { game, correct, total, pct: total ? Math.round((correct / total) * 100) : 0 };
}

function timestamp(game: RankingRow): number {
  const explicit = Date.parse(game.createdAt || game.publishedAt || '');
  if (Number.isFinite(explicit)) return explicit;
  const [day, month, year] = String(game.date || '').split(/[/.-]/).map(Number);
  if (day && month && year) {
    const [hour = 0, minute = 0] = String(game.time || '').split(':').map(Number);
    return new Date(year, month - 1, day, hour || 0, minute || 0).getTime();
  }
  return Number(game.id) || 0;
}

function sessionLabel(game: RankingRow): string {
  return [game.date, game.time].filter(Boolean).join(' · ') || 'Fecha no disponible';
}

function hasCounts(counts?: ResultCounts | null): counts is ResultCounts {
  if (!counts) return false;
  const snapshot = getSnapshot({} as RankingRow, counts);
  return snapshot.total > 0;
}

function recordComparison(
  collection: Map<string, ProgressComparison>,
  key: string,
  game: RankingRow,
  counts: ResultCounts,
) {
  const snapshot = getSnapshot(game, counts);
  if (!snapshot.total) return;
  const current = collection.get(key);
  collection.set(key, { first: current?.first || snapshot, latest: snapshot });
}

function Delta({ first, latest }: ProgressComparison) {
  const change = latest.pct - first.pct;
  const oneSession = first.game.id === latest.game.id;
  const improved = change > 0;
  const declined = change < 0;
  const color = improved ? 'text-emerald-300 bg-emerald-500/10 border-emerald-500/25'
    : declined ? 'text-rose-300 bg-rose-500/10 border-rose-500/25'
      : 'text-slate-300 bg-slate-700/40 border-slate-600/40';
  const Icon = improved ? ArrowUpRight : declined ? ArrowDownRight : Minus;
  const label = oneSession ? 'Una sola sesión' : improved ? `Mejoró ${change} puntos porcentuales` : declined ? `Empeoró ${Math.abs(change)} puntos porcentuales` : 'Sin cambio';
  return <span className={`inline-flex max-w-full items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-bold leading-snug ${color}`}><Icon className="h-3.5 w-3.5 shrink-0" />{label}</span>;
}

function SnapshotCell({ title, snapshot, accent }: { title: string; snapshot: Snapshot; accent: 'violet' | 'cyan' }) {
  return (
    <div className={`min-w-0 rounded-lg p-2 ${accent === 'violet' ? 'bg-violet-500/5' : 'bg-cyan-500/5'}`}>
      <div className="text-[9px] font-bold uppercase tracking-wide text-slate-500">{title}</div>
      <div className={`mt-0.5 text-sm font-extrabold ${scoreText(snapshot.pct)}`}>
        {snapshot.pct}% <span className="text-[10px] font-medium text-slate-400">({snapshot.correct}/{snapshot.total})</span>
      </div>
      <div className="mt-0.5 break-words text-[9px] text-slate-500">{sessionLabel(snapshot.game)}</div>
    </div>
  );
}

function ComparisonCard({ title, comparison, testId }: { title: string; comparison: ProgressComparison; testId?: string }) {
  return (
    <article className="min-w-0 rounded-xl border border-white/10 bg-slate-950/40 p-3" data-progress-category={testId || title}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <strong className="text-sm text-white">{title}</strong>
        <Delta {...comparison} />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <SnapshotCell title="Primera vez" snapshot={comparison.first} accent="violet" />
        <SnapshotCell title="Más reciente" snapshot={comparison.latest} accent="cyan" />
      </div>
    </article>
  );
}

function Section({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <div className="mt-5 border-t border-white/10 pt-4">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-200">{title}</h4>
        {note && <span className="text-[10px] text-slate-500">{note}</span>}
      </div>
      {children}
    </div>
  );
}

export const CalculationMentalProgress: React.FC<CalculationMentalProgressProps> = ({ games }) => {
  const chronological = games
    .filter((game) => !game.isExam && game.gameMode !== 'online' && game.setupMode !== 'operations' && game.gameMode !== 'operations' && game.setupMode !== 'problems')
    .sort((a, b) => timestamp(a) - timestamp(b) || Number(a.id) - Number(b.id));
  if (!chronological.length) return null;

  const firstSession = getSnapshot(chronological[0], chronological[0]);
  const latestSession = getSnapshot(chronological[chronological.length - 1], chronological[chronological.length - 1]);
  const operationProgress = new Map<string, ProgressComparison>();
  const digitProgress = new Map<string, ProgressComparison>();
  const multiplicationProgress = new Map<string, ProgressComparison>();
  const divisorProgress = new Map<string, ProgressComparison>();

  chronological.forEach((game) => {
    OPERATION_DEFINITIONS.forEach(({ key }) => {
      const detailValues = Object.values(game.tableDetail?.[key] || {});
      const detailTotal = detailValues.reduce((sum, result) => sum + (Number(result.total) || Number(result.correct) + Number(result.wrong) + Number(result.timeout) || 0), 0);
      const detailCorrect = detailValues.reduce((sum, result) => sum + (Number(result.correct) || 0), 0);
      const result = game.tblResults?.[key];
      const counts = hasCounts(result) ? result : detailTotal ? { correct: detailCorrect, total: detailTotal } : null;
      if (counts) recordComparison(operationProgress, key, game, counts);
    });

    Object.entries(game.tableDetail?.['×'] || {}).forEach(([tableKey, result]) => {
      const table = Number(tableKey);
      if (!Number.isInteger(table) || table < 1 || table > 12) return;
      recordComparison(multiplicationProgress, String(table), game, result);
    });

    ['+', '−'].forEach((operation) => {
      const countsByDigits = new Map<number, { correct: number; wrong: number; timeout: number; total: number }>();
      Object.entries(game.tableDetail?.[operation] || {}).forEach(([key, result]) => {
        const value = Math.abs(Number(key));
        const digits = Number.isFinite(value) ? String(Math.trunc(value)).length : 0;
        if (digits < 1 || digits > 4) return;
        const counts = countsByDigits.get(digits) || { correct: 0, wrong: 0, timeout: 0, total: 0 };
        counts.correct += Number(result.correct) || 0;
        counts.wrong += Number(result.wrong) || 0;
        counts.timeout += Number(result.timeout) || 0;
        counts.total += Number(result.total) || (Number(result.correct) || 0) + (Number(result.wrong) || 0) + (Number(result.timeout) || 0);
        countsByDigits.set(digits, counts);
      });
      countsByDigits.forEach((counts, digits) => recordComparison(digitProgress, `${operation}|${digits}`, game, counts));
    });

    Object.entries(game.tableDetail?.['÷'] || {}).forEach(([key, result]) => {
      const divisor = Number(key);
      if (!Number.isInteger(divisor) || divisor < 1 || divisor > 12) return;
      recordComparison(divisorProgress, String(divisor), game, result);
    });
  });

  const operations = OPERATION_DEFINITIONS.filter(({ key }) => operationProgress.has(key));
  const digits = ['+', '−'].flatMap((operation) => [1, 2, 3, 4]
    .filter((count) => digitProgress.has(`${operation}|${count}`))
    .map((count) => ({ operation, count, comparison: digitProgress.get(`${operation}|${count}`)! })));
  const tables = [...multiplicationProgress.entries()].sort(([a], [b]) => Number(a) - Number(b));
  const divisors = [...divisorProgress.entries()].sort(([a], [b]) => Number(a) - Number(b));
  const hasDetailedProgress = digits.length > 0 || tables.length > 0 || divisors.length > 0;

  return (
    <section className="mb-6 rounded-2xl border border-cyan-400/20 bg-slate-900/70 p-4 sm:p-5" data-testid="calculation-mental-progress">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-extrabold text-white sm:text-base">
            <TrendingUp className="h-4 w-4 text-cyan-300" /> Seguimiento de Cálculo Mental
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-400">Compara el primer registro con el más reciente. El cambio se expresa en puntos porcentuales de acierto. Por categoría, usamos la primera y última partida con desglose guardado.</p>
        </div>
        <Delta first={firstSession} latest={latestSession} />
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
        <SnapshotCell title="Primer registro" snapshot={firstSession} accent="violet" />
        <div className="hidden justify-center text-slate-500 sm:flex" aria-hidden="true">→</div>
        <SnapshotCell title="Partida más reciente" snapshot={latestSession} accent="cyan" />
      </div>

      <Section title="Comparación por operación" note="Porcentaje de aciertos por partida">
        {operations.length ? (
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-4">
            {operations.map(({ key, label }) => <ComparisonCard key={key} title={label} comparison={operationProgress.get(key)!} testId={`operation-${key}`} />)}
          </div>
        ) : <p className="rounded-xl border border-dashed border-slate-700 p-3 text-xs text-slate-400">No hay resultados por operación para comparar.</p>}
      </Section>

      <Section title="Cifras en suma y resta" note="Se agrupan por cantidad de cifras registrada">
        {digits.length ? (
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-4">
            {digits.map(({ operation, count, comparison }) => <ComparisonCard key={`${operation}-${count}`} title={`${operation === '+' ? 'Suma' : 'Resta'} · ${count} ${count === 1 ? 'cifra' : 'cifras'}`} comparison={comparison} testId={`digits-${operation}-${count}`} />)}
          </div>
        ) : <p className="rounded-xl border border-dashed border-slate-700 p-3 text-xs text-slate-400">No hay desglose por cifras guardado para comparar.</p>}
      </Section>

      <Section title="Tablas de multiplicar" note="Precisión de la primera y última partida con desglose guardado">
        {tables.length ? (
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
            {tables.map(([table, comparison]) => <ComparisonCard key={table} title={`Tabla del ${table}`} comparison={comparison} testId={`table-${table}`} />)}
          </div>
        ) : <p className="rounded-xl border border-dashed border-slate-700 p-3 text-xs text-slate-400">No hay desglose de tablas de multiplicar guardado para comparar.</p>}
      </Section>

      <Section title="División por divisor" note="Precisión en ejercicios agrupados por divisor">
        {divisors.length ? (
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
            {divisors.map(([divisor, comparison]) => <ComparisonCard key={divisor} title={`Divisor ${divisor}`} comparison={comparison} testId={`divisor-${divisor}`} />)}
          </div>
        ) : <p className="rounded-xl border border-dashed border-slate-700 p-3 text-xs text-slate-400">No hay desglose por divisor guardado para comparar.</p>}
      </Section>

      {!hasDetailedProgress && <p className="mt-4 text-[10px] leading-relaxed text-slate-500">Los registros antiguos pueden no incluir desglose por operación, cifras, tablas o divisor; en esos casos se muestra la comparación general de la partida.</p>}
    </section>
  );
};
