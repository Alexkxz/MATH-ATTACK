import React from 'react';
import { RankingRow, StudentAggregated } from '../../types/ranking';
import { StudentAvatar } from '../StudentAvatar';
import { Trash2, Flame, Swords } from 'lucide-react';

interface MultijugadorViewProps {
  rows: RankingRow[];
  studentAggregates: StudentAggregated[];
  viewMode: 'tarjetas' | 'tabla';
  selectedIds: Set<number>;
  onToggleSelect: (id: number) => void;
  onSelectStudent: (name: string) => void;
  onDeleteGame: (id: number) => void;
  playerAvatarMap: Map<string, any>;
}

const MP_MODES: Record<string, string> = {
  race: '⚡ Carrera',
  rounds: '🎯 Duelo de Rondas',
  bomb: '💣 Bomba',
  steal: '🃏 Robo de Puntos',
  survival: '🌊 Supervivencia',
  apuestas: '🎰 Apuestas'
};

const OP_ICONS: Record<string, string> = {
  '×': '✖️',
  '+': '➕',
  '−': '➖',
  '÷': '➗'
};

export const MultijugadorView: React.FC<MultijugadorViewProps> = ({
  rows,
  viewMode,
  selectedIds,
  onToggleSelect,
  onSelectStudent,
  onDeleteGame,
  playerAvatarMap
}) => {
  if (!rows.length) {
    return (
      <div className="text-center py-16 bg-slate-900/50 border border-dashed border-slate-800 rounded-3xl">
        <div className="text-4xl mb-3">🌐</div>
        <h3 className="text-base font-bold text-slate-300">No hay partidas multijugador registradas</h3>
        <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
          Los encuentros en red LAN o duelos cara a cara aparecerán en esta sección.
        </p>
      </div>
    );
  }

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
              <th className="py-3.5 px-4">Modo Multijugador</th>
              <th className="py-3.5 px-4">Enfrentamiento</th>
              <th className="py-3.5 px-4">Fecha</th>
              <th className="py-3.5 px-3 w-10 text-center"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {rows.map((row, index) => {
              const isSelected = selectedIds.has(row.id);
              const rank = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `${index + 1}`;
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
                  <td className="py-3 px-4">
                    <span className="px-2.5 py-1 rounded-full text-[10px] font-semibold bg-sky-500/15 text-sky-300 border border-sky-500/30">
                      {MP_MODES[row.mpGameMode || ''] || row.mpGameMode || '🌐 Partida LAN'}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    {row.vs ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-500/10 text-indigo-300 border border-indigo-500/25">
                        <Swords className="w-3 h-3 text-indigo-400" />
                        <span>VS {row.vs}</span>
                      </span>
                    ) : (
                      <span className="text-slate-600">—</span>
                    )}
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
