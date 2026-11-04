import React from 'react';
import { RankingRow, OperationType } from '../../types/ranking';
import { StudentAvatar } from '../StudentAvatar';

interface HeatmapViewProps {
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

function getHeatStyle(pct: number | null) {
  if (pct === null) {
    return {
      bg: 'bg-slate-900/40 border-slate-800 text-slate-600',
      tag: 'Sin datos'
    };
  }
  if (pct >= 80) {
    return {
      bg: 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300',
      tag: 'Fuerte'
    };
  }
  if (pct >= 50) {
    return {
      bg: 'bg-amber-500/15 border-amber-500/30 text-amber-300',
      tag: 'Practicar'
    };
  }
  return {
    bg: 'bg-rose-500/15 border-rose-500/30 text-rose-300',
    tag: 'Refuerzo'
  };
}

export const HeatmapView: React.FC<HeatmapViewProps> = ({
  rows,
  onSelectStudent,
  playerAvatarMap
}) => {
  // Aggregate by student
  const studentMap = new Map<
    string,
    {
      name: string;
      grade: string;
      opStats: Record<OperationType, { correct: number; total: number }>;
    }
  >();

  const groupTotals: Record<OperationType, { correct: number; total: number }> = {
    '×': { correct: 0, total: 0 },
    '+': { correct: 0, total: 0 },
    '−': { correct: 0, total: 0 },
    '÷': { correct: 0, total: 0 }
  };

  rows.forEach((r) => {
    const key = r.name;
    if (!studentMap.has(key)) {
      studentMap.set(key, {
        name: r.name,
        grade: r.grade || '',
        opStats: {
          '×': { correct: 0, total: 0 },
          '+': { correct: 0, total: 0 },
          '−': { correct: 0, total: 0 },
          '÷': { correct: 0, total: 0 }
        }
      });
    }
    const st = studentMap.get(key)!;

    OP_LIST.forEach((op) => {
      const res = r.tblResults?.[op];
      if (res && res.total > 0) {
        st.opStats[op].correct += res.correct || 0;
        st.opStats[op].total += res.total || 0;

        groupTotals[op].correct += res.correct || 0;
        groupTotals[op].total += res.total || 0;
      }
    });
  });

  const students = [...studentMap.values()]
    .map((st) => {
      const validPcts = OP_LIST.map((op) => {
        const item = st.opStats[op];
        return item.total > 0 ? (item.correct / item.total) * 100 : null;
      }).filter((v): v is number => v !== null);

      const avgPct = validPcts.length
        ? Math.round(validPcts.reduce((a, b) => a + b, 0) / validPcts.length)
        : null;

      return { ...st, avgPct };
    })
    .sort((a, b) => (b.avgPct ?? -1) - (a.avgPct ?? -1));

  if (!students.length) {
    return (
      <div className="text-center py-16 bg-slate-900/50 border border-dashed border-slate-800 rounded-3xl">
        <div className="text-4xl mb-3">🗺️</div>
        <h3 className="text-base font-bold text-slate-300">No hay datos suficientes para el mapa de calor</h3>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Legend */}
      <div className="flex items-center gap-4 flex-wrap text-xs text-slate-400 p-3 bg-slate-900/60 border border-slate-800 rounded-xl">
        <span className="font-semibold text-slate-300">Nivel de Dominio:</span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-emerald-400" />
          <span>≥ 80% (Fuerte)</span>
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-amber-400" />
          <span>50 - 79% (En práctica)</span>
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-rose-400" />
          <span>&lt; 50% (Requiere apoyo)</span>
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-slate-700" />
          <span>Sin partidas</span>
        </span>
      </div>

      {/* Heatmap Table */}
      <div className="w-full bg-slate-900/90 border border-cyan-500/15 rounded-2xl overflow-hidden shadow-lg shadow-black/20">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-950/80 text-slate-400 font-bold uppercase tracking-wider text-[11px]">
                <th className="py-3.5 px-4 sticky left-0 z-10 bg-slate-950 min-w-[200px]">Alumno</th>
                {OP_LIST.map((op) => (
                  <th key={op} className="py-3.5 px-3 text-center min-w-[120px]">
                    <div className="flex items-center justify-center gap-1">
                      <span>{OP_ICONS[op]}</span>
                      <span>{OP_NAMES[op]}</span>
                    </div>
                  </th>
                ))}
                <th className="py-3.5 px-4 text-center min-w-[100px]">Promedio</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {students.map((st) => {
                const avatarCfg = playerAvatarMap.get(st.name.toLowerCase())?.avatar;

                return (
                  <tr key={st.name} className="hover:bg-slate-800/30 transition-colors">
                    {/* Sticky Student Column */}
                    <td className="py-3 px-4 sticky left-0 z-10 bg-slate-900/95 backdrop-blur-sm">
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
                        <div>
                          <div className="font-bold text-slate-200 group-hover:text-cyan-300 transition-colors truncate">
                            {st.name}
                          </div>
                          <div className="text-[10px] text-slate-400">{st.grade || 'Sin grado'}</div>
                        </div>
                      </div>
                    </td>

                    {/* 4 Operations Cells */}
                    {OP_LIST.map((op) => {
                      const stat = st.opStats[op];
                      const pct =
                        stat.total > 0 ? Math.round((stat.correct / stat.total) * 100) : null;
                      const style = getHeatStyle(pct);

                      return (
                        <td key={op} className="py-2.5 px-2 text-center">
                          <div
                            className={`p-2 rounded-xl border flex flex-col items-center justify-center transition-all ${style.bg}`}
                          >
                            <span className="font-extrabold font-mono text-sm">
                              {pct !== null ? `${pct}%` : '—'}
                            </span>
                            <span className="text-[9px] opacity-75 font-mono">
                              {pct !== null ? `${stat.correct}/${stat.total}` : style.tag}
                            </span>
                          </div>
                        </td>
                      );
                    })}

                    {/* Overall Avg */}
                    <td className="py-3 px-4 text-center">
                      <span
                        className={`font-mono font-extrabold text-sm ${
                          st.avgPct === null
                            ? 'text-slate-600'
                            : st.avgPct >= 80
                            ? 'text-emerald-400'
                            : st.avgPct >= 50
                            ? 'text-amber-400'
                            : 'text-rose-400'
                        }`}
                      >
                        {st.avgPct !== null ? `${st.avgPct}%` : '—'}
                      </span>
                    </td>
                  </tr>
                );
              })}

              {/* Group Average Row */}
              <tr className="bg-slate-950 font-bold border-t-2 border-slate-700">
                <td className="py-3.5 px-4 sticky left-0 z-10 bg-slate-950 text-cyan-300">
                  📊 Promedio del Grupo
                </td>
                {OP_LIST.map((op) => {
                  const stat = groupTotals[op];
                  const pct =
                    stat.total > 0 ? Math.round((stat.correct / stat.total) * 100) : null;
                  const style = getHeatStyle(pct);

                  return (
                    <td key={op} className="py-2.5 px-2 text-center">
                      <div
                        className={`p-2 rounded-xl border flex flex-col items-center justify-center ${style.bg}`}
                      >
                        <span className="font-extrabold font-mono text-sm">
                          {pct !== null ? `${pct}%` : '—'}
                        </span>
                        <span className="text-[9px] opacity-75 font-mono">
                          {pct !== null ? `${stat.correct}/${stat.total}` : 'Sin datos'}
                        </span>
                      </div>
                    </td>
                  );
                })}
                <td className="py-3.5 px-4 text-center text-cyan-300 font-mono text-sm">
                  {(() => {
                    const groupPcts = OP_LIST.map((op) =>
                      groupTotals[op].total > 0
                        ? (groupTotals[op].correct / groupTotals[op].total) * 100
                        : null
                    ).filter((v): v is number => v !== null);
                    return groupPcts.length
                      ? `${Math.round(groupPcts.reduce((a, b) => a + b, 0) / groupPcts.length)}%`
                      : '—';
                  })()}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
