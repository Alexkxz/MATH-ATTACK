import React from 'react';
import { RankingRow, StudentAggregated } from '../../types/ranking';
import { StudentAvatar } from '../StudentAvatar';
import { Trash2, Flame } from 'lucide-react';

interface PartidasViewProps {
  rows: RankingRow[];
  studentAggregates: StudentAggregated[];
  viewMode: 'tarjetas' | 'tabla';
  selectedIds: Set<number>;
  onToggleSelect: (id: number) => void;
  onSelectStudent: (name: string) => void;
  onDeleteGame: (id: number) => void;
  playerAvatarMap: Map<string, any>;
  studentRecordLabel?: 'partida' | 'prueba';
  emptyTitle?: string;
  emptyDescription?: string;
}

const OP_ICONS: Record<string, string> = {
  '×': '✖️',
  '+': '➕',
  '−': '➖',
  '÷': '➗'
};

const OP_COLORS: Record<string, string> = {
  '×': '#a78bfa',
  '+': '#34d399',
  '−': '#fbbf24',
  '÷': '#60a5fa'
};

const GAME_TYPES: Record<string, string> = {
  free: '🕊️ Libre',
  timed: '⏱️ Tiempo',
  lives: '❤️ Vidas',
  countdown: '⏳ Contrarreloj',
  streak: '🔥 Racha',
  survival: '💀 Supervivencia',
  bot: '🤖 Bot'
};

