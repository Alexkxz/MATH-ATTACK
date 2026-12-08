import { scoreBadge, scoreHex, scoreText } from '../../utils/scoreScale';
import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { OperationType, QuestionDetailItem, RankingRow } from '../../types/ranking';
import { StudentAvatar } from '../StudentAvatar';
import { Printer, Download, ChevronLeft, Calendar, FileText, CheckCircle2, XCircle, Clock, Trash2 } from 'lucide-react';
import { printStudentReport, StudentReport } from '../../utils/studentReport';
import { downloadTableCapture } from '../../utils/tableCapture';
import { OPERATION_STEP_META } from './ModoOperacionesView';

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
const RESULT_OPERATIONS: OperationType[] = ['\u00d7', '+', '\u2212', '\u00f7'];
const RESULT_OPERATION_NAMES: Record<OperationType, string> = { '\u00d7': 'Multiplicación', '+': 'Suma', '\u2212': 'Resta', '\u00f7': 'División' };

function operationRank(operation: string): number {
  const normalized = operation.trim().toLocaleLowerCase();
  if (normalized === 'n') return 4;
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
  exercises: Record<'correct' | 'wrong' | 'timeout', QuestionDetailItem[]>;
}

function describeBarExercises(exercises: QuestionDetailItem[]): string {
  return exercises.map((exercise) => [
    exercise.question,
    exercise.studentAnswer !== undefined && exercise.studentAnswer !== null ? `Respuesta del alumno: ${displayAnswer(exercise.studentAnswer)}` : '',
    exercise.expectedAnswer !== undefined && exercise.expectedAnswer !== null ? `Respuesta esperada: ${displayAnswer(exercise.expectedAnswer)}` : '',
  ].filter(Boolean).join(' · ')).join('; ');
}

function operationLabel(operation: string): string {
  if (operation === 'N') return 'Sentido numérico';
  return ['Multiplicación', 'Suma', 'Resta', 'División'][operationRank(operation)] || `Operación ${operation}`;
}

function numbersInQuestion(question: string): string[] {
  return question.match(/\d+/g) || [];
}

function numberSenseActivityLabel(activityMode?: string | null): string {
  return activityMode === 'number-writing' ? 'Escritura de números' : activityMode === 'number-reading' ? 'Lectura de números' : 'Sentido numérico';
}

