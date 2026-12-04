import React, { useEffect, useRef, useState } from 'react';
import { RankingRow, OperationType } from '../../types/ranking';
import { Chart, registerables } from 'chart.js';
import { PctBar, Segmented, Stat, panelClass, ratio } from '../compare';

Chart.register(...registerables);

interface GraficasViewProps {
  rows: RankingRow[];
}

const OP_LIST: OperationType[] = ['×', '+', '−', '÷'];
const OP_NAMES: Record<OperationType, string> = {
  '×': 'Multiplicación',
  '+': 'Suma',
  '−': 'Resta',
  '÷': 'División'
};

type Section = 'evolucion' | 'operaciones' | 'alumnos' | 'grados';

const dayValue = (date: string) => {
  const [day, month, year] = String(date || '').split(/[/.-]/).map(Number);
  return day && month && year ? new Date(year, month - 1, day).getTime() : 0;
};
const hourOf = (time: string) => {
  const match = String(time || '').match(/(\d{1,2}):\d{2}(?::\d{2})?\s*([ap])?/i);
  if (!match) return -1;
  const hour = Number(match[1]);
  return match[2] ? (hour % 12) + (match[2].toLowerCase() === 'p' ? 12 : 0) : hour;
};
const average = (list: RankingRow[]) => (list.length ? Math.round(list.reduce((sum, r) => sum + (r.pct || 0), 0) / list.length) : null);

const ChartCard: React.FC<{ title: string; note: string; wide?: boolean; children: React.ReactNode }> = ({ title, note, wide, children }) => (
  <div className={`${panelClass} p-4 ${wide ? 'md:col-span-2' : ''}`}>
    <h4 className="text-center text-xs font-bold uppercase tracking-wider text-slate-200">{title}</h4>
    <p className="mb-3 mt-1 text-center text-[11px] text-slate-500">{note}</p>
    <div className="relative h-64">{children}</div>
  </div>
);

