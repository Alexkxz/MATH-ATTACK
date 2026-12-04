import React from 'react';
import { RankingRow, StudentAggregated } from '../../types/ranking';
import { StudentAvatar } from '../StudentAvatar';

interface StudentRowsViewProps {
  students: StudentAggregated[];
  itemLabel: 'partidas' | 'pruebas';
  playerAvatarMap: Map<string, any>;
  onSelectStudent: (name: string) => void;
}

const OPERATION_LABELS: Record<string, string> = {
  '×': 'Multiplicación',
  '+': 'Suma',
  '−': 'Resta',
  '÷': 'División',
};

export const StudentRowsView: React.FC<StudentRowsViewProps> = ({ students, itemLabel, playerAvatarMap, onSelectStudent }) => (
  <div className="w-full overflow-hidden rounded-2xl border border-cyan-500/15 bg-slate-900/90 shadow-lg shadow-black/20">
    <p className="border-b border-slate-800 px-4 py-2 text-[10px] text-cyan-200/80 sm:hidden">Desliza la tabla horizontalmente para consultar todas las columnas.</p>
    <div className="overflow-x-auto">
      <table className="w-full min-w-[880px] border-collapse text-left text-xs">
        <thead className="bg-slate-950/70 text-[10px] font-bold uppercase tracking-wider text-slate-400">
          <tr>
            <th className="px-4 py-3">Alumno</th>
            <th className="px-4 py-3">Precisión general</th>
            <th className="px-4 py-3 text-right">Puntos acumulados</th>
            <th className="px-4 py-3 text-right">Mejor puntaje</th>
            <th className="px-4 py-3 text-center">Actividad</th>
            <th className="min-w-[250px] px-4 py-3">Precisión por operación</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800/70">
          {students.map(student => {
            const correct = student.games.reduce((sum, game) => sum + (Number(game.correct) || 0), 0);
            const total = student.games.reduce((sum, game) => sum + (Number(game.total) || (Number(game.correct) || 0) + (Number(game.wrong) || 0) + (Number(game.timeout) || 0)), 0);
            const countLabel = itemLabel === 'pruebas' ? student.games.length === 1 ? 'prueba' : 'pruebas' : student.games.length === 1 ? 'partida' : 'partidas';
            const avatar = playerAvatarMap.get(student.name.trim().toLocaleLowerCase())?.avatar;
            return <tr key={student.name} className="cursor-pointer transition-colors hover:bg-slate-800/50" onClick={() => onSelectStudent(student.name)}>
              <td className="px-4 py-3">
                <button type="button" onClick={() => onSelectStudent(student.name)} className="flex min-w-0 items-center gap-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300">
                  <StudentAvatar name={student.name} avatarConfig={avatar} size={38} className="shrink-0 ring-1 ring-white/10" />
                  <span className="min-w-0"><span className="block truncate font-bold text-slate-100">{student.name}</span><span className="mt-0.5 block text-[10px] text-slate-500">{student.grade || 'Sin grado'} · {student.games.length} {countLabel}</span></span>
                </button>
              </td>
              <td className="px-4 py-3">
                <span className={`font-mono text-sm font-extrabold ${student.avgPct >= 80 ? 'text-emerald-300' : student.avgPct >= 50 ? 'text-amber-300' : 'text-rose-300'}`}>{student.avgPct}%</span>
                <span className="ml-2 whitespace-nowrap text-[10px] text-slate-500">{correct}/{total} ejercicios</span>
              </td>
              <td className="px-4 py-3 text-right font-mono font-bold text-amber-300">{student.totalScore.toLocaleString()}</td>
              <td className="px-4 py-3 text-right font-mono font-bold text-cyan-200">{student.bestScore.toLocaleString()}</td>
              <td className="px-4 py-3 text-center">
                {student.maxStreak > 0 ? <span className="font-mono font-bold text-orange-300">Racha {student.maxStreak}</span> : <span className="text-slate-600">—</span>}
              </td>
              <td className="px-4 py-3">
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(student.opAgg).filter(([, stats]) => stats.total > 0).map(([operation, stats]) => {
                    const pct = Math.round(stats.correct / stats.total * 100);
                    return <span key={operation} title={`${OPERATION_LABELS[operation] || operation}: ${pct}% (${stats.correct}/${stats.total})`} className={`rounded-md border px-1.5 py-1 text-[10px] font-semibold ${pct >= 80 ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-200' : pct >= 50 ? 'border-amber-500/20 bg-amber-500/10 text-amber-200' : 'border-rose-500/20 bg-rose-500/10 text-rose-200'}`}>{operation} {pct}% · {stats.correct}/{stats.total}</span>;
                  })}
                  {!Object.values(student.opAgg).some(stats => stats.total > 0) && <span className="text-[10px] text-slate-500">Sin desglose por operación</span>}
                </div>
              </td>
            </tr>;
          })}
        </tbody>
      </table>
    </div>
    <p className="border-t border-slate-800 px-4 py-2 text-[10px] text-slate-500">Selecciona un alumno para abrir su historial y gráfica de progreso.</p>
  </div>
);
