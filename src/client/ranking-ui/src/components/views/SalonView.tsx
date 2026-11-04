import React from 'react';
import { PlayerAccount, RankingRow } from '../../types/ranking';
import { StudentAvatar } from '../StudentAvatar';
import { CheckCircle2, Clock, AlertCircle, HelpCircle } from 'lucide-react';

interface SalonViewProps {
  players: PlayerAccount[];
  rankingRows: RankingRow[];
  onSelectStudent: (name: string) => void;
  playerAvatarMap: Map<string, any>;
}

export const SalonView: React.FC<SalonViewProps> = ({
  players,
  rankingRows,
  onSelectStudent,
  playerAvatarMap
}) => {
  // Map of last played game per student
  const lastGameMap = React.useMemo(() => {
    const map = new Map<string, RankingRow>();
    rankingRows.forEach((r) => {
      const key = r.name.toLowerCase();
      if (!map.has(key)) {
        map.set(key, r);
      }
    });
    return map;
  }, [rankingRows]);

  // Group players by grade
  const grouped = React.useMemo(() => {
    const map = new Map<string, PlayerAccount[]>();
    players.forEach((p) => {
      const grade = p.grade || 'Sin grado asignado';
      if (!map.has(grade)) map.set(grade, []);
      map.get(grade)!.push(p);
    });

    const sortedKeys = [...map.keys()].sort((a, b) => {
      if (a === 'Sin grado asignado') return 1;
      if (b === 'Sin grado asignado') return -1;
      return a.localeCompare(b, 'es', { numeric: true });
    });

    return sortedKeys.map((k) => ({
      grade: k,
      students: map.get(k)!
    }));
  }, [players]);

  const getStudentStatus = (player: PlayerAccount) => {
    const lastGame = lastGameMap.get(player.name.toLowerCase());
    const effPct = player.avgPct || (lastGame ? lastGame.pct : 0);
    const hasGames = (player.gamesPlayed && player.gamesPlayed > 0) || !!lastGame;

    if (!hasGames) {
      return {
        label: 'Sin partidas',
        color: 'text-slate-400 bg-slate-800/80 border-slate-700',
        dot: 'bg-slate-500',
        icon: HelpCircle
      };
    }
    if (effPct >= 80) {
      return {
        label: 'Domina',
        color: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30',
        dot: 'bg-emerald-400',
        icon: CheckCircle2
      };
    }
    if (effPct >= 50) {
      return {
        label: 'En progreso',
        color: 'text-amber-300 bg-amber-500/15 border-amber-500/30',
        dot: 'bg-amber-400',
        icon: Clock
      };
    }
    return {
      label: 'Necesita apoyo',
      color: 'text-rose-300 bg-rose-500/15 border-rose-500/30',
      dot: 'bg-rose-400',
      icon: AlertCircle
    };
  };

  return (
    <div className="space-y-8">
      {/* Overview Cards by Grade */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {grouped.map(({ grade, students }) => {
          let hi = 0,
            mid = 0,
            lo = 0,
            none = 0;

          students.forEach((p) => {
            const st = getStudentStatus(p);
            if (st.label === 'Domina') hi++;
            else if (st.label === 'En progreso') mid++;
            else if (st.label === 'Necesita apoyo') lo++;
            else none++;
          });

          return (
            <div
              key={grade}
              className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 shadow-md flex flex-col justify-between"
            >
              <div className="flex items-center justify-between mb-3">
                <h4 className="font-bold text-sm text-slate-100">{grade}</h4>
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-800 text-slate-400">
                  {students.length} {students.length === 1 ? 'alumno' : 'alumnos'}
                </span>
              </div>

              <div className="grid grid-cols-4 gap-2 pt-2 border-t border-white/5 text-center">
                <div className="p-1.5 rounded-xl bg-slate-950/60">
                  <div className="text-base font-extrabold font-mono text-emerald-400">{hi}</div>
                  <div className="text-[9px] uppercase font-bold text-slate-500">Domina</div>
                </div>
                <div className="p-1.5 rounded-xl bg-slate-950/60">
                  <div className="text-base font-extrabold font-mono text-amber-400">{mid}</div>
                  <div className="text-[9px] uppercase font-bold text-slate-500">Progreso</div>
                </div>
                <div className="p-1.5 rounded-xl bg-slate-950/60">
                  <div className="text-base font-extrabold font-mono text-rose-400">{lo}</div>
                  <div className="text-[9px] uppercase font-bold text-slate-500">Apoyo</div>
                </div>
                <div className="p-1.5 rounded-xl bg-slate-950/60">
                  <div className="text-base font-extrabold font-mono text-slate-400">{none}</div>
                  <div className="text-[9px] uppercase font-bold text-slate-500">Inactivo</div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Classroom Student Lists */}
      <div className="space-y-6">
        {grouped.map(({ grade, students }) => (
          <div
            key={grade}
            className="p-4 sm:p-5 rounded-2xl bg-slate-900/80 border border-cyan-500/15 shadow-lg"
          >
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-white/5">
              <h3 className="font-extrabold text-base text-cyan-300 flex items-center gap-2">
                <span>🏫</span>
                <span>{grade}</span>
              </h3>
              <span className="text-xs font-semibold text-slate-400">
                {students.length} integrantes
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {students.map((p) => {
                const status = getStudentStatus(p);
                const lastGame = lastGameMap.get(p.name.toLowerCase());
                const effPct = p.avgPct || (lastGame ? lastGame.pct : 0);
                const avatarCfg = playerAvatarMap.get(p.name.toLowerCase())?.avatar;

                return (
                  <div
                    key={p.name}
                    onClick={() => onSelectStudent(p.name)}
                    className="p-3 rounded-xl bg-slate-950/60 hover:bg-slate-950/90 border border-slate-800/80 hover:border-indigo-500/40 transition-all flex items-center justify-between gap-3 cursor-pointer group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <StudentAvatar
                        name={p.name}
                        avatarConfig={avatarCfg}
                        size={40}
                        className="group-hover:ring-2 ring-cyan-400/40 transition-all"
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-slate-200 group-hover:text-cyan-300 transition-colors truncate">
                          {p.name}
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${status.color}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${status.dot}`} />
                            {status.label}
                          </span>
                          {status.label !== 'Sin partidas' && (
                            <span className="text-[11px] font-mono text-slate-400">
                              · {effPct}% aciertos
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="text-right text-[11px] text-slate-500 whitespace-nowrap">
                      <div>Última partida</div>
                      <div className="font-mono text-slate-400">
                        {lastGame ? `${lastGame.date}` : 'Sin registro'}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
