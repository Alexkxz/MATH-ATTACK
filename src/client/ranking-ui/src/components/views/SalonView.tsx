import React, { useMemo, useState } from 'react';
import { PlayerAccount, RankingRow } from '../../types/ranking';
import { StudentAvatar } from '../StudentAvatar';
import { PctBar, Segmented, Stat, panelClass, pctText } from '../compare';
import { NO_GRADE, STATUS, STATUS_ORDER, Status, Student, buildStudentLevels, mean } from '../../utils/studentLevels';
import { HeatmapView } from './HeatmapView';
import { PeriodFilter } from '../PeriodFilter';
import { GENERAL_PERIOD, filterByPeriod, periodBounds } from '../../utils/period';
import { TendenciasView } from './TendenciasView';

interface SalonViewProps {
  players: PlayerAccount[];
  problemRows: RankingRow[];
  rankingRows: RankingRow[];
  onSelectStudent: (name: string) => void;
  playerAvatarMap: Map<string, any>;
}

type Section = 'resumen' | 'calor' | 'tendencias';

const summarize = (list: Student[]) => {
  const counts: Record<Status, number> = { apoyo: 0, practica: 0, progreso: 0, domina: 0, excelente: 0, inactivo: 0 };
  list.forEach(s => { counts[s.status] += 1; });
  return {
    total: list.length,
    counts,
    active: list.length - counts.inactivo,
    pct: mean(list.filter(s => s.pct !== null).map(s => s.pct!)),
    games: list.reduce((sum, s) => sum + s.games, 0)
  };
};

const StatusBar: React.FC<{ counts: Record<Status, number>; total: number }> = ({ counts, total }) => (
  <div className="min-w-[180px]">
    <div className="flex h-2.5 overflow-hidden rounded-full bg-slate-800">
      {STATUS_ORDER.map(key => counts[key] > 0 && <div key={key} className={STATUS[key].bar} style={{ width: `${(counts[key] / total) * 100}%` }} title={`${STATUS[key].label}: ${counts[key]}`} />)}
    </div>
    <div className="cmp-row mt-1 flex flex-wrap gap-x-2.5 text-[10px] text-slate-400">
      {STATUS_ORDER.map(key => counts[key] > 0 && <span key={key} className="inline-flex items-center gap-1"><span className={`h-1.5 w-1.5 rounded-full ${STATUS[key].bar}`} />{counts[key]} {STATUS[key].label.toLowerCase()}</span>)}
    </div>
  </div>
);

const NameList: React.FC<{ title: string; empty: string; students: Student[]; playerAvatarMap: Map<string, any>; onSelectStudent: (name: string) => void }> = ({ title, empty, students, playerAvatarMap, onSelectStudent }) => (
  <section className={`${panelClass} p-4`}>
    <h3 className="text-sm font-extrabold text-white">{title} <span className="text-slate-500">({students.length})</span></h3>
    <div className="mt-3 flex max-h-64 flex-wrap gap-2 overflow-y-auto">
      {students.map(s => (
        <button key={`${s.grade}-${s.name}`} type="button" onClick={() => onSelectStudent(s.name)} className="inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/60 py-1.5 pl-1.5 pr-3 text-xs font-semibold text-slate-100 hover:border-cyan-400/40">
          <StudentAvatar name={s.name} avatarConfig={playerAvatarMap.get(s.name.toLowerCase())?.avatar} size={26} />
          {s.name}<b className={`font-mono ${pctText(s.pct)}`}>{s.pct}%</b>
        </button>
      ))}
      {!students.length && <span className="text-xs text-slate-500">{empty}</span>}
    </div>
  </section>
);

