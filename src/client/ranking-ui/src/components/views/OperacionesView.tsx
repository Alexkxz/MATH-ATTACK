import React, { useState } from 'react';
import { RankingRow, OperationType } from '../../types/ranking';
import { StudentAvatar } from '../StudentAvatar';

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

export const OperacionesView: React.FC<OperacionesViewProps> = ({
  rows,
  onSelectStudent,
  playerAvatarMap
}) => {
  const [activeOp, setActiveOp] = useState<OperationType>('×');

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
              className={`p-4 rounded-2xl border text-left transition-all ${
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
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-950/70 text-slate-400 font-bold uppercase tracking-wider text-[11px]">
                  <th className="py-3.5 px-3 w-12 text-center">#</th>
                  <th className="py-3.5 px-4 min-w-[180px]">Alumno</th>
                  <th className="py-3.5 px-3">Grado</th>
                  <th className="py-3.5 px-4">Porcentaje de Aciertos</th>
                  <th className="py-3.5 px-3 text-right">Correctas</th>
                  <th className="py-3.5 px-3 text-right">Errores</th>
                  <th className="py-3.5 px-3 text-right">Sin Tiempo</th>
                  <th className="py-3.5 px-3 text-right">Total Resp.</th>
                  <th className="py-3.5 px-3 text-right">Partidas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {students.map((st, index) => {
                  const rank = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `${index + 1}`;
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
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`font-mono font-bold w-10 ${
                              st.pct >= 80
                                ? 'text-emerald-400'
                                : st.pct >= 50
                                ? 'text-amber-400'
                                : 'text-rose-400'
                            }`}
                          >
                            {st.pct}%
                          </span>
                          <div className="w-24 h-1.5 rounded-full bg-slate-800 overflow-hidden hidden sm:block">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{
                                width: `${st.pct}%`,
                                backgroundColor: OP_COLORS[activeOp].bar
                              }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-semibold text-emerald-400">
                        {st.correct}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-semibold text-rose-400">
                        {st.wrong}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-amber-400">
                        {st.timeout}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-slate-400">
                        {st.total}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-slate-500">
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
