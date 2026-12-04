import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronUp, Clock3, History, Lightbulb, Puzzle, RotateCcw, Target, TrendingDown, XCircle } from 'lucide-react';
import { PlayerAccount, ProblemResultItem, RankingRow } from '../../types/ranking';
import { StudentAvatar } from '../StudentAvatar';
import { MIN_SAMPLE, PctBar, Segmented, SortTh, panelClass, pctCell, pctText, ratio, sortBy, useSort } from '../compare';

interface Props {
  rows: RankingRow[];
  playerAvatarMap: Map<string, PlayerAccount>;
  onSelectStudent: (name: string, ids: number[]) => void;
}

const OPERATIONS = [
  { value: '+', label: 'Suma' },
  { value: '\u2212', label: 'Resta' },
  { value: '\u00D7', label: 'Multiplicación' },
  { value: '\u00F7', label: 'División' }
];
const MODALITIES = [
  { value: 'keywords', label: 'Palabras clave' },
  { value: 'operation', label: 'Operaciones' },
  { value: 'complete', label: 'Completa' }
];
const modalityName = (value?: string) => MODALITIES.find(item => item.value === value)?.label || 'Sin modalidad';
const operationName = (value?: string) => OPERATIONS.find(item => item.value === value)?.label || value || '—';
const dateValue = (value?: string) => {
  if (!value) return 0;
  const match = value.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  const parsed = match ? new Date(Number(match[3]), Number(match[2]) - 1, Number(match[1])) : new Date(value);
  return Number.isNaN(parsed.getTime()) ? 0 : parsed.getTime();
};
const rowTimestamp = (row: RankingRow) => {
  const published = Date.parse(row.publishedAt || row.createdAt || '');
  if (Number.isFinite(published)) return published;
  const base = dateValue(row.date);
  const match = String(row.time || '').match(/(\d{1,2}):(\d{2})\s*(a\.?m\.?|p\.?m\.?)/i);
  if (!match) return base;
  let hour = Number(match[1]) % 12;
  if (match[3].toLowerCase().startsWith('p')) hour += 12;
  return base + (hour * 60 + Number(match[2])) * 60_000;
};
const formatDuration = (milliseconds: number) => {
  const seconds = Math.round(milliseconds / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} min`;
};
const accuracy = (correct: number, total: number) => total ? Math.round(correct / total * 100) : 0;
const OPERATION_COLORS: Record<string, string> = { '+': '#34d399', '−': '#60a5fa', '×': '#f472b6', '÷': '#fbbf24' };
// Reintento = el problema se volvió a plantear. Corregir un paso del cuaderno no cuenta.
function hasRetried(item: ProblemResultItem): boolean {
  if ((item.attemptCount || 0) > 1) return true;
  return (item.attempts || []).filter(attempt => attempt.stage !== 'solve').length > 1;
}
const identifiedFirst = (item: ProblemResultItem) => !!item.attempts?.find(attempt => attempt.stage === 'operation')?.correct;
// Las partidas guardadas antes marcaban como completado un fallo sin resolver.
const isSolved = (item: ProblemResultItem) => item.completed && !!item.attempts?.some(attempt => attempt.correct);
const studentKey = (row: RankingRow) => row.playerId ? `id:${row.playerId}` : `n:${row.name.trim().toLocaleLowerCase()}|${row.grade || ''}`;
const groupOf = (row: RankingRow) => row.group || row.groups?.map(item => item.name).join(', ') || '';
const hasDetail = (row: RankingRow) => row.setupMode === 'problems' && !!row.problemResults?.items?.length;
const csvCell = (value: unknown) => `"${String(value ?? '').replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`;

interface StudentSummary {
  key: string;
  name: string;
  grade: string;
  group: string;
  matches: RankingRow[];
  items: ProblemResultItem[];
  completed: number;
  firstCorrect: number;
  attempted: number;
  retries: number;
  averageMs: number;
  hardestOperation: string;
  lastMatch: RankingRow;
}

function stageLabel(stage: string): string {
  if (stage === 'keyword') return 'Comprensión del enunciado';
  if (stage === 'operation') return 'Identificación de operación';
  if (stage === 'solve') return 'Resolución del cálculo';
  return 'Respuesta';
}

function ProblemErrorCard({ item, studentName, modality }: { item: ProblemResultItem; studentName?: string; modality?: string }) {
  const firstWrong = item.attempts?.find(attempt => !attempt.correct);
  return <article className="rounded-xl border border-rose-500/15 bg-slate-950/65 p-3">
    <div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0 flex-1"><p className="text-sm font-semibold leading-relaxed text-slate-100">{item.problem || 'Enunciado no guardado'}</p>{studentName && <div className="mt-1 text-[10px] font-semibold text-cyan-200">{studentName}{modality ? ` · ${modalityName(modality)}` : ''}</div>}</div><span className="rounded-full border border-indigo-400/20 bg-indigo-400/10 px-2 py-1 text-[10px] font-bold text-indigo-200">{operationName(item.operation)}</span></div>
    {firstWrong ? <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2"><div className="rounded-lg border border-rose-500/15 bg-rose-500/[0.06] px-3 py-2"><div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-rose-300"><XCircle className="h-3.5 w-3.5" />Respuesta inicial · {stageLabel(firstWrong.stage)}</div><div className="mt-1 break-words text-sm font-semibold text-slate-100">{firstWrong.response || 'Sin respuesta'}</div></div><div className="rounded-lg border border-emerald-500/15 bg-emerald-500/[0.05] px-3 py-2"><div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-emerald-300"><CheckCircle2 className="h-3.5 w-3.5" />Respuesta esperada</div><div className="mt-1 break-words text-sm font-semibold text-slate-100">{firstWrong.expected || 'No registrada'}</div></div></div> : <p className="mt-2 text-xs text-amber-200">Requirió reintento; no se guardó el detalle de la respuesta incorrecta.</p>}
    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-slate-500"><span>{item.attempts?.filter(attempt => !attempt.correct).length || 1} error(es) registrado(s)</span>{hasRetried(item) && <span className="text-amber-300">Reintento usado</span>}{item.needsRetry && !hasRetried(item) && <span className="text-rose-300">Requiere reintento</span>}{isSolved(item) ? <span className="text-emerald-300">Resuelto al final</span> : <span className="text-rose-300">Sin completar</span>}{item.elapsedMs > 0 && <span>{formatDuration(item.elapsedMs)}</span>}</div>
  </article>;
}

export const ProblemasView: React.FC<Props> = ({ rows, playerAvatarMap, onSelectStudent }) => {
  const [modality, setModality] = useState('');
  const [operation, setOperation] = useState('');
  const [answerMode, setAnswerMode] = useState('');
  const [student, setStudent] = useState('');
  const [group, setGroup] = useState('');
  const [period, setPeriod] = useState('all');
  const [expandedName, setExpandedName] = useState<string | null>(null);
  const [section, setSection] = useState<'comparar' | 'alumnos' | 'evolucion' | 'errores'>('comparar');
  const [compareBy, setCompareBy] = useState<'modality' | 'group' | 'grade' | 'answer'>('modality');
  const { sort, toggle } = useSort({ key: 'accuracy', dir: 1 });
  const [allErrors, setAllErrors] = useState(false);
  const [allStudentErrors, setAllStudentErrors] = useState(false);

  const problemRows = useMemo(() => {
    const cutoff = period === 'all' ? 0 : Date.now() - Number(period) * 24 * 60 * 60 * 1000;
    return rows.filter(row => {
      const data = row.problemResults;
      if (!hasDetail(row) || !data) return false;
      if (modality && data.modality !== modality) return false;
      if (answerMode && data.answerMode !== answerMode) return false;
      if (student && studentKey(row) !== student) return false;
      if (group && groupOf(row) !== group) return false;
      if (cutoff && dateValue(row.date) < cutoff) return false;
      if (operation && !data.items?.some(item => item.operation === operation)) return false;
      return true;
    });
  }, [rows, modality, answerMode, student, group, period, operation]);

  const groups = useMemo(() => [...new Set(rows.filter(hasDetail).map(groupOf).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es')), [rows]);
  const students = useMemo(() => {
    const map = new Map<string, { name: string; grade: string }>();
    rows.filter(hasDetail).forEach(row => map.set(studentKey(row), { name: row.name, grade: row.grade || '' }));
    const list = [...map.entries()].map(([key, value]) => ({ key, ...value }));
    return list.map(item => ({ key: item.key, label: list.filter(other => other.name === item.name).length > 1 ? `${item.name} · ${item.grade || 'Sin grado'}` : item.name })).sort((a, b) => a.label.localeCompare(b.label, 'es'));
  }, [rows]);
  const withoutDetail = rows.filter(row => row.setupMode === 'problems' && !hasDetail(row)).length;

  const summaries = useMemo(() => {
    const map = new Map<string, StudentSummary>();
    problemRows.forEach(row => {
      const items = (row.problemResults?.items || []).filter(item => !operation || item.operation === operation);
      const key = studentKey(row);
      const current = map.get(key) || {
        key, name: row.name, grade: row.grade || '', group: row.group || row.groups?.map(item => item.name).join(', ') || '',
        matches: [], items: [], completed: 0, firstCorrect: 0, attempted: 0, retries: 0, averageMs: 0,
        hardestOperation: '—', lastMatch: row
      };
      current.matches.push(row);
      current.items.push(...items);
      current.completed += items.filter(isSolved).length;
      current.firstCorrect += items.filter(item => item.attempts?.length && item.firstTryCorrect).length;
      current.attempted += items.filter(item => item.attempts?.length).length;
      current.retries += items.filter(hasRetried).length;
      if (rowTimestamp(row) > rowTimestamp(current.lastMatch)) current.lastMatch = row;
      map.set(key, current);
    });
    return [...map.values()].map(summary => {
      const completedItems = summary.items.filter(isSolved);
      summary.averageMs = completedItems.length ? Math.round(completedItems.reduce((sum, item) => sum + item.elapsedMs, 0) / completedItems.length) : 0;
      const opStats = OPERATIONS.map(op => {
        const items = summary.items.filter(item => item.operation === op.value && item.attempts?.length);
        return { label: op.label, accuracy: accuracy(items.filter(item => item.firstTryCorrect).length, items.length), total: items.length };
      }).filter(item => item.total);
            if (opStats.length) {
        const lowestAccuracy = Math.min(...opStats.map(item => item.accuracy));
        const hardest = opStats.filter(item => item.accuracy === lowestAccuracy);
        summary.hardestOperation = lowestAccuracy === 100 ? 'Sin errores' : hardest.length > 1 ? `Empate: ${hardest.map(item => item.label).join(', ')}` : hardest[0].label;
      }
      return summary;
    }).sort((a, b) => accuracy(a.firstCorrect, a.attempted) - accuracy(b.firstCorrect, b.attempted) || b.retries - a.retries || a.name.localeCompare(b.name, 'es'));
  }, [problemRows, operation]);

  const allItems = problemRows.flatMap(row => (row.problemResults?.items || []).filter(item => !operation || item.operation === operation));
  const completedItems = allItems.filter(isSolved);
  const firstAttempted = allItems.filter(item => item.attempts?.length);
  const firstCorrect = firstAttempted.filter(item => item.firstTryCorrect).length;
  const retries = allItems.filter(hasRetried).length;
  const avgMs = completedItems.length ? completedItems.reduce((sum, item) => sum + item.elapsedMs, 0) / completedItems.length : 0;
  const completeRows = problemRows.filter(row => row.problemResults?.modality === 'complete');
  const completeItems = completeRows.flatMap(row => (row.problemResults?.items || []).filter(item => !operation || item.operation === operation));
  const identifyItems = completeItems.filter(item => item.attempts?.some(attempt => attempt.stage === 'operation'));
  const solveItems = completeItems.filter(item => item.solvingAttempted);
  const identifyTotals = { attempted: identifyItems.length, correct: identifyItems.filter(identifiedFirst).length };
  const solveTotals = { attempted: solveItems.length, correct: solveItems.filter(item => item.solvingCorrect).length };
  const firstErrors = firstAttempted.filter(item => !item.firstTryCorrect).length;
  const trend = useMemo(() => {
    const daily = new Map<string, { start: number; label: string; stats: Record<string, { correct: number; total: number }> }>();
    problemRows.forEach(row => {
      const timestamp = rowTimestamp(row);
      if (!timestamp) return;
      const date = new Date(timestamp);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      const entry = daily.get(key) || { start: new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime(), label: date.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' }), stats: {} };
      (row.problemResults?.items || []).filter(item => (!operation || item.operation === operation) && item.attempts?.length).forEach(item => {
        const op = OPERATIONS.find(candidate => candidate.value === item.operation)?.value;
        if (!op) return;
        entry.stats[op] ||= { correct: 0, total: 0 };
        entry.stats[op].total += 1;
        if (item.firstTryCorrect) entry.stats[op].correct += 1;
      });
      daily.set(key, entry);
    });
    const sorted = [...daily.values()].filter(day => Object.values(day.stats).some(stat => stat.total)).sort((a, b) => a.start - b.start);
    if (sorted.length <= 28) return sorted.map(day => ({ ...day, weekly: false }));
    const weekly = new Map<string, typeof sorted[number]>();
    sorted.forEach(day => {
      const date = new Date(day.start);
      const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate());
      monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
      const key = `${monday.getFullYear()}-${monday.getMonth()}-${monday.getDate()}`;
      const entry = weekly.get(key) || { start: monday.getTime(), label: `Sem. ${monday.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })}`, stats: {} };
      Object.entries(day.stats).forEach(([op, stat]) => {
        entry.stats[op] ||= { correct: 0, total: 0 };
        entry.stats[op].correct += stat.correct;
        entry.stats[op].total += stat.total;
      });
      weekly.set(key, entry);
    });
    return [...weekly.values()].sort((a, b) => a.start - b.start).map(week => ({ ...week, weekly: true }));
  }, [problemRows, operation]);
  const trendOperations = OPERATIONS.filter(op => trend.some(day => day.stats[op.value]?.total));
  const operationStats = OPERATIONS.map(op => {
    const items = firstAttempted.filter(item => item.operation === op.value);
    const correct = items.filter(item => item.firstTryCorrect).length;
    return { ...op, attempted: items.length, correct, errors: items.length - correct, accuracy: accuracy(correct, items.length) };
  }).filter(item => item.attempted).sort((a, b) => a.accuracy - b.accuracy || b.errors - a.errors);
  const modalityStats = MODALITIES.map(type => {
    const items = problemRows.filter(row => row.problemResults?.modality === type.value).flatMap(row => (row.problemResults?.items || []).filter(item => !operation || item.operation === operation));
    const attempted = items.filter(item => item.attempts?.length);
    const correct = attempted.filter(item => item.firstTryCorrect).length;
    return { ...type, attempted: attempted.length, correct, errors: attempted.length - correct, accuracy: accuracy(correct, attempted.length), retries: items.filter(hasRetried).length };
  }).filter(item => item.attempted);
  const errorExamples = problemRows.flatMap(row => (row.problemResults?.items || []).filter(item => !operation || item.operation === operation).filter(item => item.attempts?.some(attempt => !attempt.correct) || item.needsRetry).map(item => ({ item, studentName: row.name, modality: row.problemResults?.modality }))).sort((a, b) => (b.item.attempts?.filter(attempt => !attempt.correct).length || 0) - (a.item.attempts?.filter(attempt => !attempt.correct).length || 0));

  // Matriz comparativa: filas según la dimensión elegida, columnas por operación (primer intento).
  const rowKey = (row: RankingRow) => compareBy === 'modality' ? modalityName(row.problemResults?.modality)
    : compareBy === 'group' ? row.group || row.groups?.map(item => item.name).join(', ') || 'Sin grupo'
    : compareBy === 'grade' ? row.grade || 'Sin grado'
    : row.problemResults?.answerMode === 'write' ? 'Escribir' : row.problemResults?.answerMode === 'options' ? 'Opciones' : 'Sin registro';
  const matrixColumns = OPERATIONS.filter(op => !operation || op.value === operation);
  const tally = (items: ProblemResultItem[]) => {
    const tried = items.filter(item => item.attempts?.length);
    return { correct: tried.filter(item => item.firstTryCorrect).length, total: tried.length };
  };
  const matrix = [...new Set(problemRows.map(rowKey))].sort((a, b) => a.localeCompare(b, 'es', { numeric: true })).map(name => {
    const items = problemRows.filter(row => rowKey(row) === name).flatMap(row => (row.problemResults?.items || []).filter(item => !operation || item.operation === operation));
    const completed = items.filter(isSolved);
    return {
      name,
      cells: matrixColumns.map(op => ({ key: op.value as string, ...tally(items.filter(item => item.operation === op.value)) })),
      overall: tally(items),
      retries: items.filter(hasRetried).length,
      averageMs: completed.length ? completed.reduce((sum, item) => sum + item.elapsedMs, 0) / completed.length : null
    };
  });

  const sortedSummaries = sortBy<StudentSummary>(summaries, sort, (summary, key) => key === 'name' ? summary.name
    : key === 'attempted' ? summary.attempted
    : key === 'errors' ? summary.attempted - summary.firstCorrect
    : key === 'time' ? (summary.completed ? summary.averageMs : null)
    : key === 'last' ? rowTimestamp(summary.lastMatch)
    : ratio(summary.firstCorrect, summary.attempted));

  // Una fila por problema, respetando los filtros activos.
  const exportView = () => {
    const header = ['Alumno', 'Grado', 'Grupo', 'Fecha', 'Hora', 'Modalidad', 'Respuesta', 'Operación', 'Problema', 'Correcto al primer intento', 'Resuelto', 'Reintento', 'Tiempo (s)', 'Primera respuesta incorrecta', 'Respuesta esperada'];
    const lines = problemRows.flatMap(row => (row.problemResults?.items || []).filter(item => !operation || item.operation === operation).map(item => {
      const wrong = item.attempts?.find(attempt => !attempt.correct);
      return [row.name, row.grade, groupOf(row), row.date, row.time, modalityName(row.problemResults?.modality), row.problemResults?.answerMode === 'write' ? 'Escribir' : 'Opciones', operationName(item.operation), item.problem, item.firstTryCorrect ? 'Sí' : 'No', isSolved(item) ? 'Sí' : 'No', hasRetried(item) ? 'Sí' : 'No', Math.round((item.elapsedMs || 0) / 1000), wrong?.response || '', wrong?.expected || ''].map(csvCell).join(',');
    }));
    const url = URL.createObjectURL(new Blob(['\uFEFF' + [header.map(csvCell).join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `math-attack-problemas-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const cards = [
    { label: 'Problemas completados', value: completedItems.length, icon: Puzzle, color: 'text-cyan-300' },
    { label: 'Precisión al primer intento', value: firstAttempted.length ? `${accuracy(firstCorrect, firstAttempted.length)}%` : '—', icon: Target, color: 'text-emerald-300' },
    { label: 'Problemas con reintento', value: retries, icon: RotateCcw, color: 'text-amber-300' },
    { label: 'Tiempo promedio', value: completedItems.length ? formatDuration(avgMs) : '—', icon: Clock3, color: 'text-indigo-300' },
    { label: 'Fallos al primer intento', value: firstErrors, icon: AlertTriangle, color: 'text-rose-300' }
  ];

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h2 className="text-xl font-bold text-slate-100">Ranking de Problemas</h2><p className="mt-1 text-sm text-slate-400">Resultados del modo de problemas, separados de las partidas de operaciones.</p></div>
        <span className="text-xs text-slate-500">{problemRows.length} {problemRows.length === 1 ? 'partida' : 'partidas'} · {summaries.length} alumnos</span>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-6">
        <select value={modality} onChange={event => setModality(event.target.value)} className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-slate-200"><option value="">Todas las modalidades</option>{MODALITIES.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}</select>
        <select value={operation} onChange={event => setOperation(event.target.value)} className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-slate-200"><option value="">Todas las operaciones</option>{OPERATIONS.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}</select>
        <select value={answerMode} onChange={event => setAnswerMode(event.target.value)} className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-slate-200"><option value="">Todas las respuestas</option><option value="options">Opciones</option><option value="write">Escribir</option></select>
        <select value={student} onChange={event => setStudent(event.target.value)} className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-slate-200"><option value="">Todos los alumnos</option>{students.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}</select>
        <select value={group} onChange={event => setGroup(event.target.value)} className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-slate-200"><option value="">Todos los grupos</option>{groups.map(name => <option key={name} value={name}>{name}</option>)}</select>
        <select value={period} onChange={event => setPeriod(event.target.value)} className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-slate-200"><option value="all">Todo el periodo</option><option value="7">Últimos 7 días</option><option value="30">Últimos 30 días</option><option value="90">Últimos 90 días</option></select>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] text-slate-500">{withoutDetail > 0 ? `${withoutDetail} ${withoutDetail === 1 ? 'partida sin detalle no se incluye' : 'partidas sin detalle no se incluyen'}.` : ''}</span>
        <button type="button" disabled={!problemRows.length} onClick={exportView} className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-300 disabled:opacity-40">Exportar esta vista (CSV)</button>
      </div>

      <div className="cmp-cards grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {cards.map(card => { const Icon = card.icon; return <article key={card.label} className="rounded-2xl border border-cyan-500/15 bg-slate-900/80 p-4 shadow-lg shadow-black/10"><div className="flex items-center justify-between"><span className="text-xs font-medium text-slate-400">{card.label}</span><Icon className={`h-4 w-4 ${card.color}`} /></div><div className={`mt-3 text-2xl font-extrabold tabular-nums ${card.color}`}>{card.value}</div></article>; })}
      </div>

      <Segmented<'comparar' | 'alumnos' | 'evolucion' | 'errores'> value={section} onChange={setSection} options={[{ value: 'comparar', label: 'Comparar' }, { value: 'alumnos', label: `Alumnos (${summaries.length})` }, { value: 'evolucion', label: 'Evolución' }, { value: 'errores', label: `Errores (${errorExamples.length})` }]} />

      {section === 'comparar' && <div className="space-y-5">
        <section className={`${panelClass} overflow-hidden`}>
          <div className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div><h3 className="text-sm font-extrabold text-white">Matriz comparativa</h3><p className="mt-1 text-xs text-slate-500">Precisión al primer intento. Borde punteado: menos de {MIN_SAMPLE} problemas.</p></div>
            <Segmented<'modality' | 'group' | 'grade' | 'answer'> value={compareBy} onChange={setCompareBy} options={[{ value: 'modality', label: 'Modalidad' }, { value: 'group', label: 'Grupo' }, { value: 'grade', label: 'Grado' }, { value: 'answer', label: 'Tipo de respuesta' }]} />
          </div>
          <div className="overflow-x-auto"><table className="cmp-table w-full min-w-[760px] text-left text-xs">
            <thead className="bg-slate-950/70 text-[11px] uppercase tracking-wide text-slate-400"><tr><th className="px-4 py-3">Comparar</th>{matrixColumns.map(op => <th key={op.value} className="px-2 py-3 text-center">{op.label}</th>)}<th className="px-2 py-3 text-center">Global</th><th className="px-3 py-3 text-right">Reintentos</th><th className="px-4 py-3 text-right">Tiempo promedio</th></tr></thead>
            <tbody className="divide-y divide-slate-800/70">
              {matrix.map(line => <tr key={line.name} className="hover:bg-slate-800/30">
                <td className="px-4 py-2 text-sm font-bold text-slate-100">{line.name}</td>
                {[...line.cells, { key: 'global', ...line.overall }].map(cell => { const pct = ratio(cell.correct, cell.total); return <td key={cell.key} className={`px-1.5 py-1.5 ${cell.key === 'global' ? 'border-l border-slate-800' : ''}`}><div className={`rounded-lg border px-2 py-1.5 text-center ${pctCell(pct)} ${cell.total && cell.total < MIN_SAMPLE ? 'border-dashed opacity-60' : ''}`}><div className={`font-mono text-sm font-extrabold ${pctText(pct)}`}>{pct === null ? '—' : `${pct}%`}</div><div className="font-mono text-[10px] text-slate-400">{cell.total ? `${cell.correct}/${cell.total}` : 'Sin datos'}</div></div></td>; })}
                <td className="px-3 py-2 text-right font-mono text-amber-300">{line.retries}</td>
                <td className="px-4 py-2 text-right font-mono text-slate-300">{line.averageMs === null ? '—' : formatDuration(line.averageMs)}</td>
              </tr>)}
              {!matrix.length && <tr><td colSpan={matrixColumns.length + 4} className="px-4 py-10 text-center text-slate-500">No hay resultados de Problemas para esos filtros.</td></tr>}
            </tbody>
          </table></div>
        </section>
      {operationStats.length > 0 && <section className="rounded-2xl border border-rose-500/15 bg-slate-900/70 p-4 sm:p-5">
        <div className="flex items-center gap-2"><TrendingDown className="h-4 w-4 text-rose-300" /><h3 className="text-sm font-extrabold text-white">¿En qué operación fallan más?</h3></div>
        <p className="mt-1 text-xs text-slate-500">Precisión al primer intento. El denominador se muestra para comparar muestras y no solo porcentajes.</p>
        <div className="cmp-cards mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">{operationStats.map(item => <article key={item.value} className={`rounded-xl border p-3 ${item.accuracy < 100 && item.accuracy === operationStats[0].accuracy ? 'border-rose-400/25 bg-rose-500/[0.06]' : 'border-slate-800 bg-slate-950/55'}`}>
          <div className="flex items-center justify-between gap-2"><span className="text-sm font-bold text-slate-100">{item.label}</span>{operationStats.length > 1 && item.accuracy < 100 && item.accuracy === operationStats[0].accuracy && <span className="rounded-full bg-rose-500/10 px-2 py-0.5 text-[9px] font-bold uppercase text-rose-200">{operationStats[1].accuracy === item.accuracy ? 'Empate: más difícil' : 'Más difícil'}</span>}</div>
          <div className="mt-3 flex items-baseline justify-between"><strong className={`text-xl font-extrabold ${item.accuracy < 50 ? 'text-rose-200' : item.accuracy < 75 ? 'text-amber-200' : 'text-emerald-200'}`}>{item.accuracy}%</strong><span className="text-[10px] text-slate-500">{item.correct}/{item.attempted} correctos</span></div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-800"><div className={`h-full rounded-full ${item.accuracy < 50 ? 'bg-rose-400' : item.accuracy < 75 ? 'bg-amber-400' : 'bg-emerald-400'}`} style={{ width: `${item.accuracy}%` }} /></div>
          <div className="mt-2 text-[10px] text-slate-400"><b className="text-rose-200">{item.errors}</b> fallos iniciales de {item.attempted}</div>
        </article>)}</div>
      </section>}
      {modalityStats.length > 0 && <section className="rounded-2xl border border-indigo-500/15 bg-slate-900/70 p-4 sm:p-5">
        <div className="flex items-center gap-2"><Lightbulb className="h-4 w-4 text-indigo-300" /><h3 className="text-sm font-extrabold text-white">Dificultad según la modalidad</h3></div>
        <p className="mt-1 text-xs text-slate-500">Compara el primer intento entre modalidades; Completa desglosa identificar y resolver por separado.</p>
        <div className="cmp-cards mt-3 grid grid-cols-1 gap-2 md:grid-cols-3">{modalityStats.map(item => <article key={item.value} className="rounded-xl border border-slate-800 bg-slate-950/50 p-3"><div className="flex items-center justify-between gap-2"><span className="text-xs font-bold text-slate-200">{item.label}</span><b className="text-cyan-200">{item.accuracy}%</b></div><div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-800"><div className={`h-full rounded-full ${item.accuracy < 50 ? 'bg-rose-400' : item.accuracy < 75 ? 'bg-amber-400' : 'bg-emerald-400'}`} style={{ width: `${item.accuracy}%` }} /></div><div className="mt-1.5 flex justify-between text-[10px] text-slate-500"><span>{item.correct}/{item.attempted} aciertos iniciales</span><span>{item.retries} reintentos</span></div></article>)}</div>
        {completeRows.length > 0 && <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2"><div className="rounded-xl border border-indigo-500/20 bg-indigo-500/[0.05] p-3"><div className="text-[10px] font-bold uppercase text-indigo-200">Completa · Identificar la operación</div><div className="mt-1 text-lg font-extrabold text-indigo-100">{accuracy(identifyTotals.correct, identifyTotals.attempted)}%</div><div className="text-[10px] text-slate-500">{identifyTotals.correct}/{identifyTotals.attempted} correctos</div></div><div className="rounded-xl border border-cyan-500/20 bg-cyan-500/[0.05] p-3"><div className="text-[10px] font-bold uppercase text-cyan-200">Completa · Resolver el cálculo</div><div className="mt-1 text-lg font-extrabold text-cyan-100">{accuracy(solveTotals.correct, solveTotals.attempted)}%</div><div className="text-[10px] text-slate-500">{solveTotals.correct}/{solveTotals.attempted} correctos</div></div></div>}
      </section>}
      </div>}

      {section === 'alumnos' && (
      <div className="overflow-hidden rounded-2xl border border-cyan-500/20 bg-slate-900/70">
        <div className="overflow-x-auto"><table className="cmp-table w-full min-w-[900px] text-left text-sm"><thead className="bg-slate-950/70 text-[11px] text-slate-400"><tr><SortTh label="Alumno" sortKey="name" sort={sort} onSort={toggle} className="pl-4" /><SortTh label="Intentados / resueltos" sortKey="attempted" sort={sort} onSort={toggle} firstDir={-1} /><SortTh label="Precisión inicial" sortKey="accuracy" sort={sort} onSort={toggle} /><SortTh label="Fallos / reintentos" sortKey="errors" sort={sort} onSort={toggle} firstDir={-1} /><th className="px-4 py-3 font-bold uppercase tracking-wide">Operación más difícil</th><SortTh label="Tiempo promedio" sortKey="time" sort={sort} onSort={toggle} firstDir={-1} /><SortTh label="Última partida" sortKey="last" sort={sort} onSort={toggle} firstDir={-1} /><th className="px-4 py-3"></th></tr></thead>
          <tbody className="divide-y divide-slate-800/80">{sortedSummaries.map(summary => {
            const expanded = expandedName === summary.key;
            const avatar = playerAvatarMap.get(summary.name.trim().toLocaleLowerCase());
            const modalities = [...new Set(summary.matches.map(row => row.problemResults?.modality).filter(Boolean))] as string[];
            const modalityStats = MODALITIES.map(type => { const items = summary.matches.filter(row => row.problemResults?.modality === type.value).flatMap(row => (row.problemResults?.items || []).filter(item => !operation || item.operation === operation)); const attempted = items.filter(item => item.attempts?.length); return { ...type, completed: items.filter(isSolved).length, attempted: attempted.length, first: attempted.filter(item => item.firstTryCorrect).length, retries: items.filter(hasRetried).length }; }).filter(item => item.attempted);
            const operationStats = OPERATIONS.map(op => { const items = summary.items.filter(item => item.operation === op.value && item.attempts?.length); const correct = items.filter(item => item.firstTryCorrect).length; return { ...op, count: items.length, correct, errors: items.length - correct, accuracy: accuracy(correct, items.length), completed: items.filter(isSolved).length }; }).filter(item => item.count).sort((a, b) => a.accuracy - b.accuracy);
            const studentCompleteItems = summary.matches.filter(row => row.problemResults?.modality === 'complete').flatMap(row => (row.problemResults?.items || []).filter(item => !operation || item.operation === operation));
            const studentIdentification = studentCompleteItems.filter(item => item.attempts?.some(attempt => attempt.stage === 'operation'));
            const studentSolving = studentCompleteItems.filter(item => item.solvingAttempted);
            const studentErrorList = summary.items.filter(item => item.attempts?.some(attempt => !attempt.correct) || item.needsRetry);
            const studentErrors = allStudentErrors ? studentErrorList : studentErrorList.slice(0, 8);
            return <React.Fragment key={summary.key}><tr onClick={() => { setExpandedName(expanded ? null : summary.key); setAllStudentErrors(false); }} className="cursor-pointer text-slate-300 transition-colors hover:bg-slate-800/60"><td className="px-4 py-3"><div className="flex items-center gap-3"><StudentAvatar name={summary.name} avatarConfig={avatar?.avatar} size={34} /><div><div className="font-semibold text-slate-100">{summary.name}</div><div className="text-xs text-slate-500">{summary.grade || 'Sin grado'}{summary.group ? ` · ${summary.group}` : ''}</div></div></div></td><td className="px-4 py-3 font-semibold text-cyan-200">{summary.attempted} / {summary.completed}</td><td className="w-[170px] px-4 py-3"><PctBar pct={ratio(summary.firstCorrect, summary.attempted)} detail={`${summary.firstCorrect}/${summary.attempted}`} /></td><td className="px-4 py-3 text-rose-200">{summary.attempted - summary.firstCorrect} <span className="text-amber-300">/ {summary.retries}</span></td><td className="px-4 py-3">{summary.hardestOperation}</td><td className="px-4 py-3">{summary.completed ? formatDuration(summary.averageMs) : '—'}</td><td className="px-4 py-3 text-xs">{summary.lastMatch.date} · {summary.lastMatch.time}</td><td className="px-4 py-3"><div className="cmp-row flex items-center gap-2"><button type="button" onClick={event => { event.stopPropagation(); onSelectStudent(summary.name, rows.filter(row => row.setupMode === 'problems' && studentKey(row) === summary.key).map(row => row.id)); }} title="Ver y eliminar partidas" aria-label="Ver historial del alumno" className="inline-flex items-center gap-1 rounded-lg border border-rose-500/25 px-2 py-1.5 text-[10px] font-semibold text-rose-300 hover:bg-rose-500/10"><History className="h-3.5 w-3.5" /><span>Historial</span></button>{expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}</div></td></tr>
                            {expanded && <tr><td colSpan={8} className="bg-slate-950/55 px-4 py-5 sm:px-5">
                <div className="sticky left-4 w-[calc(100vw-4.5rem)] space-y-5 lg:static lg:w-auto">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div><div className="text-[10px] font-bold uppercase tracking-widest text-cyan-300">Diagnóstico individual</div><h4 className="mt-1 text-base font-extrabold text-white">{summary.name} <span className="font-medium text-slate-400">· {summary.grade || 'Sin grado'}</span></h4></div>
                    <div className="flex flex-wrap gap-2 text-[10px]"><span className="rounded-full border border-slate-700 px-2.5 py-1 text-slate-400">{summary.matches.length} partidas</span><span className="rounded-full border border-rose-400/20 bg-rose-500/[0.06] px-2.5 py-1 text-rose-200">{summary.attempted - summary.firstCorrect} fallos iniciales</span><span className="rounded-full border border-amber-400/20 bg-amber-500/[0.05] px-2.5 py-1 text-amber-200">{summary.retries} reintentos</span></div>
                  </div>
                  <div><div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">Resultados por modalidad</div><div className="grid grid-cols-1 gap-2 md:grid-cols-3">{modalityStats.map(item => <div key={item.value} className="rounded-xl border border-cyan-500/15 bg-slate-900 p-3"><div className="flex justify-between gap-2"><span className="font-semibold text-cyan-100">{item.label}</span><b className="text-cyan-200">{accuracy(item.first, item.attempted)}%</b></div><div className="mt-1 text-[11px] text-slate-400">{item.first}/{item.attempted} correctos al inicio</div><div className="text-[10px] text-slate-500">{item.retries} problemas con reintento</div></div>)}</div></div>
                  <div><div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">Precisión inicial por operación</div><div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">{operationStats.map(item => <div key={item.value} className="rounded-xl border border-slate-800 bg-slate-900 p-3"><div className="flex items-center justify-between gap-2"><span className="font-semibold text-slate-200">{item.label}</span><b className={item.accuracy < 50 ? 'text-rose-200' : item.accuracy < 75 ? 'text-amber-200' : 'text-emerald-200'}>{item.accuracy}%</b></div><div className="mt-1 text-[11px] text-slate-400">{item.errors} fallos iniciales · {item.completed} resueltos</div><div className="text-[10px] text-slate-500">{item.count} intentados</div></div>)}</div></div>
                  {studentCompleteItems.length > 0 && <div className="grid grid-cols-1 gap-2 sm:grid-cols-2"><div className="rounded-xl border border-indigo-500/20 bg-indigo-500/5 p-3 text-sm text-indigo-100">Completa · Identificación de operación: <b>{accuracy(studentIdentification.filter(identifiedFirst).length, studentIdentification.length)}%</b> <span className="text-xs text-slate-500">({studentIdentification.filter(identifiedFirst).length}/{studentIdentification.length})</span></div><div className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-3 text-sm text-cyan-100">Completa · Resolución del cuaderno: <b>{accuracy(studentSolving.filter(item => item.solvingCorrect).length, studentSolving.length)}%</b> <span className="text-xs text-slate-500">({studentSolving.filter(item => item.solvingCorrect).length}/{studentSolving.length})</span></div></div>}
                  <div><div className="mb-2 flex flex-wrap items-center justify-between gap-2"><div><div className="flex items-center gap-2"><AlertTriangle className="h-4 w-4 text-rose-300" /><h5 className="text-xs font-extrabold uppercase tracking-wide text-slate-200">Respuestas que debe practicar</h5></div><p className="mt-1 text-[10px] text-slate-500">Primera respuesta incorrecta frente a la respuesta esperada.</p></div><span className="text-[10px] text-slate-500">{studentErrors.length} de {studentErrorList.length}{studentErrorList.length > 8 && <button type="button" onClick={() => setAllStudentErrors(value => !value)} className="ml-2 font-semibold text-cyan-300 underline">{allStudentErrors ? 'Ver menos' : 'Ver todos'}</button>}</span></div>{studentErrors.length ? <div className="grid grid-cols-1 gap-2 xl:grid-cols-2">{studentErrors.map((item, index) => <ProblemErrorCard key={`${item.problemId}-${index}`} item={item} />)}</div> : <div className="rounded-xl border border-emerald-500/15 bg-emerald-500/[0.04] p-4 text-center text-xs text-emerald-200">No hay respuestas incorrectas registradas en estos filtros.</div>}</div>
                  <div className="rounded-xl border border-cyan-500/10 bg-cyan-500/[0.03] px-3 py-2.5 text-[10px] leading-relaxed text-slate-500"><Lightbulb className="mr-1 inline h-3.5 w-3.5 text-cyan-300" />La precisión usa problemas intentados y primera respuesta. Los reintentos se cuentan aparte para no inflar el rendimiento.</div>
                </div>
              </td></tr>}
            </React.Fragment>;
          })}{summaries.length === 0 && <tr><td colSpan={8} className="px-4 py-12 text-center text-slate-500">No hay resultados de Problemas para esos filtros.</td></tr>}</tbody>
        </table></div>
      </div>
      )}

      {section === 'evolucion' && (trend.length > 0 ? <>
      {trend.length > 0 && <section className="rounded-2xl border border-cyan-500/15 bg-slate-900/70 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-2"><div><div className="flex items-center gap-2"><Target className="h-4 w-4 text-cyan-300" /><h3 className="text-sm font-extrabold text-white">Evolución de precisión por operación</h3></div><p className="mt-1 text-xs text-slate-500">Porcentaje de aciertos en el primer intento. Cada punto incluye el tamaño de muestra (n); al ampliar el periodo, los datos se agrupan por semana.</p></div><span className="rounded-full border border-slate-700 px-2.5 py-1 text-[10px] text-slate-400">{trend.length} {trend[0]?.weekly ? (trend.length === 1 ? 'semana' : 'semanas') : (trend.length === 1 ? 'día' : 'días')}</span></div>
        <div className="mt-3 overflow-x-auto"><svg viewBox="0 0 800 270" role="img" aria-label="Gráfica de evolución de la precisión al primer intento por operación" className="h-56 min-w-[600px] w-full sm:h-64">
          {[0, 25, 50, 75, 100].map(value => { const y = 218 - value * 1.8; return <g key={value}><line x1="48" x2="786" y1={y} y2={y} stroke="#334155" strokeDasharray={value === 0 ? undefined : '3 5'} strokeWidth="1" /><text x="38" y={y + 4} textAnchor="end" fill="#94a3b8" fontSize="10">{value}%</text></g>; })}
          {trend.map((day, index) => { const x = trend.length === 1 ? 417 : 52 + index * (728 / (trend.length - 1)); return <g key={day.start}><text x={x} y="242" textAnchor="middle" fill="#94a3b8" fontSize="9">{day.label}</text>{trendOperations.map(op => { const stat = day.stats[op.value]; if (!stat?.total) return null; const y = 218 - accuracy(stat.correct, stat.total) * 1.8; return <g key={op.value}><title>{`${day.label} · ${op.label}: ${accuracy(stat.correct, stat.total)}% (${stat.correct}/${stat.total}; n=${stat.total})`}</title><circle cx={x} cy={y} r="5" fill={OPERATION_COLORS[op.value]} stroke="#0f172a" strokeWidth="2" /></g>; })}</g>; })}
          {trendOperations.map(op => { const points = trend.map((day, index) => { const stat = day.stats[op.value]; if (!stat?.total) return null; const x = trend.length === 1 ? 417 : 52 + index * (728 / (trend.length - 1)); return `${x},${218 - accuracy(stat.correct, stat.total) * 1.8}`; }).filter(Boolean); return points.length > 1 ? <polyline key={op.value} points={points.join(' ')} fill="none" stroke={OPERATION_COLORS[op.value]} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" /> : null; })}
        </svg></div>
        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-2">{trendOperations.map(op => { const totals = trend.reduce((acc, day) => ({ correct: acc.correct + (day.stats[op.value]?.correct || 0), total: acc.total + (day.stats[op.value]?.total || 0) }), { correct: 0, total: 0 }); return <div key={op.value} className="flex items-center gap-2 text-[11px] text-slate-300"><span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: OPERATION_COLORS[op.value] }} /><span>{op.label}</span><b style={{ color: OPERATION_COLORS[op.value] }}>{accuracy(totals.correct, totals.total)}%</b><span className="text-slate-500">({totals.correct}/{totals.total}, n={totals.total})</span></div>; })}</div>
      </section>}
      </> : <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/50 p-10 text-center text-sm text-slate-500">Aún no hay intentos para graficar con estos filtros.</div>)}

      {section === 'errores' && (errorExamples.length > 0 ? <>
        {errorExamples.length > 0 && <section className="rounded-2xl border border-amber-500/15 bg-slate-900/60 p-4 sm:p-5">
        <div className="flex items-center gap-2"><AlertTriangle className="h-4 w-4 text-amber-300" /><h3 className="text-sm font-extrabold text-white">Ejemplos de errores registrados</h3></div>
        <p className="mt-1 text-xs text-slate-500">Respuesta inicial incorrecta y respuesta esperada. Primero los de más errores.</p>
        <div className="mt-3 grid grid-cols-1 gap-2 xl:grid-cols-2">{(allErrors ? errorExamples : errorExamples.slice(0, 12)).map((item, index) => <ProblemErrorCard key={`${item.item.problemId}-${item.studentName}-${index}`} item={item.item} studentName={item.studentName} modality={item.modality} />)}</div>
        {errorExamples.length > 12 && <div className="mt-3 text-center"><button type="button" onClick={() => setAllErrors(value => !value)} className="rounded-xl border border-amber-500/30 px-3 py-2 text-xs font-semibold text-amber-200">{allErrors ? 'Ver solo 12' : `Ver los ${errorExamples.length} errores`}</button></div>}
      </section>}
      </> : <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/50 p-10 text-center text-sm text-slate-500">No hay respuestas incorrectas registradas con estos filtros.</div>)}
    </section>
  );
};
