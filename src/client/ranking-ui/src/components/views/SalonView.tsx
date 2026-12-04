import React, { useMemo, useState } from 'react';
import { PlayerAccount, RankingRow } from '../../types/ranking';
import { StudentAvatar } from '../StudentAvatar';
import { Delta, PctBar, Segmented, SortTh, Stat, panelClass, pctText, ratio, selectClass, sortBy, useSort } from '../compare';

interface SalonViewProps {
  players: PlayerAccount[];
  rankingRows: RankingRow[];
  onSelectStudent: (name: string) => void;
  playerAvatarMap: Map<string, any>;
}

type Status = 'apoyo' | 'progreso' | 'domina' | 'inactivo';

const STATUS: Record<Status, { label: string; badge: string; bar: string }> = {
  apoyo: { label: 'Necesita apoyo', badge: 'text-rose-300 bg-rose-500/15 border-rose-500/30', bar: 'bg-rose-400' },
  progreso: { label: 'En progreso', badge: 'text-amber-300 bg-amber-500/15 border-amber-500/30', bar: 'bg-amber-400' },
  domina: { label: 'Domina', badge: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30', bar: 'bg-emerald-400' },
  inactivo: { label: 'Sin partidas', badge: 'text-slate-400 bg-slate-800/80 border-slate-700', bar: 'bg-slate-600' }
};
const STATUS_ORDER: Status[] = ['apoyo', 'progreso', 'domina', 'inactivo'];
const NO_GRADE = 'Sin grado asignado';

interface Student {
  name: string;
  grade: string;
  status: Status;
  pct: number | null;
  games: number;
  trend: number | null;
  last: RankingRow | undefined;
  lastIndex: number | null;
}

const mean = (values: number[]) => (values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null);

const summarize = (list: Student[]) => {
  const counts: Record<Status, number> = { apoyo: 0, progreso: 0, domina: 0, inactivo: 0 };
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

export const SalonView: React.FC<SalonViewProps> = ({ players, rankingRows, onSelectStudent, playerAvatarMap }) => {
  const [grade, setGrade] = useState('');
  const [status, setStatus] = useState<'' | Status>('');
  const [query, setQuery] = useState('');
  const { sort, toggle } = useSort({ key: 'pct', dir: 1 });

  const students = useMemo<Student[]>(() => {
    // rankingRows llega de la partida más reciente a la más antigua.
    const history = new Map<string, Array<{ row: RankingRow; index: number }>>();
    rankingRows.forEach((row, index) => {
      const key = row.name.toLowerCase();
      if (!history.has(key)) history.set(key, []);
      history.get(key)!.push({ row, index });
    });
    return players.map(player => {
      const games = history.get(player.name.toLowerCase()) || [];
      const last = games[0]?.row;
      const hasGames = (player.gamesPlayed || 0) > 0 || !!last;
      const totals = games.reduce((acc, { row }) => {
        acc.correct += Number(row.correct) || 0;
        acc.total += Number(row.total) || (Number(row.correct) || 0) + (Number(row.wrong) || 0) + (Number(row.timeout) || 0);
        return acc;
      }, { correct: 0, total: 0 });
      const pct = !hasGames ? null : ratio(totals.correct, totals.total) ?? player.avgPct ?? last?.pct ?? 0;
      const recent = mean(games.slice(0, 3).map(g => g.row.pct));
      const previous = mean(games.slice(3, 6).map(g => g.row.pct));
      return {
        name: player.name,
        grade: player.grade || NO_GRADE,
        status: pct === null ? 'inactivo' : pct >= 80 ? 'domina' : pct >= 50 ? 'progreso' : 'apoyo',
        pct,
        games: player.gamesPlayed || games.length,
        trend: recent !== null && previous !== null ? recent - previous : null,
        last,
        lastIndex: games[0]?.index ?? null
      } as Student;
    });
  }, [players, rankingRows]);

  const grades = useMemo(() => [...new Set(students.map(s => s.grade))].sort((a, b) => (a === NO_GRADE ? 1 : b === NO_GRADE ? -1 : a.localeCompare(b, 'es', { numeric: true }))), [students]);
  const gradeRows = grades.map(name => ({ name, ...summarize(students.filter(s => s.grade === name)) }));
  const scope = students.filter(s => !grade || s.grade === grade);
  const overall = summarize(scope);
  const gradeAverage = new Map(gradeRows.map(row => [row.name, row.pct]));
  const versus = (s: Student) => {
    const average = gradeAverage.get(s.grade);
    return s.pct === null || average === null || average === undefined ? null : s.pct - average;
  };

  const visible = sortBy<Student>(
    scope.filter(s => (!status || s.status === status) && s.name.toLowerCase().includes(query.trim().toLowerCase())),
    sort,
    (s, key) => key === 'name' ? s.name : key === 'grade' ? s.grade : key === 'status' ? STATUS_ORDER.indexOf(s.status) : key === 'games' ? s.games : key === 'versus' ? versus(s) : key === 'trend' ? s.trend : key === 'last' ? s.lastIndex : s.pct
  );

  return (
    <div className="space-y-5">
      <div className="cmp-cards grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Alumnos activos" value={`${overall.active} / ${overall.total}`} hint={`${overall.counts.inactivo} sin partidas`} />
        <Stat label="Precisión media" value={overall.pct === null ? '—' : `${overall.pct}%`} tone={pctText(overall.pct)} hint="Promedio de los alumnos activos" />
        <Stat label="Necesitan apoyo" value={overall.counts.apoyo} tone="text-rose-300" hint="Menos de 50% de aciertos" />
        <Stat label="Dominan" value={overall.counts.domina} tone="text-emerald-300" hint="80% de aciertos o más" />
      </div>

      <section className={`${panelClass} overflow-hidden`}>
        <div className="px-4 pt-4 pb-3"><h3 className="text-sm font-extrabold text-white">Comparativa por grado</h3><p className="mt-1 text-xs text-slate-500">Toca un grado para ver solo sus alumnos.</p></div>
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

      <section className={`${panelClass} overflow-hidden`}>
        <div className="space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-extrabold text-white">Alumnos {grade && <span className="text-cyan-300">· {grade}</span>}</h3><span className="text-xs text-slate-500">{visible.length} de {students.length}</span></div>
          <div className="flex flex-wrap items-center gap-2">
            <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Buscar alumno…" aria-label="Buscar alumno" className={selectClass} />
            <select value={grade} onChange={e => setGrade(e.target.value)} aria-label="Grado" className={selectClass}><option value="">Todos los grados</option>{grades.map(name => <option key={name} value={name}>{name}</option>)}</select>
            <Segmented<'' | Status> value={status} onChange={setStatus} options={[{ value: '', label: `Todos (${overall.total})` }, ...STATUS_ORDER.map(key => ({ value: key, label: `${STATUS[key].label} (${overall.counts[key]})` }))]} />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="cmp-table w-full min-w-[960px] text-left text-sm">
            <thead className="bg-slate-950/70 text-[11px] text-slate-400">
              <tr>
                <SortTh label="Alumno" sortKey="name" sort={sort} onSort={toggle} className="pl-4" />
                <SortTh label="Grado" sortKey="grade" sort={sort} onSort={toggle} />
                <SortTh label="Nivel" sortKey="status" sort={sort} onSort={toggle} />
                <SortTh label="Precisión" sortKey="pct" sort={sort} onSort={toggle} />
                <SortTh label="Vs. su grado" sortKey="versus" sort={sort} onSort={toggle} />
                <SortTh label="Tendencia" sortKey="trend" sort={sort} onSort={toggle} />
                <SortTh label="Partidas" sortKey="games" sort={sort} onSort={toggle} firstDir={-1} />
                <SortTh label="Última partida" sortKey="last" sort={sort} onSort={toggle} />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {visible.map(s => (
                <tr key={`${s.grade}-${s.name}`} onClick={() => onSelectStudent(s.name)} className="cursor-pointer transition-colors hover:bg-slate-800/50">
                  <td className="py-2.5 pl-4 pr-3"><div className="flex items-center gap-2.5"><StudentAvatar name={s.name} avatarConfig={playerAvatarMap.get(s.name.toLowerCase())?.avatar} size={32} /><button type="button" className="text-left font-semibold text-slate-100 hover:text-cyan-300">{s.name}</button></div></td>
                  <td className="px-3 py-2.5 text-xs text-slate-400">{s.grade}</td>
                  <td className="px-3 py-2.5"><span className={`whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-semibold ${STATUS[s.status].badge}`}>{STATUS[s.status].label}</span></td>
                  <td className="w-[170px] px-3 py-2.5"><PctBar pct={s.pct} /></td>
                  <td className="px-3 py-2.5"><Delta value={versus(s)} /></td>
                  <td className="px-3 py-2.5"><Delta value={s.trend} /></td>
                  <td className="px-3 py-2.5 font-mono text-slate-300">{s.games}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs text-slate-400">{s.last ? <>{s.last.date} · <b className={pctText(s.last.pct)}>{s.last.pct}%</b></> : 'Sin registro'}</td>
                </tr>
              ))}
              {!visible.length && <tr><td colSpan={8} className="px-4 py-10 text-center text-slate-500">Ningún alumno coincide con los filtros.</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="text-center border-t border-slate-800 px-4 py-2.5 text-[11px] text-slate-500">Precisión: aciertos entre respuestas de todas sus partidas. Vs. su grado: diferencia contra la precisión media del grado. Tendencia: promedio de las últimas 3 partidas contra las 3 anteriores (requiere al menos 4). Al ordenar por última partida aparece primero la más reciente.</p>
      </section>
    </div>
  );
};
