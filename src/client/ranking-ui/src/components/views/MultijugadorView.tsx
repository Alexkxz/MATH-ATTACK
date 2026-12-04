import React, { useMemo } from 'react';
import { CalendarClock, Medal, Swords, Trash2, Users, Wifi } from 'lucide-react';
import { RankingRow } from '../../types/ranking';
import { StudentAvatar } from '../StudentAvatar';
import { getSessionSortValue, groupMultiplayerSessions, MultiplayerSession } from '../../utils/multiplayerSessions';

interface MultijugadorViewProps {
  rows: RankingRow[];
  viewMode: 'tarjetas' | 'tabla';
  selectedIds: Set<number>;
  onToggleSelect: (id: number) => void;
  onSelectStudent: (name: string) => void;
  onDeleteSession: (ids: number[]) => void;
  playerAvatarMap: Map<string, any>;
  search?: string;
  gradeFilter?: string;
  opFilter?: string;
  recentLimit?: number | '';
}

const MP_MODES: Record<string, string> = {
  race: 'Carrera',
  rounds: 'Duelo de rondas',
  bomb: 'Bomba',
  steal: 'Robo de puntos',
  survival: 'Supervivencia',
  apuestas: 'Apuestas'
};

interface Participant {
  name: string;
  row?: RankingRow;
}

function sessionParticipants(session: MultiplayerSession): Participant[] {
  const participants = new Map<string, Participant>();
  session.rows.forEach(row => {
    const key = row.name.trim().toLocaleLowerCase();
    participants.set(key, { name: row.name, row });
    (row.vs || '').split(',').map(name => name.trim()).filter(Boolean).forEach(name => {
      const opponentKey = name.toLocaleLowerCase();
      if (!participants.has(opponentKey)) participants.set(opponentKey, { name });
    });
  });
  return [...participants.values()].sort((a, b) => {
    if (!a.row) return 1;
    if (!b.row) return -1;
    if (a.row.isWinner !== b.row.isWinner) return a.row.isWinner ? -1 : 1;
    return (b.row.score || 0) - (a.row.score || 0) || (b.row.pct || 0) - (a.row.pct || 0) || a.name.localeCompare(b.name, 'es');
  });
}

function sessionMode(session: MultiplayerSession): string {
  const mode = session.rows[0]?.mpGameMode || '';
  return MP_MODES[mode] || mode || 'Partida LAN';
}

function sessionMoment(session: MultiplayerSession): string {
  const row = [...session.rows].sort((a, b) => getSessionSortValue({ key: session.key, rows: [b] }) - getSessionSortValue({ key: session.key, rows: [a] }))[0];
  return row ? `${row.date} · ${row.time}` : 'Fecha no disponible';
}

function sessionKeyLabel(_session: MultiplayerSession, index: number): string {
  return `Sesión ${index + 1}`;
}

function SessionSelect({ session, selectedIds, onToggleSelect }: {
  session: MultiplayerSession;
  selectedIds: Set<number>;
  onToggleSelect: (id: number) => void;
}) {
  const completeSelection = session.rows.length > 0 && session.rows.every(row => selectedIds.has(row.id));
  return <input
    type="checkbox"
    checked={completeSelection}
    aria-label={`Seleccionar sesión con ${session.rows.map(row => row.name).join(', ')}`}
    onChange={() => {
      if (completeSelection) session.rows.forEach(row => onToggleSelect(row.id));
      else session.rows.forEach(row => { if (!selectedIds.has(row.id)) onToggleSelect(row.id); });
    }}
    className="h-4 w-4 cursor-pointer rounded border-slate-700 bg-slate-800 text-indigo-500"
  />;
}