function getExerciseBarGroups(row: RankingRow, mode?: string): ExerciseBarGroup[] {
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
        correct: items.filter((item) => item.status === 'correct'),
        wrong: items.filter((item) => item.status === 'wrong'),
        timeout: items.filter((item) => item.status === 'timeout'),
      },
    });
    if (mode === 'operations') {
      const byDigits = new Map<string, typeof questions>();
      for (const question of questions) {
        const nums = numbersInQuestion(question.question);
        const first = question.dividend ?? question.a ?? Number(nums[0] || 0);
        const second = question.b ?? Number(nums[1] || 0);
        const firstDigits = String(Math.abs(Number(first))).length;
        const secondDigits = String(Math.abs(Number(second))).length;
        const category = operationRank(operation) === 0
          ? `Multiplicando ${firstDigits} ${firstDigits === 1 ? 'cifra' : 'cifras'} \u00d7 multiplicador ${secondDigits} ${secondDigits === 1 ? 'cifra' : 'cifras'}`
          : operationRank(operation) === 1
          ? `Sumando arriba ${firstDigits} ${firstDigits === 1 ? 'cifra' : 'cifras'} / abajo ${secondDigits} ${secondDigits === 1 ? 'cifra' : 'cifras'}`
          : operationRank(operation) === 2
          ? `Minuendo ${firstDigits} ${firstDigits === 1 ? 'cifra' : 'cifras'} / sustraendo ${secondDigits} ${secondDigits === 1 ? 'cifra' : 'cifras'}`
          : `Dividendo ${firstDigits} ${firstDigits === 1 ? 'cifra' : 'cifras'} / divisor ${secondDigits} ${secondDigits === 1 ? 'cifra' : 'cifras'}`;
        if (!byDigits.has(category)) byDigits.set(category, []);
        byDigits.get(category)!.push(question);
      }
      for (const [category, items] of byDigits) addGroup(category, items);
    } else if (mode === 'problems') {
      const byKind = new Map<string, typeof questions>();
      for (const question of questions) {
        const category = problemKindLabel(question.problemKind);
        if (!byKind.has(category)) byKind.set(category, []);
        byKind.get(category)!.push(question);
      }
      for (const [kind, items] of byKind) addGroup(kind, items);
    } else if (operation === 'N') {
      const byDigitLevel = new Map<string, typeof questions>();
      for (const question of questions) {
        const inferredDigits = numbersInQuestion(question.question)[0];
        const digitLevel = Number(question.digitLevel) || (inferredDigits ? inferredDigits.length : 0);
        const activity = numberSenseActivityLabel(question.activityMode).replace(' de números', '');
        const category = digitLevel ? `${activity} · ${digitLevel} ${digitLevel === 1 ? 'cifra' : 'cifras'}` : `${activity} · cifras sin dato`;
        if (!byDigitLevel.has(category)) byDigitLevel.set(category, []);
        byDigitLevel.get(category)!.push(question);
      }
      const sortedDigitLevels = [...byDigitLevel.entries()].sort(([a], [b]) => {
        const digitsIn = (label: string) => Number(label.match(/·\s*(\d+)\s+cifra/)?.[1]) || Number.MAX_SAFE_INTEGER;
        const digitDifference = digitsIn(a) - digitsIn(b);
        return digitDifference || a.localeCompare(b, 'es');
      });
      for (const [category, items] of sortedDigitLevels) addGroup(category, items);
    } else if (isMultiplicationOperation(operation)) {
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
// En la gráfica del grupo cada ejercicio se resume en un porcentaje, en vez de listar la respuesta de cada alumno.
function summarizeExercises(group: ExerciseBarGroup, status: 'correct' | 'wrong' | 'timeout') {
  const byQuestion = new Map<string, { question: string; expected: unknown; count: number; total: number; answers: Map<string, number> }>();
  for (const key of ['correct', 'wrong', 'timeout'] as const) {
    for (const exercise of group.exercises[key]) {
      const item = byQuestion.get(exercise.question) || { question: exercise.question, expected: exercise.expectedAnswer, count: 0, total: 0, answers: new Map<string, number>() };
      item.total += 1;
      if (key === status) {
        item.count += 1;
        if (key === 'wrong') {
          const answer = displayAnswer(exercise.studentAnswer);
          item.answers.set(answer, (item.answers.get(answer) || 0) + 1);
        }
      }
      byQuestion.set(exercise.question, item);
    }
  }
  return [...byQuestion.values()].filter((item) => item.count > 0)
    .map((item) => ({ ...item, pct: Math.round((item.count / item.total) * 100) }))
    .sort((a, b) => (status === 'correct' ? 0 : b.pct - a.pct) || a.question.localeCompare(b.question, 'es', { numeric: true }));
}

const ExerciseBars: React.FC<{ row: RankingRow; heading?: string; mode?: string; scopeKey?: string; summary?: boolean }> = ({ row, heading, mode, scopeKey, summary }) => {
  const groups = getExerciseBarGroups(row, mode);
  const [activeBarDetail, setActiveBarDetail] = useState<{ groupKey: string; status: 'correct' | 'wrong' | 'timeout'; left: number; top: number } | null>(null);
  const hideBarDetailTimer = useRef<number | null>(null);
  if (!groups.length) return <div className="py-6 text-center text-xs text-slate-500">Este registro no guarda el detalle necesario para agrupar por tablas, cifras y dividendos.</div>;
  const operationGroups = [...new Set(groups.map((group) => group.operation))].sort((a, b) => compareOperations(a, b));
  // La gráfica del grupo es 30 % más alta y con barras más anchas que la individual.
  const plotHeight = summary ? 208 : 160;
  const chartHeight = plotHeight + 50;
  const id = `exercise-bar-details-${row.id}${scopeKey ? `-${scopeKey}` : ''}`;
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
    const tooltipHeight = Math.min(112 + (summary ? Math.min(exerciseCount, 13) * 34 : Math.min(exerciseCount, 8) * 58), window.innerHeight - 16);
    const left = x + 14 + tooltipWidth > window.innerWidth - 8 ? Math.max(8, x - tooltipWidth - 14) : x + 14;
    const top = y + 14 + tooltipHeight > window.innerHeight - 8 ? Math.max(8, y - tooltipHeight - 14) : y + 14;
    setActiveBarDetail({ groupKey, status, left, top });
  };
  return (
    <div data-testid="exercise-bars" className="space-y-5" aria-label="Gráfica vertical por operación">
      {heading && <h4 className="text-sm font-extrabold text-slate-100">{heading}</h4>}
      {operationGroups.map((operation) => {
        const operationBars = groups.filter((group) => group.operation === operation);
        const maxTotal = Math.max(1, ...operationBars.map((group) => group.total));
        const scaleStep = maxTotal <= 5 ? 1 : maxTotal <= 20 ? 5 : Math.ceil((maxTotal / 4) / 5) * 5;
        const scaleMax = Math.max(scaleStep, Math.ceil(maxTotal / scaleStep) * scaleStep);
        const ticks: number[] = [];
        for (let value = 0; value <= scaleMax; value += scaleStep) ticks.push(value);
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
                <div className="relative" style={{ height: chartHeight }} aria-hidden="true">
                  {ticks.map((tick) => <span key={tick} className="absolute right-1 -translate-y-1/2 text-[9px] tabular-nums text-slate-500" style={{ bottom: `${24 + (tick / scaleMax) * plotHeight}px` }}>{tick}</span>)}
                </div>
                {operationBars.map((group) => {
                  const percent = group.total ? Math.round((group.correct / group.total) * 100) : 0;
                  const barHeight = group.total ? (group.total / scaleMax) * plotHeight : 0;
                  return (
                    <div key={group.key} className="relative" style={{ height: chartHeight }}>
                      <div
                        className="absolute inset-x-0 bottom-6 z-10 flex flex-col-reverse items-center justify-start"
                        style={{ height: `${barHeight}px` }}
                      >
                        {segments.map((segment) => group[segment.key] > 0 && (
                          <span
                            key={segment.key}
                            role="img"
                            tabIndex={0}
                            aria-label={`${group.operation}, ${group.category}, ${segment.label}: ${group[segment.key]} ${summary ? 'respuestas' : `ejercicios. ${describeBarExercises(group.exercises[segment.key])}`}`}
                            aria-describedby={id}
                            title={summary ? undefined : `${group.category} · ${segment.label}: ${describeBarExercises(group.exercises[segment.key])}`}
                            onMouseEnter={(event) => showBarDetail(group.key, segment.key, event.clientX, event.clientY, group.exercises[segment.key].length)}
                            onMouseLeave={scheduleHideBarDetail}
                            onFocus={(event) => {
                              const bounds = event.currentTarget.getBoundingClientRect();
                              showBarDetail(group.key, segment.key, bounds.left + bounds.width / 2, bounds.top + bounds.height / 2, group.exercises[segment.key].length);
                            }}
                            onBlur={scheduleHideBarDetail}
                            className={`block w-full ${summary ? 'max-w-16' : 'max-w-12'} shrink-0 cursor-help outline-none focus-visible:z-20 focus-visible:ring-2 focus-visible:ring-cyan-200 ${segment.color}`}
                            style={{ height: `${(group[segment.key] / group.total) * 100}%` }}
                          />
                        ))}
                      </div>
                      <span className="pointer-events-none absolute inset-x-0 z-20 text-center text-[9px] font-bold leading-tight text-slate-200" style={{ bottom: `${27 + barHeight}px` }}>
                        <span className="block tabular-nums">{group.total}</span><span className={`block ${scoreText(percent)}`}>{percent}%</span>
                      </span>
                    </div>
                  );
                })}
                <div className="pointer-events-none absolute bottom-6 left-11 right-4 z-0" style={{ height: plotHeight }}>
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
          {summary ? <>
            <p className="mt-1 font-semibold text-cyan-200">{activeSegment.label}: {activeExercises.length} de {activeGroup.total} respuestas ({Math.round(activeExercises.length / activeGroup.total * 100)}%)</p>
            <p className="mt-0.5 text-[10px] text-slate-400">Porcentaje del grupo en cada ejercicio</p>
            <ul className="mt-2 space-y-1.5">{summarizeExercises(activeGroup, activeBarDetail.status).map((item) => {
              const common = [...item.answers].sort((x, y) => y[1] - x[1])[0];
              return <li key={item.question} className="min-w-0">
                <div className="flex items-baseline justify-between gap-2"><span className="min-w-0 break-words font-mono text-slate-100">{item.question}</span><span className="shrink-0 tabular-nums text-slate-300">{item.count} de {item.total} · <strong className="text-slate-100">{item.pct}%</strong></span></div>
                <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-slate-800"><div className={`h-full ${activeSegment.color}`} style={{ width: `${item.pct}%` }} /></div>
                {common && <div className="mt-0.5 text-[10px] text-slate-400">Error más común: <span className="text-rose-300">{common[0]}</span>{item.expected !== undefined && item.expected !== null && <> · correcto: <span className="text-emerald-300">{displayAnswer(item.expected)}</span></>}</div>}
              </li>;
            })}</ul>
          </> : <>
          <p className="mt-1 font-semibold text-cyan-200">{activeSegment.label} · {activeExercises.length} {activeExercises.length === 1 ? 'ejercicio' : 'ejercicios'}</p>
          {activeExercises.length > 0 && <ul className="mt-2 grid grid-cols-1 gap-1 select-text">{activeExercises.map((exercise, index) => <li key={`${exercise.question}-${index}`} className="min-w-0 break-words rounded-md bg-slate-900 px-2 py-1.5"><div className="font-mono text-slate-100">{exercise.question}</div>{exercise.studentAnswer !== undefined && exercise.studentAnswer !== null && <div className="mt-0.5 text-cyan-200">Respuesta del alumno: {displayAnswer(exercise.studentAnswer)}</div>}{exercise.expectedAnswer !== undefined && exercise.expectedAnswer !== null && <div className="mt-0.5 text-emerald-200">Respuesta esperada: {displayAnswer(exercise.expectedAnswer)}</div>}</li>)}</ul>}
          </>}
        </div>,
        document.body
      )}
    </div>
  );
};
type ResultMode = 'individual' | 'operations' | 'problems' | 'unclassified';
const RESULT_MODE_ORDER: ResultMode[] = ['individual', 'operations', 'problems', 'unclassified'];
const RESULT_MODE_LABELS: Record<ResultMode, string> = { individual: 'Modo Cálculo Mental', operations: 'Modo Operaciones', problems: 'Modo Problemas', unclassified: 'Modo sin clasificar' };
const RESULT_MODE_ICONS: Record<ResultMode, string> = { individual: '🧠', operations: '⚙️', problems: '🧩', unclassified: '📋' };
const PROBLEM_KIND_LABELS: Record<string, string> = { keywords: 'Palabras clave', operation: 'Elegir operación', complete: 'Completar operación', word: 'Problema contextual' };

function problemKindLabel(kind?: string | null): string {
  return kind ? PROBLEM_KIND_LABELS[kind] || kind : 'Problema contextual';
}

function normalizeResultMode(mode?: string): ResultMode {
  if (mode === 'individual' || mode === 'solo') return 'individual';
  if (mode === 'operations') return 'operations';
  if (mode === 'problems') return 'problems';
  // El servidor marcó como "unclassified" los registros anteriores a los modos combinables.
  // En ese periodo, las pruebas correspondían al modo clásico de cálculo mental.
  if (mode === 'unclassified') return 'individual';
  return 'unclassified';
}

function getModeQuestionGroups(row: RankingRow): Array<[ResultMode, QuestionDetailItem[]]> {
  const grouped = new Map<ResultMode, QuestionDetailItem[]>();
  Object.values(row.questionDetail || {}).flat().forEach((question) => {
    const mode = normalizeResultMode(question.mode);
    if (!grouped.has(mode)) grouped.set(mode, []);
    grouped.get(mode)!.push(question);
  });
  return RESULT_MODE_ORDER.filter((mode) => grouped.has(mode)).map((mode) => [mode, grouped.get(mode)!]);
}

function statusTotals(questions: QuestionDetailItem[]) {
  const correct = questions.filter((question) => question.status === 'correct').length;
  const wrong = questions.filter((question) => question.status === 'wrong').length;
  const timeout = questions.filter((question) => question.status === 'timeout').length;
  const total = correct + wrong + timeout;
  return { correct, wrong, timeout, total, pct: total ? Math.round(correct / total * 100) : null };
}

function operationQuestions(questions: QuestionDetailItem[], operation: string): QuestionDetailItem[] {
  const rank = operationRank(operation);
  return questions.filter((question) => {
    if (question.operation) return operationRank(question.operation) === rank;
    const symbol = question.question.match(/(\u00d7|\+|\u2212|\u00f7)/)?.[0];
    return symbol ? operationRank(symbol) === rank : false;
  });
}

const ModeOperationCards: React.FC<{
  questions: QuestionDetailItem[];
  mode: ResultMode;
  activeOperation: string | null;
  onSelectOperation: (operation: string) => void;
}> = ({ questions, mode, activeOperation, onSelectOperation }) => {
  const numberSenseQuestions = questions.filter(question => question.operation === 'N');
  const numberSenseActivities = [...new Set(numberSenseQuestions.map(question => question.activityMode).filter(activity => activity === 'number-writing' || activity === 'number-reading'))];
  const hasUncategorizedNumberSense = numberSenseQuestions.some(question => question.activityMode !== 'number-writing' && question.activityMode !== 'number-reading');
  const operations: string[] = mode === 'problems'
    ? [...new Set(questions.map((question) => problemKindLabel(question.problemKind)))]
    : [...RESULT_OPERATIONS, ...(mode === 'individual' ? numberSenseActivities.map(activity => `N:${activity}`) : []), ...(hasUncategorizedNumberSense || (mode !== 'individual' && numberSenseQuestions.length > 0) ? ['N'] : [])];
  return <div className="mt-4">
    <h5 className="mb-2 text-xs font-extrabold uppercase tracking-wide text-slate-300">{mode === 'problems' ? 'Precisión por tipo de problema' : mode === 'individual' && numberSenseQuestions.length ? 'Precisión por operación y actividad' : 'Precisión por operación'}</h5>
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
      {operations.map((operation) => {
        const activityFilter = operation.startsWith('N:') ? operation.slice(2) : null;
        const subset = mode === 'problems' ? questions.filter((question) => problemKindLabel(question.problemKind) === operation) : activityFilter ? questions.filter(question => question.operation === 'N' && question.activityMode === activityFilter) : operationQuestions(questions, operation);
        const totals = statusTotals(subset);
        const selected = activeOperation === operation;
        const label = mode === 'problems' ? operation : activityFilter ? `Sentido numérico · ${numberSenseActivityLabel(activityFilter).replace(' de números', '')}` : operation === 'N' ? 'Sentido numérico' : (RESULT_OPERATION_NAMES[operation as OperationType] || operation);
        return <button key={operation} type="button" disabled={!totals.total} aria-pressed={selected} onClick={() => onSelectOperation(operation)} className={`precision-card min-w-0 rounded-xl border p-3 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300 ${selected ? 'border-cyan-400/70 bg-cyan-950/40' : 'border-slate-700 bg-slate-950/70 hover:border-slate-500'} disabled:cursor-default disabled:opacity-70`}>
          <div className="flex items-center justify-between gap-2"><span className="truncate text-xs font-extrabold text-slate-100">{label}</span><strong className={`shrink-0 rounded-md px-2 py-0.5 font-mono text-sm ${totals.pct === null ? 'bg-slate-800 text-slate-400' : scoreBadge(totals.pct)}`}>{totals.pct === null ? '—' : `${totals.pct}%`}</strong></div>
          <div className="mt-1 text-[10px] text-slate-400">{totals.total ? `${totals.total} ${totals.total === 1 ? 'pregunta' : 'preguntas'}` : 'Sin ejercicios'}</div>
          <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-slate-800" role="img" aria-label={`${label}: ${totals.correct} correctas, ${totals.wrong} incorrectas y ${totals.timeout} sin tiempo`}>
            {totals.total > 0 && <><span className="bg-emerald-400" style={{ width: `${totals.correct / totals.total * 100}%` }} /><span className="bg-rose-400" style={{ width: `${totals.wrong / totals.total * 100}%` }} /><span className="bg-slate-500" style={{ width: `${totals.timeout / totals.total * 100}%` }} /></>}
          </div>
          <div className="mt-1 flex flex-wrap gap-x-2 text-[9px] text-slate-400"><span className="text-emerald-300">{totals.correct} correctas</span><span className="text-rose-300">{totals.wrong} incorrectas</span><span>{totals.timeout} sin tiempo</span></div>
        </button>;
      })}
    </div>
    {activeOperation && <button type="button" onClick={() => onSelectOperation(activeOperation)} className="mt-2 text-[11px] font-semibold text-cyan-300 underline decoration-cyan-500/40 underline-offset-2">Mostrar todas las operaciones</button>}
  </div>;
};

function displayAnswer(value: unknown): string {
  if (value === null || value === undefined || value === '') return 'Sin respuesta registrada';
  if (typeof value === 'object') {
    const answer = value as { operation?: unknown; value?: unknown };
    if (answer.operation !== undefined && answer.value !== undefined) {
      const operation = String(answer.operation);
      const operationName: Record<string, string> = {
        '+': 'Suma',
        '\u2212': 'Resta',
        '\u00d7': 'Multiplicaci\u00f3n',
        '\u00f7': 'Divisi\u00f3n',
      };
      return `${operationName[operation] || operation}: ${displayAnswer(answer.value)}`;
    }
    return JSON.stringify(value);
  }
  return String(value);
}

function formatQuestionElapsed(elapsedMs?: number): string | null {
  if (typeof elapsedMs !== 'number' || !Number.isFinite(elapsedMs) || elapsedMs < 0) return null;
  return elapsedMs < 1000 ? `${Math.round(elapsedMs)} ms` : `${(elapsedMs / 1000).toFixed(1)} s`;
}

const ModeExerciseMatrix: React.FC<{ row: RankingRow; mode: ResultMode; operationFilter: string | null }> = ({ row, mode, operationFilter }) => {
  const senseActivityFilter = mode === 'individual' && operationFilter?.startsWith('N:') ? operationFilter.slice(2) : null;
  const entries = Object.entries(row.questionDetail || {})
    .map(([operation, questions]) => [operation, questions.filter(question => normalizeResultMode(question.mode) === mode && (!operationFilter || (senseActivityFilter ? operation === 'N' && question.activityMode === senseActivityFilter : mode === 'problems' ? problemKindLabel(question.problemKind) === operationFilter : operation === operationFilter)))] as [string, QuestionDetailItem[]])
    .filter(([, questions]) => questions.length > 0)
    .sort(([a], [b]) => compareOperations(a, b));
  if (!entries.length) return <div className="py-5 text-center text-xs text-slate-500">No hay ejercicios para mostrar en esta selección.</div>;
  return <div className="mt-4 space-y-4">
    {entries.map(([operation, questions]) => {
      const grouped = mode === 'individual' && isMultiplicationOperation(operation) ? groupMultiplicationQuestions(questions) : mode === 'individual' && operation === 'N' ? (['number-writing','number-reading'] as const).map(activity => [activity === 'number-writing' ? 'Escritura de números' : 'Lectura de números', questions.filter(question => question.activityMode === activity)] as [string, QuestionDetailItem[]]).filter(([, rows]) => rows.length > 0) : [['', questions] as [string, QuestionDetailItem[]]];
      const totals = statusTotals(questions);
      return <section key={operation} className="rounded-xl border border-slate-700/80 bg-slate-950/40 p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><h5 className="text-xs font-extrabold uppercase tracking-wide text-slate-200">{mode === 'problems' ? `Problemas · ${RESULT_OPERATION_NAMES[operation as OperationType] || operation}` : `Operación · ${operation === 'N' ? 'Sentido numérico' : RESULT_OPERATION_NAMES[operation as OperationType] || operation}`}</h5><span className="text-[10px] text-slate-400">{totals.correct} correctas · {totals.wrong} incorrectas · {totals.timeout} sin tiempo · <b className={totals.pct === null ? undefined : scoreText(totals.pct)}>{totals.pct ?? '—'}%</b></span></div>
        {grouped.map(([table, rowQuestions]) => <div key={`${operation}-${table || 'questions'}`} className="mb-3 last:mb-0">{table && <div className="mb-1 text-[10px] font-bold uppercase tracking-wide text-slate-400">{operation === 'N' ? table : `Tabla ${table}`}</div>}<div className={`grid gap-1.5 ${mode === 'individual' && isMultiplicationOperation(operation) ? 'grid-flow-col auto-cols-[minmax(100px,1fr)] overflow-x-auto pb-1' : 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4'}`}>
          {rowQuestions.map((question, index) => {
            const color = question.status === 'correct' ? 'border-emerald-500/30 bg-emerald-500/10' : question.status === 'wrong' ? 'border-rose-500/30 bg-rose-500/10' : 'border-slate-700 bg-slate-800/80';
            const hasStudentAnswer = question.studentAnswer !== undefined && question.studentAnswer !== null;
            const hasExpectedAnswer = question.expectedAnswer !== undefined && question.expectedAnswer !== null;
            const elapsedMs = (question as QuestionDetailItem & { elapsedMs?: number }).elapsedMs;
            const elapsedLabel = formatQuestionElapsed(elapsedMs);
            return <article key={`${question.question}-${index}`} className={`min-w-0 rounded-lg border p-3 text-center ${color}`}>
              <div className="break-words font-mono text-sm font-bold text-slate-100">{question.question || `Tabla ${question.table ?? '?'}`}</div>
              <div className="mt-1 text-xs font-semibold text-slate-300">{question.status === 'correct' ? 'Correcto' : question.status === 'wrong' ? 'Incorrecto' : 'Sin tiempo'}</div>
              {question.operation === 'N' && typeof question.digitLevel === 'number' && <div className="mt-1 text-[10px] font-bold text-cyan-200">Nivel {question.digitLevel} · {question.activityMode === 'number-writing' ? 'Escritura' : question.activityMode === 'number-reading' ? 'Lectura' : 'Sentido numérico'}</div>}
              {(hasStudentAnswer || hasExpectedAnswer || elapsedLabel) && <div className="mt-2 space-y-0.5 border-t border-white/10 pt-2 text-[10px] text-slate-300">
                {hasStudentAnswer && <div>Respuesta del alumno: {displayAnswer(question.studentAnswer)}</div>}
                {hasExpectedAnswer && <div>Respuesta esperada: {displayAnswer(question.expectedAnswer)}</div>}
                {elapsedLabel && <div>Tiempo de respuesta: {elapsedLabel}</div>}
              </div>}
            </article>;
          })}
        </div></div>)}
      </section>;
    })}
  </div>;
};

const PROBLEM_STAGE_LABELS: Record<string, string> = {
  keyword: 'Escritura de palabras clave',
  operation: 'Elección o escritura de la operación',
  solve: 'Resolución de la operación',
};

const VERTICAL_STEP_SUBJECTS: Record<string, string> = {
  carry: 'La llevada que anotó',
  result: 'El resultado que escribió',
  borrow: 'El préstamo que marcó',
  partial: 'El producto parcial que escribió',
  final_sum: 'La suma final que escribió',
  quotient: 'La cifra del cociente que eligió',
  product: 'El producto que colocó debajo',
  remainder: 'La resta intermedia que escribió',
  bring_down: 'La cifra que bajó',
};

function normalizeProblemQuestion(value?: string | null): string {
  return String(value || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase();
}

const VerticalStepErrors: React.FC<{ errors: NonNullable<RankingRow['stepErrors']>; mode: ResultMode }> = ({ errors, mode }) => <details className="mt-3 rounded-xl border border-rose-500/20 bg-rose-950/20 p-3">
  <summary className="cursor-pointer text-xs font-bold text-rose-200">{mode === 'problems' ? 'Errores en pasos de operación vertical' : 'Errores de procedimiento'} · {errors.length}</summary>
  <ul className="mt-2 grid gap-1.5 text-[11px] text-slate-300 sm:grid-cols-2">{errors.map((error, index) => {
    const meta = OPERATION_STEP_META[error.operation]?.[error.stepType];
    const operation = RESULT_OPERATION_NAMES[error.operation] || error.operation;
    const label = meta?.label || error.stepNote || error.stepType;
    const subject = VERTICAL_STEP_SUBJECTS[error.stepType] || 'Lo que escribió en este paso';
    return <li key={`${error.questionNumber}-${error.stepNumber}-${index}`} className="rounded-md bg-slate-950/60 px-2.5 py-2">
      <strong>{mode === 'problems' ? `Problema ${error.questionNumber}` : `Pregunta ${error.questionNumber}`} · {operation} · {label}</strong>
      <div className="mt-1 text-slate-400">{meta?.help || error.stepNote || 'Revise este paso del procedimiento.'}</div>
      <div className="mt-1">{error.placeLabel ? `En ${error.placeLabel}, ` : ''}{subject}: <strong className="text-rose-200">{error.entered}</strong>; se esperaba <strong className="text-emerald-200">{error.expected}</strong>.</div>
      {mode === 'problems' && error.question && <div className="mt-1 text-slate-500">{error.question}</div>}
    </li>;
  })}</ul>
</details>;

const ProblemProcessDetails: React.FC<{ row: RankingRow; questions: QuestionDetailItem[]; operationFilter: string | null }> = ({ row, questions, operationFilter }) => {
  const summary = row.problemResults;
  if (!summary?.items?.length) return <p className="mt-3 rounded-lg border border-amber-500/20 bg-amber-950/20 p-3 text-xs text-amber-200">Esta prueba no guardó el detalle de los intentos por etapa.</p>;
  const modalityKind = summary.modality === 'keywords' ? 'Palabras clave' : summary.modality === 'operation' ? 'Elegir operación' : summary.modality === 'complete' ? 'Completar operación' : 'Problema contextual';
  const items = summary.items.filter((item) => {
    if (!operationFilter) return true;
    const matchedQuestion = questions.find((question) => normalizeProblemQuestion(question.question) === normalizeProblemQuestion(item.problem));
    return matchedQuestion ? problemKindLabel(matchedQuestion.problemKind) === operationFilter : modalityKind === operationFilter;
  });
  if (!items.length) return null;
  const identification = operationFilter
    ? { attempted: items.length, correct: items.filter(item => item.identificationCorrect).length }
    : summary.identification;
  const solving = operationFilter
    ? { attempted: items.filter(item => item.solvingAttempted).length, correct: items.filter(item => item.solvingCorrect).length }
    : summary.solving;
  return <section className="mt-3 rounded-xl border border-cyan-500/20 bg-cyan-950/10 p-3">
    <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><h5 className="text-xs font-extrabold text-cyan-100">En qué parte del proceso se equivocó</h5><span className="text-[10px] text-slate-400">{identification.correct}/{identification.attempted} identificaciones correctas · {solving.correct}/{solving.attempted} resoluciones correctas</span></div>
    <div className="space-y-2">{items.map((item, index) => <article key={`${item.problemId}-${index}`} className="rounded-lg border border-slate-700 bg-slate-950/60 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2"><p className="min-w-0 flex-1 text-xs font-semibold leading-relaxed text-slate-100">{item.problem || 'Enunciado no guardado'}</p><span className={item.completed ? 'text-[10px] font-bold text-emerald-300' : 'text-[10px] font-bold text-rose-300'}>{item.completed ? 'Completado' : 'Sin completar'}</span></div>
      {item.attempts?.length ? <ol className="mt-2 space-y-1.5">{item.attempts.map((attempt, attemptIndex) => <li key={`${attempt.stage}-${attemptIndex}`} className={`rounded-md px-2.5 py-2 text-[11px] ${attempt.correct ? 'bg-emerald-500/[0.07] text-emerald-100' : 'bg-rose-500/[0.08] text-rose-100'}`}><div className="flex flex-wrap justify-between gap-1"><strong>{PROBLEM_STAGE_LABELS[attempt.stage] || attempt.stage}</strong><span>{attempt.correct ? 'Correcto' : 'Aquí hubo un error'}</span></div><div className="mt-1 break-words">Escribió o eligió: {attempt.response || 'Sin respuesta'}{!attempt.correct && <span> · Se esperaba: {attempt.expected || 'No registrado'}</span>}</div></li>)}</ol> : <p className="mt-2 text-[10px] text-amber-200">Se registró el resultado del problema, pero no las respuestas de cada etapa.</p>}
    </article>)}</div>
  </section>;
};

const ModeResultsSection: React.FC<{
  row: RankingRow;
  mode: ResultMode;
  questions: QuestionDetailItem[];
  visualization: 'matrix' | 'bars';
  operationFilter: string | null;
  onSelectOperation: (operation: string) => void;
}> = ({ row, mode, questions, visualization, operationFilter, onSelectOperation }) => {
  const totals = statusTotals(questions);
  const detail: NonNullable<RankingRow['questionDetail']> = {};
  questions.forEach((question) => {
    const operation = Object.entries(row.questionDetail || {}).find(([, rows]) => rows.includes(question))?.[0] || 'other';
    if (!detail[operation]) detail[operation] = [];
    detail[operation].push(question);
  });
  const filteredDetail: NonNullable<RankingRow['questionDetail']> = {};
  Object.entries(detail).forEach(([operation, rows]) => {
    const senseActivityFilter = mode === 'individual' && operationFilter?.startsWith('N:') ? operationFilter.slice(2) : null;
    const selected = rows.filter((question) => !operationFilter || (senseActivityFilter ? operation === 'N' && question.activityMode === senseActivityFilter : mode === 'problems' ? problemKindLabel(question.problemKind) === operationFilter : operation === operationFilter));
    if (selected.length) filteredDetail[operation] = selected;
  });
  const operationCount = Object.keys(detail).length;
  const stepErrors = (row.stepErrors || []).filter((error) => {
    if (normalizeResultMode(error.questionMode) !== mode) return false;
    if (mode !== 'problems') return !operationFilter || (!operationFilter.startsWith('N:') && error.operation === operationFilter);
    if (!operationFilter) return true;
    return questions.some((question) => problemKindLabel(question.problemKind) === operationFilter && normalizeProblemQuestion(question.question) === normalizeProblemQuestion(error.question));
  });
  return <section className="rounded-2xl border border-slate-700 bg-slate-900/80 p-4 sm:p-5" data-result-mode={mode}>
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/5 pb-3"><div className="flex items-center gap-2.5"><span className="grid h-9 w-9 place-items-center rounded-xl bg-cyan-950 text-lg">{RESULT_MODE_ICONS[mode]}</span><div><h4 className="font-extrabold text-base text-slate-100">{RESULT_MODE_LABELS[mode]}</h4><p className="text-[11px] text-slate-400">{mode === 'unclassified' ? 'Registro anterior: el modo no quedó guardado' : `${totals.total} ${totals.total === 1 ? 'pregunta' : 'preguntas'} · ${operationCount} ${operationCount === 1 ? 'operación' : 'operaciones'}`}</p></div></div><div className="flex items-center gap-3 text-[11px]"><span className="text-emerald-300">{totals.correct} correctas</span><span className="text-rose-300">{totals.wrong} incorrectas</span><span className="text-slate-400">{totals.timeout} sin tiempo</span><strong className={`rounded-lg bg-cyan-950 px-2.5 py-1 font-mono text-sm ${totals.pct === null ? 'text-slate-400' : scoreText(totals.pct)}`}>{totals.pct === null ? '—' : `${totals.pct}%`}</strong></div></div>
    <ModeOperationCards questions={questions} mode={mode} activeOperation={operationFilter} onSelectOperation={onSelectOperation} />
    {mode === 'problems' && <ProblemProcessDetails row={row} questions={questions} operationFilter={operationFilter} />}
    {stepErrors.length > 0 && <VerticalStepErrors errors={stepErrors} mode={mode} />}
    {visualization === 'bars' ? <ExerciseBars row={{ ...row, questionDetail: filteredDetail }} mode={mode} scopeKey={mode} /> : <ModeExerciseMatrix row={row} mode={mode} operationFilter={operationFilter} />}
  </section>;
};

export function buildReportData(
  student: RankingRow,
  testName: string,
  testDate: string,
  visualization: 'matrix' | 'bars'
): StudentReport {
  const text = (value: unknown) => (value === null || value === undefined || value === '' ? null : displayAnswer(value));
  const sections = getModeQuestionGroups(student).map(([mode, questions]) => {
    const questionDetail = Object.fromEntries(Object.entries(student.questionDetail || {})
      .map(([operation, rows]) => [operation, rows.filter((question) => questions.includes(question))]));
    return {
      title: RESULT_MODE_LABELS[mode],
      groups: getExerciseBarGroups({ ...student, questionDetail }, mode).filter((group) => group.total > 0).map((group) => ({
        operation: group.operation,
        category: group.category,
        exercises: (['correct', 'wrong', 'timeout'] as const).flatMap((status) => group.exercises[status].map((exercise) => ({
          question: exercise.question, answer: text(exercise.studentAnswer), expected: text(exercise.expectedAnswer), status,
        }))),
      })),
    };
  });
  return {
    student: student.name, grade: student.grade || '', group: student.group || '', testName, date: testDate,
    score: Number(student.score) || 0, pct: Math.round(accuracy(student) * 10) / 10, durationMs: student.duration,
    view: visualization, sections,
    procedureErrors: (student.stepErrors || []).map((error) => `Pregunta ${error.questionNumber} · ${RESULT_OPERATION_NAMES[error.operation] || error.operation}${error.placeLabel ? ` · ${error.placeLabel}` : ''}: escribió ${error.entered}, se esperaba ${error.expected}.`),
  };
}

function formatClock(ms?: number): string {
  if (!ms) return '—';
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} min`;
}

// Promedio del tiempo que cada pregunta estuvo en pantalla; no cuenta las pausas entre preguntas.
function averageQuestionSeconds(row: RankingRow): string {
  const times = Object.values(row.questionDetail || {}).flat()
    .map((question) => (question as QuestionDetailItem & { elapsedMs?: number }).elapsedMs)
    .filter((ms): ms is number => typeof ms === 'number' && Number.isFinite(ms) && ms > 0);
  return times.length ? `${(times.reduce((sum, ms) => sum + ms, 0) / times.length / 1000).toFixed(1)} s` : '—';
}

interface PruebasViewProps {
  rows: RankingRow[];
  onSelectStudent: (name: string) => void;
  onDeleteResult: (id: number) => void;
  playerAvatarMap: Map<string, any>;
}

export const PruebasView: React.FC<PruebasViewProps> = ({
  rows,
  onSelectStudent,
  onDeleteResult,
  playerAvatarMap
}) => {
  const examRows = rows.filter((r) => r.isExam);
  const getStudentGrade = (row: RankingRow) =>
    String(row.grade || '').trim() ||
    String(playerAvatarMap.get(row.name.trim().toLocaleLowerCase())?.grade || '').trim() ||
    '—';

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
  const [detailOperationFilters, setDetailOperationFilters] = useState<Partial<Record<ResultMode, string>>>({});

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
                        scoreText(avgPct)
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
                  setDetailOperationFilters({});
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
                  <div className={`font-mono font-bold ${scoreText(avgPct)}`}>{avgPct}% promedio</div>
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
  const selectedStudentModeGroups = selectedStudentRow ? getModeQuestionGroups(selectedStudentRow) : [];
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

  const captureResults = () => downloadTableCapture(
    selectedTestId,
    `${selectedDate} · Resultados de la evaluación · ${currentTestResults.length} alumnos`,
    ['#', 'Alumno', 'Grado', 'Grupo', 'Puntaje', 'Porcentaje', 'Aciertos', 'Errores', 'Sin contestar', 'Tiempo total', 'Promedio por pregunta'],
    currentTestResults.map((r, idx) => [
      { text: String(idx + 1) },
      { text: r.name },
      { text: getStudentGrade(r) },
      { text: r.group || r.groups?.map(item => item.name).filter(Boolean).join(', ') || playerAvatarMap.get(r.name.trim().toLocaleLowerCase())?.groupLabel || '—' },
      { text: (r.score || 0).toLocaleString(), color: '#fcd34d' },
      { text: `${r.pct}%`, color: scoreHex(r.pct) },
      { text: `${r.correct ?? 0} / ${r.total ?? 0}`, color: '#34d399' },
      { text: String(r.wrong ?? 0), color: '#fb7185' },
      { text: String(r.timeout ?? 0) },
      { text: formatClock(r.duration) },
      { text: averageQuestionSeconds(r), color: '#67e8f9' },
    ]),
  );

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
              onClick={() => { setSelectedStudentId(r.id); setDetailOperationFilters({}); }}
              className={`p-3.5 rounded-2xl border text-center transition-all cursor-pointer ${
                selectedStudentRow?.id === r.id
                  ? 'bg-slate-900 border-cyan-400 shadow-md ring-1 ring-cyan-400/50'
                  : 'bg-slate-900/80 border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="text-2xl mb-1">{medal}</div>
              <div className="font-bold text-sm text-slate-100">{r.name}</div>
              <div className="text-xs text-slate-400">{getStudentGrade(r) === '—' ? 'Sin grado' : getStudentGrade(r)}</div>
              {r.group && <div className="text-[11px] text-slate-500">{r.group}</div>}
              <div className="mt-2 text-base font-extrabold font-mono text-amber-300">
                {(r.score || 0).toLocaleString()} pts
              </div>
              <div className={`text-xs font-semibold font-mono ${scoreText(r.pct)}`}>{r.pct}% aciertos</div>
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
            {groupSummaryRow && <ExerciseBars row={groupSummaryRow} heading="Respuestas agrupadas por operación" scopeKey="grupo" summary />}
          </div>
        )}
      </section>

      {/* Full Results Table */}
      <div className="w-full bg-slate-900/90 border border-cyan-500/15 rounded-2xl overflow-hidden shadow-lg shadow-black/20">
        <div className="p-3.5 bg-slate-950/80 border-b border-slate-800 flex items-center justify-between">
          <h4 className="font-bold text-xs uppercase tracking-wider text-slate-300">
            Resultados de la Evaluación
          </h4>
          <div className="flex flex-wrap items-center justify-end gap-3">
            <span className="text-xs text-slate-500">Haz clic en un alumno para ver sus respuestas</span>
            <button type="button" onClick={captureResults} title="Descarga una imagen de esta tabla" className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/35 bg-cyan-500/10 px-3 py-1.5 text-xs font-bold text-cyan-200 transition-colors hover:bg-cyan-500/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300">
              <Download className="h-3.5 w-3.5" /><span>Captura</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px] table-fixed text-center text-xs border-collapse">
            <colgroup>
              {['4%', '16%', '8%', '6%', '8%', '9%', '9%', '7%', '8%', '8%', '9%', '8%'].map((width, i) => <col key={i} style={{ width }} />)}
            </colgroup>
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 font-bold uppercase text-[11px]">
                <th className="py-3 px-2">#</th>
                <th className="py-3 px-2 text-left">Alumno</th>
                <th className="py-3 px-2">Grado</th>
                <th className="py-3 px-2">Grupo</th>
                <th className="py-3 px-2">Puntaje</th>
                <th className="py-3 px-2">Porcentaje</th>
                <th className="py-3 px-2">Aciertos</th>
                <th className="py-3 px-2">Errores</th>
                <th className="py-3 px-2">Sin contestar</th>
                <th className="py-3 px-2" title="Desde que inició la prueba hasta que la terminó">Tiempo total</th>
                <th className="py-3 px-2" title="Segundos que tardó en promedio en cada pregunta">Promedio por pregunta</th>
                <th className="py-3 px-2">Acción</th>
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
                    onClick={() => { setSelectedStudentId(r.id); setDetailOperationFilters({}); }}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-cyan-400/20 shadow-[inset_0_0_0_1px_rgba(34,211,238,0.35)]' : 'hover:bg-slate-800/40'
                    }`}
                  >
                    <td className={`py-2.5 px-2 text-center font-bold font-mono ${isSelected ? 'border-l-4 border-cyan-300 text-cyan-100' : 'text-slate-400'}`}>
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-2">
                      <div className="flex items-center gap-2">
                        <StudentAvatar name={r.name} avatarConfig={avatarCfg} size={28} />
                        <span className={`font-bold ${isSelected ? 'text-sm text-white' : 'text-slate-200'}`}>
                          {r.name}{isSelected && <span className="mt-0.5 block text-[9px] font-extrabold uppercase tracking-wider text-cyan-300">Alumno seleccionado</span>}
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-2 text-slate-400">{getStudentGrade(r)}</td>
                    <td className="py-2.5 px-2 text-slate-400">{r.group || r.groups?.map(item => item.name).filter(Boolean).join(', ') || playerAvatarMap.get(r.name.trim().toLocaleLowerCase())?.groupLabel || '—'}</td>
                    <td className="py-2.5 px-2 font-bold font-mono text-amber-300">
                      {(r.score || 0).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-2 font-bold font-mono">
                      <span
                        className={
                          scoreText(r.pct)
                        }
                      >
                        {r.pct}%
                      </span>
                    </td>
                    <td className="py-2.5 px-2 font-mono text-emerald-400">{r.correct ?? 0} / {r.total ?? 0}</td>
                    <td className="py-2.5 px-2 font-mono text-rose-400">{r.wrong ?? 0}</td>
                    <td className="py-2.5 px-2 font-mono text-slate-400">{r.timeout ?? 0}</td>
                    <td className="py-2.5 px-2 font-mono text-slate-300">{formatClock(r.duration)}</td>
                    <td className="py-2.5 px-2 font-mono text-cyan-300">{averageQuestionSeconds(r)}</td>
                    <td className="py-2.5 px-2 text-center">
                      {isSelected ? (
                        <button
                          type="button"
                          onClick={event => { event.stopPropagation(); onDeleteResult(r.id); }}
                          aria-label={`Eliminar resultado publicado de ${r.name}`}
                          title={`Eliminar resultado de ${r.name}`}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-400/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-bold text-rose-200 transition-colors hover:border-rose-300/60 hover:bg-rose-500/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Borrar
                        </button>
                      ) : (
                        <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold text-slate-400">Ver ejercicios</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="border-t border-slate-800 px-3.5 py-2.5 text-[11px] leading-relaxed text-slate-400"><strong className="text-slate-300">Tiempo total:</strong> minutos y segundos desde que el alumno inició la prueba hasta que la terminó. <strong className="text-slate-300">Promedio por pregunta:</strong> segundos que tardó en cada pregunta, en promedio. No incluye las transiciones entre preguntas, por eso al multiplicarlo no da exactamente el tiempo total. “—” indica que ese dato no se guardó.</p>
      </div>

      {/* Exercise Matrix Grid Panel for Selected Student */}
      {selectedStudentRow && (
        <div data-print-student-details className="p-4 sm:p-5 rounded-2xl bg-slate-900 border border-slate-800 shadow-lg">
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
              <button type="button" title="En impresión, selecciona Guardar como PDF" onClick={() => printStudentReport(buildReportData(selectedStudentRow, selectedTestId, selectedDate || '', exerciseVisualization))} aria-label={`Generar PDF de ${exerciseVisualization === 'matrix' ? 'matriz' : 'gráfica'} de ${selectedStudentRow.name}`} className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-400/35 bg-indigo-500/10 px-3 py-2 text-xs font-bold text-indigo-200 transition-colors hover:bg-indigo-500/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-300">
                <Printer className="h-3.5 w-3.5" /><span>Generar PDF</span>
              </button>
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

          {selectedStudentModeGroups.length > 0 ? (
            <div className="space-y-5" data-testid="student-mode-details">
              {selectedStudentModeGroups.map(([mode, questions]) => (
                <ModeResultsSection
                  key={mode}
                  row={selectedStudentRow}
                  mode={mode}
                  questions={questions}
                  visualization={exerciseVisualization}
                  operationFilter={detailOperationFilters[mode] || null}
                  onSelectOperation={(operation) => setDetailOperationFilters(current => {
                    const next = { ...current };
                    if (next[mode] === operation) delete next[mode];
                    else next[mode] = operation;
                    return next;
                  })}
                />
              ))}
            </div>
          ) : selectedStudentRow.tableDetail && Object.values(selectedStudentRow.tableDetail).some((tables) => Object.keys(tables).length > 0) ? (
            <div className="space-y-4" data-testid="legacy-exercise-details">
              <div className="rounded-xl border border-cyan-500/20 bg-cyan-950/20 p-3 text-xs text-cyan-100"><strong>Modo Cálculo Mental.</strong> Este registro anterior conserva el resumen por operación y tabla, pero no el detalle de cada pregunta.</div>
              {Object.entries(selectedStudentRow.tableDetail).filter(([, tables]) => Object.keys(tables).length > 0).sort(([a], [b]) => compareOperations(a, b)).map(([op, tables]) => (
                <section key={op} className="rounded-xl border border-slate-700 bg-slate-950/40 p-3">
                  <div className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-300">Operación {op}</div>
                  <div className="overflow-x-auto pb-2"><div className="grid min-w-[680px] grid-cols-8 gap-1.5">
                    {Object.entries(tables).sort(([a], [b]) => compareTableNumbers(a, b)).map(([tbl, stats]) => {
                      const pct = stats.total > 0 ? Math.round((stats.correct / stats.total) * 100) : 0;
                      return <div key={tbl} className={`min-h-[76px] rounded-lg border px-1 py-2 text-center ${scoreBadge(pct)}`}>
                        <div className="text-xs font-bold font-mono">Tabla {tbl}</div><div className="mt-0.5 font-mono text-sm font-extrabold">{pct}%</div><div className="font-mono text-[10px] opacity-75">{stats.correct}/{stats.total}</div>
                      </div>;
                    })}
                  </div></div>
                </section>
              ))}
            </div>
          ) : (
            <div className="py-6 text-center text-xs text-slate-500">No hay desglose por pregunta de Cálculo Mental guardado para este registro anterior.</div>
          )}
        </div>
      )}
    </div>
  );
};
