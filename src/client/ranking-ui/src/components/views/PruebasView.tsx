import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { RankingRow } from '../../types/ranking';
import { StudentAvatar } from '../StudentAvatar';
import { Printer, Download, ChevronLeft, Calendar, FileText, CheckCircle2, XCircle, Clock } from 'lucide-react';

function rankingTimestamp(row: RankingRow): number | null {
  const exact = Date.parse(row.publishedAt || row.createdAt || '');
  if (Number.isFinite(exact)) return exact;

  // Los registros anteriores guardan la fecha como dd/mm/aaaa y la hora en español.
  const match = String(row.date || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) {
    const parsed = Date.parse(row.date || '');
    return Number.isFinite(parsed) ? parsed : null;
  }
  const [, day, month, year] = match;
  const time = String(row.time || '').trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(a\.?\s*m\.?|p\.?\s*m\.?)?$/i);
  let hours = time ? Number(time[1]) : 12;
  if (time?.[4]) {
    const isPm = /^p/i.test(time[4]);
    hours = (hours % 12) + (isPm ? 12 : 0);
  }
  return new Date(Number(year), Number(month) - 1, Number(day), hours, time ? Number(time[2]) : 0, Number(time?.[3] || 0)).getTime();
}

function rankingDateKey(row: RankingRow): string {
  const timestamp = rankingTimestamp(row);
  return timestamp === null ? row.date || 'Sin fecha' : new Date(timestamp).toLocaleDateString('es-MX');
}

function accuracy(row: RankingRow): number {
  const stored = Number(row.pct);
  if (row.pct !== undefined && row.pct !== null && Number.isFinite(stored)) return stored;
  const total = Number(row.total) || Number(row.correct || 0) + Number(row.wrong || 0) + Number(row.timeout || 0);
  return total > 0 ? (Number(row.correct || 0) / total) * 100 : 0;
}

function compareResults(a: RankingRow, b: RankingRow): number {
  return accuracy(b) - accuracy(a)
    || (Number(b.score) || 0) - (Number(a.score) || 0)
    || a.name.localeCompare(b.name, 'es');
}

const OPERATION_ORDER = ['mult', 'add', 'sub', 'div'];

function operationRank(operation: string): number {
  const normalized = operation.trim().toLocaleLowerCase();
  if (['×', 'Ã—', 'mult', 'multiplication', 'multiplicación'].includes(normalized)) return 0;
  if (['+', 'add', 'suma'].includes(normalized)) return 1;
  if (['−', '-', 'âˆ’', 'sub', 'subtract', 'resta'].includes(normalized)) return 2;
  if (['÷', 'Ã·', 'div', 'division', 'división'].includes(normalized)) return 3;
  return OPERATION_ORDER.length;
}

function compareOperations(a: string, b: string): number {
  return operationRank(a) - operationRank(b)
    || a.localeCompare(b, 'es', { numeric: true });
}

function compareTableNumbers(a: string, b: string): number {
  const numberA = Number(a);
  const numberB = Number(b);
  if (Number.isFinite(numberA) && Number.isFinite(numberB)) return numberA - numberB;
  return a.localeCompare(b, 'es', { numeric: true });
}

function isMultiplicationOperation(operation: string): boolean {
  return operationRank(operation) === 0;
}

function multiplicationTableKey(question: { question: string; table?: string | number }): string {
  if (question.table !== undefined && question.table !== null && question.table !== '') return String(question.table);
  return question.question.match(/^\s*(-?\d+)\s*[×x]/i)?.[1] ?? 'Otros';
}

function groupMultiplicationQuestions<T extends { question: string; table?: string | number }>(questions: T[]): Array<[string, T[]]> {
  const groups = new Map<string, T[]>();
  for (const question of questions) {
    const table = multiplicationTableKey(question);
    if (!groups.has(table)) groups.set(table, []);
    groups.get(table)!.push(question);
  }
  return [...groups.entries()].sort(([a], [b]) => compareTableNumbers(a, b));
}

interface ExerciseBarGroup {
  key: string;
  operation: string;
  category: string;
  correct: number;
  wrong: number;
  timeout: number;
  total: number;
  exercises: Record<'correct' | 'wrong' | 'timeout', string[]>;
}

function operationLabel(operation: string): string {
  return ['Multiplicación', 'Suma', 'Resta', 'División'][operationRank(operation)] || `Operación ${operation}`;
}

function numbersInQuestion(question: string): string[] {
  return question.match(/\d+/g) || [];
}

