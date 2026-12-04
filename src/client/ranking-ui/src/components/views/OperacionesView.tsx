import React, { useState } from 'react';
import { RankingRow, OperationType, QuestionDetailItem } from '../../types/ranking';
import { StudentAvatar } from '../StudentAvatar';
import { Delta, MIN_SAMPLE, PctBar, SortTh, panelClass, ratio, sortBy, useSort } from '../compare';

interface OperacionesViewProps {
  rows: RankingRow[];
  onSelectStudent: (name: string) => void;
  playerAvatarMap: Map<string, any>;
}

const OP_LIST: OperationType[] = ['×', '+', '−', '÷'];
const OP_NAMES: Record<OperationType, string> = {
  '×': 'Multiplicación',
  '+': 'Suma',
  '−': 'Resta',
  '÷': 'División'
};
const OP_ICONS: Record<OperationType, string> = {
  '×': '✖️',
  '+': '➕',
  '−': '➖',
  '÷': '➗'
};
const OP_COLORS: Record<OperationType, { bar: string; text: string; bg: string }> = {
  '×': { bar: '#a78bfa', text: 'text-purple-400', bg: 'bg-purple-500/10 border-purple-500/30' },
  '+': { bar: '#34d399', text: 'text-emerald-400', bg: 'bg-emerald-500/10 border-emerald-500/30' },
  '−': { bar: '#fbbf24', text: 'text-amber-400', bg: 'bg-amber-500/10 border-amber-500/30' },
  '÷': { bar: '#60a5fa', text: 'text-blue-400', bg: 'bg-blue-500/10 border-blue-500/30' }
};

interface DigitResultGroup {
  key: string;
  label: string;
  correct: number;
  wrong: number;
  timeout: number;
  total: number;
}

function digitCount(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? String(Math.abs(Math.trunc(parsed))).length : 0;
}

function operationDigitLabel(operation: OperationType, first: number, second: number): string {
  const cifra = (count: number) => `${count} ${count === 1 ? 'cifra' : 'cifras'}`;
  if (operation === '\u00d7') return `Multiplicando ${cifra(first)} · multiplicador ${cifra(second)}`;
  if (operation === '+') return `Sumando arriba ${cifra(first)} · abajo ${cifra(second)}`;
  if (operation === '\u2212') return `Minuendo ${cifra(first)} · sustraendo ${cifra(second)}`;
  return `Dividendo ${cifra(first)} · divisor ${cifra(second)}`;
}

function getDigitResultGroups(rows: RankingRow[], operation: OperationType): DigitResultGroup[] {
  const groups = new Map<string, DigitResultGroup>();
  rows.forEach((row) => {
    const isOperationsRow = row.setupMode === 'operations' || row.gameMode === 'operations';
    const questions = row.questionDetail?.[operation] || [];
    questions.forEach((question: QuestionDetailItem) => {
      if (question.mode ? question.mode !== 'operations' : !isOperationsRow) return;
      const numbers = question.question.match(/\d+/g) || [];
      const firstDigits = digitCount(question.dividend ?? question.a ?? numbers[0]);
      const secondDigits = digitCount(question.b ?? numbers[1]);
      if (!firstDigits || !secondDigits) return;
      const key = `${firstDigits}|${secondDigits}`;
      const group = groups.get(key) || {
        key,
        label: operationDigitLabel(operation, firstDigits, secondDigits),
        correct: 0,
        wrong: 0,
        timeout: 0,
        total: 0,
      };
      if (question.status === 'correct') group.correct += 1;
      else if (question.status === 'wrong') group.wrong += 1;
      else group.timeout += 1;
      group.total += 1;
      groups.set(key, group);
    });
  });
  return [...groups.values()].sort((a, b) => {
    const [aFirst, aSecond] = a.key.split('|').map(Number);
    const [bFirst, bSecond] = b.key.split('|').map(Number);
    return aFirst - bFirst || aSecond - bSecond;
  });
}

