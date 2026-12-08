import React, { useState } from 'react';
import { ProblemResultItem, RankingRow } from '../types/ranking';
import { panelClass, pctText, ratio } from './compare';

const OPS = [
  { value: '+', label: 'Suma' },
  { value: '\u2212', label: 'Resta' },
  { value: '\u00D7', label: 'Multiplicación' },
  { value: '\u00F7', label: 'División' },
];
const opName = (value: string) => OPS.find((op) => op.value === value)?.label || value;
const TOP = 8;

/** Qué operación eligieron cuando la correcta era otra (primera respuesta). */
export const ConfusionTable: React.FC<{ items: ProblemResultItem[] }> = ({ items }) => {
  const lines = OPS.map((expected) => {
    const answers = items.filter((item) => item.operation === expected.value)
      .map((item) => item.attempts?.find((attempt) => attempt.stage === 'operation'))
      .filter(Boolean);
    return { ...expected, total: answers.length, counts: OPS.map((op) => answers.filter((a) => a!.response === op.value).length) };
  }).filter((line) => line.total);
  return (
    <section className={`${panelClass} overflow-hidden`}>
      <div className="p-4"><h3 className="text-sm font-extrabold text-white">¿Con qué confunden cada operación?</h3><p className="mt-1 text-xs text-slate-500">Lee cada fila: de los problemas de esa operación, cuál eligieron primero. En verde los aciertos; más rojo, más confusión.</p></div>
      {lines.length ? (
        <div className="overflow-x-auto"><table className="w-full min-w-[560px] border-separate border-spacing-1 px-2 pb-2 text-center text-xs">
          <thead className="text-[11px] uppercase text-slate-400"><tr><th className="px-3 py-1 text-left">El problema era</th>{OPS.map((op) => <th key={op.value} className="px-2 py-1">Eligieron {op.label}</th>)}</tr></thead>
          <tbody>{lines.map((line) => (
            <tr key={line.value}>
              <th className="px-3 py-2 text-left text-sm font-bold text-slate-100">{line.label}</th>
              {line.counts.map((count, index) => {
                const right = OPS[index].value === line.value;
                const share = ratio(count, line.total)!;
                const tone = right ? 'border-emerald-500/30 bg-emerald-500/15' : share >= 25 ? 'border-rose-500/50 bg-rose-500/30' : share >= 10 ? 'border-rose-500/30 bg-rose-500/15' : 'border-slate-800 bg-slate-950/50';
                return <td key={OPS[index].value} className={`rounded-lg border px-2 py-1.5 ${tone}`}><div className="font-mono text-sm font-extrabold text-slate-100">{share}%</div><div className="font-mono text-[10px] text-slate-400">{count} de {line.total}</div></td>;
              })}
            </tr>
          ))}</tbody>
        </table></div>
      ) : <p className="px-4 pb-6 text-center text-xs text-slate-500">Esta modalidad no pide elegir la operación. Cambia a Operaciones para ver las confusiones.</p>}
    </section>
  );
};

/** Problemas agrupados por enunciado, primero los que más alumnos fallaron. */
export const HardestProblems: React.FC<{ rows: RankingRow[]; operation: string }> = ({ rows, operation }) => {
  const [all, setAll] = useState(false);
  const map = new Map<string, { problem: string; operation: string; tries: number; fails: number; students: Set<string>; failed: Set<string>; wrong: Map<string, number> }>();
  rows.forEach((row) => (row.problemResults?.items || []).forEach((item) => {
    if ((operation && item.operation !== operation) || !item.attempts?.length) return;
    const key = `${item.problemId}|${item.problem}`;
    const entry = map.get(key) || { problem: item.problem || 'Enunciado no guardado', operation: item.operation, tries: 0, fails: 0, students: new Set<string>(), failed: new Set<string>(), wrong: new Map<string, number>() };
    entry.tries += 1;
    entry.students.add(row.name);
    if (!item.firstTryCorrect) {
      entry.fails += 1;
      entry.failed.add(row.name);
      const miss = item.attempts.find((attempt) => !attempt.correct);
      // En la cuenta la respuesta es un número: se aclara para no confundirlo.
      const response = miss?.response && miss.stage === 'solve' ? `resultado ${miss.response}` : miss?.response;
      if (response) entry.wrong.set(response, (entry.wrong.get(response) || 0) + 1);
    }
    map.set(key, entry);
  }));
  const list = [...map.values()].filter((p) => p.fails).sort((a, b) => b.failed.size - a.failed.size || b.fails / b.tries - a.fails / a.tries || b.fails - a.fails);
  return (
    <section className={`${panelClass} p-4`}>
      <h3 className="text-sm font-extrabold text-white">Problemas más fallados</h3>
      <p className="mt-1 text-xs text-slate-500">Ordenados por cuántos alumnos fallaron al primer intento. Útiles para repasar en grupo.</p>
      {list.length ? (
        <ol className="mt-3 space-y-2">{(all ? list : list.slice(0, TOP)).map((p) => {
          const common = [...p.wrong.entries()].sort((a, b) => b[1] - a[1])[0];
          return (
            <li key={p.problem} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3">
              <div className="min-w-[220px] flex-1">
                <p className="text-sm font-semibold text-slate-100">{p.problem}</p>
                <p className="mt-1 text-[11px] text-slate-500">{opName(p.operation)}{common ? ` · Error más común: ${opName(common[0])} (${common[1]})` : ''} · Fallaron: {[...p.failed].join(', ')}</p>
              </div>
              <div className="text-right"><b className={`font-mono text-sm ${pctText(ratio(p.tries - p.fails, p.tries))}`}>{p.failed.size} de {p.students.size} alumnos</b><div className="text-[10px] text-slate-500">{p.fails} de {p.tries} respuestas</div></div>
            </li>
          );
        })}</ol>
      ) : <p className="py-8 text-center text-xs text-slate-500">No hay fallos con estos filtros.</p>}
      {list.length > TOP && <div className="mt-3 text-center"><button type="button" onClick={() => setAll((value) => !value)} className="rounded-xl border border-cyan-500/30 px-3 py-2 text-xs font-semibold text-cyan-300">{all ? `Ver solo ${TOP}` : `Ver los ${list.length} problemas`}</button></div>}
    </section>
  );
};
