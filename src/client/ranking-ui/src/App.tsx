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

import { PartidasView } from './components/views/PartidasView';
import { MultijugadorView } from './components/views/MultijugadorView';
import { SalonView } from './components/views/SalonView';
import { ModoOperacionesView } from './components/views/ModoOperacionesView';
import { OperacionesView } from './components/views/OperacionesView';
import { HeatmapView } from './components/views/HeatmapView';
import { GraficasView } from './components/views/GraficasView';
import { PruebasView } from './components/views/PruebasView';

export default function App() {
  const [rankingData, setRankingData] = useState<RankingRow[]>([]);
  const [players, setPlayers] = useState<PlayerAccount[]>([]);
  const [registeredStudents, setRegisteredStudents] = useState<PlayerAccount[]>([]);
  const [activeTab, setActiveTab] = useState<TabId>('partidas');
  const [viewMode, setViewMode] = useState<'tarjetas' | 'tabla'>('tarjetas');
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

  // Player avatar lookup map
  const playerAvatarMap = useMemo(() => {
    const map = new Map<string, PlayerAccount>();
    [...players, ...registeredStudents].forEach((p) => {
      map.set(p.name.toLowerCase(), p);
    });
    return map;
  }, [players, registeredStudents]);

  // Unique grades for dropdown
  const uniqueGrades = useMemo(() => {
    const set = new Set<string>();
    rankingData.forEach((r) => r.grade && set.add(r.grade));
    players.forEach((p) => p.grade && set.add(p.grade));
    registeredStudents.forEach((p) => p.grade && set.add(p.grade));
    return [...set].sort((a, b) => a.localeCompare(b, 'es', { numeric: true }));
  }, [rankingData, players, registeredStudents]);

  // Fetch from live /api endpoints with timeout fallback
  const fetchLiveData = async () => {
    setConnStatus('loading');
    setConnStatusText('Sincronizando...');
    try {
      const [response, avatarResponse, studentsResponse] = await Promise.all([
        fetch('/api/ranking', { cache: 'no-store' }),
        fetch('/api/ranking/avatars', { cache: 'no-store' }).catch(() => null),
        fetch('/api/ranking/students', { cache: 'no-store' }).catch(() => null),
      ]);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const rows: RankingRow[] = await response.json();
      if (!Array.isArray(rows)) throw new Error('Respuesta de ranking inválida');
      const avatarPayload = avatarResponse?.ok ? await avatarResponse.json().catch(() => ({})) : {};
      const studentsPayload = studentsResponse?.ok ? await studentsResponse.json().catch(() => ({})) : {};
      const roster = Array.isArray(studentsPayload?.students) ? studentsPayload.students : [];
      setRegisteredStudents(roster.filter((student: any) => student?.name).map((student: any) => ({
        name: String(student.name),
        grade: String(student.grade || ''),
        avatar: student.avatar && typeof student.avatar === 'object' ? student.avatar : {},
      })));
      const avatars = new Map<string, PlayerAccount['avatar']>();
      (Array.isArray(avatarPayload?.avatars) ? avatarPayload.avatars : []).forEach((entry: any) => {
        if (entry?.name && entry?.avatar && typeof entry.avatar === 'object') avatars.set(String(entry.name).trim().toLocaleLowerCase(), entry.avatar);
      });
      setRankingData(rows);
      const byName = new Map<string, PlayerAccount>();
      rows.forEach((row) => {
        if (!row.name) return;
        const key = row.name.trim().toLocaleLowerCase();
        const player = byName.get(key) || { name: row.name, grade: row.grade || '', gamesPlayed: 0, avatar: avatars.get(key) };
        player.gamesPlayed = (player.gamesPlayed || 0) + 1;
        if (!player.grade && row.grade) player.grade = row.grade;
        byName.set(key, player);
      });
      setPlayers([...byName.values()]);
      setConnStatus('online');
      setConnStatusText('Servidor Conectado');
    } catch (_) {
      setRankingData([]);
      setPlayers([]);
      setRegisteredStudents([]);
      setConnStatus('offline');
      setConnStatusText('Servidor Desconectado');
    }
  };

  useEffect(() => {
    fetchLiveData();
  }, []);

  // Filtered dataset
  const filteredRows = useMemo(() => {
    let result = rankingData.filter((r) => {
      if (search && !r.name.toLowerCase().includes(search.toLowerCase())) return false;
      if (gradeFilter && r.grade !== gradeFilter) return false;
      if (opFilter && !(r.tblResults?.[opFilter]?.total && r.tblResults[opFilter].total > 0)) {
        return false;
      }

      // Tab specific filtering
      if (activeTab === 'partidas') {
        if (r.isExam || r.gameMode === 'online') return false;
        if (gameTypeFilter && r.gameType !== gameTypeFilter) return false;
      }

      if (activeTab === 'multijugador') {
        if (r.gameMode !== 'online' || r.isExam) return false;
        if (mpModeFilter && r.mpGameMode !== mpModeFilter) return false;
      }

      if (activeTab === 'alumnos') {
        if (modeFilter && r.gameMode !== modeFilter) return false;
      }

      if (activeTab === 'modo-operaciones') {
        if (r.isExam) return false;
      }

      if (activeTab === 'pruebas') {
        if (!r.isExam) return false;
      }

      return true;
    });

    // Apply recent limit
    if (typeof recentLimit === 'number' && recentLimit > 0) {
      result = result.slice(0, recentLimit);
    }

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

  // Aggregated students for card views
  const studentAggregates = useMemo(() => {
    const map = new Map<string, StudentAggregated>();

    filteredRows.forEach((r) => {
      const key = r.name;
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
        const item = r.tblResults?.[op];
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
        avgPct: st.games.length
          ? Math.round(st.games.reduce((acc, g) => acc + (g.pct || 0), 0) / st.games.length)
          : 0
      }))
      .sort((a, b) => b.totalScore - a.totalScore);
  }, [filteredRows]);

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
    const exams = rankingData.filter((r) => r.isExam).length;
    const online = rankingData.filter((r) => r.gameMode === 'online' && !r.isExam).length;
    const solo = rankingData.filter((r) => r.gameMode === 'solo' && !r.isExam).length;
    const students = new Set(rankingData.map((r) => r.name)).size;
    const operationsMode = rankingData.filter(
      (r) => r.setupMode === 'operations' || r.gameMode === 'operations'
    ).length;

    return {
      partidas: solo,
      multijugador: online,
      alumnos: students,
      salon: players.length,
      'modo-operaciones': operationsMode || students,
      operaciones: students,
      calor: students,
      graficas: rankingData.length,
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
    setSelectedIds(new Set(filteredRows.map((r) => r.id)));
  };

  const clearSelection = () => {
    setSelectedIds(new Set());
  };

  const deleteSingleGame = (id: number) => {
    setPasswordModalConfig({
      isOpen: true,
      title: 'Eliminar Partida',
      description: '¿Confirmas la eliminación de esta partida del historial?',
      action: async (password) => {
        await postRankingAction('/api/ranking/delete-game', { id, password });
        setSelectedIds((prev) => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
        setPasswordModalConfig((p) => ({ ...p, isOpen: false }));
      }
    });
  };

  const deleteSelectedGames = () => {
    if (!selectedIds.size) return;
    setPasswordModalConfig({
      isOpen: true,
      title: 'Eliminar Partidas Seleccionadas',
      description: `¿Estás seguro de que deseas eliminar ${selectedIds.size} partida(s)? Esta acción no se puede deshacer.`,
      action: async (password) => {
        for (const id of selectedIds) {
          const response = await fetch('/api/ranking/delete-game', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id, password })
          });
          const result = await response.json().catch(() => ({}));
          if (!response.ok || result.ok === false) throw new Error(result.error || 'No se pudieron eliminar todas las partidas.');
        }
        await fetchLiveData();
        setSelectedIds(new Set());
        setPasswordModalConfig((p) => ({ ...p, isOpen: false }));
      }
    });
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

  const requestDeleteStudent = (studentName: string) => {
    setPasswordModalConfig({
      isOpen: true,
      title: 'Eliminar Historial del Alumno',
      description: `Se eliminarán todas las partidas registradas a nombre de ${studentName}.`,
      targetName: studentName,
      action: async (password) => {
        await postRankingAction('/api/ranking/clear-student', { password, name: studentName });
        setModalStudentName(null);
        setPasswordModalConfig((p) => ({ ...p, isOpen: false }));
      }
    });
  };

  // CSV Export with UTF-8 BOM
  const exportExcelCSV = () => {
    const rowsToExport = filteredRows.length ? filteredRows : rankingData;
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

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col selection:bg-cyan-500/30 selection:text-cyan-200">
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
        totalGames={rankingData.length}
        onRefresh={fetchLiveData}
        onExportExcel={exportExcelCSV}
        onImportClick={() => fileInputRef.current?.click()}
        onClearClick={clearEntireRanking}
      />

      {/* Main Viewport Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {/* Navigation Tabs */}
        <TabsNav activeTab={activeTab} onSelectTab={setActiveTab} metrics={tabMetrics} />

        {/* Top 3 Podium for Solo / Multiplayer */}
        {(activeTab === 'partidas' || activeTab === 'multijugador') && (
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
            selectedCount={selectedIds.size}
            totalVisible={filteredRows.length}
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
              rows={filteredRows}
              studentAggregates={studentAggregates}
              viewMode={viewMode}
              selectedIds={selectedIds}
              onToggleSelect={toggleSelectGame}
              onSelectStudent={setModalStudentName}
              onDeleteGame={deleteSingleGame}
              playerAvatarMap={playerAvatarMap}
            />
          )}

          {activeTab === 'alumnos' && (
            <PartidasView
              rows={filteredRows}
              studentAggregates={studentAggregates}
              viewMode="tarjetas"
              selectedIds={selectedIds}
              onToggleSelect={toggleSelectGame}
              onSelectStudent={setModalStudentName}
              onDeleteGame={deleteSingleGame}
              playerAvatarMap={playerAvatarMap}
            />
          )}

          {activeTab === 'salon' && (
            <SalonView
              players={players}
              rankingRows={rankingData}
              onSelectStudent={setModalStudentName}
              playerAvatarMap={playerAvatarMap}
            />
          )}

          {activeTab === 'modo-operaciones' && (
            <ModoOperacionesView
              rows={filteredRows}
              onSelectStudent={setModalStudentName}
              playerAvatarMap={playerAvatarMap}
            />
          )}

          {activeTab === 'operaciones' && (
            <OperacionesView
              rows={rankingData}
              onSelectStudent={setModalStudentName}
              playerAvatarMap={playerAvatarMap}
            />
          )}

          {activeTab === 'calor' && (
            <HeatmapView
              rows={rankingData}
              onSelectStudent={setModalStudentName}
              playerAvatarMap={playerAvatarMap}
            />
          )}

          {activeTab === 'graficas' && <GraficasView rows={rankingData} />}

          {activeTab === 'pruebas' && (
            <PruebasView
              rows={rankingData}
              onSelectStudent={setModalStudentName}
              playerAvatarMap={playerAvatarMap}
            />
          )}
        </div>
      </main>

      {/* Student Dossier Modal */}
      {modalStudentName && (
        <StudentModal
          isOpen={!!modalStudentName}
          onClose={() => setModalStudentName(null)}
          studentName={modalStudentName}
          sourceTab={activeTab}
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
