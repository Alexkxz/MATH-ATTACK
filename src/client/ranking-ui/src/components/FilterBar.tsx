import React from 'react';
import { Search, LayoutGrid, TableProperties, CheckSquare, Trash2, X } from 'lucide-react';
import { TabId } from './TabsNav';

interface FilterBarProps {
  currentTab: TabId;
  search: string;
  onSearchChange: (val: string) => void;
  gradeFilter: string;
  onGradeChange: (val: string) => void;
  grades: string[];
  modeFilter: string;
  onModeChange: (val: string) => void;
  gameTypeFilter: string;
  onGameTypeChange: (val: string) => void;
  mpModeFilter: string;
  onMpModeChange: (val: string) => void;
  opFilter: string;
  onOpChange: (val: string) => void;
  recentLimit: number | '';
  onRecentLimitChange: (val: number | '') => void;
  viewMode: 'tarjetas' | 'tabla';
  onViewModeChange: (val: 'tarjetas' | 'tabla') => void;
  studentViewMode: 'tarjetas' | 'filas';
  onStudentViewModeChange: (val: 'tarjetas' | 'filas') => void;
  studentSortBy: 'totalScore' | 'avgPct' | 'bestScore' | 'name';
  onStudentSortByChange: (val: 'totalScore' | 'avgPct' | 'bestScore' | 'name') => void;
  // Bulk selection
  selectedCount: number;
  totalVisible: number;
  onSelectAllVisible: () => void;
  onClearSelection: () => void;
  onDeleteSelected: () => void;
}

