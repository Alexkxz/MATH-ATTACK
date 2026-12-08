import React, { useEffect, useRef, useState } from 'react';
import { Chart, ChartConfiguration, registerables } from 'chart.js';
import { OperationType, ProblemResultItem, RankingRow } from '../../types/ranking';
import { scoreHex } from '../../utils/scoreScale';
import { dayLabel, rowDay, dayKey } from '../../utils/period';
import { MIN_SAMPLE, Segmented, Stat, panelClass, pctCell, pctText, ratio } from '../compare';

Chart.register(...registerables);

interface TendenciasViewProps {
  rows: RankingRow[];
  problemRows: RankingRow[];
}

type Section = 'general' | 'tablas' | 'operaciones' | 'problemas';
type Tally = { correct: number; total: number };

const OPS: Array<{ op: OperationType; name: string; color: string }> = [
  { op: '+', name: 'Suma', color: '#34d399' },
  { op: '−', name: 'Resta', color: '#60a5fa' },
  { op: '×', name: 'Multiplicación', color: '#f472b6' },
  { op: '÷', name: 'División', color: '#fbbf24' },
];
const GRID = 'rgba(148, 163, 184, 0.12)';
const isOperationsMode = (row: RankingRow) => row.setupMode === 'operations' || row.gameMode === 'operations';
const add = (tally: Tally, correct = 0, total = 0) => { tally.correct += correct; tally.total += total; return tally; };
const empty = (): Tally => ({ correct: 0, total: 0 });
const pct = (tally: Tally) => ratio(tally.correct, tally.total);
const opTally = (rows: RankingRow[], op: OperationType) => rows.reduce((sum, r) => add(sum, r.tblResults?.[op]?.correct, r.tblResults?.[op]?.total), empty());
const allTally = (rows: RankingRow[]) => OPS.reduce((sum, { op }) => { const t = opTally(rows, op); return add(sum, t.correct, t.total); }, empty());
const show = (value: number | null) => (value === null ? '—' : `${value}%`);

/** Agrupa por semana (de lunes a domingo), de la más antigua a la más reciente. */
function byWeek(rows: RankingRow[]) {
  const weeks = new Map<string, RankingRow[]>();
  rows.forEach((row) => {
    const [y, m, d] = rowDay(row).split('-').map(Number);
    const date = new Date(y, m - 1, d);
    date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
    const key = dayKey(date.getTime());
    if (!weeks.has(key)) weeks.set(key, []);
    weeks.get(key)!.push(row);
  });
  return [...weeks.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([key, list]) => ({ label: dayLabel(key).slice(0, 5), rows: list }));
}

const ChartCard: React.FC<{ title: string; note: string; wide?: boolean; hasData: boolean; config: ChartConfiguration }> = ({ title, note, wide, hasData, config }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const signature = JSON.stringify(config.data);
  useEffect(() => {
    if (!ref.current) return;
    Chart.defaults.color = '#94a3b8';
    Chart.defaults.font = { family: "'Plus Jakarta Sans', sans-serif", size: 11 };
    const chart = new Chart(ref.current, config);
    return () => chart.destroy();
  }, [signature, hasData]);
  return (
    <div className={`${panelClass} min-w-0 p-4 ${wide ? 'md:col-span-2' : ''}`}>
      <h4 className="text-center text-xs font-bold uppercase tracking-wider text-slate-200">{title}</h4>
      <p className="mb-3 mt-1 text-center text-[11px] text-slate-500">{note}</p>
      {hasData ? <div className="relative h-72"><canvas ref={ref} role="img" aria-label={title} /></div> : <p className="py-16 text-center text-xs text-slate-500">No hay datos en este periodo.</p>}
    </div>
  );
};

