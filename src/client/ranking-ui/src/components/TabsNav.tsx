import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, GripVertical } from 'lucide-react';

export type TabId =
  | 'partidas'
  | 'multijugador'
  | 'alumnos'
  | 'salon'
  | 'modo-operaciones'
  | 'problemas'
  | 'calor'
  | 'graficas'
  | 'pruebas';

export interface TabItem {
  id: TabId;
  label: string;
  icon: string;
  count?: number;
}

const DEFAULT_TAB_ORDER: TabId[] = [
  'partidas', 'multijugador', 'alumnos', 'salon', 'modo-operaciones', 'problemas', 'calor', 'graficas', 'pruebas'
];
const TAB_ORDER_STORAGE_KEY = 'mathAttackRankingTabOrder';

function loadTabOrder(): TabId[] {
  try {
    const saved = JSON.parse(window.localStorage.getItem(TAB_ORDER_STORAGE_KEY) || 'null');
    if (Array.isArray(saved) && saved.length === DEFAULT_TAB_ORDER.length &&
      DEFAULT_TAB_ORDER.every((id) => saved.includes(id))) return saved as TabId[];
  } catch {}
  return DEFAULT_TAB_ORDER;
}

interface TabsNavProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  metrics: Record<TabId, number>;
}

export const TabsNav: React.FC<TabsNavProps> = ({
  activeTab,
  onSelectTab,
  metrics
}) => {
  const [tabOrder, setTabOrder] = useState<TabId[]>(loadTabOrder);
  const [reorderMode, setReorderMode] = useState(false);
  const [draggedTab, setDraggedTab] = useState<TabId | null>(null);
  const tabs: TabItem[] = [
    { id: 'partidas', label: 'Cálculo Mental', icon: '🧠', count: metrics.partidas },
    { id: 'multijugador', label: 'Multijugador', icon: '🌐', count: metrics.multijugador },
    { id: 'alumnos', label: 'Por Alumno', icon: '👤', count: metrics.alumnos },
    { id: 'salon', label: 'Mi Salón', icon: '🏫', count: metrics.salon },
    { id: 'modo-operaciones', label: 'Modo Operaciones', icon: '⚙️', count: metrics['modo-operaciones'] },
    { id: 'problemas', label: 'Problemas', icon: '🧩', count: metrics.problemas },
    { id: 'calor', label: 'Mapa de Calor', icon: '🗺️', count: metrics.calor },
    { id: 'graficas', label: 'Gráficas', icon: '📈', count: metrics.graficas },
    { id: 'pruebas', label: 'Pruebas', icon: '📝', count: metrics.pruebas }
  ];

  const moveTab = (tabId: TabId, offset: number) => {
    setTabOrder((current) => {
      const from = current.indexOf(tabId);
      const to = from + offset;
      if (from < 0 || to < 0 || to >= current.length) return current;
      const next = [...current];
      [next[from], next[to]] = [next[to], next[from]];
      try { window.localStorage.setItem(TAB_ORDER_STORAGE_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
  };

  const dropTab = (targetId: TabId) => {
    if (!draggedTab || draggedTab === targetId) return;
    setTabOrder((current) => {
      const next = [...current];
      const from = next.indexOf(draggedTab);
      if (from < 0 || !next.includes(targetId)) return current;
      next.splice(from, 1);
      const to = next.indexOf(targetId);
      next.splice(to, 0, draggedTab);
      try { window.localStorage.setItem(TAB_ORDER_STORAGE_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
    setDraggedTab(null);
  };
  const orderedTabs = tabOrder.map((id) => tabs.find((tab) => tab.id === id)).filter((tab): tab is TabItem => !!tab);

  return (
    <div className="relative mb-6">
      <div className="flex justify-end mb-2">
        {reorderMode && (
          <button
            type="button"
            onClick={() => {
              setTabOrder(DEFAULT_TAB_ORDER);
              try { window.localStorage.setItem(TAB_ORDER_STORAGE_KEY, JSON.stringify(DEFAULT_TAB_ORDER)); } catch {}
            }}
            disabled={tabOrder.every((id, index) => id === DEFAULT_TAB_ORDER[index])}
            className="mr-2 inline-flex items-center px-3 py-1.5 rounded-lg text-[11px] font-semibold text-slate-400 hover:text-white bg-slate-900/80 hover:bg-slate-800 border border-slate-700/70 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Restablecer
          </button>
        )}
        <button
          type="button"
          onClick={() => setReorderMode((current) => !current)}
          aria-pressed={reorderMode}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold text-slate-300 bg-slate-900/80 hover:bg-slate-800 border border-slate-700/70 transition-colors"
          title={reorderMode ? 'Terminar de ordenar pestañas' : 'Cambiar el orden de las pestañas'}
        >
          <GripVertical className="w-3.5 h-3.5" />
          {reorderMode ? 'Listo' : 'Ordenar pestañas'}
        </button>
      </div>
      {/* Scrollable container with hidden scrollbar */}
      <div className="flex items-center gap-1.5 lg:gap-1 p-1.5 bg-slate-900/90 border border-cyan-500/15 rounded-2xl overflow-x-auto no-scrollbar shadow-lg shadow-black/20" role="tablist" aria-label="Secciones del ranking">
        {orderedTabs.map((tab, index) => {
          const isActive = activeTab === tab.id;
          return (
            <div
              key={tab.id}
              draggable={reorderMode}
              onDragStart={() => setDraggedTab(tab.id)}
              onDragOver={(event) => { if (reorderMode) event.preventDefault(); }}
              onDrop={() => dropTab(tab.id)}
              onDragEnd={() => setDraggedTab(null)}
              className={`inline-flex items-center gap-1 shrink-0 rounded-xl ${draggedTab === tab.id ? 'opacity-50' : ''}`}
            >
              <button
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onSelectTab(tab.id)}
                className={`flex items-center gap-2 lg:gap-1 px-3.5 lg:px-1.5 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all duration-200 ease-out hover:scale-[1.02] active:scale-[0.98] ${
                  isActive
                    ? 'bg-gradient-to-r from-cyan-500/20 to-indigo-500/20 text-cyan-300 border border-cyan-400/40 shadow-sm shadow-cyan-500/10'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60 border border-transparent'
                }`}
              >
                {reorderMode && <GripVertical className="w-3 h-3 opacity-60" aria-hidden="true" />}
                <span className="text-sm">{tab.icon}</span>
                <span>{tab.label}</span>
                {typeof tab.count === 'number' && (
                  <span
                    className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[10px] font-mono tabular-nums ${
                      isActive
                        ? 'bg-cyan-500/30 text-cyan-200 font-bold'
                        : 'bg-slate-800 text-slate-400 font-medium'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
              {reorderMode && (
                <span className="inline-flex shrink-0 flex-col gap-0.5 pr-1">
                  <button type="button" onClick={() => moveTab(tab.id, -1)} disabled={index === 0} aria-label={`Mover ${tab.label} a la izquierda`} className="rounded p-0.5 text-slate-400 hover:bg-slate-700 hover:text-white disabled:opacity-25 disabled:cursor-not-allowed"><ArrowLeft className="w-3 h-3" /></button>
                  <button type="button" onClick={() => moveTab(tab.id, 1)} disabled={index === orderedTabs.length - 1} aria-label={`Mover ${tab.label} a la derecha`} className="rounded p-0.5 text-slate-400 hover:bg-slate-700 hover:text-white disabled:opacity-25 disabled:cursor-not-allowed"><ArrowRight className="w-3 h-3" /></button>
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
