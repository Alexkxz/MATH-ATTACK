import React from 'react';

export type TabId =
  | 'partidas'
  | 'multijugador'
  | 'alumnos'
  | 'salon'
  | 'modo-operaciones'
  | 'operaciones'
  | 'calor'
  | 'graficas'
  | 'pruebas';

export interface TabItem {
  id: TabId;
  label: string;
  icon: string;
  count?: number;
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
  const tabs: TabItem[] = [
    { id: 'partidas', label: 'Individual', icon: '🧑', count: metrics.partidas },
    { id: 'multijugador', label: 'Multijugador', icon: '🌐', count: metrics.multijugador },
    { id: 'alumnos', label: 'Por Alumno', icon: '👤', count: metrics.alumnos },
    { id: 'salon', label: 'Mi Salón', icon: '🏫', count: metrics.salon },
    { id: 'modo-operaciones', label: 'Operaciones', icon: '⚙️', count: metrics['modo-operaciones'] },
    { id: 'operaciones', label: 'Por Operación', icon: '📊', count: metrics.operaciones },
    { id: 'calor', label: 'Mapa de Calor', icon: '🗺️', count: metrics.calor },
    { id: 'graficas', label: 'Gráficas', icon: '📈', count: metrics.graficas },
    { id: 'pruebas', label: 'Pruebas', icon: '📝', count: metrics.pruebas }
  ];

  return (
    <div className="relative mb-6">
      {/* Scrollable container with hidden scrollbar */}
      <div className="flex items-center gap-1.5 lg:gap-1 p-1.5 bg-slate-900/90 border border-cyan-500/15 rounded-2xl overflow-x-auto no-scrollbar shadow-lg shadow-black/20">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => onSelectTab(tab.id)}
              className={`flex items-center gap-2 lg:gap-1 px-3.5 lg:px-1.5 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all duration-200 ease-out hover:scale-[1.02] active:scale-[0.98] ${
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
          );
        })}
      </div>
    </div>
  );
};