export const FilterBar: React.FC<FilterBarProps> = ({
  currentTab,
  search,
  onSearchChange,
  gradeFilter,
  onGradeChange,
  grades,
  modeFilter,
  onModeChange,
  gameTypeFilter,
  onGameTypeChange,
  mpModeFilter,
  onMpModeChange,
  opFilter,
  onOpChange,
  recentLimit,
  onRecentLimitChange,
  viewMode,
  onViewModeChange,
  studentViewMode,
  onStudentViewModeChange,
  studentSortBy,
  onStudentSortByChange,
  selectedCount,
  totalVisible,
  onSelectAllVisible,
  onClearSelection,
  onDeleteSelected
}) => {
  const showModeFilter = currentTab === 'alumnos';
  const showGameTypeFilter = currentTab === 'partidas' || currentTab === 'modo-operaciones';
  const showMpModeFilter = currentTab === 'multijugador';
  const showViewToggle = currentTab === 'partidas' || currentTab === 'multijugador';
  const showStudentViewToggle = currentTab === 'alumnos';
  const canBulkDelete = (currentTab === 'partidas' || currentTab === 'multijugador') && viewMode === 'tabla';

  return (
    <div className="space-y-3 mb-6">
      {/* Primary Filter Control Bar */}
      <div className="p-3 bg-slate-900/90 border border-cyan-500/15 rounded-2xl shadow-md flex flex-wrap items-center gap-2.5">
        {/* Search */}
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Buscar alumno..."
            className="w-full pl-9 pr-3 py-2 bg-slate-950/80 border border-slate-700/60 rounded-xl text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 transition-all"
          />
        </div>

        {/* Grade */}
        <select
          value={gradeFilter}
          onChange={(e) => onGradeChange(e.target.value)}
          className="px-3 py-2 bg-slate-950/80 border border-slate-700/60 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-cyan-400 min-w-[130px]"
        >
          <option value="">Todos los grados</option>
          {grades.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>

        {/* Mode filter for Alumnos tab */}
        {showModeFilter && (
          <select
            value={modeFilter}
            onChange={(e) => onModeChange(e.target.value)}
            className="px-3 py-2 bg-slate-950/80 border border-slate-700/60 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-cyan-400 min-w-[130px]"
          >
            <option value="">Todos los modos</option>
            <option value="solo">🧠 Cálculo Mental</option>
            <option value="exam">Pruebas oficiales (separadas)</option>
            <option value="duel">⚔️ Duelo local</option>
            <option value="online">🌐 Multijugador LAN</option>
          </select>
        )}

        {/* Game Type Filter */}
        {showGameTypeFilter && (
          <select
            value={gameTypeFilter}
            onChange={(e) => onGameTypeChange(e.target.value)}
            className="px-3 py-2 bg-slate-950/80 border border-slate-700/60 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-cyan-400 min-w-[130px]"
          >
            <option value="">Todos los tipos</option>
            <option value="free">🕊️ Libre</option>
            <option value="timed">⏱️ Tiempo</option>
            <option value="lives">❤️ Vidas</option>
            <option value="countdown">⏳ Contrarreloj</option>
            <option value="streak">🔥 Racha</option>
            <option value="survival">💀 Supervivencia</option>
            <option value="bot">🤖 Bot</option>
          </select>
        )}

        {/* Multiplayer Mode Filter */}
        {showMpModeFilter && (
          <select
            value={mpModeFilter}
            onChange={(e) => onMpModeChange(e.target.value)}
            className="px-3 py-2 bg-slate-950/80 border border-slate-700/60 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-cyan-400 min-w-[130px]"
          >
            <option value="">Todos los modos MP</option>
            <option value="race">⚡ Carrera</option>
            <option value="rounds">🎯 Duelo de Rondas</option>
            <option value="bomb">💣 Bomba</option>
            <option value="steal">🃏 Robo de Puntos</option>
            <option value="survival">🌊 Supervivencia</option>
            <option value="apuestas">🎰 Apuestas</option>
          </select>
        )}

        {/* Operation Filter */}
        <select
          value={opFilter}
          onChange={(e) => onOpChange(e.target.value)}
          className="px-3 py-2 bg-slate-950/80 border border-slate-700/60 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-cyan-400 min-w-[130px]"
        >
          <option value="">Todas las operaciones</option>
          <option value="×">✖️ Multiplicación</option>
          <option value="+">➕ Suma</option>
          <option value="−">➖ Resta</option>
          <option value="÷">➗ División</option>
        </select>

        {/* Recent Limit */}
        <div className="flex items-center gap-1.5 min-w-[120px]">
          <input
            type="number"
            min="1"
            step="1"
            value={recentLimit}
            aria-label={currentTab === 'alumnos' ? 'Últimos resultados por alumno' : currentTab === 'multijugador' ? 'Últimas sesiones' : 'Últimas partidas'}
            onChange={(e) =>
              onRecentLimitChange(e.target.value ? parseInt(e.target.value, 10) : '')
            }
            placeholder="Últimas N"
            title={currentTab === 'multijugador' ? 'Cantidad de sesiones recientes a considerar' : currentTab === 'alumnos' ? 'Cantidad de resultados recientes por cada alumno' : 'Cantidad de partidas recientes a considerar'}
            className="w-24 px-2.5 py-2 bg-slate-950/80 border border-slate-700/60 rounded-xl text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-cyan-400"
          />
        </div>

        {showStudentViewToggle && (
          <>
            <label className="inline-flex items-center gap-2 rounded-xl border border-slate-700/60 bg-slate-950/80 px-3 py-2 text-xs text-slate-300">
              <span className="whitespace-nowrap">Ordenar por</span>
              <select aria-label="Ordenar alumnos por" value={studentSortBy} onChange={event => onStudentSortByChange(event.target.value as typeof studentSortBy)} className="max-w-[170px] bg-transparent text-slate-100 focus:outline-none">
                <option value="totalScore">Puntos acumulados</option>
                <option value="avgPct">Precisión general</option>
                <option value="bestScore">Mejor puntaje</option>
                <option value="name">Orden alfabético A–Z</option>
              </select>
            </label>
            <div className="flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-950/80 p-1" role="group" aria-label="Vista de alumnos">
              <button type="button" onClick={() => onStudentViewModeChange('tarjetas')} aria-pressed={studentViewMode === 'tarjetas'} title="Vista de tarjetas por alumno" className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${studentViewMode === 'tarjetas' ? 'border border-indigo-500/40 bg-indigo-600/30 text-indigo-200' : 'text-slate-400 hover:text-slate-200'}`}><LayoutGrid className="h-3.5 w-3.5" /><span>Tarjetas</span></button>
              <button type="button" onClick={() => onStudentViewModeChange('filas')} aria-pressed={studentViewMode === 'filas'} title="Vista comparativa en filas" className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${studentViewMode === 'filas' ? 'border border-indigo-500/40 bg-indigo-600/30 text-indigo-200' : 'text-slate-400 hover:text-slate-200'}`}><TableProperties className="h-3.5 w-3.5" /><span>Filas</span></button>
            </div>
          </>
        )}

        {/* View Mode Toggle */}
        {showViewToggle && (
          <div className="flex items-center gap-1 p-1 bg-slate-950/80 border border-slate-800 rounded-xl ml-auto">
            <button
              onClick={() => onViewModeChange('tarjetas')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                viewMode === 'tarjetas'
                  ? 'bg-indigo-600/30 text-indigo-300 border border-indigo-500/40 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
              title={currentTab === 'multijugador' ? 'Vista de tarjetas por sesión' : 'Vista de tarjetas por alumno'}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Tarjetas</span>
            </button>
            <button
              onClick={() => onViewModeChange('tabla')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                viewMode === 'tabla'
                  ? 'bg-indigo-600/30 text-indigo-300 border border-indigo-500/40 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            title={currentTab === 'multijugador' ? 'Vista de tabla por sesión' : 'Vista de tabla detallada'}
            >
              <TableProperties className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Tabla</span>
            </button>
          </div>
        )}
      </div>

      {/* Bulk Action Bar (if table mode is active) */}
      {canBulkDelete && (
        <div className="p-2.5 bg-slate-900/90 border border-slate-800 rounded-xl flex items-center justify-between flex-wrap gap-2 text-xs">
          <div className="flex items-center gap-2 text-slate-400">
            <span className="font-semibold text-slate-200">{selectedCount}</span> de{' '}
            <span>{totalVisible}</span> {currentTab === 'multijugador' ? 'sesiones seleccionadas' : 'partidas seleccionadas'}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onSelectAllVisible}
              className="px-2.5 py-1.5 rounded-lg bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 font-medium inline-flex items-center gap-1.5 transition-all"
            >
              <CheckSquare className="w-3.5 h-3.5" />
              <span>Seleccionar visibles</span>
            </button>
            {selectedCount > 0 && (
              <>
                <button
                  onClick={onClearSelection}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 font-medium inline-flex items-center gap-1.5 transition-all"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Deseleccionar</span>
                </button>
                <button
                  onClick={onDeleteSelected}
                  className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/40 font-medium inline-flex items-center gap-1.5 transition-all"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Eliminar ({selectedCount})</span>
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