function getExerciseBarGroups(row: RankingRow): ExerciseBarGroup[] {
  const detail = Object.entries(row.questionDetail || {}).filter(([, questions]) => questions.length > 0).sort(([a], [b]) => compareOperations(a, b));
  const bars: ExerciseBarGroup[] = [];
  for (const [operation, questions] of detail) {
    const addGroup = (category: string, items: typeof questions) => bars.push({
      key: `${operation}-${category}`,
      operation: operationLabel(operation),
      category,
      correct: items.filter((item) => item.status === 'correct').length,
      wrong: items.filter((item) => item.status === 'wrong').length,
      timeout: items.filter((item) => item.status === 'timeout').length,
      total: items.length,
      exercises: {
        correct: items.filter((item) => item.status === 'correct').map((item) => item.question),
        wrong: items.filter((item) => item.status === 'wrong').map((item) => item.question),
        timeout: items.filter((item) => item.status === 'timeout').map((item) => item.question),
      },
    });
    if (isMultiplicationOperation(operation)) {
      for (const [table, items] of groupMultiplicationQuestions(questions)) addGroup(`Tabla ${table}`, items);
    } else if (operationRank(operation) === 1 || operationRank(operation) === 2) {
      const byDigits = new Map(['1', '2', '3', '4'].map((digits) => [digits, [] as typeof questions]));
      for (const question of questions) {
        const digitCount = Math.min(4, Math.max(1, ...numbersInQuestion(question.question).map((value) => value.length)));
        byDigits.get(String(digitCount))!.push(question);
      }
      for (const [digits, items] of byDigits) addGroup(`${digits} cifra${digits === '1' ? '' : 's'}`, items);
    } else if (operationRank(operation) === 3) {
      const byDividend = new Map<string, typeof questions>();
      for (const question of questions) {
        const dividend = numbersInQuestion(question.question)[0] || 'Sin dato';
        if (!byDividend.has(dividend)) byDividend.set(dividend, []);
        byDividend.get(dividend)!.push(question);
      }
      for (const [dividend, items] of [...byDividend].sort(([a], [b]) => compareTableNumbers(a, b))) addGroup(`Dividendo ${dividend}`, items);
    } else {
      addGroup('Ejercicios', questions);
    }
  }
  return bars;
}
const ExerciseBars: React.FC<{ row: RankingRow; heading?: string }> = ({ row, heading }) => {
  const groups = getExerciseBarGroups(row);
  const [activeBarDetail, setActiveBarDetail] = useState<{ groupKey: string; status: 'correct' | 'wrong' | 'timeout'; left: number; top: number } | null>(null);
  const hideBarDetailTimer = useRef<number | null>(null);
  if (!groups.length) return <div className="py-6 text-center text-xs text-slate-500">Este registro no guarda el detalle necesario para agrupar por tablas, cifras y dividendos.</div>;
  const operationGroups = [...new Set(groups.map((group) => group.operation))].sort((a, b) => compareOperations(a, b));
  const maxTotal = Math.max(1, ...groups.map((group) => group.total));
  const scaleStep = maxTotal <= 5 ? 1 : maxTotal <= 20 ? 5 : Math.ceil((maxTotal / 4) / 5) * 5;
  const scaleMax = Math.ceil(maxTotal / scaleStep) * scaleStep;
  const ticks: number[] = [];
  for (let value = 0; value <= scaleMax; value += scaleStep) ticks.push(value);
  const plotHeight = 160;
  const id = `exercise-bar-details-${row.id}`;
  const segments = [
    { label: 'Correctas', key: 'correct' as const, color: 'bg-emerald-400' },
    { label: 'Errores', key: 'wrong' as const, color: 'bg-rose-400' },
    { label: 'Sin tiempo', key: 'timeout' as const, color: 'bg-slate-500' },
  ];
  const activeGroup = groups.find((group) => group.key === activeBarDetail?.groupKey);
  const activeSegment = segments.find((segment) => segment.key === activeBarDetail?.status);
  const activeExercises = activeGroup && activeBarDetail ? activeGroup.exercises[activeBarDetail.status] : [];
  const cancelHideBarDetail = () => {
    if (hideBarDetailTimer.current !== null) window.clearTimeout(hideBarDetailTimer.current);
    hideBarDetailTimer.current = null;
  };
  const scheduleHideBarDetail = () => {
    cancelHideBarDetail();
    hideBarDetailTimer.current = window.setTimeout(() => {
      setActiveBarDetail(null);
      hideBarDetailTimer.current = null;
    }, 700);
  };
  const showBarDetail = (groupKey: string, status: 'correct' | 'wrong' | 'timeout', x: number, y: number, exerciseCount: number) => {
    cancelHideBarDetail();
    const tooltipWidth = Math.min(320, window.innerWidth - 16);
    const tooltipHeight = Math.min(112 + Math.ceil(exerciseCount / 2) * 30, window.innerHeight - 16);
    const left = x + 14 + tooltipWidth > window.innerWidth - 8 ? Math.max(8, x - tooltipWidth - 14) : x + 14;
    const top = y + 14 + tooltipHeight > window.innerHeight - 8 ? Math.max(8, y - tooltipHeight - 14) : y + 14;
    setActiveBarDetail({ groupKey, status, left, top });
  };
  return (
    <div className="space-y-5" aria-label="Gráfica vertical por operación">
      {heading && <h4 className="text-sm font-extrabold text-slate-100">{heading}</h4>}
      {operationGroups.map((operation) => {
        const operationBars = groups.filter((group) => group.operation === operation);
        const columnsStyle = {
          gridTemplateColumns: `36px repeat(${operationBars.length}, minmax(48px, 1fr))`,
          width: '100%',
          minWidth: `${36 + operationBars.length * 58 + (operationBars.length + 1) * 8}px`,
        };
        return (
          <section key={operation} className="rounded-xl border border-slate-700/80 bg-slate-950/50 p-3 sm:p-4">
            <h5 className="mb-3 text-sm font-extrabold uppercase tracking-wide text-slate-100">{operation}</h5>
            <div className="overflow-x-auto pb-2">
              <div style={columnsStyle} className="relative grid items-end gap-x-2">
                <div className="relative h-[210px]" aria-hidden="true">
                  {ticks.map((tick) => <span key={tick} className="absolute right-1 -translate-y-1/2 text-[9px] tabular-nums text-slate-500" style={{ bottom: `${24 + (tick / scaleMax) * plotHeight}px` }}>{tick}</span>)}
                </div>
                {operationBars.map((group) => {
                  const percent = group.total ? Math.round((group.correct / group.total) * 100) : 0;
                  const barHeight = group.total ? (group.total / scaleMax) * plotHeight : 0;
                  return (
                    <div key={group.key} className="relative h-[210px]">
                      <div
                        className="absolute inset-x-0 bottom-6 z-10 flex flex-col-reverse items-center justify-start"
                        style={{ height: `${barHeight}px` }}
                      >
                        {segments.map((segment) => group[segment.key] > 0 && (
                          <span
                            key={segment.key}
                            role="img"
                            tabIndex={0}
                            aria-label={`${group.operation}, ${group.category}, ${segment.label}: ${group[segment.key]} ejercicios. ${group.exercises[segment.key].join(', ')}`}
                            aria-describedby={id}
                            title={`${group.category} · ${segment.label}: ${group.exercises[segment.key].join(', ')}`}
                            onMouseEnter={(event) => showBarDetail(group.key, segment.key, event.clientX, event.clientY, group.exercises[segment.key].length)}
                            onMouseLeave={scheduleHideBarDetail}
                            onFocus={(event) => {
                              const bounds = event.currentTarget.getBoundingClientRect();
                              showBarDetail(group.key, segment.key, bounds.left + bounds.width / 2, bounds.top + bounds.height / 2, group.exercises[segment.key].length);
                            }}
                            onBlur={scheduleHideBarDetail}
                            className={`block w-9 shrink-0 cursor-help outline-none focus-visible:z-20 focus-visible:ring-2 focus-visible:ring-cyan-200 ${segment.color}`}
                            style={{ height: `${(group[segment.key] / group.total) * 100}%` }}
                          />
                        ))}
                      </div>
                      <span className="pointer-events-none absolute inset-x-0 z-20 text-center text-[9px] font-bold leading-tight text-slate-200" style={{ bottom: `${27 + barHeight}px` }}>
                        <span className="block tabular-nums">{group.total}</span><span className="block text-cyan-200">{percent}%</span>
                      </span>
                    </div>
                  );
                })}
                <div className="pointer-events-none absolute bottom-6 left-11 right-4 z-0 h-[160px]">
                  {ticks.map((tick) => <span key={tick} className="absolute left-0 right-0 border-t border-slate-700/60" style={{ bottom: `${(tick / scaleMax) * 100}%` }} />)}
                </div>
              </div>
              <div style={columnsStyle} className="mt-1 grid gap-x-2">
                <span aria-hidden="true" />
                {operationBars.map((group) => <span key={group.key} className="px-0.5 text-center text-[10px] leading-tight text-slate-300">{group.category}</span>)}
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
              {segments.map((segment) => (
                <span key={segment.key} className="inline-flex items-center gap-1.5 text-slate-300">
                  <i aria-hidden="true" className={`h-2.5 w-2.5 rounded-sm ${segment.color}`} />{segment.label}
                </span>
              ))}
            </div>
          </section>
        );
      })}
      {activeGroup && activeSegment && activeBarDetail && createPortal(
        <div id={id} role="tooltip" tabIndex={0} aria-live="polite" onMouseEnter={cancelHideBarDetail} onMouseLeave={scheduleHideBarDetail} onFocus={cancelHideBarDetail} onBlur={scheduleHideBarDetail} className="fixed z-[100] max-h-[80vh] overflow-y-auto rounded-xl border border-cyan-400/50 bg-slate-950/95 p-3 text-xs text-slate-300 shadow-2xl backdrop-blur focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300" style={{ left: activeBarDetail.left, top: activeBarDetail.top, width: Math.min(320, window.innerWidth - 16) }}>
          <strong className="text-slate-100">{activeGroup.operation} · {activeGroup.category}</strong>
          <p className="mt-1 font-semibold text-cyan-200">{activeSegment.label} · {activeExercises.length} {activeExercises.length === 1 ? 'ejercicio' : 'ejercicios'}</p>
          {activeExercises.length > 0 && <ul className="mt-2 grid grid-cols-2 gap-1 select-text">{activeExercises.map((exercise, index) => <li key={`${exercise}-${index}`} className="rounded-md bg-slate-900 px-2 py-1 font-mono text-slate-100">{exercise}</li>)}</ul>}
        </div>,
        document.body
      )}
    </div>
  );
};
interface PruebasViewProps {
  rows: RankingRow[];
  onSelectStudent: (name: string) => void;
  playerAvatarMap: Map<string, any>;
}

