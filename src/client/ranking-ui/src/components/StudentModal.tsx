import React, { useEffect, useRef } from 'react';
import { RankingRow, OperationType } from '../types/ranking';
import { TabId } from './TabsNav';
import { StudentAvatar } from './StudentAvatar';
import { CalculationMentalProgress } from './CalculationMentalProgress';
import { OperationModeProgress } from './OperationModeProgress';
import { Chart, registerables } from 'chart.js';
import { X, Printer, Trash2, Award, Flame, Calendar, TrendingUp } from 'lucide-react';

Chart.register(...registerables);

interface StudentModalProps {
  isOpen: boolean;
  onClose: () => void;
  studentName: string;
  sourceTab: TabId;
  allGames: RankingRow[];
  playerAvatarMap: Map<string, any>;
  onDeleteGame: (id: number) => void;
  onRequestDeleteStudent: (name: string, ids: number[]) => void;
  /** Limita el historial a estas partidas (distingue alumnos homónimos). */
  onlyIds?: number[] | null;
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
const OP_COLORS: Record<OperationType, { bar: string; text: string }> = {
  '×': { bar: '#a78bfa', text: 'text-purple-400' },
  '+': { bar: '#34d399', text: 'text-emerald-400' },
  '−': { bar: '#fbbf24', text: 'text-amber-400' },
  '÷': { bar: '#60a5fa', text: 'text-blue-400' }
};

export const StudentModal: React.FC<StudentModalProps> = ({
  isOpen,
  onClose,
  studentName,
  sourceTab,
  allGames,
  playerAvatarMap,
  onDeleteGame,
  onRequestDeleteStudent,
  onlyIds
}) => {
  const chartCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartInstanceRef = useRef<Chart | null>(null);

  const studentGames = React.useMemo(() => {
    return allGames
      .filter((g) => {
        if (g.name.toLowerCase() !== studentName.toLowerCase()) return false;
        if (onlyIds && !onlyIds.includes(g.id)) return false;
        if (sourceTab === 'partidas') return !g.isExam && g.gameMode !== 'online' && g.setupMode !== 'operations' && g.gameMode !== 'operations' && g.setupMode !== 'problems';
        if (sourceTab === 'multijugador') return !g.isExam && g.gameMode === 'online';
        if (sourceTab === 'modo-operaciones') return !g.isExam && (g.setupMode === 'operations' || g.gameMode === 'operations');
        if (sourceTab === 'problemas') return !g.isExam && g.setupMode === 'problems';
        if (sourceTab === 'pruebas') return !!g.isExam;
        if (sourceTab === 'alumnos' || sourceTab === 'salon' || sourceTab === 'calor' || sourceTab === 'graficas') return !g.isExam;
        return !g.isExam && g.setupMode !== 'problems';
      })
      .sort((a, b) => b.id - a.id);
  }, [allGames, studentName, sourceTab, onlyIds]);

  const playerAccount = playerAvatarMap.get(studentName.toLowerCase());

  // Aggregated stats
  const totalScore = studentGames.reduce((acc, g) => acc + (g.score || 0), 0);
  const bestScore = studentGames.length ? Math.max(...studentGames.map((g) => g.score || 0)) : 0;
  const avgPct = studentGames.length
    ? Math.round(studentGames.reduce((acc, g) => acc + (g.pct || 0), 0) / studentGames.length)
    : 0;
  const maxStreak = studentGames.length ? Math.max(...studentGames.map((g) => g.streak || 0)) : 0;
  const latestGame = studentGames[0];
  const oldestGame = studentGames[studentGames.length - 1];

  // Operation breakdowns
  const opAgg = React.useMemo(() => {
    const agg: Record<string, { correct: number; wrong: number; timeout: number; total: number }> = {};
    OP_LIST.forEach((op) => {
      agg[op] = { correct: 0, wrong: 0, timeout: 0, total: 0 };
    });
    studentGames.forEach((g) => {
      Object.keys(g.tblResults || {}).forEach((op) => {
        if (!agg[op]) agg[op] = { correct: 0, wrong: 0, timeout: 0, total: 0 };
        const r = g.tblResults[op];
        agg[op].correct += r.correct || 0;
        agg[op].wrong += r.wrong || 0;
        agg[op].timeout += r.timeout || 0;
        agg[op].total += r.total || 0;
      });
    });
    return agg;
  }, [studentGames]);

  // Breakdown by table/digits
  const tblDetailAgg = React.useMemo(() => {
    const map: Record<string, Record<string, { correct: number; wrong: number; total: number }>> = {};
    studentGames.forEach((g) => {
      Object.keys(g.tableDetail || {}).forEach((op) => {
        if (!map[op]) map[op] = {};
        const opDetails = g.tableDetail![op];
        Object.keys(opDetails).forEach((tbl) => {
          let category = tbl;
          if (op === OP_LIST[1] || op === OP_LIST[2]) {
            const operand = Math.abs(Number(tbl));
            const digits = Number.isFinite(operand) ? String(Math.trunc(operand)).length : 0;
            if (digits < 1 || digits > 4) return;
            category = String(digits);
          }
          if (!map[op][category]) map[op][category] = { correct: 0, wrong: 0, total: 0 };
          map[op][category].correct += opDetails[tbl].correct || 0;
          map[op][category].wrong += opDetails[tbl].wrong || 0;
          map[op][category].total += opDetails[tbl].total || 0;
        });
      });
    });
    return map;
  }, [studentGames]);

  // Chart rendering
  useEffect(() => {
    if (!isOpen || !chartCanvasRef.current || !studentGames.length) return;

    if (chartInstanceRef.current) {
      chartInstanceRef.current.destroy();
      chartInstanceRef.current = null;
    }

    const chrono = [...studentGames].reverse();
    const labels = chrono.map((_, i) => `#${i + 1}`);
    const scores = chrono.map((g) => g.score || 0);
    const pcts = chrono.map((g) => g.pct || 0);

    const ctx = chartCanvasRef.current.getContext('2d');
    if (!ctx) return;

    chartInstanceRef.current = new Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            type: 'bar',
            label: 'Puntaje',
            data: scores,
            yAxisID: 'yScore',
            backgroundColor: 'rgba(34, 211, 238, 0.25)',
            borderColor: '#22d3ee',
            borderWidth: 1.5,
            borderRadius: 6,
            order: 2
          },
          {
            type: 'line',
            label: '% Aciertos',
            data: pcts,
            yAxisID: 'yPct',
            borderColor: '#a78bfa',
            backgroundColor: 'rgba(167, 139, 250, 0.15)',
            pointBackgroundColor: '#ffffff',
            pointBorderColor: '#a78bfa',
            pointBorderWidth: 2,
            pointRadius: 4,
            fill: true,
            tension: 0.35,
            order: 1
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            display: true,
            position: 'top',
            labels: { color: '#94a3b8', boxWidth: 12 }
          },
          tooltip: {
            callbacks: {
              title: (items) => {
                const idx = items[0]?.dataIndex ?? 0;
                const g = chrono[idx];
                return `${g.date} ${g.time}`;
              }
            }
          }
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: '#94a3b8' }
          },
          yPct: {
            type: 'linear',
            position: 'left',
            min: 0,
            max: 100,
            grid: { color: 'rgba(255, 255, 255, 0.05)' },
            ticks: {
              color: '#a78bfa',
              callback: (v) => `${v}%`
            }
          },
          yScore: {
            type: 'linear',
            position: 'right',
            grid: { drawOnChartArea: false },
            ticks: {
              color: '#22d3ee',
              callback: (v) => Number(v).toLocaleString()
            }
          }
        }
      }
    });

    return () => {
      if (chartInstanceRef.current) {
        chartInstanceRef.current.destroy();
        chartInstanceRef.current = null;
      }
    };
  }, [isOpen, studentGames]);

  if (!isOpen) return null;

  const printReport = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/80 backdrop-blur-md overflow-y-auto print:p-0 print:bg-white print:static transition-all duration-200">
      <div className="relative w-[94vw] max-w-[1400px] max-h-[92vh] overflow-y-auto bg-slate-900 border border-indigo-500/30 rounded-3xl p-4 sm:p-6 lg:p-7 shadow-2xl shadow-indigo-500/10 text-slate-200 animate-modal-enter print:max-w-none print:max-h-none print:border-none print:shadow-none print:text-slate-900 print:bg-white">
        {/* Close Button */}
        {/* Hero Banner Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-6 border-b border-white/10 print:border-slate-300">
          <div className="flex items-center gap-4">
            <StudentAvatar
              name={studentName}
              avatarConfig={playerAccount?.avatar}
              size={68}
              className="ring-4 ring-indigo-500/20 shadow-md"
            />
            <div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight print:text-slate-900">
                {studentName}
              </h2>
              <div className="flex items-center gap-2 mt-1 flex-wrap text-xs text-slate-400 print:text-slate-600">
                <span className="px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 font-semibold text-slate-300 print:border-slate-300 print:bg-slate-100">
                  {latestGame?.grade || playerAccount?.grade || 'Sin grado'}
                </span>
                <span>·</span>
                <span>Desde {oldestGame?.date || '—'}</span>
                {maxStreak > 0 && (
                  <>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1 text-orange-400 font-bold">
                      <Flame className="w-3.5 h-3.5" />
                      Racha récord: {maxStreak}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 print:hidden w-full sm:w-auto justify-end shrink-0">
            <button
              onClick={printReport}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-indigo-500/15 text-indigo-300 hover:bg-indigo-500/25 border border-indigo-500/30 transition-all"
            >
              <Printer className="w-4 h-4" />
              <span>Imprimir Ficha</span>
            </button>
            <button
              onClick={() => onRequestDeleteStudent(studentName, studentGames.map(game => game.id))}
              disabled={!studentGames.length}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-rose-500/15 text-rose-300 hover:bg-rose-500/25 border border-rose-500/30 transition-all"
            >
              <Trash2 className="w-4 h-4" />
              <span>Eliminar estas {studentGames.length}</span>
            </button>
            <button
              onClick={onClose}
              className="p-2.5 rounded-xl text-slate-400 hover:text-white bg-slate-800/80 hover:bg-slate-700 transition-all border border-slate-700/70"
              aria-label="Cerrar modal"
              title="Cerrar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 4 Summary Highlight Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 my-6">
          <div className="p-3.5 rounded-2xl bg-slate-950/60 border border-slate-800">
            <div className="text-[10px] uppercase font-bold tracking-wider text-slate-400">
              Puntos Totales
            </div>
            <div className="text-xl sm:text-2xl font-extrabold font-mono text-amber-300 mt-1">
              {totalScore.toLocaleString()}
            </div>
          </div>
          <div className="p-3.5 rounded-2xl bg-slate-950/60 border border-slate-800">
            <div className="text-[10px] uppercase font-bold tracking-wider text-slate-400">
              Mejor Puntaje
            </div>
            <div className="text-xl sm:text-2xl font-extrabold font-mono text-cyan-300 mt-1">
              {bestScore.toLocaleString()}
            </div>
          </div>
          <div className="p-3.5 rounded-2xl bg-slate-950/60 border border-slate-800">
            <div className="text-[10px] uppercase font-bold tracking-wider text-slate-400">
              Promedio General
            </div>
            <div
              className={`text-xl sm:text-2xl font-extrabold font-mono mt-1 ${
                avgPct >= 80 ? 'text-emerald-400' : avgPct >= 50 ? 'text-amber-400' : 'text-rose-400'
              }`}
            >
              {avgPct}%
            </div>
          </div>
          <div className="p-3.5 rounded-2xl bg-slate-950/60 border border-slate-800">
            <div className="text-[10px] uppercase font-bold tracking-wider text-slate-400">
              Partidas Jugadas
            </div>
            <div className="text-xl sm:text-2xl font-extrabold font-mono text-indigo-300 mt-1">
              {studentGames.length}
            </div>
          </div>
        </div>

        {sourceTab === 'partidas' && <CalculationMentalProgress games={studentGames} />}
        {sourceTab === 'modo-operaciones' && <OperationModeProgress games={studentGames} />}

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 lg:gap-6 items-start">
        {/* Chart View */}
        <div className="min-w-0 xl:col-start-1 xl:row-start-1">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3 flex items-center gap-1.5">
            <TrendingUp className="w-4 h-4 text-cyan-400" />
            <span>Progreso Histórico (Puntos y % de Aciertos)</span>
          </h3>
          <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800 h-72 relative">
            <canvas ref={chartCanvasRef} />
          </div>
        </div>

        {/* Operation Mastery Cards */}
        {sourceTab !== 'partidas' && sourceTab !== 'modo-operaciones' && <div className="min-w-0 xl:col-start-2 xl:row-start-1">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
            Dominio por Operación
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {OP_LIST.map((op) => {
              const stat = opAgg[op];
              const pct = stat.total > 0 ? Math.round((stat.correct / stat.total) * 100) : null;
              const col = OP_COLORS[op];

              return (
                <div
                  key={op}
                  className="p-3.5 rounded-2xl bg-slate-950/60 border border-slate-800 flex flex-col justify-between"
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-bold text-sm text-slate-200 flex items-center gap-1.5">
                      <span>{OP_ICONS[op]}</span>
                      <span>{OP_NAMES[op]}</span>
                    </span>
                    <span
                      className={`text-sm font-bold font-mono ${
                        pct === null
                          ? 'text-slate-500'
                          : pct >= 80
                          ? 'text-emerald-400'
                          : pct >= 50
                          ? 'text-amber-400'
                          : 'text-rose-400'
                      }`}
                    >
                      {pct !== null ? `${pct}%` : 'Sin datos'}
                    </span>
                  </div>

                  {/* Progress Track */}
                  <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden mb-2">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${pct || 0}%`, backgroundColor: col.bar }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span className="text-emerald-400 font-semibold">{stat.correct} correctas</span>
                    <span className="text-rose-400 font-semibold">{stat.wrong} errores</span>
                    <span>{stat.total} total</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>}

        {/* Table & Digits Breakdown */}
        {sourceTab !== 'partidas' && sourceTab !== 'modo-operaciones' && Object.keys(tblDetailAgg).length > 0 && (
          <div className="min-w-0 xl:col-start-2 xl:row-start-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
              Desglose de Tablas y Cifras
            </h3>
            <div className="space-y-3">
              {OP_LIST.map((op) => {
                const tables = tblDetailAgg[op];
                if (!tables) return null;
                const isMultiplication = op === OP_LIST[0];
                const isAdditionOrSubtraction = op === OP_LIST[1] || op === OP_LIST[2];
                const isDivision = op === OP_LIST[3];
                const categories = isMultiplication
                  ? Array.from({ length: 12 }, (_, index) => index + 1)
                  : isAdditionOrSubtraction
                    ? [1, 2, 3, 4]
                    : isDivision
                      ? [2, 3, 4, 5, 6, 7, 8, 9]
                      : Object.keys(tables).map(Number).sort((a, b) => a - b);

                return (
                  <div key={op} className="p-3.5 rounded-2xl bg-slate-950/60 border border-slate-800">
                    <div className="text-xs font-bold text-slate-300 mb-2 flex items-center gap-1">
                      <span>{OP_ICONS[op]}</span>
                      <span>{OP_NAMES[op]}</span>
                    </div>
                    <div className={isMultiplication
                      ? 'grid grid-cols-3 sm:grid-cols-4 xl:grid-cols-6 gap-2'
                      : isAdditionOrSubtraction
                        ? 'grid grid-cols-4 gap-2'
                        : isDivision
                          ? 'grid grid-cols-4 xl:grid-cols-8 gap-2'
                          : 'flex flex-wrap gap-2'}>
                      {categories.map((tbl) => {
                          const item = tables[String(tbl)] || { correct: 0, wrong: 0, total: 0 };
                          const pct =
                            item.total > 0 ? Math.round((item.correct / item.total) * 100) : 0;
                          return (
                            <div
                              key={tbl}
                              className="px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-700/60 text-center min-w-[70px]"
                            >
                              <div className="text-[10px] text-slate-400 font-bold">
                                {isMultiplication
                                  ? `Tabla ${tbl}`
                                  : isAdditionOrSubtraction
                                    ? `${tbl} ${tbl === 1 ? 'cifra' : 'cifras'}`
                                    : isDivision
                                      ? `Divisor ${tbl}`
                                      : `${tbl} cifras`}
                              </div>
                              <div
                                className={`text-sm font-bold font-mono ${
                                  pct >= 80
                                    ? 'text-emerald-400'
                                    : pct >= 50
                                    ? 'text-amber-400'
                                    : 'text-rose-400'
                                }`}
                              >
                                {pct}%
                              </div>
                              <div className="text-[9px] text-slate-500">
                                {item.correct}/{item.total}
                              </div>
                            </div>
                          );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* History List */}
        <div className="min-w-0 xl:col-start-1 xl:row-start-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
            Historial de Partidas
          </h3>
          <div className="space-y-2 max-h-[34rem] overflow-y-auto pr-1">
            {studentGames.map((game) => (
              <div
                key={game.id}
                className="p-3 rounded-xl bg-slate-950/50 border border-slate-800/80 text-xs"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="font-mono text-slate-400">
                    {game.date} · {game.time}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-800 text-[10px] font-semibold text-slate-300">
                    {game.isExam ? '📝 Prueba' : game.gameMode === 'online' ? '🌐 Multijugador' : game.setupMode === 'problems' ? '🧩 Problemas' : game.setupMode === 'operations' || game.gameMode === 'operations' ? '⚙️ Modo Operaciones' : '🧠 Cálculo Mental'}
                  </span>
                  {game.streak > 0 && (
                    <span className="text-orange-400 font-semibold">🔥 {game.streak}</span>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <span className="font-mono font-bold text-amber-300">
                    {(game.score || 0).toLocaleString()} pts
                  </span>
                  <span
                    className={`font-mono font-bold ${
                      game.pct >= 80
                        ? 'text-emerald-400'
                        : game.pct >= 50
                        ? 'text-amber-400'
                        : 'text-rose-400'
                    }`}
                  >
                    {game.pct}%
                  </span>
                  <button
                    onClick={() => onDeleteGame(game.id)}
                    className="p-1 rounded text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors print:hidden"
                    title={game.gameMode === 'online' ? 'Eliminar sesi\u00F3n multijugador completa' : 'Eliminar partida'}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                </div>
                {!!game.stepErrors?.length && (
                  <div className="mt-3 pt-2.5 border-t border-rose-500/20 space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wide text-rose-300">
                      Errores por paso · {game.stepErrors.length}
                    </div>
                    {game.stepErrors.map((error, index) => (
                      <div key={`${game.id}-step-error-${index}`} className="rounded-lg bg-rose-500/5 px-2.5 py-2 text-[11px] leading-relaxed text-slate-300">
                        <span className="font-semibold text-slate-100">Ejercicio {error.questionNumber}: {error.question}</span>
                        <span className="text-slate-500"> · </span>
                        <span>Paso {error.stepNumber}: {error.stepNote || error.stepType}</span>
                        {error.placeLabel && <span className="text-slate-400"> · {error.placeLabel}</span>}
                        <div className="mt-0.5 text-rose-200">
                          Escribió <b>{error.entered}</b>; era <b>{error.expected}</b>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {game.wrong > 0 && !game.stepErrors?.length && game.setupMode === 'operations' && (
                  <div className="mt-3 pt-2.5 border-t border-white/5 text-[10px] text-slate-500">
                    Esta partida no contiene el desglose de errores por casilla.
                  </div>
                )}
              </div>
            ))}
            {!studentGames.length && (
              <div className="p-5 rounded-xl bg-slate-950/50 border border-slate-800/80 text-sm text-slate-400 text-center">
                {sourceTab === 'problemas' ? 'Aún no hay partidas de Problemas registradas.' : 'Aún no hay partidas de Cálculo Mental registradas.'}
              </div>
            )}
          </div>
        </div>
        </div>
      </div>
    </div>
  );
};
