import React, { useState } from 'react';
import { RankingRow, OperationType } from '../../types/ranking';
import { StudentAvatar } from '../StudentAvatar';
import { MIN_SAMPLE, PctBar, SortTh, panelClass, pctCell, pctText, ratio, sortBy, useSort } from '../compare';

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

export const OPERATION_STEP_META: Record<OperationType, Record<string, { label: string; help: string }>> = {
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
  const { sort, toggle } = useSort({ key: 'pct', dir: 1 });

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
          label: OPERATION_STEP_META[activeOp]?.[k]?.label || k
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

  const steps = Object.entries(OPERATION_STEP_META[activeOp]);
  const groupSteps = steps.map(([key, meta]) => {
    const sum = students.reduce((acc, st) => ({ correct: acc.correct + (st.stepStats[key]?.correct || 0), wrong: acc.wrong + (st.stepStats[key]?.wrong || 0) }), { correct: 0, wrong: 0 });
    return { key, ...meta, correct: sum.correct, wrong: sum.wrong, total: sum.correct + sum.wrong };
  });
  const hardest = groupSteps.filter(step => step.total >= MIN_SAMPLE && step.wrong > 0).sort((a, b) => ratio(a.correct, a.total)! - ratio(b.correct, b.total)!)[0];
  const sortedStudents = sortBy<(typeof students)[number]>(students, sort, (st, key) => {
    if (key === 'name') return st.name;
    if (key === 'pct') return st.total < MIN_SAMPLE ? null : st.pct;
    const stats = st.stepStats[key];
    const total = stats ? stats.correct + stats.wrong : 0;
    return total < MIN_SAMPLE ? null : ratio(stats.correct, total);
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
        <>
          <div className="cmp-cards grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {groupSteps.map(step => {
              const pct = ratio(step.correct, step.total);
              return (
                <article key={step.key} className={`${panelClass} p-4 ${hardest?.key === step.key ? 'ring-1 ring-rose-400/50' : ''}`}>
                  <div className="flex flex-wrap items-center"><span className="text-sm font-bold text-slate-100">{step.label}</span>{hardest?.key === step.key && <span className="rounded-full bg-rose-500/10 px-2 py-0.5 text-[9px] font-bold uppercase text-rose-200">Más difícil</span>}</div>
                  <strong className={`mt-2 block text-2xl font-extrabold tabular-nums ${pctText(pct)}`}>{pct === null ? '—' : `${pct}%`}</strong>
                  <div className="text-[11px] text-slate-400">{step.total ? `${step.wrong} fallos de ${step.total} pasos${step.total < MIN_SAMPLE ? ' · pocos datos' : ''}` : 'Sin datos'}</div>
                  <p className="mt-1 text-[10px] text-slate-500">{step.help}</p>
                </article>
              );
            })}
          </div>

          <section className={`${panelClass} overflow-hidden`}>
            <div className="p-4"><h4 className="text-sm font-extrabold text-slate-100">Alumnos por paso</h4><p className="mt-1 text-[11px] text-slate-400">Porcentaje de éxito en cada paso del algoritmo.</p></div>
            <div className="overflow-x-auto">
              <table className="cmp-table w-full min-w-[820px] border-collapse text-left text-xs">
                <thead className="bg-slate-950/70 text-[11px] text-slate-400">
                  <tr>
                    <SortTh label="Alumno" sortKey="name" sort={sort} onSort={toggle} className="pl-4" />
                    <SortTh label="Aciertos" sortKey="pct" sort={sort} onSort={toggle} />
                    {steps.map(([key, meta]) => <SortTh key={key} label={meta.label} sortKey={key} sort={sort} onSort={toggle} />)}
                    <th className="px-3 py-3 font-bold uppercase tracking-wide">Foco de atención</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {sortedStudents.map(st => (
                    <tr key={st.name} className="hover:bg-slate-800/30">
                      <td className="py-2 pl-4 pr-3">
                        <button type="button" onClick={() => onSelectStudent(st.name)} className="group flex items-center gap-2.5 text-left">
                          <StudentAvatar name={st.name} avatarConfig={playerAvatarMap.get(st.name.toLowerCase())?.avatar} size={32} />
                          <span><span className="block font-bold text-slate-200 group-hover:text-cyan-300">{st.name}</span><span className="block text-[10px] text-slate-500">{st.grade || 'Sin grado'}</span></span>
                        </button>
                      </td>
                      <td className="w-[160px] px-3 py-2"><PctBar pct={st.pct} detail={`${st.correct}/${st.total}`} /></td>
                      {steps.map(([key]) => {
                        const stats = st.stepStats[key];
                        const total = stats ? stats.correct + stats.wrong : 0;
                        const pct = total ? ratio(stats.correct, total) : null;
                        return (
                          <td key={key} className="px-1.5 py-1.5">
                            <div className={`rounded-lg border px-2 py-1.5 ${pctCell(pct)} ${total && total < MIN_SAMPLE ? 'border-dashed opacity-60' : ''}`}>
                              <div className={`font-mono text-sm font-extrabold ${pctText(pct)}`}>{pct === null ? '—' : `${pct}%`}</div>
                              <div className="font-mono text-[10px] text-slate-400">{total ? `${stats.wrong} fallos` : 'Sin datos'}</div>
                            </div>
                          </td>
                        );
                      })}
                      <td className="px-3 py-2 text-[11px]">{st.dominantIssue ? <span className="font-semibold text-rose-200">{st.dominantIssue.label} ({st.dominantIssue.wrong})</span> : Object.keys(st.stepStats).length ? <span className="text-emerald-300">Sin errores</span> : <span className="text-slate-500">Sin datos</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="border-t border-slate-800 px-4 py-2.5 text-center text-[11px] text-slate-500">Foco de atención: el paso con más fallos. Borde punteado: menos de {MIN_SAMPLE} intentos; al ordenar quedan al final.</p>
          </section>
        </>
      )}
    </div>
  );
};
