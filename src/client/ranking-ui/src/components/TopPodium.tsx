import { scoreText } from '../utils/scoreScale';
import React from 'react';
import { RankingRow } from '../types/ranking';
import { StudentAvatar } from './StudentAvatar';
import confetti from 'canvas-confetti';

interface TopPodiumProps {
  rows: RankingRow[];
  onSelectStudent: (name: string) => void;
  playerAvatarMap: Map<string, any>;
}

export const TopPodium: React.FC<TopPodiumProps> = ({
  rows,
  onSelectStudent,
  playerAvatarMap
}) => {
  // Sort by score descending and take top 3
  const top3 = rows.slice().sort((a, b) => b.score - a.score).slice(0, 3);

  if (!top3.length) return null;

  const triggerConfetti = (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      confetti({
        particleCount: 50,
        spread: 60,
        origin: { y: 0.7 }
      });
    } catch (_) {}
  };

  const getRankConfig = (index: number) => {
    if (index === 0) {
      return {
        medal: '🥇',
        rankText: '1° Lugar',
        border: 'border-amber-400/50 hover:border-amber-400',
        bg: 'from-amber-500/15 via-slate-900/90 to-slate-950',
        glow: 'shadow-amber-500/10',
        scoreColor: 'text-amber-300'
      };
    }
    if (index === 1) {
      return {
        medal: '🥈',
        rankText: '2° Lugar',
        border: 'border-slate-300/40 hover:border-slate-300',
        bg: 'from-slate-400/10 via-slate-900/90 to-slate-950',
        glow: 'shadow-slate-400/10',
        scoreColor: 'text-slate-200'
      };
    }
    return {
      medal: '🥉',
      rankText: '3° Lugar',
      border: 'border-orange-500/40 hover:border-orange-500',
      bg: 'from-orange-500/10 via-slate-900/90 to-slate-950',
      glow: 'shadow-orange-500/10',
      scoreColor: 'text-orange-300'
    };
  };

  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 mb-6">
      {top3.map((row, i) => {
        const cfg = getRankConfig(i);
        const avatarCfg = playerAvatarMap.get(row.name.toLowerCase())?.avatar;

        return (
          <div
            key={row.id || `${row.name}-${i}`}
            onClick={() => onSelectStudent(row.name)}
            className={`group relative rounded-2xl p-4 bg-gradient-to-b ${cfg.bg} border ${cfg.border} shadow-lg ${cfg.glow} cursor-pointer transition-all duration-300 ease-out hover:-translate-y-1.5 hover:shadow-xl hover:shadow-cyan-500/10 active:scale-[0.99]`}
          >
            {/* Top row: Medal and Rank */}
            <div className="flex items-center justify-between mb-2">
              <span className={`text-2xl transition-transform duration-300 group-hover:scale-110 ${i === 0 ? 'animate-pulse-subtle' : ''}`} role="img" aria-label={cfg.rankText}>
                {cfg.medal}
              </span>
              <span className="text-[11px] font-bold tracking-wider text-slate-400 uppercase transition-colors group-hover:text-slate-200">
                {cfg.rankText}
              </span>
            </div>

            {/* Avatar & Student Name */}
            <div className="flex flex-col items-center text-center">
              <div className="relative mb-2">
                <StudentAvatar
                  name={row.name}
                  avatarConfig={avatarCfg}
                  size={58}
                  className="ring-2 ring-white/10 group-hover:ring-cyan-400/50 transition-all"
                />
                {i === 0 && (
                  <button
                    onClick={triggerConfetti}
                    title="¡Celebrar!"
                    className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-amber-500/80 hover:bg-amber-400 text-[10px] flex items-center justify-center text-slate-950 font-bold shadow-md transition-transform hover:scale-110"
                  >
                    ✨
                  </button>
                )}
              </div>

              <h4 className="font-bold text-sm text-slate-100 group-hover:text-cyan-300 transition-colors truncate max-w-full">
                {row.name}
              </h4>
              {row.grade && (
                <span className="text-xs text-slate-400 mt-0.5">{row.grade}</span>
              )}

              {/* Score & Pct */}
              <div className="mt-3 pt-2.5 w-full border-t border-white/5 flex items-baseline justify-around">
                <div>
                  <div className={`text-xl font-extrabold font-mono tabular-nums ${cfg.scoreColor}`}>
                    {row.score.toLocaleString()}
                  </div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-500 font-medium">
                    Puntos
                  </div>
                </div>
                <div className="h-6 w-px bg-white/10" />
                <div>
                  <div className={`text-sm font-bold font-mono tabular-nums ${scoreText(row.pct)}`}>
                    {row.pct}%
                  </div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-500 font-medium">
                    {row.correct}/{row.total || row.correct + row.wrong} aciertos
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};