/** Gráfica de porcentajes: cada serie conserva sus muestras para mostrarlas al pasar el cursor. */
function percentChart(type: 'line' | 'bar', labels: Array<string | string[]>, series: Array<{ label: string; color: string | string[]; tallies: Tally[] }>, legend = true): ChartConfiguration {
  return {
    type,
    data: {
      labels,
      datasets: series.map((s) => ({
        label: s.label,
        data: s.tallies.map(pct),
        borderColor: s.color,
        backgroundColor: s.color,
        borderWidth: type === 'line' ? 2 : 0,
        borderRadius: 6,
        pointRadius: 4,
        tension: 0,
        spanGaps: true,
        samples: s.tallies.map((t) => `${t.correct}/${t.total}`),
      })),
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: legend, position: 'bottom', labels: { usePointStyle: true, boxWidth: 8 } },
        tooltip: { callbacks: { label: (item) => (item.raw === null ? '' : `${item.dataset.label}: ${item.raw}% (${(item.dataset as any).samples[item.dataIndex]})`) } },
      },
      scales: {
        x: { grid: { display: false } },
        y: { min: 0, max: 100, grid: { color: GRID }, ticks: { callback: (v) => `${v}%` } },
      },
    },
  };
}

const weeklyChart = (weeks: ReturnType<typeof byWeek>) => percentChart('line', weeks.map((w) => w.label), OPS.map((o) => ({ label: o.name, color: o.color, tallies: weeks.map((w) => opTally(w.rows, o.op)) })));

const General: React.FC<{ rows: RankingRow[] }> = ({ rows }) => {
  const weeks = byWeek(rows);
  const recent = weeks.length ? pct(allTally(weeks[weeks.length - 1].rows)) : null;
  const previous = weeks.length > 1 ? pct(allTally(weeks[weeks.length - 2].rows)) : null;
  const overall = pct(allTally(rows));
  const activity: ChartConfiguration = {
    type: 'bar',
    data: { labels: weeks.map((w) => w.label), datasets: [{ label: 'Respuestas', data: weeks.map((w) => allTally(w.rows).total), backgroundColor: '#a78bfa', borderRadius: 6 }] },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { grid: { display: false } }, y: { beginAtZero: true, grid: { color: GRID } } } },
  };
  return (
    <>
      <div className="cmp-cards grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Stat label="Partidas" value={rows.length.toLocaleString()} hint={`${new Set(rows.map(rowDay)).size} días con actividad`} />
        <Stat label="Aciertos" value={show(overall)} tone={pctText(overall)} hint="Aciertos entre respuestas totales" />
        <Stat label="Última semana activa" value={show(recent)} tone={pctText(recent)} hint={previous === null || recent === null ? 'Sin semana anterior' : `${recent - previous >= 0 ? '+' : ''}${recent - previous} pts vs. la anterior (${previous}%)`} />
      </div>
      <div className="grid grid-cols-1 gap-4">
        <ChartCard title="📈 Aciertos por operación" note="Cada punto es una semana (lunes a domingo). Toca un nombre abajo para ocultar esa línea." hasData={rows.length > 0} config={weeklyChart(weeks)} />
        <ChartCard title="📅 Respuestas por semana" note="Cuánto se practicó: con pocas respuestas, el porcentaje es menos confiable." hasData={rows.length > 0} config={activity} />
      </div>
    </>
  );
};

function tableTotals(rows: RankingRow[], op: '×' | '÷') {
  const totals = new Map<number, Tally>();
  rows.forEach((r) => {
    Object.entries(r.tableDetail?.[op] || {}).forEach(([key, value]) => {
      const table = Number(key);
      if (!(table >= 1 && table <= 12) || !value.total) return;
      if (!totals.has(table)) totals.set(table, empty());
      add(totals.get(table)!, value.correct, value.total);
    });
  });
  return totals;
}

