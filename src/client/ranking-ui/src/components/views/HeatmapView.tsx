import { LEVEL_CLASSES, SCORE_SCALE, scoreLevel } from '../../utils/scoreScale';
import React, { useMemo, useState } from 'react';
import { RankingRow, OperationType } from '../../types/ranking';
import { StudentAvatar } from '../StudentAvatar';
import { MIN_SAMPLE, Segmented, SortTh, panelClass, pctCell, pctFill, pctText, ratio, selectClass, sortBy, useSort } from '../compare';

interface HeatmapViewProps {
  rows: RankingRow[];
  onSelectStudent: (name: string) => void;
  playerAvatarMap: Map<string, any>;
}

const OP_LIST: OperationType[] = ['+', '−', '×', '÷'];
const OP_NAMES: Record<OperationType, string> = { '×': 'Multiplicación', '+': 'Suma', '−': 'Resta', '÷': 'División' };
const NO_GRADE = 'Sin grado';

type Totals = Record<OperationType, { correct: number; total: number }>;
interface Entry { name: string; grade: string; ops: Totals }

const emptyTotals = (): Totals => ({ '×': { correct: 0, total: 0 }, '+': { correct: 0, total: 0 }, '−': { correct: 0, total: 0 }, '÷': { correct: 0, total: 0 } });
const combine = (entries: Entry[]): Totals => entries.reduce((acc, entry) => {
  OP_LIST.forEach(op => { acc[op].correct += entry.ops[op].correct; acc[op].total += entry.ops[op].total; });
  return acc;
}, emptyTotals());
const overallOf = (ops: Totals) => ({ correct: OP_LIST.reduce((s, op) => s + ops[op].correct, 0), total: OP_LIST.reduce((s, op) => s + ops[op].total, 0) });
const pctOf = (stat: { correct: number; total: number }) => ratio(stat.correct, stat.total);
const weakestOf = (ops: Totals) => OP_LIST.filter(op => ops[op].total >= MIN_SAMPLE).sort((a, b) => pctOf(ops[a])! - pctOf(ops[b])!)[0] || null;

const HeatCell: React.FC<{ stat: { correct: number; total: number }; highlight?: boolean }> = ({ stat, highlight }) => {
  const pct = pctOf(stat);
  const few = stat.total > 0 && stat.total < MIN_SAMPLE;
  return (
    <div className={`rounded-lg border px-2 py-1.5 text-center ${pctCell(pct)} ${few ? 'border-dashed opacity-60' : ''} ${highlight ? 'ring-2 ring-rose-400/70' : ''}`} title={few ? `Pocos datos: menos de ${MIN_SAMPLE} respuestas` : undefined}>
      <div className={`font-mono text-sm font-extrabold tabular-nums ${pctText(pct)}`}>{pct === null ? '—' : `${pct}%`}</div>
      <div className="font-mono text-[10px] text-slate-400">{stat.total ? `${stat.correct}/${stat.total}` : 'Sin datos'}</div>
    </div>
  );
};