export const SalonView: React.FC<SalonViewProps> = ({ players, rankingRows, problemRows, onSelectStudent, playerAvatarMap }) => {
  const [section, setSection] = useState<Section>('resumen');
  const [grade, setGrade] = useState('');
  const [period, setPeriod] = useState(GENERAL_PERIOD);
  // El mismo periodo vale para el mapa de calor y las tendencias.
  const allRows = useMemo(() => [...rankingRows, ...problemRows], [rankingRows, problemRows]);
  const { start, end } = periodBounds(allRows, period);
  const practiceInPeriod = useMemo(() => filterByPeriod(rankingRows, period, start, end), [rankingRows, period, start, end]);
  const problemsInPeriod = useMemo(() => filterByPeriod(problemRows, period, start, end), [problemRows, period, start, end]);
  const students = useMemo(() => buildStudentLevels(players, rankingRows), [players, rankingRows]);
  const grades = useMemo(() => [...new Set(students.map(s => s.grade))].sort((a, b) => (a === NO_GRADE ? 1 : b === NO_GRADE ? -1 : a.localeCompare(b, 'es', { numeric: true }))), [students]);
  const gradeRows = grades.map(name => ({ name, ...summarize(students.filter(s => s.grade === name)) }));
  const scope = students.filter(s => !grade || s.grade === grade);
  const overall = summarize(scope);
  const byPct = (list: Status[]) => scope.filter(s => list.includes(s.status)).sort((a, b) => a.pct! - b.pct!);

  return (
    <div className="space-y-5">
      <div className="text-center"><Segmented<Section> value={section} onChange={setSection} options={[{ value: 'resumen', label: 'Resumen' }, { value: 'calor', label: 'Mapa de calor' }, { value: 'tendencias', label: 'Tendencias' }]} /></div>
      <p className="text-center text-[11px] text-slate-500">{section === 'tendencias' ? 'Incluye las partidas de práctica y de problemas; las pruebas tienen su propia pestaña.' : 'Incluye las partidas de práctica; las pruebas y los problemas tienen su propia pestaña.'}</p>

      {section === 'resumen' && <>
      <div className="cmp-cards grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Alumnos activos" value={`${overall.active} / ${overall.total}`} hint={`${overall.counts.inactivo} sin partidas`} />
        <Stat label="Precisión media" value={overall.pct === null ? '—' : `${overall.pct}%`} tone={pctText(overall.pct)} hint="Promedio de los alumnos activos" />
        <Stat label="Necesitan apoyo" value={overall.counts.apoyo} tone="text-rose-300" hint="Menos de 50% de aciertos" />
        <Stat label="Dominan" value={overall.counts.domina + overall.counts.excelente} tone="text-emerald-300" hint="85% de aciertos o más" />
      </div>

      <section className={`${panelClass} overflow-hidden`}>
        <div className="px-4 pt-4 pb-3"><h3 className="text-sm font-extrabold text-white">Comparativa por grado</h3><p className="mt-1 text-xs text-slate-500">Toca un grado para ver solo sus resultados.</p></div>
        <div className="overflow-x-auto">
          <table className="cmp-table w-full min-w-[720px] text-left text-sm">
            <thead className="bg-slate-950/70 text-[11px] uppercase tracking-wide text-slate-400"><tr><th className="px-4 py-3">Grado</th><th className="px-3 py-3">Activos</th><th className="px-3 py-3">Precisión media</th><th className="px-3 py-3">Distribución por nivel</th><th className="px-4 py-3 text-right">Partidas</th></tr></thead>
            <tbody className="divide-y divide-slate-800/70">
              {gradeRows.map(row => (
                <tr key={row.name} onClick={() => setGrade(grade === row.name ? '' : row.name)} className={`cursor-pointer transition-colors ${grade === row.name ? 'bg-cyan-500/10' : 'hover:bg-slate-800/40'}`}>
                  <td className="px-4 py-3"><button type="button" aria-pressed={grade === row.name} className="font-bold text-slate-100">{row.name}</button></td>
                  <td className="px-3 py-3 font-mono text-slate-300">{row.active}/{row.total}</td>
                  <td className="w-[200px] px-3 py-3"><PctBar pct={row.pct} /></td>
                  <td className="px-3 py-3"><StatusBar counts={row.counts} total={row.total} /></td>
                  <td className="px-4 py-3 text-right font-mono text-slate-300">{row.games}</td>
                </tr>
              ))}
              {!gradeRows.length && <tr><td colSpan={5} className="px-4 py-10 text-center text-slate-500">No hay alumnos registrados.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <NameList title="Necesitan apoyo" empty="Nadie está por debajo de 50%." students={byPct(['apoyo'])} playerAvatarMap={playerAvatarMap} onSelectStudent={onSelectStudent} />
        <NameList title="Intermedios (50% a 84%)" empty="Nadie está entre 50% y 84%." students={byPct(['practica', 'progreso'])} playerAvatarMap={playerAvatarMap} onSelectStudent={onSelectStudent} />
        <NameList title="Dominan" empty="Todavía nadie llega a 85%." students={byPct(['domina', 'excelente']).reverse()} playerAvatarMap={playerAvatarMap} onSelectStudent={onSelectStudent} />
      </div>
      </>}

      {section !== 'resumen' && <PeriodFilter rows={allRows} shown={practiceInPeriod.length + (section === 'tendencias' ? problemsInPeriod.length : 0)} period={period} onChange={setPeriod} />}
      {section === 'calor' && <HeatmapView rows={practiceInPeriod} onSelectStudent={onSelectStudent} playerAvatarMap={playerAvatarMap} />}
      {section === 'tendencias' && <TendenciasView rows={practiceInPeriod} problemRows={problemsInPeriod} />}
    </div>
  );
};
