import React, { useState } from 'react';
import { RankingRow } from '../../types/ranking';
import { OperacionesView } from './OperacionesView';
import { ModoOperacionesView } from './ModoOperacionesView';

interface OperationInsightsViewProps {
  rows: RankingRow[];
  onSelectStudent: (name: string) => void;
  playerAvatarMap: Map<string, any>;
}

export const OperationInsightsView: React.FC<OperationInsightsViewProps> = ({ rows, onSelectStudent, playerAvatarMap }) => {
  const [section, setSection] = useState<'performance' | 'steps'>('performance');

  return (
    <section className="space-y-4">
      <div className="rounded-2xl border border-cyan-500/20 bg-slate-900/80 p-3 sm:p-4">
        <div className="mb-3 text-center">
          <h2 className="font-bold text-sm text-slate-100">Modo Operaciones · Algoritmos verticales</h2>
          <p className="mt-1 text-xs text-slate-400">Resultados registrados al jugar el modo Operaciones.</p>
        </div>
        <div className="flex flex-wrap justify-center gap-2" role="tablist" aria-label="Vistas del modo Operaciones">
          <button type="button" role="tab" aria-selected={section === 'performance'} onClick={() => setSection('performance')} className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${section === 'performance' ? 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200' : 'border-slate-700 bg-slate-950/50 text-slate-400 hover:text-slate-200'}`}>
            Rendimiento por operación
          </button>
          <button type="button" role="tab" aria-selected={section === 'steps'} onClick={() => setSection('steps')} className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${section === 'steps' ? 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200' : 'border-slate-700 bg-slate-950/50 text-slate-400 hover:text-slate-200'}`}>
            Diagnóstico por pasos
          </button>
        </div>
      </div>
      {section === 'performance'
        ? <OperacionesView rows={rows} onSelectStudent={onSelectStudent} playerAvatarMap={playerAvatarMap} />
        : <ModoOperacionesView rows={rows} onSelectStudent={onSelectStudent} playerAvatarMap={playerAvatarMap} />}
    </section>
  );
};
