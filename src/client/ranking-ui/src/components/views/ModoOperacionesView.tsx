import React, { useState } from 'react';
import { RankingRow, OperationType } from '../../types/ranking';
import { StudentAvatar } from '../StudentAvatar';
import { AlertTriangle, CheckCircle } from 'lucide-react';

interface ModoOperacionesViewProps {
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

const STEP_META: Record<OperationType, Record<string, { label: string; help: string }>> = {
  '+': {
    carry: { label: 'Llevadas', help: 'Errores al escribir o sumar la llevada.' },
    result: { label: 'Resultado abajo', help: 'Errores al colocar la cifra final.' }
  },
  '−': {
    borrow: { label: 'Pedir prestado', help: 'Errores al pedir prestado o tachar cifras.' },
    result: { label: 'Resultado abajo', help: 'Errores al restar y colocar la cifra.' }
  },
  '×': {
    partial: { label: 'Productos parciales', help: 'Errores al multiplicar cada fila.' },
    carry: { label: 'Llevadas', help: 'Errores en las sumas llevadas al multiplicar.' },
    final_sum: { label: 'Suma final', help: 'Errores al sumar los parciales.' }
  },
  '÷': {
    quotient: { label: 'Cociente arriba', help: 'Errores al elegir el número del cociente.' },
    product: { label: 'Producto debajo', help: 'Errores al multiplicar y colocar debajo.' },
    remainder: { label: 'Resta intermedia', help: 'Errores al restar dentro de la casita.' },
    bring_down: { label: 'Bajar cifra', help: 'Errores al bajar la siguiente cifra.' }
  }
};

export const ModoOperacionesView: React.FC<ModoOperacionesViewProps> = ({
  rows,
  onSelectStudent,
  playerAvatarMap
}) => {
  const [activeOp, setActiveOp] = useState<OperationType>('×');

  // Filter rows that have operations mode data or tblResults for this op
  const opRows = rows.filter((r) => (r.tblResults?.[activeOp]?.total || 0) > 0);

  // Group by student
  const studentMap = new Map<
    string,
    {
      name: string;
      grade: string;
      correct: number;
      wrong: number;
      timeout: number;
      total: number;
      stepStats: Record<string, { correct: number; wrong: number }>;
    }
  >();

  opRows.forEach((r) => {
    const key = r.name;
    if (!studentMap.has(key)) {
      studentMap.set(key, {
        name: r.name,
        grade: r.grade || '',
        correct: 0,
        wrong: 0,
        timeout: 0,
        total: 0,
        stepStats: {}
      });
    }
    const st = studentMap.get(key)!;
    const opRes = r.tblResults?.[activeOp] || { correct: 0, wrong: 0, timeout: 0, total: 0 };
    st.correct += opRes.correct || 0;
    st.wrong += opRes.wrong || 0;
    st.timeout += opRes.timeout || 0;
    st.total += opRes.total || 0;

    // Accumulate stepDetail
    const stepObj = r.stepDetail?.[activeOp] || {};
    Object.keys(stepObj).forEach((stepKey) => {
      if (!st.stepStats[stepKey]) st.stepStats[stepKey] = { correct: 0, wrong: 0 };
      st.stepStats[stepKey].correct += stepObj[stepKey].correct || 0;
      st.stepStats[stepKey].wrong += stepObj[stepKey].wrong || 0;
    });
  });

  const students = [...studentMap.values()].map((st) => {
    const pct = st.total > 0 ? Math.round((st.correct / st.total) * 100) : 0;
    // Find dominant step issue
    const issues = Object.entries(st.stepStats)
      .map(([k, val]) => {
        const attempts = (val?.correct || 0) + (val?.wrong || 0);
        return {
          key: k,
          wrong: val?.wrong || 0,
          attempts,
          rate: attempts > 0 ? Math.round((val.wrong / attempts) * 100) : 0,
          label: STEP_META[activeOp]?.[k]?.label || k
        };
      })
      .filter((item) => item.wrong > 0)
      .sort((a, b) => b.wrong - a.wrong);

    return {
      ...st,
      pct,
      dominantIssue: issues[0] || null
    };
  });

  return (
    <div className="space-y-6">
      {/* 4 Operation Category Selector Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {OP_LIST.map((op) => {
          const isSelected = activeOp === op;
          const col = OP_COLORS[op];
          // Calc group accuracy for this op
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
                {currentOpRows.length} alumnos con datos
              </div>
            </button>
          );
        })}
      </div>

      {/* Header bar */}
      <div className="flex items-center justify-between pb-3 border-b border-white/5">
        <div className="flex items-center gap-2">
          <span className="text-xl">{OP_ICONS[activeOp]}</span>
          <h3 className="font-extrabold text-base text-slate-100">
            Diagnóstico paso a paso · {OP_NAMES[activeOp]}
          </h3>
        </div>
        <span className="text-xs text-slate-400 font-medium">
          Identificación de errores en algoritmos matemáticos
        </span>
      </div>

      {/* Student Diagnostic Cards */}
      {!students.length ? (
        <div className="text-center py-12 bg-slate-900/50 border border-dashed border-slate-800 rounded-3xl">
          <div className="text-3xl mb-2">{OP_ICONS[activeOp]}</div>
          <div className="text-sm font-bold text-slate-300">
            No hay registros de {OP_NAMES[activeOp]} para los filtros actuales
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {students.map((st) => {
            const avatarCfg = playerAvatarMap.get(st.name.toLowerCase())?.avatar;
            const metaSteps = STEP_META[activeOp] || {};

            return (
              <div
                key={st.name}
                className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 shadow-md flex flex-col justify-between"
              >
                <div>
                  {/* Top student row */}
                  <div
                    onClick={() => onSelectStudent(st.name)}
                    className="flex items-center justify-between gap-3 mb-3 cursor-pointer group"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <StudentAvatar
                        name={st.name}
                        avatarConfig={avatarCfg}
                        size={40}
                        className="group-hover:ring-2 ring-cyan-400/40 transition-all"
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-slate-200 group-hover:text-cyan-300 transition-colors truncate">
                          {st.name}
                        </div>
                        <div className="text-xs text-slate-400">{st.grade || 'Sin grado'}</div>
                      </div>
                    </div>

                    <div className="text-right">
                      <div
                        className={`text-lg font-bold font-mono ${
                          st.pct >= 80
                            ? 'text-emerald-400'
                            : st.pct >= 50
                            ? 'text-amber-400'
                            : 'text-rose-400'
                        }`}
                      >
                        {st.pct}%
                      </div>
                      <div className="text-[10px] text-slate-500 font-mono">
                        {st.correct}/{st.total} correctas
                      </div>
                    </div>
                  </div>

                  {/* Dominant alert */}
                  {st.dominantIssue ? (
                    <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/25 mb-3 flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                      <div className="text-xs">
                        <span className="font-bold text-rose-300">Foco de atención: </span>
                        <span className="text-rose-200">
                          {st.dominantIssue.label} ({st.dominantIssue.wrong} fallos detectados)
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 mb-3 flex items-center gap-2">
                      <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span className="text-xs text-emerald-300 font-medium">
                        Sin errores críticos de procedimiento
                      </span>
                    </div>
                  )}

                  {/* Step list */}
                  <div className="space-y-2 pt-2 border-t border-white/5">
                    {Object.entries(metaSteps).map(([stepKey, meta]) => {
                      const stats = st.stepStats[stepKey];
                      const attempts = stats ? stats.correct + stats.wrong : 0;
                      const okRate = attempts > 0 ? Math.round((stats.correct / attempts) * 100) : null;

                      return (
                        <div key={stepKey} className="text-xs">
                          <div className="flex items-center justify-between text-slate-400 mb-1">
                            <span className="font-medium text-slate-300">{meta.label}</span>
                            <span className="font-mono text-[11px]">
                              {okRate !== null ? (
                                `${okRate}% éxito (${stats.wrong} fallos)`
                              ) : (
                                <span className="text-slate-600">Sin datos</span>
                              )}
                            </span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{
                                width: `${okRate || 0}%`,
                                backgroundColor:
                                  okRate === null
                                    ? '#334155'
                                    : okRate >= 80
                                    ? '#34d399'
                                    : okRate >= 50
                                    ? '#fbbf24'
                                    : '#f87171'
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
