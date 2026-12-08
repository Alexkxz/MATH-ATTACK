import { scoreBadge, scoreText } from '../../utils/scoreScale';
import React from 'react';
import { Delta, SortTh, sortBy, useSort } from '../compare';
import { STATUS, STATUS_ORDER, Student } from '../../utils/studentLevels';
import { RankingRow, StudentAggregated } from '../../types/ranking';
import { StudentAvatar } from '../StudentAvatar';

interface StudentRowsViewProps {
  students: StudentAggregated[];
  levels: Map<string, Student>;
  versus: (student: Student) => number | null;
  playerAvatarMap: Map<string, any>;
  onSelectStudent: (name: string) => void;
}

const OPERATION_LABELS: Record<string, string> = {
  '×': 'Multiplicación',
  '+': 'Suma',
  '−': 'Resta',
  '÷': 'División',
};

export const StudentRowsView: React.FC<StudentRowsViewProps> = ({ students, levels, versus, playerAvatarMap, onSelectStudent }) => {
  // Sin columna elegida se respeta el orden de la barra de filtros.
  const { sort, toggle } = useSort({ key: '', dir: 1 });
  const levelOf = (name: string) => levels.get(name.trim().toLocaleLowerCase());
  const sorted = sortBy<StudentAggregated>(students, sort, (student, key) => {
    const level = levelOf(student.name);
    if (key === 'name') return student.name;
    if (key === 'pct') return student.games.length ? student.avgPct : null;
    if (key === 'points') return student.totalScore;
    if (key === 'best') return student.bestScore;
    if (!level) return null;
    if (key === 'status') return STATUS_ORDER.indexOf(level.status);
    if (key === 'versus') return versus(level);
    if (key === 'trend') return level.trend;
    return key === 'last' ? level.lastIndex : null;
  });
  return (
  <div className="w-full overflow-hidden rounded-2xl border border-cyan-500/15 bg-slate-900/90 shadow-lg shadow-black/20">
    <p className="border-b border-slate-800 px-4 py-2 text-[10px] text-cyan-200/80 sm:hidden">Desliza la tabla horizontalmente para consultar todas las columnas.</p>
    <div className="overflow-x-auto">
      <table className="w-full min-w-[1240px] border-collapse text-left text-xs">
        <thead className="bg-slate-950/70 text-[10px] font-bold uppercase tracking-wider text-slate-400">
          <tr>
            <SortTh label="Alumno" sortKey="name" sort={sort} onSort={toggle} className="pl-4" />
            <SortTh label="Nivel" sortKey="status" sort={sort} onSort={toggle} />
            <SortTh label="Precisión" sortKey="pct" sort={sort} onSort={toggle} />
            <SortTh label="Vs. su grado" sortKey="versus" sort={sort} onSort={toggle} />
            <SortTh label="Tendencia" sortKey="trend" sort={sort} onSort={toggle} />
            <SortTh label="Puntos" sortKey="points" sort={sort} onSort={toggle} firstDir={-1} />
            <SortTh label="Mejor" sortKey="best" sort={sort} onSort={toggle} firstDir={-1} />
            <th className="px-3 py-3 text-center">Racha</th>
            <SortTh label="Última partida" sortKey="last" sort={sort} onSort={toggle} />
            <th className="min-w-[250px] px-4 py-3">Precisión por operación</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800/70">
          {sorted.map(student => {
            const correct = student.games.reduce((sum, game) => sum + (Number(game.correct) || 0), 0);
            const total = student.games.reduce((sum, game) => sum + (Number(game.total) || (Number(game.correct) || 0) + (Number(game.wrong) || 0) + (Number(game.timeout) || 0)), 0);
            const countLabel = student.games.length === 1 ? 'partida' : 'partidas';
            const level = levelOf(student.name);
            const avatar = playerAvatarMap.get(student.name.trim().toLocaleLowerCase())?.avatar;
            return <tr key={student.name} className="cursor-pointer transition-colors hover:bg-slate-800/50" onClick={() => onSelectStudent(student.name)}>
              <td className="px-4 py-3">
                <button type="button" onClick={() => onSelectStudent(student.name)} className="flex min-w-0 items-center gap-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300">
                  <StudentAvatar name={student.name} avatarConfig={avatar} size={38} className="shrink-0 ring-1 ring-white/10" />
                  <span className="min-w-0"><span className="block truncate font-bold text-slate-100">{student.name}</span><span className="mt-0.5 block text-[10px] text-slate-500">{student.grade || 'Sin grado'} · {student.games.length} {countLabel}</span></span>
                </button>
              </td>
              <td className="px-3 py-3">{level ? <span className={`whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-semibold ${STATUS[level.status].badge}`}>{STATUS[level.status].label}</span> : <span className="text-slate-600">—</span>}</td>
              <td className="px-4 py-3">
                <span className={`font-mono text-sm font-extrabold ${scoreText(student.avgPct)}`}>{student.avgPct}%</span>
                <span className="ml-2 whitespace-nowrap text-[10px] text-slate-500">{correct}/{total} ejercicios</span>
              </td>
              <td className="px-3 py-3"><Delta value={level ? versus(level) : null} /></td>
              <td className="px-3 py-3"><Delta value={level ? level.trend : null} /></td>
              <td className="px-4 py-3 text-right font-mono font-bold text-amber-300">{student.totalScore.toLocaleString()}</td>
              <td className="px-4 py-3 text-right font-mono font-bold text-cyan-200">{student.bestScore.toLocaleString()}</td>
              <td className="px-4 py-3 text-center">
                {student.maxStreak > 0 ? <span className="font-mono font-bold text-orange-300">Racha {student.maxStreak}</span> : <span className="text-slate-600">—</span>}
              </td>
              <td className="whitespace-nowrap px-3 py-3 font-mono text-[11px] text-slate-400">{level?.last ? <>{level.last.date} · <b className={scoreText(level.last.pct)}>{level.last.pct}%</b></> : 'Sin registro'}</td>
              <td className="px-4 py-3">
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(student.opAgg).filter(([, stats]) => stats.total > 0).map(([operation, stats]) => {
                    const pct = Math.round(stats.correct / stats.total * 100);
                    return <span key={operation} title={`${OPERATION_LABELS[operation] || operation}: ${pct}% (${stats.correct}/${stats.total})`} className={`rounded-md border px-1.5 py-1 text-[10px] font-semibold ${scoreBadge(pct)}`}>{operation} {pct}% · {stats.correct}/{stats.total}</span>;
                  })}
                  {!Object.values(student.opAgg).some(stats => stats.total > 0) && <span className="text-[10px] text-slate-500">Sin desglose por operación</span>}
                </div>
              </td>
            </tr>;
          })}
        </tbody>
      </table>
    </div>
    <p className="border-t border-slate-800 px-4 py-2 text-[10px] text-slate-500">Selecciona un alumno para abrir su ficha. Nivel, Vs. su grado, Tendencia y Última partida usan todo su historial de práctica del modo elegido; Tendencia compara las últimas 3 partidas con las 3 anteriores.</p>
  </div>
  );
};