export const PruebasView: React.FC<PruebasViewProps> = ({
  rows,
  onSelectStudent,
  playerAvatarMap
}) => {
  const examRows = rows.filter((r) => r.isExam);

  // Group by Date
  const dateGroups = React.useMemo(() => {
    const map = new Map<string, RankingRow[]>();
    examRows.forEach((r) => {
      const d = rankingDateKey(r);
      if (!map.has(d)) map.set(d, []);
      map.get(d)!.push(r);
    });
    return [...map.entries()].sort((a, b) => {
      const aLatest = Math.max(...a[1].map((row) => rankingTimestamp(row) ?? 0));
      const bLatest = Math.max(...b[1].map((row) => rankingTimestamp(row) ?? 0));
      return bLatest - aLatest || b[0].localeCompare(a[0], 'es');
    });
  }, [examRows]);

  // Navigation states: 'days' -> 'day-tests' -> 'test-detail'
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selectedTestId, setSelectedTestId] = useState<string | null>(null);
  const [selectedStudentId, setSelectedStudentId] = useState<number | null>(null);
  const [exerciseVisualization, setExerciseVisualization] = useState<'matrix' | 'bars'>('matrix');
  const [groupGraphOpen, setGroupGraphOpen] = useState(false);

  if (!examRows.length) {
    return (
      <div className="text-center py-16 bg-slate-900/50 border border-dashed border-slate-800 rounded-3xl">
        <div className="text-4xl mb-3">📝</div>
        <h3 className="text-base font-bold text-slate-300">No hay pruebas oficiales registradas aún</h3>
        <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
          Las evaluaciones asignadas desde el Panel Maestro aparecerán clasificadas por día y sesión aquí.
        </p>
      </div>
    );
  }

  // Level 1: Days list
  if (!selectedDate) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-white/5">
          <h3 className="font-extrabold text-base text-slate-200 flex items-center gap-2">
            <span>📅</span>
            <span>Jornadas de Evaluación</span>
          </h3>
          <span className="text-xs text-slate-400">
            {dateGroups.length} {dateGroups.length === 1 ? 'fecha con pruebas' : 'fechas con pruebas'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {dateGroups.map(([date, dayRows]) => {
            const uniqueStudents = new Set(dayRows.map((r) => r.name)).size;
            const avgPct = Math.round(
              dayRows.reduce((acc, r) => acc + (r.pct || 0), 0) / Math.max(1, dayRows.length)
            );
            const bestScore = Math.max(...dayRows.map((r) => r.score || 0));

            return (
              <button
                key={date}
                onClick={() => setSelectedDate(date)}
                className="p-4 rounded-2xl bg-slate-900/90 hover:bg-slate-900 border border-slate-800 hover:border-cyan-400/40 text-left transition-all shadow-md group"
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="font-bold text-base text-cyan-300 group-hover:text-cyan-200 flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-cyan-400" />
                    <span>{date}</span>
                  </div>
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">
                    {dayRows.length} resultados
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/5 text-center">
                  <div className="p-1.5 rounded-xl bg-slate-950/60">
                    <div className="text-xs font-bold font-mono text-slate-300">{uniqueStudents}</div>
                    <div className="text-[9px] uppercase font-bold text-slate-500">Alumnos</div>
                  </div>
                  <div className="p-1.5 rounded-xl bg-slate-950/60">
                    <div
                      className={`text-xs font-bold font-mono ${
                        avgPct >= 80 ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    >
                      {avgPct}%
                    </div>
                    <div className="text-[9px] uppercase font-bold text-slate-500">Promedio</div>
                  </div>
                  <div className="p-1.5 rounded-xl bg-slate-950/60">
                    <div className="text-xs font-bold font-mono text-cyan-300">
                      {bestScore.toLocaleString()}
                    </div>
                    <div className="text-[9px] uppercase font-bold text-slate-500">Mejor Pts</div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // Filter day rows
  const dayRows = examRows.filter((r) => rankingDateKey(r) === selectedDate);

  // Group by Test Name / Test ID
  const testGroups = Array.from(
    dayRows
      .reduce((map, r) => {
        const key = r.testTitle || r.testId || 'Prueba General';
        if (!map.has(key)) map.set(key, []);
        map.get(key)!.push(r);
        return map;
      }, new Map<string, RankingRow[]>())
      .entries()
  ).sort((a, b) => {
    const aLatest = Math.max(...a[1].map((row) => rankingTimestamp(row) ?? 0));
    const bLatest = Math.max(...b[1].map((row) => rankingTimestamp(row) ?? 0));
    return bLatest - aLatest || a[0].localeCompare(b[0], 'es');
  });

  // Level 2: Tests in Selected Day
  if (!selectedTestId) {
    return (
      <div className="space-y-4">
        {/* Navigation Breadcrumb */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setSelectedDate(null)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Ver todas las fechas</span>
          </button>
          <span className="text-xs text-slate-500">/</span>
          <span className="text-xs font-bold text-cyan-400">Pruebas del {selectedDate}</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {testGroups.map(([title, tests]) => {
            const sorted = tests.slice().sort(compareResults);
            const avgPct = Math.round(
              tests.reduce((acc, r) => acc + (r.pct || 0), 0) / Math.max(1, tests.length)
            );

            return (
              <button
                key={title}
                onClick={() => {
                  setSelectedTestId(title);
                  setSelectedStudentId(sorted[0]?.id || null);
                }}
                className="p-4 rounded-2xl bg-slate-900/90 hover:bg-slate-900 border border-slate-800 hover:border-cyan-400/40 text-left transition-all shadow-md group"
              >
                <div className="flex items-start justify-between gap-2 mb-2">
                  <h4 className="font-bold text-sm text-slate-100 group-hover:text-cyan-300 transition-colors">
                    {title}
                  </h4>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 shrink-0">
                    {tests.length} alumnos
                  </span>
                </div>

                <div className="text-xs text-slate-400 mb-3">
                  Código: <span className="font-mono text-cyan-400">{tests[0].testId || 'N/A'}</span>
                </div>

                <div className="flex items-center justify-between pt-2.5 border-t border-white/5 text-xs">
                  <div>
                    <span className="text-slate-500 text-[10px] uppercase font-bold">Líder: </span>
                    <span className="font-semibold text-slate-200">{sorted[0]?.name}</span>
                  </div>
                  <div className="font-mono font-bold text-emerald-400">{avgPct}% promedio</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // Level 3: Specific Test Results
  const currentTestResults =
    dayRows.filter((r) => (r.testTitle || r.testId || 'Prueba General') === selectedTestId).sort(compareResults);

  const top3 = currentTestResults.slice(0, 3);
  const selectedStudentRow =
    currentTestResults.find((r) => r.id === selectedStudentId) || currentTestResults[0];
  const groupSummaryRow = (() => {
    if (!currentTestResults.length) return null;
    const questionDetail: NonNullable<RankingRow['questionDetail']> = {};
    currentTestResults.forEach((result) => {
      Object.entries(result.questionDetail || {}).forEach(([operation, questions]) => {
        if (!questionDetail[operation]) questionDetail[operation] = [];
        questionDetail[operation].push(...questions);
      });
    });
    return { ...currentTestResults[0], id: -1, name: 'Grupo', questionDetail };
  })();

  return (
    <div className="space-y-6">
      {/* Top Header & Breadcrumb */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-white/5">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setSelectedTestId(null)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Volver a pruebas de la fecha</span>
          </button>
          <span className="text-xs text-slate-500">/</span>
          <span className="text-xs font-bold text-cyan-400">{selectedTestId}</span>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-indigo-500/15 text-indigo-300 hover:bg-indigo-500/25 border border-indigo-500/30 transition-all"
          >
            <Printer className="w-4 h-4" />
            <span>Imprimir Evaluación</span>
          </button>
        </div>
      </div>

      {/* Top 3 Places for This Test */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {top3.map((r, i) => {
          const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : '🥉';
          const avatarCfg = playerAvatarMap.get(r.name.toLowerCase())?.avatar;

          return (
            <div
              key={r.id}
              onClick={() => setSelectedStudentId(r.id)}
              className={`p-3.5 rounded-2xl border text-center transition-all cursor-pointer ${
                selectedStudentRow?.id === r.id
                  ? 'bg-slate-900 border-cyan-400 shadow-md ring-1 ring-cyan-400/50'
                  : 'bg-slate-900/80 border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="text-2xl mb-1">{medal}</div>
              <div className="font-bold text-sm text-slate-100">{r.name}</div>
              <div className="text-xs text-slate-400">{r.grade || 'Sin grado'}</div>
              {r.group && <div className="text-[11px] text-slate-500">{r.group}</div>}
              <div className="mt-2 text-base font-extrabold font-mono text-amber-300">
                {(r.score || 0).toLocaleString()} pts
              </div>
              <div className="text-xs font-semibold text-emerald-400 font-mono">{r.pct}% aciertos</div>
            </div>
          );
        })}
      </div>

      <section data-testid="group-performance" className="overflow-hidden rounded-2xl border border-cyan-500/20 bg-slate-900/75 shadow-lg shadow-black/10">
        <div className="flex flex-col gap-3 border-b border-white/5 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-extrabold text-sm text-slate-100">Desempeño del grupo</h3>
            <p className="mt-1 text-xs text-slate-400">Resumen de respuestas de {currentTestResults.length} alumnos en esta prueba.</p>
          </div>
          <button
            type="button"
            data-testid="toggle-group-performance"
            aria-expanded={groupGraphOpen}
            onClick={() => setGroupGraphOpen((open) => !open)}
            className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-xl border border-cyan-400/35 bg-cyan-500/10 px-4 py-2 text-xs font-bold text-cyan-200 transition-colors hover:bg-cyan-500/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300"
          >
            {groupGraphOpen ? 'Ocultar gráfica del grupo' : 'Ver gráfica del grupo'}
          </button>
        </div>
        {groupGraphOpen && (
          <div className="p-3 sm:p-4">
            {groupSummaryRow && <ExerciseBars row={groupSummaryRow} heading="Respuestas agrupadas por operación" />}
          </div>
        )}
      </section>

      {/* Full Results Table */}
      <div className="w-full bg-slate-900/90 border border-cyan-500/15 rounded-2xl overflow-hidden shadow-lg shadow-black/20">
        <div className="p-3.5 bg-slate-950/80 border-b border-slate-800 flex items-center justify-between">
          <h4 className="font-bold text-xs uppercase tracking-wider text-slate-300">
            Resultados de la Evaluación
          </h4>
          <span className="text-xs text-slate-500">Haz clic en un alumno para ver sus respuestas</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 font-bold uppercase text-[11px]">
                <th className="py-3 px-3 w-12 text-center">#</th>
                <th className="py-3 px-4">Alumno</th>
                <th className="py-3 px-3">Grado</th>
                <th className="py-3 px-3">Grupo</th>
                <th className="py-3 px-4 text-right">Puntaje</th>
                <th className="py-3 px-4">Porcentaje</th>
                <th className="py-3 px-3">Hora</th>
                <th className="py-3 px-3 text-center">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {currentTestResults.map((r, idx) => {
                const isSelected = selectedStudentRow?.id === r.id;
                const avatarCfg = playerAvatarMap.get(r.name.toLowerCase())?.avatar;

                return (
                  <tr
                    key={r.id}
                    aria-selected={isSelected}
                    onClick={() => setSelectedStudentId(r.id)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-cyan-400/20 shadow-[inset_0_0_0_1px_rgba(34,211,238,0.35)]' : 'hover:bg-slate-800/40'
                    }`}
                  >
                    <td className={`py-2.5 px-3 text-center font-bold font-mono ${isSelected ? 'border-l-4 border-cyan-300 text-cyan-100' : 'text-slate-400'}`}>
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="flex items-center gap-2">
                        <StudentAvatar name={r.name} avatarConfig={avatarCfg} size={28} />
                        <span className={`font-bold ${isSelected ? 'text-sm text-white' : 'text-slate-200'}`}>
                          {r.name}{isSelected && <span className="mt-0.5 block text-[9px] font-extrabold uppercase tracking-wider text-cyan-300">Alumno seleccionado</span>}
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-400">{r.grade || playerAvatarMap.get(r.name.trim().toLocaleLowerCase())?.grade || '—'}</td>
                    <td className="py-2.5 px-3 text-slate-400">{r.group || '—'}</td>
                    <td className="py-2.5 px-4 text-right font-bold font-mono text-amber-300">
                      {(r.score || 0).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 font-bold font-mono">
                      <span
                        className={
                          r.pct >= 80
                            ? 'text-emerald-400'
                            : r.pct >= 50
                            ? 'text-amber-400'
                            : 'text-rose-400'
                        }
                      >
                        {r.pct}%
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-400 font-mono">{r.time}</td>
                    <td className="py-2.5 px-3 text-center">
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                          isSelected ? 'bg-cyan-500/30 text-cyan-200' : 'text-slate-400'
                        }`}
                      >
                        {isSelected ? 'Mostrando' : 'Ver ejercicios'}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Exercise Matrix Grid Panel for Selected Student */}
      {selectedStudentRow && (
        <div className="p-4 sm:p-5 rounded-2xl bg-slate-900 border border-slate-800 shadow-lg">
          <div className="flex flex-col gap-3 pb-3 mb-4 border-b border-white/5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3">
              <StudentAvatar name={selectedStudentRow.name} avatarConfig={playerAvatarMap.get(selectedStudentRow.name.toLowerCase())?.avatar} size={42} />
              <div className="min-w-0">
                <span className="text-[10px] font-extrabold uppercase tracking-widest text-cyan-300">Alumno seleccionado</span>
              <h4 className="flex flex-wrap items-center gap-2 break-words font-bold text-sm text-slate-100">
                <span>📚</span>
                <span>Ejercicios Aplicados · {selectedStudentRow.name}</span>
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Verifica de manera individual qué ejercicios respondió correctamente o falló.
              </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div role="group" aria-label="Visualización de ejercicios" className="inline-flex rounded-lg border border-slate-700 bg-slate-950/70 p-1">
                <button type="button" aria-pressed={exerciseVisualization === 'matrix'} onClick={() => setExerciseVisualization('matrix')} className={`rounded-md px-3 py-1.5 text-xs font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300 ${exerciseVisualization === 'matrix' ? 'bg-cyan-500/20 text-cyan-200' : 'text-slate-400 hover:text-slate-100'}`}>Matriz</button>
                <button type="button" aria-pressed={exerciseVisualization === 'bars'} onClick={() => setExerciseVisualization('bars')} className={`rounded-md px-3 py-1.5 text-xs font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300 ${exerciseVisualization === 'bars' ? 'bg-cyan-500/20 text-cyan-200' : 'text-slate-400 hover:text-slate-100'}`}>Gráfica</button>
              </div>
              {exerciseVisualization === 'matrix' && <div className="flex items-center gap-3 text-xs">
                <span className="flex items-center gap-1 text-emerald-400 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Correcto</span>
                </span>
                <span className="flex items-center gap-1 text-rose-400 font-medium">
                  <XCircle className="w-3.5 h-3.5" />
                  <span>Error</span>
                </span>
              </div>}
            </div>
          </div>

          {/* If questionDetail exists */}
          {exerciseVisualization === 'bars' ? (
            <ExerciseBars row={selectedStudentRow} />
          ) : selectedStudentRow.questionDetail && Object.values(selectedStudentRow.questionDetail).some((items) => items.length > 0) ? (
            <div className="space-y-4">
              {Object.entries(selectedStudentRow.questionDetail).filter(([, questions]) => questions.length > 0).sort(([a], [b]) => compareOperations(a, b)).map(([op, questions]) => (
                <div key={op}>
                  <div className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">
                    Operación {op}
                  </div>
                  <div className="space-y-2">
                  {(isMultiplicationOperation(op)
                    ? groupMultiplicationQuestions(questions).map(([table, tableQuestions]) => [table, tableQuestions.sort((a, b) => compareTableNumbers(String(a.b ?? ''), String(b.b ?? '')) || a.question.localeCompare(b.question, 'es', { numeric: true }))] as [string, typeof questions])
                    : [['', [...questions].sort((a, b) => a.question.localeCompare(b.question, 'es', { numeric: true }))] as [string, typeof questions]]
                  ).map(([table, rowQuestions]) => (
                    <div key={`${op}-${table || 'questions'}`} className={isMultiplicationOperation(op) ? 'overflow-x-auto pb-1' : 'overflow-x-auto pb-1'}>
                      {isMultiplicationOperation(op) && <div className="mb-1 text-[10px] font-bold uppercase tracking-wide text-slate-400">Tabla {table}</div>}
                      <div className={`grid gap-1.5 ${isMultiplicationOperation(op) ? 'grid-flow-col auto-cols-[minmax(82px,1fr)]' : 'min-w-[680px] grid-cols-8'}`}>
                    {rowQuestions.map((q, idx) => {
                      const isOk = q.status === 'correct';
                      const isWrong = q.status === 'wrong';

                      return (
                        <div
                          key={idx}
                          className={`flex flex-col justify-center rounded-lg border text-center font-mono ${rowQuestions.length <= 4 ? 'min-h-[104px] gap-2 px-3 py-4' : 'min-h-[76px] gap-1 px-1 py-2'} ${
                            isOk
                              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                              : isWrong
                              ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                              : 'bg-slate-800 border-slate-700 text-slate-400'
                          }`}
                        >
                          <div className={`break-words font-bold leading-tight text-slate-100 ${rowQuestions.length <= 4 ? 'text-base sm:text-lg' : 'text-[11px]'}`}>{q.question || `Tabla ${q.table ?? '—'}`}</div>
                          <div className={`opacity-80 ${rowQuestions.length <= 4 ? 'text-sm sm:text-base' : 'text-[10px]'}`}>
                            {isOk ? '✓ Correcto' : isWrong ? '✗ Incorrecto' : 'Sin tiempo'}
                          </div>
                        </div>
                      );
                    })}
                      </div>
                    </div>
                  ))}
                  </div>
                </div>
              ))}
            </div>
          ) : selectedStudentRow.tableDetail && Object.values(selectedStudentRow.tableDetail).some((tables) => Object.keys(tables).length > 0) ? (
            /* Fallback to tableDetail */
            <div className="space-y-4">
              {Object.entries(selectedStudentRow.tableDetail).filter(([, tables]) => Object.keys(tables).length > 0).sort(([a], [b]) => compareOperations(a, b)).map(([op, tables]) => (
                <div key={op}>
                  <div className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">
                    Operación {op}
                  </div>
                  <div className="overflow-x-auto pb-2">
                  <div className="grid min-w-[680px] grid-cols-8 gap-1.5">
                    {Object.entries(tables).sort(([a], [b]) => compareTableNumbers(a, b)).map(([tbl, stats]) => {
                      const pct = stats.total > 0 ? Math.round((stats.correct / stats.total) * 100) : 0;
                      return (
                        <div
                          key={tbl}
                          className={`min-h-[76px] rounded-lg border px-1 py-2 text-center ${
                            stats.timeout > 0
                              ? 'bg-slate-800/80 border-slate-700 text-slate-300'
                              : stats.wrong > 0
                              ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                              : pct >= 80
                              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                              : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                          }`}
                        >
                          <div className="text-xs font-bold font-mono">Tabla {tbl}</div>
                          <div className="text-sm font-extrabold font-mono mt-0.5">{pct}%</div>
                          <div className="text-[10px] opacity-75 font-mono">
                            {stats.correct}/{stats.total}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-6 text-xs text-slate-500">
              No hay desglose por pregunta individual guardado para este registro anterior.
            </div>
          )}
        </div>
      )}
    </div>
  );
};