const TableEvolution: React.FC<{ weeks: ReturnType<typeof byWeek>; tables: number[]; op: '×' | '÷' }> = ({ weeks, tables, op }) => {
  // Solo las semanas en las que se practicó esta operación por tablas.
  const columns = weeks.map((w) => ({ label: w.label, totals: tableTotals(w.rows, op) })).filter((w) => w.totals.size > 0);
  return (
    <section className={`${panelClass} min-w-0 p-4`}>
      <h4 className="text-center text-xs font-bold uppercase tracking-wider text-slate-200">🗓️ Evolución por tabla de {op === '×' ? 'multiplicar' : 'dividir'}</h4>
      <p className="mb-3 mt-1 text-center text-[11px] text-slate-500">Cada columna es una semana (fecha del lunes). Debajo del porcentaje, las respuestas. Atenuadas: menos de {MIN_SAMPLE}.</p>
      {columns.length ? (
        <div className="overflow-x-auto">
          <table className="mx-auto border-separate border-spacing-1 text-center">
            <thead><tr>
              <th className="sticky left-0 z-10 bg-slate-900 px-2 text-left text-[10px] font-bold uppercase text-slate-400">Tabla</th>
              {columns.map((c) => <th key={c.label} className="min-w-[58px] px-1 text-[11px] font-bold text-slate-400">{c.label}</th>)}
            </tr></thead>
            <tbody>
              {tables.map((table) => (
                <tr key={table}>
                  <th className="sticky left-0 z-10 whitespace-nowrap bg-slate-900 px-2 text-left text-xs font-bold text-slate-200">Tabla {table}</th>
                  {columns.map((c) => {
                    const tally = c.totals.get(table) || empty();
                    const value = pct(tally);
                    return (
                      <td key={c.label} className={`rounded-lg border px-1 py-1 ${pctCell(value)} ${tally.total > 0 && tally.total < MIN_SAMPLE ? 'border-dashed opacity-60' : ''}`}>
                        <div className={`font-mono text-xs font-extrabold tabular-nums ${pctText(value)}`}>{show(value)}</div>
                        <div className="font-mono text-[10px] text-slate-400">{tally.total || ''}</div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="py-16 text-center text-xs text-slate-500">No hay datos en este periodo.</p>}
    </section>
  );
};

const Tablas: React.FC<{ rows: RankingRow[] }> = ({ rows }) => {
  const [op, setOp] = useState<'×' | '÷'>('×');
  const [view, setView] = useState<'total' | 'evolucion'>('total');
  const list = rows.filter((r) => !isOperationsMode(r));
  const totals = tableTotals(list, op);
  const tables = [...totals.keys()].sort((a, b) => a - b);
  const tallies = tables.map((t) => totals.get(t)!);
  // Las barras con poca muestra se ven atenuadas.
  const colors = tallies.map((t) => scoreHex(pct(t)!) + (t.total < MIN_SAMPLE ? '55' : ''));
  const labels = tables.map((t, i) => [`Tabla ${t}`, `${pct(tallies[i])}%`, `${tallies[i].total} resp.`]);
  const weakest = tables.filter((t) => totals.get(t)!.total >= MIN_SAMPLE).sort((a, b) => pct(totals.get(a)!)! - pct(totals.get(b)!)!).slice(0, 3);
  return (
    <>
      <div className="flex flex-wrap justify-center gap-3">
        <Segmented<'×' | '÷'> value={op} onChange={setOp} options={[{ value: '×', label: '× Multiplicación' }, { value: '÷', label: '÷ División' }]} />
        <Segmented<'total' | 'evolucion'> value={view} onChange={setView} options={[{ value: 'total', label: 'Total' }, { value: 'evolucion', label: 'Evolución' }]} />
      </div>
      {view === 'evolucion' ? <TableEvolution weeks={byWeek(list)} tables={tables} op={op} /> : <ChartCard title={`📚 Aciertos por tabla de ${op === '×' ? 'multiplicar' : 'dividir'}`} note={weakest.length ? `A reforzar: ${weakest.map((t) => `tabla ${t} (${pct(totals.get(t)!)}%)`).join(', ')}. Atenuadas: menos de ${MIN_SAMPLE} respuestas.` : `Atenuadas: menos de ${MIN_SAMPLE} respuestas.`} hasData={tables.length > 0} config={percentChart('bar', labels, [{ label: 'Aciertos', color: colors, tallies }], false)} />}
    </>
  );
};

const SIZES = ['1 cifra', '2 cifras', '3 cifras', '4 o más'];

const Operaciones: React.FC<{ rows: RankingRow[] }> = ({ rows }) => {
  const list = rows.filter(isOperationsMode);
  const sizes = OPS.map((o) => {
    const tallies = SIZES.map(empty);
    list.forEach((r) => Object.entries(r.tableDetail?.[o.op] || {}).forEach(([key, value]) => {
      if (!/^\d+$/.test(key)) return;
      add(tallies[Math.min(String(Number(key)).length, 4) - 1], value.correct, value.total);
    }));
    return { label: o.name, color: o.color, tallies };
  });
  const overall = pct(allTally(list));
  return (
    <>
      <div className="cmp-cards grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Partidas" value={list.length.toLocaleString()} hint={`Aciertos: ${show(overall)}`} />
        {OPS.map((o) => { const t = opTally(list, o.op); return <React.Fragment key={o.op}><Stat label={o.name} value={show(pct(t))} tone={pctText(pct(t))} hint={`${t.correct}/${t.total}`} /></React.Fragment>; })}
      </div>
      <div className="grid grid-cols-1 gap-4">
        <ChartCard title="📈 Evolución en Modo Operaciones" note="Aciertos de cada operación por semana." hasData={list.length > 0} config={weeklyChart(byWeek(list))} />
        <ChartCard title="🔢 Según el tamaño del número" note="Muestra a partir de cuántas cifras empiezan a fallar." hasData={sizes.some((s) => s.tallies.some((t) => t.total))} config={percentChart('bar', SIZES, sizes)} />
      </div>
    </>
  );
};

const Problemas: React.FC<{ rows: RankingRow[] }> = ({ rows }) => {
  const items: ProblemResultItem[] = rows.flatMap((r) => r.problemResults?.items || []);
  const identify = (list: ProblemResultItem[]) => list.reduce((sum, item) => {
    const first = item.attempts?.find((a) => a.stage === 'operation');
    return first ? add(sum, first.correct ? 1 : 0, 1) : sum;
  }, empty());
  const solve = (list: ProblemResultItem[]) => list.reduce((sum, item) => (item.solvingAttempted ? add(sum, item.solvingCorrect ? 1 : 0, 1) : sum), empty());
  const keyword = (list: ProblemResultItem[]) => list.reduce((sum, item) => {
    const first = item.attempts?.find((a) => a.stage === 'keyword');
    return first ? add(sum, first.correct ? 1 : 0, 1) : sum;
  }, empty());
  const words = keyword(items);
  const perOp = OPS.map((o) => items.filter((item) => item.operation === o.op));
  const identified = identify(items);
  const solved = solve(items);
  return (
    <>
      <div className="cmp-cards grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Partidas de problemas" value={rows.length.toLocaleString()} hint={`${items.length} problemas respondidos`} />
        <Stat label="Reconocen palabras clave" value={show(pct(words))} tone={pctText(pct(words))} hint={`${words.correct}/${words.total} al primer intento`} />
        <Stat label="Identifican la operación" value={show(pct(identified))} tone={pctText(pct(identified))} hint={`${identified.correct}/${identified.total} al primer intento`} />
        <Stat label="Resuelven la cuenta" value={show(pct(solved))} tone={pctText(pct(solved))} hint={solved.total ? `${solved.correct}/${solved.total}` : 'Sin cuentas resueltas'} />
      </div>
      <ChartCard title="🧩 Entender contra resolver" note="Si identificar es bajo, falla la comprensión; si resolver es bajo, falla el cálculo. El detalle está en la pestaña Problemas." hasData={words.total + identified.total + solved.total > 0}
        config={percentChart('bar', OPS.map((o) => o.name), [{ label: 'Palabras clave', color: '#34d399', tallies: perOp.map(keyword) }, { label: 'Identificar la operación', color: '#38bdf8', tallies: perOp.map(identify) }, { label: 'Resolver la cuenta', color: '#a78bfa', tallies: perOp.map(solve) }])} />
    </>
  );
};

export const TendenciasView: React.FC<TendenciasViewProps> = ({ rows, problemRows }) => {
  const [section, setSection] = useState<Section>('general');
  return (
    <div className="space-y-5">
      <div className="text-center"><Segmented<Section> value={section} onChange={setSection} options={[{ value: 'general', label: 'Por operación' }, { value: 'tablas', label: 'Tablas' }, { value: 'operaciones', label: 'Modo Operaciones' }, { value: 'problemas', label: 'Problemas' }]} /></div>
      {section === 'general' && <General rows={rows} />}
      {section === 'tablas' && <Tablas rows={rows} />}
      {section === 'operaciones' && <Operaciones rows={rows} />}
      {section === 'problemas' && <Problemas rows={problemRows} />}
    </div>
  );
};
