/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { RankingRow, PlayerAccount, StudentAggregated } from './types/ranking';
import { Navbar } from './components/Navbar';
import { TabsNav, TabId } from './components/TabsNav';
import { TopPodium } from './components/TopPodium';
import { FilterBar } from './components/FilterBar';
import { StudentModal } from './components/StudentModal';
import { PasswordModal } from './components/PasswordModal';
import { AccessGate } from './components/AccessGate';

import { PartidasView } from './components/views/PartidasView';
import { MultijugadorView } from './components/views/MultijugadorView';
import { SalonView } from './components/views/SalonView';
import { OperationInsightsView } from './components/views/OperationInsightsView';
import { HeatmapView } from './components/views/HeatmapView';
import { GraficasView } from './components/views/GraficasView';
import { PruebasView } from './components/views/PruebasView';
import { ProblemasView } from './components/views/ProblemasView';
import { StudentRowsView } from './components/views/StudentRowsView';
import { groupMultiplayerSessions } from './utils/multiplayerSessions';

type StudentSortBy = 'totalScore' | 'avgPct' | 'bestScore' | 'name';

function rankingRowTimestamp(row: RankingRow): number {
  const explicit = Date.parse(row.publishedAt || row.createdAt || '');
  if (Number.isFinite(explicit)) return explicit;
  const date = String(row.date || '').match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (date) {
    const time = String(row.time || '').trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(a\.?\s*m\.?|p\.?\s*m\.?)?$/i);
    let hour = time ? Number(time[1]) : 0;
    if (time?.[4]) { hour %= 12; if (/^p/i.test(time[4])) hour += 12; }
    return new Date(Number(date[3]), Number(date[2]) - 1, Number(date[1]), hour, Number(time?.[2] || 0), Number(time?.[3] || 0)).getTime();
  }
  const parsedDate = Date.parse(row.date || '');
  return Number.isFinite(parsedDate) ? parsedDate : Number(row.id) || 0;
}

function getOperationStats(row: RankingRow, operation: string) {
  const stored = row.tblResults?.[operation];
  if (stored && Number(stored.total) > 0) return stored;
  const detail = row.questionDetail?.[operation];
  if (!Array.isArray(detail) || !detail.length) return stored;
  const correct = detail.filter(item => item.status === 'correct').length;
  const wrong = detail.filter(item => item.status === 'wrong').length;
  const timeout = detail.filter(item => item.status === 'timeout').length;
  return { correct, wrong, timeout, total: detail.length };
}

const PASSWORD_KEY = 'mathAttackRankingPassword';

function readStoredPassword() {
  try { return window.sessionStorage.getItem(PASSWORD_KEY) || ''; } catch { return ''; }
}

function adminHeaders(password: string): Record<string, string> {
  // La cabecera solo admite ASCII seguro; otras contraseñas viajan en la consulta.
  return /^[\x20-\x7e]*$/.test(password) ? { 'x-admin-password': password } : {};
}

function adminUrl(url: string, password: string) {
  return /^[\x20-\x7e]*$/.test(password) ? url : `${url}?pwd=${encodeURIComponent(password)}`;
}