export const OperacionesView: React.FC<OperacionesViewProps> = ({
  rows,
  onSelectStudent,
  playerAvatarMap
}) => {
  const [activeOp, setActiveOp] = useState<OperationType>('×');
  const { sort, toggle } = useSort({ key: 'pct', dir: -1 });

  // Aggregated data for this operation
  const studentMap = new Map<
    string,
    {
      name: string;
      grade: string;
      correct: number;
      wrong: number;
      timeout: number;
      total: number;
      games: number;
    }
  >();

  rows.forEach((r) => {
    const opRes = r.tblResults?.[activeOp];
    if (!opRes || opRes.total === 0) return;

    const key = r.name;
    if (!studentMap.has(key)) {
      studentMap.set(key, {
        name: r.name,
        grade: r.grade || '',
        correct: 0,
        wrong: 0,
        timeout: 0,
        total: 0,
        games: 0
      });
    }
    const st = studentMap.get(key)!;
    st.correct += opRes.correct || 0;
    st.wrong += opRes.wrong || 0;
    st.timeout += opRes.timeout || 0;
    st.total += opRes.total || 0;
    st.games += 1;
  });

  const students = [...studentMap.values()]
    .map((st) => ({
      ...st,
      pct: st.total > 0 ? Math.round((st.correct / st.total) * 100) : 0
    }))
    .sort((a, b) => b.pct - a.pct || b.total - a.total);
  const digitGroups = getDigitResultGroups(rows, activeOp);
  const totals = students.reduce((acc, st) => ({ correct: acc.correct + st.correct, total: acc.total + st.total }), { correct: 0, total: 0 });
  const groupPct = ratio(totals.correct, totals.total);
  const sortedStudents = sortBy<(typeof students)[number]>(students, sort, (st, key) => key === 'name' ? st.name : key === 'grade' ? st.grade || null
    : key === 'correct' ? st.correct : key === 'wrong' ? st.wrong : key === 'timeout' ? st.timeout : key === 'total' ? st.total : key === 'games' ? st.games
    : st.total < MIN_SAMPLE ? null : st.pct);

  return (
    <div className="space-y-6">
      {/* 4 Operations Selector Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {OP_LIST.map((op) => {
          const isSelected = activeOp === op;
          const col = OP_COLORS[op];
          // Calc totals
          const currentOpRows = rows.filter((r) => (r.tblResults?.[op]?.total || 0) > 0);
          const totalCorrect = currentOpRows.reduce(
            (acc, r) => acc + (r.tblResults?.[op]?.correct || 0),
            0
          );
          const totalAttempts = currentOpRows.reduce(
            (acc, r) => acc + (r.tblResults?.[op]?.total || 0),
            0
          );
          const avg = totalAttempts > 0 ? Math.round((totalCorrect / totalAttempts) * 100) : null;

          return (
            <button
              key={op}
              onClick={() => setActiveOp(op)}
              className={`p-4 rounded-2xl border text-center transition-all ${
                isSelected
                  ? `${col.bg} shadow-lg ring-1 ring-cyan-400/50`
                  : 'bg-slate-900/80 border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="text-2xl mb-1.5">{OP_ICONS[op]}</div>
              <div className="text-xs font-bold text-slate-300">{OP_NAMES[op]}</div>
              <div className="text-xl font-extrabold font-mono text-white mt-1">
                {avg !== null ? `${avg}%` : '—'}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">
                {currentOpRows.length} alumnos · {totalAttempts.toLocaleString()} resp.
              </div>
            </button>
          );
        })}
      </div>

      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-white/5">
        <div className="flex items-center gap-2">
          <span className="text-xl">{OP_ICONS[activeOp]}</span>
          <h3 className="font-extrabold text-base text-slate-100">
            Tabla de Rendimiento en {OP_NAMES[activeOp]}
          </h3>
        </div>
        <span className="text-xs text-slate-400 font-medium">
          {students.length} {students.length === 1 ? 'alumno evaluado' : 'alumnos evaluados'}
        </span>
      </div>

      <section className={`${panelClass} overflow-hidden`} aria-label={`Rendimiento por cantidad de cifras en ${OP_NAMES[activeOp]}`}>
        <div className="flex flex-wrap items-end justify-between gap-2 p-4">
          <div><h4 className="text-sm font-extrabold text-slate-100">Comparativa por cantidad de cifras</h4><p className="mt-1 text-[11px] text-slate-400">Cada fila separa las cifras de ambos operandos.</p></div>
          {digitGroups.length > 0 && <span className="text-[10px] text-slate-500">{digitGroups.reduce((sum, group) => sum + group.total, 0)} ejercicios con detalle</span>}
        </div>
        {digitGroups.length ? <div className="overflow-x-auto"><table className="cmp-table w-full min-w-[720px] text-left text-xs">
          <thead className="bg-slate-950/70 text-[11px] uppercase tracking-wide text-slate-400"><tr><th className="px-4 py-3">Tipo de ejercicio</th><th className="px-3 py-3">Aciertos</th><th className="px-3 py-3">Reparto</th><th className="px-3 py-3">Correctas</th><th className="px-3 py-3">Incorrectas</th><th className="px-3 py-3">Sin tiempo</th><th className="px-3 py-3">Ejercicios</th></tr></thead>
          <tbody className="divide-y divide-slate-800/70">{digitGroups.map(group => <tr key={group.key} className={`hover:bg-slate-800/30 ${group.total < MIN_SAMPLE ? 'opacity-60' : ''}`}>
            <td className="px-4 py-2.5 font-bold text-slate-100">{group.label}</td>
            <td className="w-[170px] px-3 py-2.5"><PctBar pct={ratio(group.correct, group.total)} /></td>
            <td className="px-3 py-2.5"><div className="mx-auto flex h-2 w-32 overflow-hidden rounded-full bg-slate-800" role="img" aria-label={`${group.correct} correctas, ${group.wrong} incorrectas y ${group.timeout} sin tiempo`}><span className="bg-emerald-400" style={{ width: `${group.correct / group.total * 100}%` }} /><span className="bg-rose-400" style={{ width: `${group.wrong / group.total * 100}%` }} /><span className="bg-slate-500" style={{ width: `${group.timeout / group.total * 100}%` }} /></div></td>
            <td className="px-3 py-2.5 font-mono text-emerald-300">{group.correct}</td>
            <td className="px-3 py-2.5 font-mono text-rose-300">{group.wrong}</td>
            <td className="px-3 py-2.5 font-mono text-slate-400">{group.timeout}</td>
            <td className="px-3 py-2.5 font-mono text-slate-300">{group.total}</td>
          </tr>)}</tbody>
        </table></div> : <p className="mx-4 mb-4 rounded-xl border border-dashed border-slate-700 p-3 text-center text-xs text-slate-400">No hay detalle por pregunta para agrupar esta operación por cifras. El resumen por alumno sigue disponible.</p>}
        {digitGroups.some(group => group.total < MIN_SAMPLE) && <p className="border-t border-slate-800 px-4 py-2 text-center text-[11px] text-slate-500">Las filas atenuadas tienen menos de {MIN_SAMPLE} ejercicios.</p>}
      </section>

      {/* Table */}
      {!students.length ? (
        <div className="text-center py-12 bg-slate-900/50 border border-dashed border-slate-800 rounded-3xl">
          <div className="text-3xl mb-2">{OP_ICONS[activeOp]}</div>
          <div className="text-sm font-bold text-slate-300">
            No hay registros de {OP_NAMES[activeOp]} para los filtros seleccionados
          </div>
        </div>
      ) : (
        <div className="w-full bg-slate-900/90 border border-cyan-500/15 rounded-2xl overflow-hidden shadow-lg shadow-black/20">
          <div className="overflow-x-auto">
            <table className="cmp-table cmp-second w-full min-w-[960px] text-left text-xs border-collapse">
              <thead className="border-b border-slate-800 bg-slate-950/70 text-[11px] text-slate-400"><tr><th className="w-12 px-3 py-3.5 text-center">#</th><SortTh label="Alumno" sortKey="name" sort={sort} onSort={toggle} /><SortTh label="Grado" sortKey="grade" sort={sort} onSort={toggle} /><SortTh label="Aciertos" sortKey="pct" sort={sort} onSort={toggle} firstDir={-1} /><th className="px-3 py-3.5 font-bold uppercase tracking-wide">Vs. grupo</th><SortTh label="Correctas" sortKey="correct" sort={sort} onSort={toggle} firstDir={-1} /><SortTh label="Errores" sortKey="wrong" sort={sort} onSort={toggle} firstDir={-1} /><SortTh label="Sin tiempo" sortKey="timeout" sort={sort} onSort={toggle} firstDir={-1} /><SortTh label="Respuestas" sortKey="total" sort={sort} onSort={toggle} firstDir={-1} /><SortTh label="Partidas" sortKey="games" sort={sort} onSort={toggle} firstDir={-1} /></tr></thead>
              <tbody className="divide-y divide-slate-800/60">
                {sortedStudents.map((st, index) => {
                  const rank = `${index + 1}`;
                  const avatarCfg = playerAvatarMap.get(st.name.toLowerCase())?.avatar;

                  return (
                    <tr key={st.name} className="hover:bg-slate-800/40 transition-colors">
                      <td className="py-3 px-3 text-center font-bold text-slate-400 font-mono">
                        {rank}
                      </td>
                      <td className="py-3 px-4">
                        <div
                          onClick={() => onSelectStudent(st.name)}
                          className="flex items-center gap-2.5 cursor-pointer group"
                        >
                          <StudentAvatar
                            name={st.name}
                            avatarConfig={avatarCfg}
                            size={32}
                            className="group-hover:ring-2 ring-cyan-400/40 transition-all"
                          />
                          <span className="font-bold text-slate-200 group-hover:text-cyan-300 transition-colors">
                            {st.name}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        {st.grade ? (
                          <span className="px-2 py-0.5 rounded-full bg-slate-800 text-[10px] font-semibold text-slate-300">
                            {st.grade}
                          </span>
                        ) : (
                          <span className="text-slate-600">—</span>
                        )}
                      </td>
                      <td className="w-[170px] px-3 py-3"><PctBar pct={st.pct} /></td>
                      <td className="px-3 py-3">{st.total < MIN_SAMPLE ? <span className="text-slate-500">Pocos datos</span> : <Delta value={groupPct === null ? null : st.pct - groupPct} />}</td>
                      <td className="py-3 px-3 font-mono font-semibold text-emerald-400">
                        {st.correct}
                      </td>
                      <td className="py-3 px-3 font-mono font-semibold text-rose-400">
                        {st.wrong}
                      </td>
                      <td className="py-3 px-3 font-mono text-amber-400">
                        {st.timeout}
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-400">
                        {st.total}
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-500">
                        {st.games}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
