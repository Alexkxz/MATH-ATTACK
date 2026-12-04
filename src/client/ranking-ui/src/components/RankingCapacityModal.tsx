import React, { useEffect } from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface RankingCapacityModalProps {
  isOpen: boolean;
  used: number;
  capacity: number;
  onClose: () => void;
}

export const RankingCapacityModal: React.FC<RankingCapacityModalProps> = ({ isOpen, used, capacity, onClose }) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;
  const percentage = capacity > 0 ? Math.min(100, Math.round((used / capacity) * 100)) : 0;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center overflow-y-auto bg-slate-950/80 p-4 backdrop-blur-md"
      onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}
    >
      <section role="alertdialog" aria-modal="true" aria-labelledby="ranking-capacity-title" aria-describedby="ranking-capacity-description" className="relative w-full max-w-md overflow-hidden rounded-3xl border border-amber-400/30 bg-[#0b1222] p-6 text-slate-100 shadow-2xl sm:p-8">
        <button type="button" onClick={onClose} aria-label="Cerrar aviso" className="absolute right-4 top-4 rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white">
          <X size={18} />
        </button>
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-400/10 text-amber-300">
          <AlertTriangle size={28} aria-hidden="true" />
        </div>
        <p className="mb-2 text-center text-xs font-bold uppercase tracking-[0.2em] text-amber-300">Almacenamiento del ranking</p>
        <h2 id="ranking-capacity-title" className="text-center text-2xl font-black">El ranking está al {percentage}%</h2>
        <p id="ranking-capacity-description" className="mt-3 text-center leading-relaxed text-slate-300">
          Hay {used.toLocaleString('es-MX')} de {capacity.toLocaleString('es-MX')} registros guardados. Al llegar al límite, los resultados de juego más antiguos podrían dejar de conservarse. Las pruebas oficiales se protegen.
        </p>
        <div className="mt-6 h-3 overflow-hidden rounded-full bg-slate-800" role="progressbar" aria-label="Uso del almacenamiento del ranking" aria-valuemin={0} aria-valuemax={capacity} aria-valuenow={used}>
          <div className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500 transition-all" style={{ width: `${percentage}%` }} />
        </div>
        <button type="button" onClick={onClose} className="mt-6 w-full rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 font-bold text-amber-200 transition hover:bg-amber-400/20">
          Entendido
        </button>
      </section>
    </div>
  );
};