export const PartidasView: React.FC<PartidasViewProps> = ({
  rows,
  studentAggregates,
  viewMode,
  selectedIds,
  onToggleSelect,
  onSelectStudent,
  onDeleteGame,
  playerAvatarMap,
  studentRecordLabel = 'partida',
  emptyTitle = 'No se encontraron partidas',
  emptyDescription = 'Ajusta los filtros de búsqueda o cambia la categoría para visualizar resultados.'
}) => {
  if ((viewMode === 'tabla' && !rows.length) || (viewMode === 'tarjetas' && !studentAggregates.length)) {
    return (
      <div className="text-center py-16 bg-slate-900/50 border border-dashed border-slate-800 rounded-3xl">
        <div className="text-4xl mb-3">🏆</div>
        <h3 className="text-base font-bold text-slate-300">{emptyTitle}</h3>
        <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
          {emptyDescription}
        </p>
      </div>
    );
  }

  // Tarjetas view
  if (viewMode === 'tarjetas') {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {studentAggregates.map((st, idx) => {
          const avatarCfg = playerAvatarMap.get(st.name.toLowerCase())?.avatar;
          const isLeader = idx === 0;

          return (
            <div
              key={st.name}
              data-testid="registered-individual-card"
              onClick={() => onSelectStudent(st.name)}
              className={`group relative p-4 rounded-2xl bg-slate-900/90 border transition-all duration-200 ease-out hover:-translate-y-1 active:scale-[0.99] cursor-pointer flex flex-col justify-between ${
                isLeader
                  ? 'border-amber-500/40 shadow-lg shadow-amber-500/5 hover:border-amber-400 hover:shadow-amber-500/10'
                  : 'border-slate-800 hover:border-indigo-500/40 hover:shadow-lg hover:shadow-indigo-500/10'
              }`}
            >
              {isLeader && (
                <div className="absolute top-3.5 right-3.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 border border-amber-500/30 text-amber-300">
                  Líder
                </div>
              )}

              <div>
                {/* Header */}
                <div className="flex items-center gap-3 mb-3.5">
                  <StudentAvatar
                    name={st.name}
                    avatarConfig={avatarCfg}
                    size={46}
                    className="ring-2 ring-white/10 group-hover:ring-cyan-400/40 transition-all"
                  />
                  <div className="min-w-0 flex-1">
                    <h4 className="font-bold text-sm text-slate-100 group-hover:text-cyan-300 transition-colors truncate">
                      {st.name}
                    </h4>
                    <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5">
                      <span className="font-semibold text-slate-300">{st.grade || 'Sin grado'}</span>
                      <span>·</span>
                      <span>
                        {st.games.length} {studentRecordLabel === 'prueba'
                          ? st.games.length === 1 ? 'prueba' : 'pruebas'
                          : st.games.length === 1 ? 'partida' : 'partidas'}
                      </span>
                      {st.maxStreak > 0 && (
                        <>
                          <span>·</span>
                          <span className="text-orange-400 font-semibold inline-flex items-center gap-0.5">
                            <Flame className="w-3 h-3" />
                            {st.maxStreak}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* 3 mini stats */}
                <div className="grid grid-cols-3 gap-2 mb-3.5">
                  <div className="p-2 rounded-xl bg-slate-950/60 border border-slate-800/80 text-center">
                    <div className="text-[10px] uppercase font-bold text-slate-500">Total</div>
                    <div className="text-sm font-bold font-mono text-amber-300 mt-0.5">
                      {st.totalScore.toLocaleString()}
                    </div>
                  </div>
                  <div className="p-2 rounded-xl bg-slate-950/60 border border-slate-800/80 text-center">
                    <div className="text-[10px] uppercase font-bold text-slate-500">Mejor</div>
                    <div className="text-sm font-bold font-mono text-cyan-300 mt-0.5">
                      {st.bestScore.toLocaleString()}
                    </div>
                  </div>
                  <div className="p-2 rounded-xl bg-slate-950/60 border border-slate-800/80 text-center">
                    <div className="text-[10px] uppercase font-bold text-slate-500">Precisión</div>
                    <div
                      className={`text-sm font-bold font-mono mt-0.5 ${
                        st.avgPct >= 80
                          ? 'text-emerald-400'
                          : st.avgPct >= 50
                          ? 'text-amber-400'
                          : 'text-rose-400'
                      }`}
                    >
                      {st.avgPct}%
                    </div>
                  </div>
                </div>

                {/* Operation Bars */}
                <div className="space-y-1.5 pt-2 border-t border-white/5">
                  {(['×', '+', '−', '÷'] as const).map((op) => {
                    const r = st.opAgg[op];
                    const pct = r && r.total > 0 ? Math.round((r.correct / r.total) * 100) : null;
                    return (
                      <div key={op} className="flex items-center gap-2 text-xs">
                        <span className="w-4 text-center">{OP_ICONS[op]}</span>
                        <div className="flex-1 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${pct || 0}%`,
                              backgroundColor: OP_COLORS[op]
                            }}
                          />
                        </div>
                        <span
                          className={`w-[82px] text-right font-mono text-[10px] tabular-nums ${
                            pct === null
                              ? 'text-slate-600'
                              : pct >= 80
                              ? 'text-emerald-400 font-bold'
                              : pct >= 50
                              ? 'text-amber-400 font-medium'
                              : 'text-rose-400 font-medium'
                          }`}
                        >
                          {pct !== null ? `${pct}% · ${r.correct}/${r.total}` : '—'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  // Tabla view
  return (
    <div className="w-full bg-slate-900/90 border border-cyan-500/15 rounded-2xl overflow-hidden shadow-lg shadow-black/20">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-slate-800 bg-slate-950/70 text-slate-400 font-bold uppercase tracking-wider text-[11px]">
              <th className="py-3.5 px-3 w-10 text-center">Sel</th>
              <th className="py-3.5 px-3 w-12 text-center">#</th>
              <th className="py-3.5 px-4 min-w-[180px]">Alumno</th>
              <th className="py-3.5 px-3">Grado</th>
              <th className="py-3.5 px-4 text-right">Puntaje</th>
              <th className="py-3.5 px-4">Aciertos</th>
              <th className="py-3.5 px-3 text-center">Racha</th>
              <th className="py-3.5 px-3">Modo</th>
              <th className="py-3.5 px-3">Tipo</th>
              <th className="py-3.5 px-4">Operaciones</th>
              <th className="py-3.5 px-4">Fecha</th>
              <th className="py-3.5 px-3 w-10 text-center"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {rows.map((row, index) => {
              const isSelected = selectedIds.has(row.id);
              const rank = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `${index + 1}`;
              const ops = Object.keys(row.tblResults || {}).filter((k) => row.tblResults[k].total > 0);
              const avatarCfg = playerAvatarMap.get(row.name.toLowerCase())?.avatar;

              return (
                <tr
                  key={row.id}
                  className={`hover:bg-slate-800/40 transition-colors ${
                    isSelected ? 'bg-indigo-500/10' : ''
                  }`}
                >
                  <td className="py-3 px-3 text-center">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => onToggleSelect(row.id)}
                      className="w-4 h-4 rounded text-indigo-600 bg-slate-800 border-slate-700 cursor-pointer"
                    />
                  </td>
                  <td className="py-3 px-3 text-center font-bold text-slate-400 font-mono">
                    {rank}
                  </td>
                  <td className="py-3 px-4">
                    <div
                      onClick={() => onSelectStudent(row.name)}
                      className="flex items-center gap-2.5 cursor-pointer group"
                    >
                      <StudentAvatar
                        name={row.name}
                        avatarConfig={avatarCfg}
                        size={32}
                        className="group-hover:ring-2 ring-cyan-400/40 transition-all"
                      />
                      <span className="font-bold text-slate-200 group-hover:text-cyan-300 transition-colors">
                        {row.name}
                      </span>
                    </div>
                  </td>
                  <td className="py-3 px-3">
                    {row.grade ? (
                      <span className="px-2 py-0.5 rounded-full bg-slate-800 text-[10px] font-semibold text-slate-300">
                        {row.grade}
                      </span>
                    ) : (
                      <span className="text-slate-600">—</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <span className="font-extrabold font-mono tabular-nums text-amber-300 text-sm">
                      {(row.score || 0).toLocaleString()}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2">
                      <span
                        className={`font-mono font-bold w-10 ${
                          row.pct >= 80
                            ? 'text-emerald-400'
                            : row.pct >= 50
                            ? 'text-amber-400'
                            : 'text-rose-400'
                        }`}
                      >
                        {row.pct}%
                      </span>
                      <div className="w-16 h-1.5 rounded-full bg-slate-800 overflow-hidden hidden sm:block">
                        <div
                          className={`h-full rounded-full ${
                            row.pct >= 80
                              ? 'bg-emerald-400'
                              : row.pct >= 50
                              ? 'bg-amber-400'
                              : 'bg-rose-400'
                          }`}
                          style={{ width: `${row.pct}%` }}
                        />
                      </div>
                      <span className="text-[10px] text-slate-500 font-mono">
                        ({row.correct}/{row.total || row.correct + row.wrong})
                      </span>
                    </div>
                  </td>
                  <td className="py-3 px-3 text-center">
                    {row.streak > 0 ? (
                      <span className="text-orange-400 font-bold font-mono">🔥{row.streak}</span>
                    ) : (
                      <span className="text-slate-600">—</span>
                    )}
                  </td>
                  <td className="py-3 px-3">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-500/15 text-indigo-300">
                      {row.isExam ? '📝 Prueba' : '🧑 Solo'}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-slate-400 text-xs">
                    {GAME_TYPES[row.gameType || ''] || row.gameType || '—'}
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-1 flex-wrap">
                      {ops.map((op) => (
                        <span
                          key={op}
                          className="px-1.5 py-0.5 rounded-md bg-slate-800 text-[10px] text-slate-300"
                        >
                          {OP_ICONS[op]}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-slate-400 whitespace-nowrap font-mono text-[11px]">
                    {row.date} {row.time}
                  </td>
                  <td className="py-3 px-3 text-center">
                    <button
                      onClick={() => onDeleteGame(row.id)}
                      className="p-1 rounded text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                      title="Eliminar partida"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
