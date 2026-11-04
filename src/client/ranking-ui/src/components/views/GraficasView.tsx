import React, { useEffect, useRef } from 'react';
import { RankingRow, OperationType } from '../../types/ranking';
import { Chart, registerables } from 'chart.js';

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

export const GraficasView: React.FC<GraficasViewProps> = ({ rows }) => {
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
    const sortedDays = Object.keys(dayCount).slice(-10);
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
      exam = 0;
    rows.forEach((r) => {
      if (r.isExam) exam++;
      else if (r.gameMode === 'online') online++;
      else if (r.gameMode === 'duel') duel++;
      else solo++;
    });

    if (chartRefs.mod.current) {
      chartInstances.current.mod = new Chart(chartRefs.mod.current, {
        type: 'doughnut',
        data: {
          labels: ['🧑 Individual', '⚔️ Duelo', '🌐 LAN', '📝 Pruebas'],
          datasets: [
            {
              data: [solo, duel, online, exam],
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
    const gradeLabels = Object.keys(gradeSums).sort();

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
      const h = parseInt((r.time || '').split(':')[0], 10);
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
      const mult = r.tableDetail?.['×'] || {};
      Object.keys(mult).forEach((tblStr) => {
        const tbl = Number(tblStr);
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
  }, [rows]);

  return (
    <div className="space-y-6">
      {/* 4 Summary Highlight KPI cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800">
          <div className="text-[10px] uppercase font-bold text-slate-400">Total Partidas</div>
          <div className="text-2xl font-extrabold font-mono text-cyan-300 mt-1">
            {rows.length.toLocaleString()}
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800">
          <div className="text-[10px] uppercase font-bold text-slate-400">Promedio General</div>
          <div className="text-2xl font-extrabold font-mono text-emerald-300 mt-1">
            {rows.length
              ? `${Math.round(rows.reduce((s, r) => s + (r.pct || 0), 0) / rows.length)}%`
              : '—'}
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800">
          <div className="text-[10px] uppercase font-bold text-slate-400">Puntaje Récord</div>
          <div className="text-2xl font-extrabold font-mono text-amber-300 mt-1">
            {rows.length ? Math.max(...rows.map((r) => r.score || 0)).toLocaleString() : '0'}
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800">
          <div className="text-[10px] uppercase font-bold text-slate-400">Alumnos Activos</div>
          <div className="text-2xl font-extrabold font-mono text-indigo-300 mt-1">
            {new Set(rows.map((r) => r.name)).size}
          </div>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Chart 1: Actividad por día */}
        <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 shadow-md">
          <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-3">
            📅 Actividad por Día
          </h4>
          <div className="h-56 relative">
            <canvas ref={chartRefs.act} />
          </div>
        </div>

        {/* Chart 2: Evolución de Promedio */}
        <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 shadow-md">
          <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-3">
            📈 Evolución del Promedio de Aciertos
          </h4>
          <div className="h-56 relative">
            <canvas ref={chartRefs.avgDay} />
          </div>
        </div>

        {/* Chart 3: Rendimiento por Operación */}
        <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 shadow-md">
          <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-3">
            🔢 Rendimiento por Operación (% Aciertos)
          </h4>
          <div className="h-56 relative">
            <canvas ref={chartRefs.ops} />
          </div>
        </div>

        {/* Chart 4: Aciertos vs Errores Apilados */}
        <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 shadow-md">
          <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-3">
            ✅ Aciertos vs Errores vs Sin Tiempo
          </h4>
          <div className="h-56 relative">
            <canvas ref={chartRefs.opsStack} />
          </div>
        </div>

        {/* Chart 5: Modos de Juego */}
        <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 shadow-md">
          <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-3">
            🎮 Distribución de Modos de Juego
          </h4>
          <div className="h-56 relative">
            <canvas ref={chartRefs.mod} />
          </div>
        </div>

        {/* Chart 6: Top Alumnos */}
        <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 shadow-md">
          <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-3">
            🏆 Top Alumnos con Mayor Puntaje
          </h4>
          <div className="h-56 relative">
            <canvas ref={chartRefs.top} />
          </div>
        </div>

        {/* Chart 7: Grados */}
        <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 shadow-md">
          <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-3">
            🏫 Comparativa de Promedio por Grado
          </h4>
          <div className="h-56 relative">
            <canvas ref={chartRefs.grades} />
          </div>
        </div>

        {/* Chart 8: Rachas */}
        <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 shadow-md">
          <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-3">
            🔥 Racha Máxima por Alumno
          </h4>
          <div className="h-56 relative">
            <canvas ref={chartRefs.streak} />
          </div>
        </div>

        {/* Chart 9: Horas */}
        <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 shadow-md">
          <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-3">
            🕒 Actividad de Práctica por Hora del Día
          </h4>
          <div className="h-56 relative">
            <canvas ref={chartRefs.hours} />
          </div>
        </div>

        {/* Chart 10: Tablas */}
        <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 shadow-md">
          <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-3">
            📚 Promedio por Tabla de Multiplicar
          </h4>
          <div className="h-56 relative">
            <canvas ref={chartRefs.tables} />
          </div>
        </div>
      </div>
    </div>
  );
};