export const HeatmapView: React.FC<HeatmapViewProps> = ({ rows, onSelectStudent, playerAvatarMap }) => {
  const [grade, setGrade] = useState('');
  const [view, setView] = useState<'alumnos' | 'grados'>('alumnos');
  const [query, setQuery] = useState('');
  const { sort, toggle } = useSort({ key: 'overall', dir: 1 });

  const entries = useMemo(() => {
    const map = new Map<string, Entry>();
    rows.forEach(r => {
      if (!map.has(r.name)) map.set(r.name, { name: r.name, grade: r.grade || NO_GRADE, ops: emptyTotals() });
      const entry = map.get(r.name)!;
      OP_LIST.forEach(op => {
        const result = r.tblResults?.[op];
        if (result && result.total > 0) {
          entry.ops[op].correct += result.correct || 0;
          entry.ops[op].total += result.total;
        }
      });
    });
    return [...map.values()];
  }, [rows]);

  const grades = useMemo(() => [...new Set(entries.map(e => e.grade))].sort((a, b) => (a === NO_GRADE ? 1 : b === NO_GRADE ? -1 : a.localeCompare(b, 'es', { numeric: true }))), [entries]);
  const scope = entries.filter(e => !grade || e.grade === grade);
  const scopeTotals = combine(scope);
  const hardest = weakestOf(scopeTotals);

  const table: Entry[] = view === 'grados'
    ? grades.filter(name => !grade || name === grade).map(name => ({ name, grade: name, ops: combine(entries.filter(e => e.grade === name)) }))
    : scope.filter(e => e.name.toLowerCase().includes(query.trim().toLowerCase()));
  // Las muestras pequeñas no compiten al ordenar: quedan al final.
  const rankable = (stat: { correct: number; total: number }) => (stat.total < MIN_SAMPLE ? null : pctOf(stat));
  const sorted = sortBy<Entry>(table, sort, (e, key) => key === 'name' ? e.name : key === 'overall' ? rankable(overallOf(e.ops)) : rankable(e.ops[key as OperationType]));

  if (!rows.length) {
    return (
      <div className="text-center py-16 bg-slate-900/50 border border-dashed border-slate-800 rounded-3xl">
        <div className="text-4xl mb-3">🗺️</div>
        <h3 className="text-base font-bold text-slate-300">No hay datos suficientes para el mapa de calor</h3>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="cmp-cards grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {OP_LIST.map(op => {
          const pct = pctOf(scopeTotals[op]);
          const measured = scope.filter(e => e.ops[op].total >= MIN_SAMPLE).map(e => pctOf(e.ops[op])!);
          return (
            <article key={op} className={`${panelClass} p-4 ${hardest === op ? 'ring-1 ring-rose-400/50' : ''}`}>
              <div className="flex items-center justify-between gap-2"><span className="text-sm font-bold text-slate-100">{op} {OP_NAMES[op]}</span>{hardest === op && <span className="rounded-full bg-rose-500/10 px-2 py-0.5 text-[9px] font-bold uppercase text-rose-200">Más difícil</span>}</div>
              <div className="mt-2 flex items-baseline justify-between"><strong className={`text-2xl font-extrabold tabular-nums ${pctText(pct)}`}>{pct === null ? '—' : `${pct}%`}</strong><span className="font-mono text-[10px] text-slate-500">{scopeTotals[op].correct}/{scopeTotals[op].total}</span></div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-800"><div className={`h-full ${pctFill(pct)}`} style={{ width: `${pct ?? 0}%` }} /></div>
              <div className="mt-2.5 flex flex-wrap justify-between gap-x-2 gap-y-0.5 text-[10px]">{[...SCORE_SCALE].reverse().map(step => <span key={step.level} className={LEVEL_CLASSES.text[step.level]} title={`${step.label}: ${step.range}`}>{measured.filter(v => scoreLevel(v) === step.level).length} {step.range}</span>)}</div>
            </article>
          );
        })}
      </div>

      <section className={`${panelClass} overflow-hidden`}>
        <div className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Segmented<'alumnos' | 'grados'> value={view} onChange={setView} options={[{ value: 'alumnos', label: 'Por alumno' }, { value: 'grados', label: 'Comparar grados' }]} />
            <select value={grade} onChange={e => setGrade(e.target.value)} aria-label="Grado" className={selectClass}><option value="">Todos los grados</option>{grades.map(name => <option key={name} value={name}>{name}</option>)}</select>
            {view === 'alumnos' && <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Buscar alumno…" aria-label="Buscar alumno" className={selectClass} />}
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
            {[...SCORE_SCALE].reverse().map(step => <span key={step.level} className="inline-flex items-center gap-1.5"><span className={`h-2.5 w-2.5 rounded-sm ${LEVEL_CLASSES.fill[step.level]}`} />{step.range} {step.label.toLowerCase()}</span>)}
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm border border-dashed border-slate-400" />menos de {MIN_SAMPLE} respuestas</span>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="cmp-table w-full min-w-[860px] border-collapse text-left text-xs">
            <thead className="bg-slate-950/80 text-[11px] text-slate-400">
              <tr>
                <SortTh label={view === 'grados' ? 'Grado' : 'Alumno'} sortKey="name" sort={sort} onSort={toggle} className="sticky left-0 z-10 min-w-[190px] bg-slate-950 pl-4" />
                {OP_LIST.map(op => <SortTh key={op} label={OP_NAMES[op]} sortKey={op} sort={sort} onSort={toggle} className="min-w-[110px] text-center" />)}
                <SortTh label="Global" sortKey="overall" sort={sort} onSort={toggle} className="min-w-[110px] text-center" />
                <th className="px-3 py-3 font-bold uppercase tracking-wide">Reforzar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {sorted.map(entry => {
                const weakest = weakestOf(entry.ops);
                const needs = weakest && pctOf(entry.ops[weakest])! < 85 ? weakest : null;
                return (
                  <tr key={entry.name} className="transition-colors hover:bg-slate-800/30">
                    <td className="sticky left-0 z-10 bg-slate-900 py-2 pl-4 pr-3">
                      {view === 'grados' ? (
                        <button type="button" onClick={() => { setGrade(entry.name); setView('alumnos'); }} className="text-left text-sm font-bold text-slate-100 hover:text-cyan-300">{entry.name}<span className="block text-[10px] font-normal text-slate-500">{entries.filter(e => e.grade === entry.name).length} {entries.filter(e => e.grade === entry.name).length === 1 ? 'alumno' : 'alumnos'}</span></button>
                      ) : (
                        <button type="button" onClick={() => onSelectStudent(entry.name)} className="group flex items-center gap-2.5 text-left">
                          <StudentAvatar name={entry.name} avatarConfig={playerAvatarMap.get(entry.name.toLowerCase())?.avatar} size={30} />
                          <span><span className="block font-bold text-slate-200 group-hover:text-cyan-300">{entry.name}</span><span className="block text-[10px] text-slate-500">{entry.grade}</span></span>
                        </button>
                      )}
                    </td>
                    {OP_LIST.map(op => <td key={op} className="px-1.5 py-1.5"><HeatCell stat={entry.ops[op]} highlight={needs === op} /></td>)}
                    <td className="border-l border-slate-800 px-1.5 py-1.5"><HeatCell stat={overallOf(entry.ops)} /></td>
                    <td className="whitespace-nowrap px-3 py-2 text-[11px]">{needs ? <span className="font-semibold text-rose-200">{OP_NAMES[needs]}</span> : weakest ? <span className="text-emerald-300">Sin focos</span> : <span className="text-slate-500">Faltan datos</span>}</td>
                  </tr>
                );
              })}
              {!sorted.length && <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-500">Ningún alumno coincide con los filtros.</td></tr>}
              <tr className="border-t-2 border-slate-700 bg-slate-950">
                <td className="sticky left-0 z-10 bg-slate-950 py-3 pl-4 pr-3 font-bold text-cyan-300">📊 {grade || 'Todos los grados'}</td>
                {OP_LIST.map(op => <td key={op} className="px-1.5 py-1.5"><HeatCell stat={scopeTotals[op]} /></td>)}
                <td className="border-l border-slate-800 px-1.5 py-1.5"><HeatCell stat={overallOf(scopeTotals)} /></td>
                <td className="px-3 py-2 text-[11px] font-semibold text-rose-200">{hardest ? OP_NAMES[hardest] : '—'}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="text-center border-t border-slate-800 px-4 py-2.5 text-[11px] text-slate-500">Global = aciertos totales entre respuestas totales. El borde rojo marca la operación a reforzar: la más baja por debajo de 85% con al menos {MIN_SAMPLE} respuestas. Al ordenar, las muestras menores quedan al final.</p>
      </section>
    </div>
  );
};
