import { RankingRow } from '../types/ranking';

export interface MultiplayerSession {
  key: string;
  rows: RankingRow[];
}

const LEGACY_SESSION_WINDOW_MS = 3 * 60 * 1000;

function explicitSessionKey(row: RankingRow): string | null {
  const explicitId = row.sessionId ?? row.gameId;
  if (explicitId === undefined || explicitId === null || !String(explicitId).trim()) return null;
  return `session:${String(explicitId).trim()}`;
}

function legacyTimestamp(row: RankingRow): number | null {
  const date = String(row.date || '').match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (!date) return null;
  const time = String(row.time || '').trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(a\.?\s*m\.?|p\.?\s*m\.?)?$/i);
  if (!time) return null;
  let hours = Number(time[1]);
  if (time[4]) {
    hours %= 12;
    if (/^p/i.test(time[4])) hours += 12;
  }
  return new Date(Number(date[3]), Number(date[2]) - 1, Number(date[1]), hours, Number(time[2]), Number(time[3] || 0)).getTime();
}

function normalizePlayerName(value: string): string {
  return value.trim().toLocaleLowerCase();
}

function namedParticipants(row: RankingRow): Set<string> {
  return new Set([row.name, ...(row.vs || '').split(',')].map(normalizePlayerName).filter(Boolean));
}

function groupHasEvidence(group: { rows: RankingRow[]; names: Set<string>; minTime: number }, row: RankingRow, timestamp: number): boolean {
  const name = normalizePlayerName(row.name);
  if (group.names.has(name) || timestamp - group.minTime > LEGACY_SESSION_WINDOW_MS) return false;

  const currentRoster = namedParticipants(row);
  const knownRoster = new Set(group.rows.flatMap(item => [...namedParticipants(item)]));
  const overlap = [...currentRoster].filter(participant => knownRoster.has(participant)).length;
  const currentMentionsGroup = [...currentRoster].some(participant => participant !== name && group.names.has(participant));
  const groupMentionsCurrent = group.rows.some(item =>
    [...namedParticipants(item)].some(participant => participant !== normalizePlayerName(item.name) && participant === name)
  );
  return overlap >= 2 || currentMentionsGroup || groupMentionsCurrent;
}

// El id de cada fila es el instante en que empezó la partida en ese equipo.
const SAME_START_MS = 60 * 1000;

// Un guardado parcial, o de un equipo que perdió los datos de la sala, llega sin sesión ni rival.
// Se une a la sesión que lo nombra como rival y empezó a la vez (con el mismo modo, si lo trae).
function attachOrphanRow(row: RankingRow, sessions: Map<string, RankingRow[]>): boolean {
  if (String(row.vs || '').trim()) return false;
  const name = normalizePlayerName(row.name);
  const matches = [...sessions.values()].filter(sessionRows =>
    !sessionRows.some(item => normalizePlayerName(item.name) === name)
    && sessionRows.some(item => (!row.mpGameMode || item.mpGameMode === row.mpGameMode)
      && namedParticipants(item).has(name)
      && Math.abs(Number(item.id) - Number(row.id)) <= SAME_START_MS));
  if (matches.length !== 1) return false;
  matches[0].push(row);
  return true;
}

