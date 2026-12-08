import { scoreText } from '../utils/scoreScale';
import React from 'react';
import { ArrowDownRight, ArrowUpRight, Minus, Workflow } from 'lucide-react';
import { RankingRow } from '../types/ranking';

interface OperationModeProgressProps {
  games: RankingRow[];
}

interface Snapshot {
  game: RankingRow;
  correct: number;
  total: number;
  pct: number;
}

interface Comparison {
  first: Snapshot;
  latest: Snapshot;
}

interface Counts {
  correct?: number;
  wrong?: number;
  timeout?: number;
  total?: number;
}

const OPERATIONS = [
  { key: '+', label: 'Suma' },
  { key: '−', label: 'Resta' },
  { key: '×', label: 'Multiplicación' },
  { key: '÷', label: 'División' },
] as const;

const STEP_LABELS: Record<string, Record<string, string>> = {
  '+': { carry: 'Llevadas', result: 'Resultado final' },
  '−': { borrow: 'Préstamo', result: 'Resultado final' },
  '×': { partial: 'Productos parciales', carry: 'Llevadas', final_sum: 'Suma final' },
  '÷': { quotient: 'Cociente', product: 'Multiplicación', remainder: 'Resta intermedia', bring_down: 'Bajar cifra' },
};

function getSnapshot(game: RankingRow, counts: Counts): Snapshot {
  const correct = Number(counts.correct) || 0;
  const total = Number(counts.total) || correct + (Number(counts.wrong) || 0) + (Number(counts.timeout) || 0);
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

function Delta({ first, latest }: Comparison) {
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
      <div className={`mt-0.5 text-sm font-extrabold ${scoreText(snapshot.pct)}`}>{snapshot.pct}% <span className="text-[10px] font-medium text-slate-400">({snapshot.correct}/{snapshot.total})</span></div>
      <div className="mt-0.5 break-words text-[9px] text-slate-500">{sessionLabel(snapshot.game)}</div>
    </div>
  );
}

function ComparisonCard({ title, comparison, category }: { title: string; comparison: Comparison; category: string }) {
  return (
    <article className="min-w-0 rounded-xl border border-white/10 bg-slate-950/40 p-3" data-operation-progress={category}>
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

export const OperationModeProgress: React.FC<OperationModeProgressProps> = ({ games }) => {
  const chronological = games
    .filter((game) => !game.isExam && (game.setupMode === 'operations' || game.gameMode === 'operations'))
    .sort((a, b) => timestamp(a) - timestamp(b) || Number(a.id) - Number(b.id));
  if (!chronological.length) return null;

  const firstSession = getSnapshot(chronological[0], chronological[0]);
  const latestSession = getSnapshot(chronological[chronological.length - 1], chronological[chronological.length - 1]);
  const operationProgress = new Map<string, Comparison>();
  const stepProgress = new Map<string, Comparison>();

  chronological.forEach((game) => {
    OPERATIONS.forEach(({ key }) => {
      const counts = game.tblResults?.[key];
      if (!counts) return;
      const snapshot = getSnapshot(game, counts);
      if (!snapshot.total) return;
      const current = operationProgress.get(key);
      operationProgress.set(key, { first: current?.first || snapshot, latest: snapshot });
    });

    Object.entries(game.stepDetail || {}).forEach(([operation, steps]) => {
      Object.entries(steps || {}).forEach(([step, counts]) => {
        const key = `${operation}|${step}`;
        const snapshot = getSnapshot(game, { correct: counts.correct, wrong: counts.wrong, total: counts.correct + counts.wrong });
        if (!snapshot.total) return;
        const current = stepProgress.get(key);
        stepProgress.set(key, { first: current?.first || snapshot, latest: snapshot });
      });
    });
  });

  const operationRows = OPERATIONS.filter(({ key }) => operationProgress.has(key));
  const stepRows = [...stepProgress.entries()].map(([key, comparison]) => {
    const [operation, step] = key.split('|');
    const operationName = OPERATIONS.find((item) => item.key === operation)?.label || operation;
    const stepName = STEP_LABELS[operation]?.[step] || step;
    return { key, title: `${operationName} · ${stepName}`, comparison };
  }).sort((a, b) => a.title.localeCompare(b.title, 'es'));

  return (
    <section className="mb-6 rounded-2xl border border-amber-400/20 bg-slate-900/70 p-4 sm:p-5" data-testid="operation-mode-progress">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-extrabold text-white sm:text-base"><Workflow className="h-4 w-4 text-amber-300" /> Seguimiento de Modo Operaciones</h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-400">Compara la primera partida registrada con la más reciente. El cambio es en puntos porcentuales de acierto.</p>
        </div>
        <Delta first={firstSession} latest={latestSession} />
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
        <SnapshotCell title="Primer registro" snapshot={firstSession} accent="violet" />
        <div className="hidden justify-center text-slate-500 sm:flex" aria-hidden="true">→</div>
        <SnapshotCell title="Partida más reciente" snapshot={latestSession} accent="cyan" />
      </div>

      <Section title="Comparación por operación" note="Aciertos ÷ ejercicios de cada operación">
        {operationRows.length ? (
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-4">
            {operationRows.map(({ key, label }) => <ComparisonCard key={key} title={label} comparison={operationProgress.get(key)!} category={`operation-${key}`} />)}
          </div>
        ) : <p className="rounded-xl border border-dashed border-slate-700 p-3 text-xs text-slate-400">No hay resultados por operación para comparar.</p>}
      </Section>

      <Section title="Diagnóstico por pasos" note="Aciertos ÷ intentos registrados en cada paso">
        {stepRows.length ? (
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
            {stepRows.map(({ key, title, comparison }) => <ComparisonCard key={key} title={title} comparison={comparison} category={`step-${key}`} />)}
          </div>
        ) : <p className="rounded-xl border border-dashed border-slate-700 p-3 text-xs text-slate-400">Las partidas no guardan diagnóstico por pasos; solo se puede comparar el resultado por operación.</p>}
      </Section>

      <p className="mt-4 text-[10px] leading-relaxed text-slate-500">Este modo registra operaciones y pasos del algoritmo, pero no desglose por tabla de multiplicar o cantidad de cifras. Los registros antiguos sin detalle de pasos solo permiten comparar el porcentaje general de la operación.</p>
    </section>
  );
};