export const MultijugadorView: React.FC<MultijugadorViewProps> = ({
  rows,
  viewMode,
  selectedIds,
  onToggleSelect,
  onSelectStudent,
  onDeleteSession,
  playerAvatarMap,
  search = '',
  gradeFilter = '',
  opFilter = '',
  recentLimit = ''
}) => {
  const sessions = useMemo(() => {
    let result = groupMultiplayerSessions(rows).filter(session => {
      const participants = sessionParticipants(session);
      const query = search.trim().toLocaleLowerCase();
      if (query && !participants.some(person => person.name.toLocaleLowerCase().includes(query))) return false;
      if (gradeFilter && !session.rows.some(row => row.grade === gradeFilter)) return false;
      if (opFilter && !session.rows.some(row => (row.tblResults?.[opFilter]?.total || 0) > 0)) return false;
      return true;
    });
    if (typeof recentLimit === 'number' && recentLimit > 0) result = result.slice(0, recentLimit);
    return result;
  }, [rows, search, gradeFilter, opFilter, recentLimit]);

  if (!sessions.length) {
    return (
      <div className="rounded-3xl border border-dashed border-slate-800 bg-slate-900/50 py-16 text-center">
        <div className="mb-3 flex justify-center"><Users className="h-9 w-9 text-cyan-400" /></div>
        <h3 className="text-base font-bold text-slate-300">No hay sesiones multijugador registradas</h3>
        <p className="mx-auto mt-1 max-w-sm text-xs text-slate-500">Las partidas en red aparecerán aquí reunidas con sus participantes.</p>
      </div>
    );
  }

  if (viewMode === 'tabla') {
    return (
      <div className="w-full overflow-hidden rounded-2xl border border-cyan-500/15 bg-slate-900/90 shadow-lg shadow-black/20">
        <div className="overflow-x-auto"><table className="w-full min-w-[850px] border-collapse text-left text-xs">
          <thead className="bg-slate-950/70 text-[11px] font-bold uppercase tracking-wider text-slate-400"><tr><th className="w-10 px-3 py-3.5 text-center">Sel.</th><th className="px-3 py-3.5">Sesión</th><th className="min-w-[410px] px-4 py-3.5">Participantes y resultados</th><th className="px-4 py-3.5">Modo</th><th className="px-4 py-3.5">Fecha</th></tr></thead>
          <tbody className="divide-y divide-slate-800/60">{sessions.map((session, index) => {
            const participants = sessionParticipants(session);
            const isSelected = session.rows.length > 0 && session.rows.every(row => selectedIds.has(row.id));
            return <tr key={session.key} className={`align-top transition-colors hover:bg-slate-800/40 ${isSelected ? 'bg-indigo-500/10' : ''}`}>
              <td className="px-3 py-4 text-center"><SessionSelect session={session} selectedIds={selectedIds} onToggleSelect={onToggleSelect} /></td>
              <td className="whitespace-nowrap px-3 py-4"><div className="font-bold text-slate-200">{sessionKeyLabel(session, index)}</div><div className="mt-1 inline-flex items-center gap-1 text-slate-500"><Users className="h-3 w-3" />{participants.length} jugadores</div></td>
              <td className="px-4 py-3"><div className="flex flex-wrap gap-2">{participants.map(person => <button key={person.name} type="button" disabled={!person.row} onClick={() => person.row && onSelectStudent(person.name)} className={`inline-flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left ${person.row ? 'border-slate-700 bg-slate-950/70 hover:border-cyan-500/40' : 'border-dashed border-slate-800 text-slate-500'}`}>
                {person.row && <StudentAvatar name={person.name} avatarConfig={playerAvatarMap.get(person.name.trim().toLocaleLowerCase())?.avatar} size={28} />}
                <span><span className="block max-w-[130px] truncate font-semibold text-slate-200">{person.name}</span>{person.row ? <span className="text-[10px] text-slate-400"><b className="text-amber-300">{(person.row.score || 0).toLocaleString()}</b> pts · <b className={person.row.pct >= 80 ? 'text-emerald-300' : 'text-cyan-300'}>{person.row.pct || 0}%</b></span> : <span className="text-[10px]">Resultado pendiente</span>}</span>
              </button>)}</div></td>
              <td className="px-4 py-4"><span className="rounded-full border border-sky-500/25 bg-sky-500/10 px-2.5 py-1 font-semibold text-sky-300">{sessionMode(session)}</span></td>
              <td className="whitespace-nowrap px-4 py-4 text-slate-400">{sessionMoment(session)}</td>
            </tr>;
          })}</tbody>
        </table></div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      {sessions.map((session, index) => {
        const participants = sessionParticipants(session);
        const sessionHasWinner = participants.some(person => person.row?.isWinner);
        const scoredParticipants = participants.filter(person => person.row);
        const bestScore = Math.max(0, ...scoredParticipants.map(person => person.row?.score || 0));
        return <article key={session.key} className="overflow-hidden rounded-2xl border border-cyan-500/20 bg-slate-900/85 shadow-lg shadow-black/20">
          <header className="flex items-start justify-between gap-3 border-b border-slate-800 bg-slate-950/45 px-4 py-4 sm:px-5">
            <div className="flex min-w-0 items-start gap-3"><div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-500/20 bg-cyan-500/10 text-cyan-300"><Swords className="h-5 w-5" /></div><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="font-bold text-slate-100">{sessionKeyLabel(session, index)}</h3><span className="rounded-full border border-sky-500/25 bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold text-sky-300">{sessionMode(session)}</span></div><div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500"><span className="inline-flex items-center gap-1"><CalendarClock className="h-3 w-3" />{sessionMoment(session)}</span><span className="inline-flex items-center gap-1"><Users className="h-3 w-3" />{participants.length} jugadores</span></div></div></div>
            <button type="button" onClick={() => onDeleteSession(session.rows.map(row => row.id))} aria-label="Eliminar sesion completa" title="Eliminar sesion completa" className="shrink-0 rounded-lg border border-rose-500/25 bg-rose-500/5 p-2 text-rose-300 transition-colors hover:border-rose-400/50 hover:bg-rose-500/15"><Trash2 className="h-4 w-4" /></button>
          </header>
          <div className="grid grid-cols-1 gap-2 p-3 sm:grid-cols-2">
            {participants.map(person => {
              const row = person.row;
              const highest = row && !sessionHasWinner && row.score === bestScore && bestScore > 0;
              return <section key={person.name} className={`rounded-xl border p-3 ${row ? highest || row.isWinner ? 'border-amber-500/30 bg-amber-500/5' : 'border-slate-800 bg-slate-950/45' : 'border-dashed border-slate-800 bg-slate-950/20'}`}>
                <div className="flex items-center gap-2.5">
                  {row ? <button type="button" onClick={() => onSelectStudent(person.name)} title={`Ver resultados de ${person.name}`}><StudentAvatar name={person.name} avatarConfig={playerAvatarMap.get(person.name.trim().toLocaleLowerCase())?.avatar} size={40} className="ring-1 ring-white/10 hover:ring-cyan-400/60" /></button> : <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-800 text-slate-500"><Users className="h-4 w-4" /></div>}
                  <div className="min-w-0 flex-1"><div className="truncate text-sm font-bold text-slate-100">{person.name}</div><div className="text-[11px] text-slate-500">{row?.grade || (row ? 'Grado sin registrar' : 'Esperando resultado')}</div></div>
                  {row?.isWinner && <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-1 text-[10px] font-bold text-amber-300"><Medal className="h-3 w-3" />Ganador</span>}
                  {highest && <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-1 text-[10px] font-bold text-amber-300"><Medal className="h-3 w-3" />Mayor puntaje</span>}
                </div>
                {row ? <div className="mt-3 grid grid-cols-3 gap-2"><div className="rounded-lg bg-slate-900 px-2 py-2 text-center"><div className="text-[9px] font-bold uppercase tracking-wide text-slate-500">Puntaje</div><div className="mt-0.5 font-mono text-sm font-extrabold tabular-nums text-amber-300">{(row.score || 0).toLocaleString()}</div></div><div className="rounded-lg bg-slate-900 px-2 py-2 text-center"><div className="text-[9px] font-bold uppercase tracking-wide text-slate-500">Precisión</div><div className={`mt-0.5 font-mono text-sm font-extrabold tabular-nums ${row.pct >= 80 ? 'text-emerald-300' : row.pct >= 50 ? 'text-amber-300' : 'text-rose-300'}`}>{row.pct || 0}%</div></div><div className="rounded-lg bg-slate-900 px-2 py-2 text-center"><div className="text-[9px] font-bold uppercase tracking-wide text-slate-500">Aciertos</div><div className="mt-0.5 font-mono text-sm font-bold tabular-nums text-cyan-200">{row.correct}/{row.total || row.correct + row.wrong}</div></div></div> : <div className="mt-3 rounded-lg border border-dashed border-slate-800 px-3 py-2 text-xs text-slate-500">Aún no hay un resultado guardado para este participante.</div>}
              </section>;
            })}
          </div>
          <footer className="flex items-center justify-between border-t border-slate-800 px-4 py-2.5 text-[10px] text-slate-500"><span>{session.rows.length} resultado{session.rows.length === 1 ? '' : 's'} guardado{session.rows.length === 1 ? '' : 's'} en esta sesión</span><span className="inline-flex items-center gap-1"><Wifi className="h-3 w-3 text-emerald-400" />Partida en red</span></footer>
        </article>;
      })}
    </div>
  );
};