function addLegacyRows(rows: RankingRow[], sessions: Map<string, RankingRow[]>): void {
  const datedGroups = new Map<string, RankingRow[]>();
  rows.forEach(row => {
    const key = `${row.date || ''}|${row.mpGameMode || ''}`;
    if (!datedGroups.has(key)) datedGroups.set(key, []);
    datedGroups.get(key)!.push(row);
  });

  let legacyIndex = 0;
  datedGroups.forEach((groupRows, dateModeKey) => {
    const timestamped: Array<{ row: RankingRow; timestamp: number }> = [];
    groupRows.forEach(row => {
      const timestamp = legacyTimestamp(row);
      if (timestamp === null) {
        const roster = namedParticipants(row);
        const oldKey = roster.size > 1
          ? `legacy-exact:${dateModeKey}|${row.time || ''}|${[...roster].sort().join('|')}`
          : `legacy-unmatched:${String(row.id)}`;
        if (!sessions.has(oldKey)) sessions.set(oldKey, []);
        sessions.get(oldKey)!.push(row);
      } else {
        timestamped.push({ row, timestamp });
      }
    });

    timestamped.sort((a, b) => a.timestamp - b.timestamp || Number(a.row.id) - Number(b.row.id));
    const clusters: Array<{ rows: RankingRow[]; names: Set<string>; minTime: number }> = [];
    timestamped.forEach(({ row, timestamp }) => {
      const candidates = clusters
        .filter(cluster => groupHasEvidence(cluster, row, timestamp))
        .map(cluster => {
          const currentRoster = namedParticipants(row);
          const knownRoster = new Set(cluster.rows.flatMap(item => [...namedParticipants(item)]));
          const overlap = [...currentRoster].filter(participant => knownRoster.has(participant)).length;
          const reciprocal = cluster.rows.some(item =>
            [...namedParticipants(item)].some(participant => participant !== normalizePlayerName(item.name) && participant === normalizePlayerName(row.name))
          ) ? 1 : 0;
          return { cluster, score: overlap * 10 + reciprocal - (timestamp - cluster.minTime) / LEGACY_SESSION_WINDOW_MS };
        })
        .sort((a, b) => b.score - a.score);
      const cluster = candidates[0]?.cluster || { rows: [], names: new Set<string>(), minTime: timestamp };
      if (!cluster.rows.length) clusters.push(cluster);
      cluster.rows.push(row);
      cluster.names.add(normalizePlayerName(row.name));
    });

    // A few older records have neither an ID nor an opponent list. If they
    // were recorded in the same minute, combine only distinct players and
    // keep the inferred roster capped at the game's four-player limit.
    const unlinkedByMinute = new Map<number, typeof clusters>();
    clusters.forEach(cluster => {
      const row = cluster.rows[0];
      if (cluster.rows.length !== 1 || String(row.vs || '').trim()) return;
      const timestamp = legacyTimestamp(row);
      if (timestamp === null) return;
      const minute = Math.floor(timestamp / 60_000);
      if (!unlinkedByMinute.has(minute)) unlinkedByMinute.set(minute, []);
      unlinkedByMinute.get(minute)!.push(cluster);
    });
    unlinkedByMinute.forEach(minuteClusters => {
      if (minuteClusters.length < 2 || minuteClusters.length > 4) return;
      const names = minuteClusters.map(cluster => normalizePlayerName(cluster.rows[0].name));
      if (new Set(names).size !== names.length) return;
      const [first, ...merged] = minuteClusters;
      merged.forEach(cluster => {
        first.rows.push(...cluster.rows);
        cluster.names.forEach(name => first.names.add(name));
      });
      const mergedSet = new Set(merged);
      for (let index = clusters.length - 1; index >= 0; index--) {
        if (mergedSet.has(clusters[index])) clusters.splice(index, 1);
      }
    });

    clusters.forEach(cluster => {
      sessions.set(`legacy-nearby:${dateModeKey}:${legacyIndex++}`, cluster.rows);
    });
  });
}

export function getMultiplayerSessionKey(row: RankingRow): string {
  const explicitKey = explicitSessionKey(row);
  if (explicitKey) return explicitKey;

  // Legacy rows have no shared ID. This key remains useful for direct lookups;
  // groupMultiplayerSessions additionally reconciles nearby rows with overlapping rosters.
  const roster = [...namedParticipants(row)].sort().join('|');
  if (namedParticipants(row).size > 1) return `legacy:${row.date}|${row.time}|${row.mpGameMode || ''}|${roster}`;
  return `unmatched:${String(row.id)}`;
}

export function groupMultiplayerSessions(rows: RankingRow[]): MultiplayerSession[] {
  const sessions = new Map<string, RankingRow[]>();
  const legacyRows: RankingRow[] = [];
  rows.forEach(row => {
    const key = explicitSessionKey(row);
    if (!key) {
      legacyRows.push(row);
      return;
    }
    if (!sessions.has(key)) sessions.set(key, []);
    sessions.get(key)!.push(row);
  });
  addLegacyRows(legacyRows.filter(row => !attachOrphanRow(row, sessions)), sessions);
  return [...sessions.entries()]
    .map(([key, sessionRows]) => ({ key, rows: sessionRows }))
    .sort((a, b) => getSessionSortValue(b) - getSessionSortValue(a));
}

export function getSessionSortValue(session: MultiplayerSession): number {
  return Math.max(0, ...session.rows.map(row => {
    const explicit = Date.parse(row.publishedAt || row.createdAt || '');
    if (Number.isFinite(explicit)) return explicit;
    const match = String(row.date || '').match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    const date = match ? new Date(Number(match[3]), Number(match[2]) - 1, Number(match[1])).getTime() : Date.parse(row.date || '');
    if (Number.isFinite(date)) {
      const time = String(row.time || '').match(/(\d{1,2}):(\d{2})\s*(a\.?\s*m\.?|p\.?\s*m\.?)/i);
      if (!time) return date;
      let hour = Number(time[1]) % 12;
      if (time[3].toLowerCase().startsWith('p')) hour += 12;
      return date + (hour * 60 + Number(time[2])) * 60_000;
    }
    return Number(row.id) || 0;
  }));
}
