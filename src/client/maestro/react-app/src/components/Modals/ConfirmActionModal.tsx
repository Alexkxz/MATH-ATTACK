import React, { useEffect, useRef } from 'react';
import { arcadeAudio } from '../../utils/arcadeAudio';

interface ConfirmActionModalProps {
  isOpen: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  onClose: () => void;
  onConfirm: () => void;
}

export const ConfirmActionModal: React.FC<ConfirmActionModalProps> = ({
  isOpen,
  title,
  description,
  confirmLabel,
  onClose,
  onConfirm,
}) => {
  const cancelButton = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    cancelButton.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key !== 'Tab') return;
      const focusable = dialog.current?.querySelectorAll<HTMLElement>('button:not([disabled])');
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const cancel = () => {
    arcadeAudio.playButton();
    onClose();
  };

  const confirm = () => {
    arcadeAudio.playWarning();
    onConfirm();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/85 p-3 backdrop-blur-md sm:p-5"
      onMouseDown={event => { if (event.target === event.currentTarget) cancel(); }}
    >
      <section
        ref={dialog}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-action-title"
        aria-describedby="confirm-action-description"
        className="relative my-auto w-full max-w-md overflow-hidden rounded-xl border-2 border-rose-500/80 bg-[#100819] shadow-[0_0_42px_rgba(244,63,94,.3)]"
      >
        <div className="flex items-start gap-3 border-b border-rose-500/30 bg-rose-950/30 px-4 py-4 sm:px-5">
          <span aria-hidden="true" className="mt-0.5 text-xl text-rose-300">⚠️</span>
          <div className="min-w-0 flex-1">
            <h2 id="confirm-action-title" className="font-['Press_Start_2P'] text-[10px] leading-relaxed tracking-wide text-rose-300 sm:text-xs">
              {title}
            </h2>
            <p className="mt-2 font-['Chakra_Petch'] text-[11px] leading-relaxed text-slate-400">CONFIRMACIÓN DE ACCIÓN</p>
          </div>
          <button
            type="button"
            onClick={cancel}
            aria-label="Cerrar confirmación"
            className="rounded px-2 py-1 font-['Press_Start_2P'] text-[9px] text-slate-400 hover:bg-white/5 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-400"
          >
            [X]
          </button>
        </div>

        <div className="space-y-5 px-4 py-5 sm:px-5">
          <p id="confirm-action-description" className="font-['Chakra_Petch'] text-sm leading-relaxed text-slate-200">
            {description}
          </p>
          <div className="flex flex-col gap-2 border-t border-purple-500/20 pt-4 sm:flex-row sm:justify-end">
            <button
              ref={cancelButton}
              type="button"
              onClick={cancel}
              className="min-h-11 flex-1 rounded border border-slate-600 bg-slate-900/80 px-4 py-2.5 font-['Press_Start_2P'] text-[9px] text-slate-300 hover:border-slate-400 hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-400 sm:flex-none"
            >
              CANCELAR
            </button>
            <button
              type="button"
              onClick={confirm}
              className="min-h-11 flex-1 rounded border border-rose-400/70 bg-rose-700/90 px-4 py-2.5 font-['Press_Start_2P'] text-[9px] font-bold text-white shadow-[0_0_18px_rgba(244,63,94,.2)] hover:bg-rose-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-rose-200 sm:flex-none"
            >
              {confirmLabel}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