export const GraficasView: React.FC<GraficasViewProps> = ({ rows }) => {
  const [section, setSection] = useState<Section>('evolucion');
  const chartRefs = {
    act: useRef<HTMLCanvasElement | null>(null),
    avgDay: useRef<HTMLCanvasElement | null>(null),
    ops: useRef<HTMLCanvasElement | null>(null),
    opsStack: useRef<HTMLCanvasElement | null>(null),
    mod: useRef<HTMLCanvasElement | null>(null),
    top: useRef<HTMLCanvasElement | null>(null),
    grades: useRef<HTMLCanvasElement | null>(null),
    streak: useRef<HTMLCanvasElement | null>(null),
    hours: useRef<HTMLCanvasElement | null>(null),
    improve: useRef<HTMLCanvasElement | null>(null),
    tables: useRef<HTMLCanvasElement | null>(null),
    rivals: useRef<HTMLCanvasElement | null>(null)
  };

  const chartInstances = useRef<Record<string, Chart | null>>({});

  useEffect(() => {
    // Clean up previous charts
    Object.values(chartInstances.current).forEach((c) => {
      if (c) c.destroy();
    });
    chartInstances.current = {};

    Chart.defaults.color = '#94a3b8';
    Chart.defaults.font = { family: "'Plus Jakarta Sans', sans-serif", size: 11 };
    const gridColor = 'rgba(255, 255, 255, 0.05)';

    // 1. Activity by day & daily avg
    const dayCount: Record<string, number> = {};
    const dayPcts: Record<string, number[]> = {};
    rows.forEach((r) => {
      dayCount[r.date] = (dayCount[r.date] || 0) + 1;
      if (!dayPcts[r.date]) dayPcts[r.date] = [];
      dayPcts[r.date].push(r.pct || 0);
    });
    const sortedDays = Object.keys(dayCount).sort((a, b) => dayValue(a) - dayValue(b)).slice(-10);
    const dayAvgs = sortedDays.map((d) => {
      const arr = dayPcts[d] || [];
      return arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : 0;
    });

    if (chartRefs.act.current) {
      chartInstances.current.act = new Chart(chartRefs.act.current, {
        type: 'line',
        data: {
          labels: sortedDays,
          datasets: [
            {
              label: 'Partidas',
              data: sortedDays.map((d) => dayCount[d]),
              borderColor: '#a78bfa',
              backgroundColor: 'rgba(167, 139, 250, 0.15)',
              pointBackgroundColor: '#a78bfa',
              fill: true,
              tension: 0.35,
              pointRadius: 4
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { grid: { color: gridColor }, ticks: { autoSkip: true, maxTicksLimit: 6 } },
            y: { grid: { color: gridColor }, beginAtZero: true }
          }
        }
      });
    }

    if (chartRefs.avgDay.current) {
      chartInstances.current.avgDay = new Chart(chartRefs.avgDay.current, {
        type: 'line',
        data: {
          labels: sortedDays,
          datasets: [
            {
              label: '% Promedio',
              data: dayAvgs,
              borderColor: '#38bdf8',
              backgroundColor: 'rgba(56, 189, 248, 0.15)',
              pointBackgroundColor: '#38bdf8',
              fill: true,
              tension: 0.35,
              pointRadius: 4
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { grid: { color: gridColor }, ticks: { autoSkip: true, maxTicksLimit: 6 } },
            y: {
              grid: { color: gridColor },
              min: 0,
              max: 100,
              ticks: { callback: (v) => `${v}%` }
            }
          }
        }
      });
    }

    // 2. Operations performance
    const opCorrect = OP_LIST.map((op) =>
      rows.reduce((sum, r) => sum + (r.tblResults?.[op]?.correct || 0), 0)
    );
    const opWrong = OP_LIST.map((op) =>
      rows.reduce((sum, r) => sum + (r.tblResults?.[op]?.wrong || 0), 0)
    );
    const opTimeout = OP_LIST.map((op) =>
      rows.reduce((sum, r) => sum + (r.tblResults?.[op]?.timeout || 0), 0)
    );
    const opPcts = OP_LIST.map((_, i) => {
      const tot = opCorrect[i] + opWrong[i] + opTimeout[i];
      return tot > 0 ? Math.round((opCorrect[i] / tot) * 100) : 0;
    });

    if (chartRefs.ops.current) {
      chartInstances.current.ops = new Chart(chartRefs.ops.current, {
        type: 'bar',
        data: {
          labels: OP_LIST.map((op) => `${op} ${OP_NAMES[op]}`),
          datasets: [
            {
              label: '% Aciertos',
              data: opPcts,
              backgroundColor: [
                'rgba(167,139,250,0.7)',
                'rgba(52,211,153,0.7)',
                'rgba(251,191,36,0.7)',
                'rgba(96,165,250,0.7)'
              ],
              borderColor: ['#a78bfa', '#34d399', '#fbbf24', '#60a5fa'],
              borderWidth: 1.5,
              borderRadius: 8
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { grid: { display: false } },
            y: {
              grid: { color: gridColor },
              min: 0,
              max: 100,
              ticks: { callback: (v) => `${v}%` }
            }
          }
        }
      });
    }

    if (chartRefs.opsStack.current) {
      chartInstances.current.opsStack = new Chart(chartRefs.opsStack.current, {
        type: 'bar',
        data: {
          labels: OP_LIST.map((op) => `${op} ${OP_NAMES[op]}`),
          datasets: [
            {
              label: 'Correctas',
              data: opCorrect,
              backgroundColor: 'rgba(52,211,153,0.8)',
              borderRadius: 4
            },
            {
              label: 'Errores',
              data: opWrong,
              backgroundColor: 'rgba(248,113,113,0.8)',
              borderRadius: 4
            },
            {
              label: 'Sin tiempo',
              data: opTimeout,
              backgroundColor: 'rgba(251,191,36,0.8)',
              borderRadius: 4
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: 'top', labels: { boxWidth: 10 } }
          },
          scales: {
            x: { stacked: true, grid: { display: false } },
            y: { stacked: true, grid: { color: gridColor }, beginAtZero: true }
          }
        }
      });
    }

    // 3. Game modes distribution
    let solo = 0,
      duel = 0,
      online = 0,
      operations = 0;
    rows.forEach((r) => {
      if (r.setupMode === 'operations' || r.gameMode === 'operations') operations++;
      else if (r.gameMode === 'online') online++;
      else if (r.gameMode === 'duel') duel++;
      else solo++;
    });

    if (chartRefs.mod.current) {
      chartInstances.current.mod = new Chart(chartRefs.mod.current, {
        type: 'doughnut',
        data: {
          labels: ['🧠 Cálculo Mental', '⚔️ Duelo', '🌐 LAN', '⚙️ Operaciones'],
          datasets: [
            {
              data: [solo, duel, online, operations],
              backgroundColor: [
                'rgba(167, 139, 250, 0.8)',
                'rgba(251, 191, 36, 0.8)',
                'rgba(96, 165, 250, 0.8)',
                'rgba(52, 211, 153, 0.8)'
              ],
              borderColor: '#0f172a',
              borderWidth: 3
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: 'bottom', labels: { boxWidth: 10, padding: 12 } }
          }
        }
      });
    }

    // 4. Top 10 Leaderboard
    const studentBest: Record<string, number> = {};
    rows.forEach((r) => {
      studentBest[r.name] = Math.max(studentBest[r.name] || 0, r.score || 0);
    });
    const top10 = Object.entries(studentBest)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8);

    if (chartRefs.top.current) {
      chartInstances.current.top = new Chart(chartRefs.top.current, {
        type: 'bar',
        data: {
          labels: top10.map(([name]) => name),
          datasets: [
            {
              label: 'Puntaje',
              data: top10.map(([, s]) => s),
              backgroundColor: 'rgba(56, 189, 248, 0.75)',
              borderColor: '#38bdf8',
              borderWidth: 1,
              borderRadius: 6
            }
          ]
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: {
              grid: { color: gridColor },
              ticks: { callback: (v) => Number(v).toLocaleString() }
            },
            y: { grid: { display: false } }
          }
        }
      });
    }

    // 5. Grades distribution
    const gradeSums: Record<string, { totalPct: number; count: number }> = {};
    rows.forEach((r) => {
      const g = r.grade || 'Sin grado';
      if (!gradeSums[g]) gradeSums[g] = { totalPct: 0, count: 0 };
      gradeSums[g].totalPct += r.pct || 0;
      gradeSums[g].count++;
    });
    const gradeLabels = Object.keys(gradeSums).sort((a, b) => a.localeCompare(b, 'es', { numeric: true }));

    if (chartRefs.grades.current) {
      chartInstances.current.grades = new Chart(chartRefs.grades.current, {
        type: 'bar',
        data: {
          labels: gradeLabels,
          datasets: [
            {
              label: '% Promedio',
              data: gradeLabels.map((g) =>
                Math.round(gradeSums[g].totalPct / Math.max(1, gradeSums[g].count))
              ),
              backgroundColor: 'rgba(167, 139, 250, 0.75)',
              borderRadius: 8
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { grid: { display: false } },
            y: {
              grid: { color: gridColor },
              min: 0,
              max: 100,
              ticks: { callback: (v) => `${v}%` }
            }
          }
        }
      });
    }

    // 6. Max Streaks
    const streakMap: Record<string, number> = {};
    rows.forEach((r) => {
      streakMap[r.name] = Math.max(streakMap[r.name] || 0, r.streak || 0);
    });
    const topStreaks = Object.entries(streakMap)
      .filter(([, s]) => s > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8);

    if (chartRefs.streak.current) {
      chartInstances.current.streak = new Chart(chartRefs.streak.current, {
        type: 'bar',
        data: {
          labels: topStreaks.map(([n]) => n),
          datasets: [
            {
              label: 'Racha récord',
              data: topStreaks.map(([, s]) => s),
              backgroundColor: 'rgba(251, 146, 60, 0.75)',
              borderRadius: 6
            }
          ]
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { grid: { color: gridColor } },
            y: { grid: { display: false } }
          }
        }
      });
    }

    // 7. Activity by Hour
    const hours = Array.from({ length: 24 }, () => 0);
    rows.forEach((r) => {
      const h = hourOf(r.time);
      if (h >= 0 && h < 24) hours[h]++;
    });

    if (chartRefs.hours.current) {
      chartInstances.current.hours = new Chart(chartRefs.hours.current, {
        type: 'bar',
        data: {
          labels: hours.map((_, i) => `${String(i).padStart(2, '0')}:00`),
          datasets: [
            {
              label: 'Partidas',
              data: hours,
              backgroundColor: 'rgba(96, 165, 250, 0.75)',
              borderRadius: 4
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { grid: { display: false } },
            y: { grid: { color: gridColor }, beginAtZero: true }
          }
        }
      });
    }

    // 8. Multiplication Tables Mastery
    const tableTotals: Record<number, { correct: number; total: number }> = {};
    rows.forEach((r) => {
      // En el modo Operaciones las claves son operandos, no tablas.
      if (r.setupMode === 'operations' || r.gameMode === 'operations') return;
      const mult = r.tableDetail?.['×'] || {};
      Object.keys(mult).forEach((tblStr) => {
        const tbl = Number(tblStr);
        if (!(tbl >= 1 && tbl <= 20)) return;
        if (!tableTotals[tbl]) tableTotals[tbl] = { correct: 0, total: 0 };
        tableTotals[tbl].correct += mult[tblStr].correct || 0;
        tableTotals[tbl].total += mult[tblStr].total || 0;
      });
    });
    const sortedTables = Object.keys(tableTotals)
      .map(Number)
      .sort((a, b) => a - b);
    const tablePcts = sortedTables.map((t) => {
      const item = tableTotals[t];
      return item.total > 0 ? Math.round((item.correct / item.total) * 100) : 0;
    });

    if (chartRefs.tables.current && sortedTables.length > 0) {
      chartInstances.current.tables = new Chart(chartRefs.tables.current, {
        type: 'line',
        data: {
          labels: sortedTables.map((t) => `Tabla ${t}`),
          datasets: [
            {
              label: '% Acierto',
              data: tablePcts,
              borderColor: '#fbbf24',
              backgroundColor: 'rgba(251, 191, 36, 0.15)',
              pointBackgroundColor: '#fbbf24',
              fill: true,
              tension: 0.3,
              pointRadius: 4
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { grid: { display: false } },
            y: {
              grid: { color: gridColor },
              min: 0,
              max: 100,
              ticks: { callback: (v) => `${v}%` }
            }
          }
        }
      });
    }

    return () => {
      Object.values(chartInstances.current).forEach((c) => {
        if (c) c.destroy();
      });
      chartInstances.current = {};
    };
  }, [rows, section]);

  const operationRows = OP_LIST.map(op => {
    const sum = rows.reduce((acc, r) => {
      const stat = r.tblResults?.[op];
      acc.correct += stat?.correct || 0;
      acc.wrong += stat?.wrong || 0;
      acc.timeout += stat?.timeout || 0;
      return acc;
    }, { correct: 0, wrong: 0, timeout: 0 });
    return { name: OP_NAMES[op], ...sum, total: sum.correct + sum.wrong + sum.timeout };
  });
  const gradeRows = [...new Set(rows.map(r => r.grade || 'Sin grado'))].sort((a, b) => a.localeCompare(b, 'es', { numeric: true })).map(name => {
    const list = rows.filter(r => (r.grade || 'Sin grado') === name);
    return { name, students: new Set(list.map(r => r.name)).size, games: list.length, pct: average(list), best: Math.max(...list.map(r => r.score || 0)) };
  });
  const days = [...new Set(rows.map(r => r.date))].sort((a, b) => dayValue(b) - dayValue(a));
  const recentDays = new Set(days.slice(0, 5));
  const previousDays = new Set(days.slice(5, 10));
  const recent = average(rows.filter(r => recentDays.has(r.date)));
  const previous = average(rows.filter(r => previousDays.has(r.date)));
  const overall = average(rows);
  const headClass = 'bg-slate-950/70 text-[11px] uppercase tracking-wide text-slate-400';

  return (
    <div className="space-y-5">
      <div className="cmp-cards grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Partidas" value={rows.length.toLocaleString()} hint={`${days.length} días con actividad`} />
        <Stat label="Promedio general" value={overall === null ? '—' : `${overall}%`} tone="text-emerald-300" hint="Aciertos por partida" />
        <Stat label="Últimos 5 días activos" value={recent === null ? '—' : `${recent}%`} tone="text-amber-300" hint={previous === null || recent === null ? 'Sin periodo anterior' : `${recent - previous >= 0 ? '+' : ''}${recent - previous} pts vs. los 5 anteriores (${previous}%)`} />
        <Stat label="Alumnos activos" value={new Set(rows.map(r => r.name)).size} tone="text-indigo-300" hint={`Récord: ${(rows.length ? Math.max(...rows.map(r => r.score || 0)) : 0).toLocaleString()} pts`} />
      </div>

      <div className="text-center"><Segmented<Section> value={section} onChange={setSection} options={[{ value: 'evolucion', label: 'Evolución' }, { value: 'operaciones', label: 'Operaciones' }, { value: 'alumnos', label: 'Alumnos' }, { value: 'grados', label: 'Grados y modos' }]} /></div>

      <div key={section} className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {section === 'evolucion' && <>
          <ChartCard title="📈 Promedio de aciertos" note="Últimos 10 días con actividad, del más antiguo al más reciente."><canvas ref={chartRefs.avgDay} /></ChartCard>
          <ChartCard title="📅 Partidas por día" note="Mismos días: ayuda a ver cuántas partidas respaldan cada promedio."><canvas ref={chartRefs.act} /></ChartCard>
          <ChartCard wide title="🕒 Práctica por hora del día" note="Número de partidas según la hora."><canvas ref={chartRefs.hours} /></ChartCard>
        </>}

        {section === 'operaciones' && <>
          <section className={`${panelClass} overflow-hidden md:col-span-2`}>
            <div className="overflow-x-auto"><table className="cmp-table w-full min-w-[640px] text-left text-sm">
              <thead className={headClass}><tr><th className="px-4 py-3">Operación</th><th className="px-3 py-3">Aciertos</th><th className="px-3 py-3">Correctas</th><th className="px-3 py-3">Errores</th><th className="px-3 py-3">Sin tiempo</th><th className="px-3 py-3">Respuestas</th></tr></thead>
              <tbody className="divide-y divide-slate-800/70">{operationRows.map(line => <tr key={line.name}><td className="px-4 py-2.5 font-bold text-slate-100">{line.name}</td><td className="w-[200px] px-3 py-2.5"><PctBar pct={ratio(line.correct, line.total)} /></td><td className="px-3 py-2.5 font-mono text-emerald-300">{line.correct.toLocaleString()}</td><td className="px-3 py-2.5 font-mono text-rose-300">{line.wrong.toLocaleString()}</td><td className="px-3 py-2.5 font-mono text-amber-300">{line.timeout.toLocaleString()}</td><td className="px-3 py-2.5 font-mono text-slate-300">{line.total.toLocaleString()}</td></tr>)}</tbody>
            </table></div>
          </section>
          <ChartCard title="🔢 Porcentaje de aciertos" note="Comparación entre operaciones."><canvas ref={chartRefs.ops} /></ChartCard>
          <ChartCard title="✅ Volumen de respuestas" note="Correctas, errores y sin tiempo."><canvas ref={chartRefs.opsStack} /></ChartCard>
          <ChartCard wide title="📚 Aciertos por tabla de multiplicar" note="Los puntos bajos indican las tablas a reforzar."><canvas ref={chartRefs.tables} /></ChartCard>
        </>}

        {section === 'alumnos' && <>
          <ChartCard title="🏆 Mejor puntaje" note="Los 8 alumnos con el puntaje más alto en una partida."><canvas ref={chartRefs.top} /></ChartCard>
          <ChartCard title="🔥 Racha máxima" note="Las 8 rachas de aciertos más largas."><canvas ref={chartRefs.streak} /></ChartCard>
        </>}

        {section === 'grados' && <>
          <section className={`${panelClass} overflow-hidden md:col-span-2`}>
            <div className="overflow-x-auto"><table className="cmp-table w-full min-w-[620px] text-left text-sm">
              <thead className={headClass}><tr><th className="px-4 py-3">Grado</th><th className="px-3 py-3">Promedio</th><th className="px-3 py-3">Alumnos</th><th className="px-3 py-3">Partidas</th><th className="px-3 py-3">Partidas por alumno</th><th className="px-3 py-3">Récord</th></tr></thead>
              <tbody className="divide-y divide-slate-800/70">{gradeRows.map(line => <tr key={line.name}><td className="px-4 py-2.5 font-bold text-slate-100">{line.name}</td><td className="w-[200px] px-3 py-2.5"><PctBar pct={line.pct} /></td><td className="px-3 py-2.5 font-mono text-slate-300">{line.students}</td><td className="px-3 py-2.5 font-mono text-slate-300">{line.games}</td><td className="px-3 py-2.5 font-mono text-slate-300">{Math.round(line.games / line.students)}</td><td className="px-3 py-2.5 font-mono text-amber-300">{line.best.toLocaleString()}</td></tr>)}</tbody>
            </table></div>
          </section>
          <ChartCard title="🏫 Promedio por grado" note="Aciertos por partida."><canvas ref={chartRefs.grades} /></ChartCard>
          <ChartCard title="🎮 Modos de juego" note="Cómo se reparten las partidas."><canvas ref={chartRefs.mod} /></ChartCard>
        </>}
      </div>
    </div>
  );
};