export default function App() {
  const passwordRef = useRef(readStoredPassword());
  const [locked, setLocked] = useState(false);
  const [dataVersion, setDataVersion] = useState(0);
  const loadedDetailsVersion = useRef(0);
  const [rankingTheme, setRankingTheme] = useState<'actual' | 'maestro'>(() => {
    try {
      return window.localStorage.getItem('mathAttackRankingTheme') === 'maestro' ? 'maestro' : 'actual';
    } catch {
      return 'actual';
    }
  });
  const [rankingData, setRankingData] = useState<RankingRow[]>([]);
  const [players, setPlayers] = useState<PlayerAccount[]>([]);
  const [registeredStudents, setRegisteredStudents] = useState<PlayerAccount[]>([]);
  const [modalIds, setModalIds] = useState<number[] | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>('partidas');
  const [viewMode, setViewMode] = useState<'tarjetas' | 'tabla'>('tarjetas');
  const [studentViewMode, setStudentViewMode] = useState<'tarjetas' | 'filas'>(() => {
    try { return window.localStorage.getItem('mathAttackRankingStudentView') === 'filas' ? 'filas' : 'tarjetas'; }
    catch { return 'tarjetas'; }
  });
  const [studentSortBy, setStudentSortBy] = useState<StudentSortBy>('totalScore');
  const [connStatus, setConnStatus] = useState<'online' | 'offline' | 'loading'>('online');
  const [connStatusText, setConnStatusText] = useState('Modo Activo');

  // Filters
  const [search, setSearch] = useState('');
  const [gradeFilter, setGradeFilter] = useState('');
  const [modeFilter, setModeFilter] = useState('');
  const [gameTypeFilter, setGameTypeFilter] = useState('');
  const [mpModeFilter, setMpModeFilter] = useState('');
  const [opFilter, setOpFilter] = useState('');
  const [recentLimit, setRecentLimit] = useState<number | ''>('');

  const changeStudentViewMode = (mode: 'tarjetas' | 'filas') => {
    setStudentViewMode(mode);
    try { window.localStorage.setItem('mathAttackRankingStudentView', mode); } catch {}
  };

  // Bulk Selection
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());

  // Student Dossier Modal
  const [modalStudentName, setModalStudentName] = useState<string | null>(null);

  // Password Confirmation Modals
  const [passwordModalConfig, setPasswordModalConfig] = useState<{
    isOpen: boolean;
    title: string;
    description: string;
    targetName?: string;
    action: (password: string) => Promise<boolean | void>;
  }>({
    isOpen: false,
    title: '',
    description: '',
    action: async () => {}
  });

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const toggleRankingTheme = () => {
    setRankingTheme((current) => {
      const next = current === 'actual' ? 'maestro' : 'actual';
      try { window.localStorage.setItem('mathAttackRankingTheme', next); } catch {}
      return next;
    });
  };

  // Player avatar lookup map
  const playerAvatarMap = useMemo(() => {
    const map = new Map<string, PlayerAccount>();
    [...players, ...registeredStudents].forEach((p) => {
      const key = p.name.trim().toLocaleLowerCase();
      const existing = map.get(key);
      map.set(key, {
        ...existing,
        ...p,
        grade: String(p.grade || '').trim() || existing?.grade || '',
        avatar: p.avatar && Object.keys(p.avatar).length ? p.avatar : existing?.avatar || p.avatar,
      });
    });
    return map;
  }, [players, registeredStudents]);

  // Unique grades for dropdown
  const uniqueGrades = useMemo(() => {
    const set = new Set<string>();
    rankingData.filter((r) => !r.isExam && r.setupMode !== 'problems').forEach((r) => r.grade && set.add(r.grade));
    players.forEach((p) => p.grade && set.add(p.grade));
    registeredStudents.forEach((p) => p.grade && set.add(p.grade));
    return [...set].sort((a, b) => a.localeCompare(b, 'es', { numeric: true }));
  }, [rankingData, players, registeredStudents]);

  // Fetch from live /api endpoints with timeout fallback
  const fetchLiveData = async (): Promise<boolean> => {
    setConnStatus('loading');
    setConnStatusText('Sincronizando...');
    try {
      const [response, avatarResponse, studentsResponse] = await Promise.all([
        fetch(adminUrl('/api/ranking', passwordRef.current), { cache: 'no-store', headers: adminHeaders(passwordRef.current) }),
        fetch('/api/ranking/avatars', { cache: 'no-store' }).catch(() => null),
        fetch('/api/ranking/students', { cache: 'no-store' }).catch(() => null),
      ]);
      if (response.status === 401) {
        passwordRef.current = '';
        try { window.sessionStorage.removeItem(PASSWORD_KEY); } catch {}
        setRankingData([]);
        setPlayers([]);
        setRegisteredStudents([]);
        setModalStudentName(null);
        setLocked(true);
        setConnStatus('online');
        setConnStatusText('Servidor Conectado');
        return false;
      }
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const rows: RankingRow[] = await response.json();
      if (!Array.isArray(rows)) throw new Error('Respuesta de ranking inválida');
      const avatarPayload = avatarResponse?.ok ? await avatarResponse.json().catch(() => ({})) : {};
      const studentsPayload = studentsResponse?.ok ? await studentsResponse.json().catch(() => ({})) : {};
      const roster = Array.isArray(studentsPayload?.students) ? studentsPayload.students : [];
      const normalizedRoster: PlayerAccount[] = roster.filter((student: any) => student?.name).map((student: any) => ({
        name: String(student.name),
        grade: String(student.grade || ''),
        avatar: student.avatar && typeof student.avatar === 'object' ? student.avatar : {},
      }));
      setRegisteredStudents(normalizedRoster);
      const gradeByName = new Map<string, string>();
      normalizedRoster.forEach((student) => {
        const key = student.name.trim().toLocaleLowerCase();
        const grade = String(student.grade || '').trim();
        if (grade) gradeByName.set(key, grade);
      });
      rows.forEach((row) => {
        const key = row.name?.trim().toLocaleLowerCase();
        const grade = String(row.grade || '').trim();
        if (key && grade && !gradeByName.has(key)) gradeByName.set(key, grade);
      });
      const rowsWithGrade = rows.map((row) => {
        const key = row.name?.trim().toLocaleLowerCase();
        return { ...row, grade: String(row.grade || '').trim() || (key ? gradeByName.get(key) : '') || '' };
      });
      const avatars = new Map<string, PlayerAccount['avatar']>();
      (Array.isArray(avatarPayload?.avatars) ? avatarPayload.avatars : []).forEach((entry: any) => {
        if (entry?.name && entry?.avatar && typeof entry.avatar === 'object') avatars.set(String(entry.name).trim().toLocaleLowerCase(), entry.avatar);
      });
      setRankingData(rowsWithGrade);
      const byName = new Map<string, PlayerAccount>();
      rowsWithGrade.filter((row) => !row.isExam && row.setupMode !== 'problems').forEach((row) => {
        if (!row.name) return;
        const key = row.name.trim().toLocaleLowerCase();
        const player = byName.get(key) || { name: row.name, grade: row.grade || '', gamesPlayed: 0, avatar: avatars.get(key) };
        player.gamesPlayed = (player.gamesPlayed || 0) + 1;
        if (!player.grade && row.grade) player.grade = row.grade;
        byName.set(key, player);
      });
      normalizedRoster.forEach((student) => {
        const key = student.name.trim().toLocaleLowerCase();
        if (!byName.has(key)) byName.set(key, { ...student, gamesPlayed: 0 });
      });
      setPlayers([...byName.values()]);
      setLocked(false);
      setDataVersion((current) => current + 1);
      setConnStatus('online');
      setConnStatusText('Servidor Conectado');
      return true;
    } catch (_) {
      setRankingData([]);
      setPlayers([]);
      setRegisteredStudents([]);
      setConnStatus('offline');
      setConnStatusText('Servidor Desconectado');
      return false;
    }
  };

  const unlockRanking = async (password: string) => {
    passwordRef.current = password;
    const ok = await fetchLiveData();
    if (ok) { try { window.sessionStorage.setItem(PASSWORD_KEY, password); } catch {} }
    return ok;
  };

  // El detalle por pregunta pesa mucho: solo se pide al abrir una vista que lo muestra.
  const needsDetails = !!modalStudentName || activeTab === 'pruebas' || activeTab === 'modo-operaciones';
  useEffect(() => {
    if (!needsDetails || locked || !dataVersion || loadedDetailsVersion.current === dataVersion) return;
    loadedDetailsVersion.current = dataVersion;
    (async () => {
      try {
        const response = await fetch(adminUrl('/api/ranking/details', passwordRef.current), { cache: 'no-store', headers: adminHeaders(passwordRef.current) });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const details = await response.json();
        setRankingData((rows) => rows.map((row) => (details[row.id] ? { ...row, ...details[row.id] } : row)));
      } catch (_) {
        loadedDetailsVersion.current = 0;
        setConnStatusText('No se pudo cargar el detalle');
      }
    })();
  }, [needsDetails, locked, dataVersion]);

  useEffect(() => {
    fetchLiveData();
  }, []);

  // Filtered dataset
  const filteredRows = useMemo(() => {
    let result = rankingData.filter((r) => {
      if (activeTab !== 'pruebas' && !(activeTab === 'alumnos' && modeFilter === 'exam') && r.isExam) return false;
      if (activeTab !== 'problemas' && r.setupMode === 'problems') return false;
      if (activeTab === 'problemas' && r.setupMode !== 'problems') return false;
      if (activeTab !== 'multijugador' && search && !r.name.toLowerCase().includes(search.toLowerCase())) return false;
      if (activeTab !== 'multijugador' && gradeFilter && r.grade !== gradeFilter) return false;
      if (activeTab !== 'multijugador' && opFilter && !(getOperationStats(r, opFilter)?.total && getOperationStats(r, opFilter)!.total > 0)) {
        return false;
      }

      // Tab specific filtering
      if (activeTab === 'partidas') {
        if (r.gameMode === 'online' || r.setupMode === 'operations' || r.gameMode === 'operations' || r.setupMode === 'problems') return false;
        if (gameTypeFilter && r.gameType !== gameTypeFilter) return false;
      }

      if (activeTab === 'multijugador') {
        if (r.gameMode !== 'online' || r.isExam) return false;
        if (mpModeFilter && r.mpGameMode !== mpModeFilter) return false;
      }

      if (activeTab === 'alumnos') {
        if (modeFilter === 'exam' ? !r.isExam : (r.isExam || (modeFilter && r.gameMode !== modeFilter))) return false;
      }

      if (activeTab === 'modo-operaciones') {
        if (r.setupMode !== 'operations' && r.gameMode !== 'operations') return false;
      }

      if (activeTab === 'pruebas') {
        if (!r.isExam) return false;
      }

      return true;
    });

    // Apply recent limit
    if (typeof recentLimit === 'number' && recentLimit > 0 && activeTab !== 'multijugador' && activeTab !== 'alumnos') result = result.slice(0, recentLimit);

    return result;
  }, [
    rankingData,
    activeTab,
    search,
    gradeFilter,
    modeFilter,
    gameTypeFilter,
    mpModeFilter,
    opFilter,
    recentLimit
  ]);

  const visibleMultiplayerRows = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    let sessions = groupMultiplayerSessions(filteredRows)
      .filter((session) => {
        if (query && !session.rows.some((row) => row.name.toLocaleLowerCase().includes(query) || (row.vs || '').toLocaleLowerCase().includes(query))) return false;
        if (gradeFilter && !session.rows.some((row) => row.grade === gradeFilter)) return false;
        if (opFilter && !session.rows.some((row) => (row.tblResults?.[opFilter]?.total || 0) > 0)) return false;
        return true;
      });
    if (typeof recentLimit === 'number' && recentLimit > 0) sessions = sessions.slice(0, recentLimit);
    return sessions.flatMap((session) => session.rows);
  }, [filteredRows, search, gradeFilter, opFilter, recentLimit]);

  // Aggregated students for card views
  const studentAggregates = useMemo(() => {
    const map = new Map<string, StudentAggregated>();

    let rowsToAggregate = filteredRows;
    if (activeTab === 'alumnos' && typeof recentLimit === 'number' && recentLimit > 0) {
      const byStudent = new Map<string, RankingRow[]>();
      filteredRows.forEach(row => {
        const key = row.name.trim().toLocaleLowerCase();
        if (!byStudent.has(key)) byStudent.set(key, []);
        byStudent.get(key)!.push(row);
      });
      rowsToAggregate = [...byStudent.values()].flatMap(games => games
        .slice().sort((a, b) => rankingRowTimestamp(b) - rankingRowTimestamp(a)).slice(0, recentLimit));
    }

    rowsToAggregate.forEach((r) => {
      const key = r.name.trim().toLocaleLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          name: r.name,
          grade: r.grade || '',
          games: [],
          totalScore: 0,
          bestScore: 0,
          avgPct: 0,
          maxStreak: 0,
          opAgg: {
            '×': { correct: 0, wrong: 0, timeout: 0, total: 0 },
            '+': { correct: 0, wrong: 0, timeout: 0, total: 0 },
            '−': { correct: 0, wrong: 0, timeout: 0, total: 0 },
            '÷': { correct: 0, wrong: 0, timeout: 0, total: 0 }
          }
        });
      }

      const st = map.get(key)!;
      st.games.push(r);
      st.totalScore += r.score || 0;
      st.bestScore = Math.max(st.bestScore, r.score || 0);
      st.maxStreak = Math.max(st.maxStreak, r.streak || 0);

      if (!st.grade && r.grade) st.grade = r.grade;

      (['×', '+', '−', '÷'] as const).forEach((op) => {
        const item = getOperationStats(r, op);
        if (item) {
          st.opAgg[op].correct += item.correct || 0;
          st.opAgg[op].wrong += item.wrong || 0;
          st.opAgg[op].timeout += item.timeout || 0;
          st.opAgg[op].total += item.total || 0;
        }
      });
    });

    return [...map.values()]
      .map((st) => ({
        ...st,
        avgPct: (() => {
          const correct = st.games.reduce((sum, game) => sum + (Number(game.correct) || 0), 0);
          const total = st.games.reduce((sum, game) => sum + (Number(game.total) || (Number(game.correct) || 0) + (Number(game.wrong) || 0) + (Number(game.timeout) || 0)), 0);
          return total > 0 ? Math.round(correct / total * 100) : 0;
        })()
      }))
      .sort((a, b) => b.totalScore - a.totalScore);
  }, [filteredRows, activeTab, recentLimit]);

  const sortedStudentAggregates = useMemo(() => [...studentAggregates].sort((a, b) => {
    if (studentSortBy === 'name') return a.name.localeCompare(b.name, 'es', { sensitivity: 'base' });
    const difference = studentSortBy === 'avgPct' ? b.avgPct - a.avgPct
      : studentSortBy === 'bestScore' ? b.bestScore - a.bestScore
        : b.totalScore - a.totalScore;
    return difference || a.name.localeCompare(b.name, 'es', { sensitivity: 'base' });
  }), [studentAggregates, studentSortBy]);

  // Individual cards represent the registered student roster; their metrics still come from matching game history.
  const individualAggregates = useMemo(() => {
    const historyByName = new Map(studentAggregates.map(student => [student.name.trim().toLocaleLowerCase(), student]));
    return registeredStudents
      .filter(student => (!search || student.name.toLocaleLowerCase().includes(search.toLocaleLowerCase())) && (!gradeFilter || student.grade === gradeFilter))
      .map(student => {
        const history = historyByName.get(student.name.trim().toLocaleLowerCase());
        return history ? { ...history, name: student.name, grade: history.grade || student.grade || '' } : {
          name: student.name,
          grade: student.grade || '',
          games: [],
          totalScore: 0,
          bestScore: 0,
          avgPct: 0,
          maxStreak: 0,
          opAgg: {} as StudentAggregated['opAgg'],
        };
      })
      .sort((a, b) => b.totalScore - a.totalScore || a.name.localeCompare(b.name, 'es'));
  }, [registeredStudents, studentAggregates, search, gradeFilter]);

  // Metrics counts for tab badges
  const tabMetrics = useMemo(() => {
    const generalRows = rankingData.filter((r) => !r.isExam && r.setupMode !== 'problems');
    const problemRows = rankingData.filter((r) => !r.isExam && r.setupMode === 'problems' && (r.problemResults?.items?.length ?? 0) > 0);
    const exams = rankingData.filter((r) => r.isExam).length;
    const online = groupMultiplayerSessions(generalRows.filter((r) => r.gameMode === 'online')).length;
    const solo = generalRows.filter((r) => r.gameMode === 'solo' && r.setupMode !== 'operations').length;
    const students = new Set(generalRows.map((r) => r.name)).size;
    const operationsMode = generalRows.filter(
      (r) => r.setupMode === 'operations' || r.gameMode === 'operations'
    ).length;

    return {
      partidas: solo,
      multijugador: online,
      alumnos: students,
      salon: players.length,
      'modo-operaciones': operationsMode,
      problemas: problemRows.length,
      calor: students,
      graficas: generalRows.length,
      pruebas: exams
    };
  }, [rankingData, players]);

  const postRankingAction = async (url: string, payload: Record<string, unknown>) => {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || result.ok === false) throw new Error(result.error || 'No se pudo guardar el cambio.');
    await fetchLiveData();
  };

  // Bulk actions
  const toggleSelectGame = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllVisible = () => {
    setSelectedIds(new Set((activeTab === 'multijugador' ? visibleMultiplayerRows : filteredRows).map((r) => r.id)));
  };

  const clearSelection = () => {
    setSelectedIds(new Set());
  };

  const requestDeleteResults = (ids: number[], multiplayerSessionCount = 0, testResultName?: string) => {
    const uniqueIds = [...new Set(ids)];
    if (!uniqueIds.length) return;
    setPasswordModalConfig({
      isOpen: true,
      title: testResultName ? 'Eliminar resultado de prueba' : multiplayerSessionCount > 0
        ? `Eliminar ${multiplayerSessionCount === 1 ? 'sesi\u00F3n' : 'sesiones'} multijugador`
        : uniqueIds.length === 1 ? 'Eliminar partida' : 'Eliminar partidas',
      description: testResultName
        ? 'Solo se borrara el resultado publicado de esta prueba; los demas resultados y la prueba asignada se conservaran.'
        : multiplayerSessionCount > 0
        ? `Se borrar\u00E1n ${uniqueIds.length} resultados guardados de ${multiplayerSessionCount} sesi\u00F3n(es) multijugador.`
        : uniqueIds.length === 1
          ? 'Se eliminar\u00E1 este resultado del ranking. Esta acci\u00F3n no se puede deshacer.'
          : `Se eliminar\u00E1n ${uniqueIds.length} resultados del ranking. Esta acci\u00F3n no se puede deshacer.`,
      targetName: testResultName,
      action: async (password) => {
        const single = uniqueIds.length === 1 && multiplayerSessionCount === 0;
        await postRankingAction(single ? '/api/ranking/delete-game' : '/api/ranking/delete-games', single
          ? { id: uniqueIds[0], password }
          : { ids: uniqueIds, password });
        setSelectedIds((prev) => {
          const next = new Set(prev);
          uniqueIds.forEach(id => next.delete(id));
          return next;
        });
        setPasswordModalConfig((p) => ({ ...p, isOpen: false }));
      }
    });
  };

  const deleteSingleGame = (id: number) => {
    const game = rankingData.find(row => row.id === id);
    if (game?.gameMode === 'online') {
      const session = groupMultiplayerSessions(rankingData.filter(row => !row.isExam && row.gameMode === 'online'))
        .find(item => item.rows.some(row => row.id === id));
      requestDeleteResults(session?.rows.map(row => row.id) || [id], 1);
      return;
    }
    requestDeleteResults([id]);
  };

  const deleteSelectedGames = () => {
    if (!selectedIds.size) return;
    const sessions = activeTab === 'multijugador'
      ? groupMultiplayerSessions(visibleMultiplayerRows).filter(session => session.rows.length > 0 && session.rows.every(row => selectedIds.has(row.id)))
      : [];
    const ids = activeTab === 'multijugador' ? sessions.flatMap(session => session.rows.map(row => row.id)) : [...selectedIds];
    requestDeleteResults(ids, sessions.length);
  };

  const deleteMultiplayerSession = (ids: number[]) => requestDeleteResults(ids, 1);
  const deleteTestResult = (id: number) => {
    const result = rankingData.find(row => row.id === id && row.isExam);
    if (result) requestDeleteResults([id], 0, result.name);
  };
  const clearEntireRanking = () => {
    setPasswordModalConfig({
      isOpen: true,
      title: 'Restablecer Todo el Ranking',
      description:
        'Esta acción eliminará todas las partidas y registros del ranking. No se puede revertir.',
      action: async (password) => {
        await postRankingAction('/api/ranking/clear', { password });
        setSelectedIds(new Set());
        setPasswordModalConfig((p) => ({ ...p, isOpen: false }));
      }
    });
  };

  const requestDeleteStudent = (studentName: string, ids: number[]) => {
    if (!ids.length) return;
    setPasswordModalConfig({
      isOpen: true,
      title: 'Eliminar partidas del historial',
      description: `Se eliminarán solo las ${ids.length} partidas que muestra este historial de ${studentName}. Las de otros modos se conservan.`,
      targetName: studentName,
      action: async (password) => {
        // El servidor acepta hasta 500 partidas por solicitud.
        for (let start = 0; start < ids.length; start += 500) await postRankingAction('/api/ranking/delete-games', { password, ids: ids.slice(start, start + 500) });
        setModalStudentName(null);
        setPasswordModalConfig((p) => ({ ...p, isOpen: false }));
      }
    });
  };

  // CSV Export with UTF-8 BOM
  const exportExcelCSV = () => {
    const rowsToExport = activeTab === 'multijugador' ? visibleMultiplayerRows : filteredRows.length ? filteredRows : rankingData;
    const headers = [
      'ID',
      'Alumno',
      'Grado',
      'Puntaje',
      '% Aciertos',
      'Correctas',
      'Errores',
      'Sin Tiempo',
      'Racha Máx',
      'Modo',
      'Tipo de Juego',
      'Multiplicación %',
      'Suma %',
      'Resta %',
      'División %',
      'Fecha',
      'Hora'
    ];

    const csvLines = rowsToExport.map((r) => [
      r.id,
      `"${r.name.replace(/"/g, '""')}"`,
      `"${r.grade || ''}"`,
      r.score || 0,
      r.pct || 0,
      r.correct || 0,
      r.wrong || 0,
      r.timeout || 0,
      r.streak || 0,
      r.isExam ? 'Prueba' : r.gameMode,
      `"${r.gameType || r.mpGameMode || ''}"`,
      r.tblResults?.['×']?.total
        ? Math.round((r.tblResults['×'].correct / r.tblResults['×'].total) * 100) + '%'
        : '',
      r.tblResults?.['+']?.total
        ? Math.round((r.tblResults['+'].correct / r.tblResults['+'].total) * 100) + '%'
        : '',
      r.tblResults?.['−']?.total
        ? Math.round((r.tblResults['−'].correct / r.tblResults['−'].total) * 100) + '%'
        : '',
      r.tblResults?.['÷']?.total
        ? Math.round((r.tblResults['÷'].correct / r.tblResults['÷'].total) * 100) + '%'
        : '',
      `"${r.date}"`,
      `"${r.time}"`
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...csvLines.map((l) => l.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `math-attack-ranking-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // CSV Import
  const handleCSVImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const lines = text.split('\n').filter((l) => l.trim().length > 0);
      if (lines.length < 2) return;

      const newRows: RankingRow[] = [];
      for (let i = 1; i < lines.length; i++) {
        const parts = lines[i].split(',').map((p) => p.replace(/^"|"$/g, '').trim());
        if (parts.length >= 5 && parts[1]) {
          newRows.push({
            id: Date.now() + i,
            name: parts[1],
            grade: parts[2] || '',
            score: Number(parts[3]) || 0,
            pct: Number(parts[4]) || 0,
            correct: Number(parts[5]) || 0,
            wrong: Number(parts[6]) || 0,
            timeout: Number(parts[7]) || 0,
            streak: Number(parts[8]) || 0,
            gameMode: 'solo',
            date: parts[parts.length - 2] || new Date().toLocaleDateString('es-MX'),
            time: parts[parts.length - 1] || '12:00',
            tblResults: {}
          });
        }
      }

      if (newRows.length) {
        const password = window.prompt('Contraseña de administrador para importar partidas:');
        if (password === null) return;
        const response = await fetch('/api/ranking/import', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password, rows: newRows })
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok || result.ok === false) throw new Error(result.error || 'No se pudo importar el CSV.');
        await fetchLiveData();
        alert(`Se importaron ${result.added ?? 0} partidas.`);
      }
    } catch (_) {
      alert('Error al leer el archivo CSV.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  if (locked) return <AccessGate onUnlock={unlockRanking} />;

  return (
    <div className={`ranking-app min-h-screen bg-slate-950 text-slate-100 flex flex-col selection:bg-cyan-500/30 selection:text-cyan-200${rankingTheme === 'maestro' ? ' ranking-app--maestro' : ''}`} data-ranking-theme={rankingTheme}>
      {/* Hidden File Input for CSV */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleCSVImport}
        accept=".csv,text/csv"
        className="hidden"
      />

      {/* Navigation Header */}
      <Navbar
        connStatus={connStatus}
        connStatusText={connStatusText}
        totalResults={rankingData.filter((row) => !row.isExam && row.setupMode !== 'problems' && row.gameMode !== 'online').length + groupMultiplayerSessions(rankingData.filter((row) => !row.isExam && row.setupMode !== 'problems' && row.gameMode === 'online')).length + rankingData.filter((row) => !row.isExam && row.setupMode === 'problems').length + rankingData.filter((row) => row.isExam).length}
        onRefresh={fetchLiveData}
        onExportExcel={exportExcelCSV}
        onImportClick={() => fileInputRef.current?.click()}
        onClearClick={clearEntireRanking}
        rankingTheme={rankingTheme}
        onToggleTheme={toggleRankingTheme}
      />

      {/* Main Viewport Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {/* Navigation Tabs */}
        <TabsNav activeTab={activeTab} onSelectTab={setActiveTab} metrics={tabMetrics} />

        {/* Top 3 Podium for Solo / Multiplayer */}
        {activeTab === 'partidas' && (
          <TopPodium
            rows={filteredRows}
            onSelectStudent={setModalStudentName}
            playerAvatarMap={playerAvatarMap}
          />
        )}

        {/* Global Filter Bar (when appropriate) */}
        {(activeTab === 'partidas' ||
          activeTab === 'multijugador' ||
          activeTab === 'alumnos' ||
          activeTab === 'modo-operaciones') && (
          <FilterBar
            currentTab={activeTab}
            search={search}
            onSearchChange={setSearch}
            gradeFilter={gradeFilter}
            onGradeChange={setGradeFilter}
            grades={uniqueGrades}
            modeFilter={modeFilter}
            onModeChange={setModeFilter}
            gameTypeFilter={gameTypeFilter}
            onGameTypeChange={setGameTypeFilter}
            mpModeFilter={mpModeFilter}
            onMpModeChange={setMpModeFilter}
            opFilter={opFilter}
            onOpChange={setOpFilter}
            recentLimit={recentLimit}
            onRecentLimitChange={setRecentLimit}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            studentViewMode={studentViewMode}
            onStudentViewModeChange={changeStudentViewMode}
            studentSortBy={studentSortBy}
            onStudentSortByChange={setStudentSortBy}
            selectedCount={activeTab === 'multijugador'
              ? groupMultiplayerSessions(visibleMultiplayerRows).filter(session => session.rows.length > 0 && session.rows.every(row => selectedIds.has(row.id))).length
              : selectedIds.size}
            totalVisible={activeTab === 'multijugador' ? groupMultiplayerSessions(visibleMultiplayerRows).length : filteredRows.length}
            onSelectAllVisible={selectAllVisible}
            onClearSelection={clearSelection}
            onDeleteSelected={deleteSelectedGames}
          />
        )}

        {/* Tab Views with Smooth Entrance Animation */}
        <div key={activeTab} className="animate-fade-in">
          {activeTab === 'partidas' && (
            <PartidasView
              rows={filteredRows}
              studentAggregates={individualAggregates}
              viewMode={viewMode}
              selectedIds={selectedIds}
              onToggleSelect={toggleSelectGame}
              onSelectStudent={setModalStudentName}
              onDeleteGame={deleteSingleGame}
              playerAvatarMap={playerAvatarMap}
            />
          )}

          {activeTab === 'multijugador' && (
            <MultijugadorView
              rows={visibleMultiplayerRows}
              viewMode={viewMode}
              selectedIds={selectedIds}
              onToggleSelect={toggleSelectGame}
              onSelectStudent={setModalStudentName}
              onDeleteSession={deleteMultiplayerSession}
              playerAvatarMap={playerAvatarMap}
              recentLimit={recentLimit}
            />
          )}

          {activeTab === 'alumnos' && (
            <>
              {modeFilter === 'exam' && <div className="mb-4 rounded-xl border border-violet-500/25 bg-violet-500/10 px-4 py-3 text-xs text-violet-100">Resultados de pruebas oficiales, mostrados por separado y sin combinar sus valores con las partidas.</div>}
              {studentViewMode === 'filas' ? (
                <StudentRowsView students={sortedStudentAggregates} itemLabel={modeFilter === 'exam' ? 'pruebas' : 'partidas'} playerAvatarMap={playerAvatarMap} onSelectStudent={setModalStudentName} />
              ) : (
                <PartidasView
                  rows={filteredRows}
                  studentAggregates={sortedStudentAggregates}
                  viewMode="tarjetas"
                  selectedIds={selectedIds}
                  onToggleSelect={toggleSelectGame}
                  onSelectStudent={setModalStudentName}
                  onDeleteGame={deleteSingleGame}
                  playerAvatarMap={playerAvatarMap}
                  studentRecordLabel={modeFilter === 'exam' ? 'prueba' : 'partida'}
                  emptyTitle={modeFilter === 'exam' ? 'No hay pruebas oficiales para estos filtros' : 'No hay alumnos con actividad para estos filtros'}
                  emptyDescription={modeFilter === 'exam' ? 'Los resultados oficiales aparecen aquí de forma separada de las partidas.' : 'Prueba con otros filtros para encontrar actividad de alumnos.'}
                />
              )}
            </>
          )}

          {activeTab === 'salon' && (
            <SalonView
              players={players}
              rankingRows={rankingData.filter((row) => !row.isExam && row.setupMode !== 'problems')}
              onSelectStudent={setModalStudentName}
              playerAvatarMap={playerAvatarMap}
            />
          )}

          {activeTab === 'modo-operaciones' && (
            <OperationInsightsView
              rows={filteredRows}
              onSelectStudent={setModalStudentName}
              playerAvatarMap={playerAvatarMap}
            />
          )}

          {activeTab === 'problemas' && (
            <ProblemasView
              rows={rankingData.filter((row) => !row.isExam && row.setupMode === 'problems')}
              playerAvatarMap={playerAvatarMap}
              onSelectStudent={(name, ids) => { setModalIds(ids); setModalStudentName(name); }}
            />
          )}

          {activeTab === 'calor' && (
            <HeatmapView
              rows={rankingData.filter((row) => !row.isExam && row.setupMode !== 'problems')}
              onSelectStudent={setModalStudentName}
              playerAvatarMap={playerAvatarMap}
            />
          )}

          {activeTab === 'graficas' && <GraficasView rows={rankingData.filter((row) => !row.isExam && row.setupMode !== 'problems')} />}

          {activeTab === 'pruebas' && (
            <PruebasView
              rows={rankingData}
              onSelectStudent={setModalStudentName}
              onDeleteResult={deleteTestResult}
              playerAvatarMap={playerAvatarMap}
            />
          )}
        </div>
      </main>

      {/* Student Dossier Modal */}
      {modalStudentName && (
        <StudentModal
          isOpen={!!modalStudentName}
          onClose={() => { setModalStudentName(null); setModalIds(null); }}
          onlyIds={activeTab === 'problemas' ? modalIds : null}
          studentName={modalStudentName}
          sourceTab={activeTab === 'alumnos' && modeFilter === 'exam' ? 'pruebas' : activeTab}
          allGames={rankingData}
          playerAvatarMap={playerAvatarMap}
          onDeleteGame={deleteSingleGame}
          onRequestDeleteStudent={requestDeleteStudent}
        />
      )}

      {/* Password Confirmation Modal */}
      <PasswordModal
        isOpen={passwordModalConfig.isOpen}
        title={passwordModalConfig.title}
        description={passwordModalConfig.description}
        targetName={passwordModalConfig.targetName}
        onConfirm={passwordModalConfig.action}
        onCancel={() => setPasswordModalConfig((p) => ({ ...p, isOpen: false }))}
      />
    </div>
  );
}
