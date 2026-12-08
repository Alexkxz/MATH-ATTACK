import React, { useState } from 'react';

export type TabId =
  | 'salon'
  | 'alumnos'
  | 'partidas'
  | 'multijugador'
  | 'modo-operaciones'
  | 'problemas'
  | 'pruebas';

export interface TabItem {
  id: TabId;
  label: string;
  icon: string;
  count?: number;
}

const DEFAULT_TAB_ORDER: TabId[] = [
  'salon', 'alumnos', 'partidas', 'multijugador', 'modo-operaciones', 'problemas', 'pruebas'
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
  const [draggedTab, setDraggedTab] = useState<TabId | null>(null);
  const tabs: TabItem[] = [
    { id: 'salon', label: 'Mi Salón', icon: '🏫', count: metrics.salon },
    { id: 'alumnos', label: 'Alumnos', icon: '👤', count: metrics.alumnos },
    { id: 'partidas', label: 'Cálculo Mental', icon: '🧠', count: metrics.partidas },
    { id: 'multijugador', label: 'Multijugador', icon: '🌐', count: metrics.multijugador },
    { id: 'modo-operaciones', label: 'Modo Operaciones', icon: '⚙️', count: metrics['modo-operaciones'] },
    { id: 'problemas', label: 'Problemas', icon: '🧩', count: metrics.problemas },
    { id: 'pruebas', label: 'Pruebas', icon: '📝', count: metrics.pruebas }
  ];

  // La pestaña arrastrada toma el lugar de aquella sobre la que pasa; el orden queda guardado en el navegador.
  const moveTab = (tabId: TabId, to: number) => {
    setTabOrder((current) => {
      const from = current.indexOf(tabId);
      if (from < 0 || to < 0 || to >= current.length || from === to) return current;
      const next = [...current];
      next.splice(from, 1);
      next.splice(to, 0, tabId);
      try { window.localStorage.setItem(TAB_ORDER_STORAGE_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
  };
  const orderedTabs = tabOrder.map((id) => tabs.find((tab) => tab.id === id)).filter((tab): tab is TabItem => !!tab);

  return (
    <div className="relative mb-6">
      {/* Scrollable container with hidden scrollbar */}
      <div className="flex items-center gap-1.5 lg:gap-1 p-1.5 bg-slate-900/90 border border-cyan-500/15 rounded-2xl overflow-x-auto no-scrollbar shadow-lg shadow-black/20" role="tablist" aria-label="Secciones del ranking">
        {orderedTabs.map((tab, index) => {
          const isActive = activeTab === tab.id;
          return (
            <div
              key={tab.id}
              onDragOver={(event) => {
                if (!draggedTab) return;
                event.preventDefault();
                if (draggedTab === tab.id) return;
                // Solo se intercambia al pasar la mitad de la pestaña, para que no parpadee.
                const bounds = event.currentTarget.getBoundingClientRect();
                const pastMiddle = event.clientX > bounds.left + bounds.width / 2;
                if (tabOrder.indexOf(draggedTab) < index ? pastMiddle : !pastMiddle) moveTab(draggedTab, index);
              }}
              onDrop={(event) => event.preventDefault()}
              className={`inline-flex items-center shrink-0 rounded-xl ${draggedTab === tab.id ? 'opacity-40' : ''}`}
            >
              <button
                type="button"
                role="tab"
                draggable
                onDragStart={(event) => {
                  event.dataTransfer.effectAllowed = 'move';
                  event.dataTransfer.setData('text/plain', tab.id);
                  setDraggedTab(tab.id);
                }}
                onDragEnd={() => setDraggedTab(null)}
                onKeyDown={(event) => {
                  if (!event.altKey || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;
                  event.preventDefault();
                  moveTab(tab.id, index + (event.key === 'ArrowLeft' ? -1 : 1));
                }}
                title="Arrastra para cambiar el orden"
                aria-selected={isActive}
                onClick={() => onSelectTab(tab.id)}
                className={`flex cursor-pointer select-none items-center gap-2 lg:gap-1 px-3.5 lg:px-1.5 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all duration-200 ease-out hover:scale-[1.02] active:scale-[0.98] ${
                  isActive
                    ? 'bg-gradient-to-r from-cyan-500/20 to-indigo-500/20 text-cyan-300 border border-cyan-400/40 shadow-sm shadow-cyan-500/10'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60 border border-transparent'
                }`}
              >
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
            </div>
          );
        })}
      </div>
    </div>
  );
};
