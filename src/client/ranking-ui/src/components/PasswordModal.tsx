import React, { useEffect, useState } from 'react';
import { AlertCircle, LockKeyhole, ShieldCheck, Trash2, X } from 'lucide-react';

interface PasswordModalProps {
  isOpen: boolean;
  title: string;
  description: string;
  targetName?: string;
  onConfirm: (password: string) => Promise<boolean | void>;
  onCancel: () => void;
}

export const PasswordModal: React.FC<PasswordModalProps> = ({
  isOpen,
  title,
  description,
  targetName,
  onConfirm,
  onCancel
}) => {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setPassword('');
      setError('');
      setLoading(false);
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !loading) onCancel();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, loading, onCancel]);

  if (!isOpen) return null;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!password.trim()) {
      setError('Ingresa la contraseña de administrador para continuar.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const result = await onConfirm(password);
      if (result === false) {
        setError('La contraseña no coincide. Verifícala e intenta de nuevo.');
      } else {
        setPassword('');
        setError('');
      }
    } catch (cause: any) {
      setError(cause?.message || 'No se pudo completar la acción. Intenta de nuevo.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/80 p-4 backdrop-blur-md sm:p-6"
      onMouseDown={event => { if (event.target === event.currentTarget && !loading) onCancel(); }}
    >
      <section
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="ranking-confirm-title"
        aria-describedby="ranking-confirm-description"
        className="relative my-auto w-full max-w-md overflow-hidden rounded-3xl border border-rose-400/25 bg-[#0b1222] text-slate-100 shadow-[0_28px_100px_-24px_rgba(0,0,0,0.9)]"
      >
        <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-rose-500/10 via-indigo-500/5 to-transparent" />
        <div className="relative border-b border-slate-800/80 px-5 pb-5 pt-5 sm:px-6">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            aria-label="Cerrar ventana"
            className="absolute right-4 top-4 rounded-xl border border-slate-700/80 bg-slate-900/80 p-2 text-slate-400 transition hover:border-slate-500 hover:text-white disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
          <div className="flex items-start gap-4 pr-9">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-rose-400/25 bg-gradient-to-br from-rose-500/20 to-violet-500/10 text-rose-300 shadow-inner shadow-rose-300/5">
              <Trash2 className="h-5 w-5" />
            </div>
            <div className="min-w-0 pt-0.5">
              <div className="mb-1 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-cyan-300/80">
                <ShieldCheck className="h-3.5 w-3.5" /> Ranking protegido
              </div>
              <h2 id="ranking-confirm-title" className="text-lg font-extrabold leading-tight text-white sm:text-xl">{title}</h2>
              <p className="mt-1 text-xs text-slate-400">Verificación de administrador requerida</p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="relative space-y-5 px-5 py-5 sm:px-6 sm:py-6">
          <div className="rounded-2xl border border-rose-400/15 bg-gradient-to-br from-rose-500/[0.07] to-slate-900/60 p-4">
            <div className="mb-2 flex items-center gap-2 text-xs font-bold text-rose-200">
              <AlertCircle className="h-4 w-4 shrink-0" /> Confirma que deseas continuar
            </div>
            <p id="ranking-confirm-description" className="text-sm leading-relaxed text-slate-300">{description}</p>
            {targetName && (
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-slate-700/70 bg-slate-950/70 px-3 py-2.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Alumno</span>
                <span className="min-w-0 truncate text-sm font-bold text-cyan-100">{targetName}</span>
              </div>
            )}
          </div>

          <label className="block">
            <span className="mb-2 flex items-center gap-2 text-xs font-semibold text-slate-300">
              <LockKeyhole className="h-3.5 w-3.5 text-cyan-300" /> Contrasena de administrador
            </span>
            <input
              type="password"
              value={password}
              onChange={event => setPassword(event.target.value)}
              placeholder="Ingresa tu contraseña"
              autoComplete="current-password"
              autoFocus
              disabled={loading}
              className="w-full rounded-xl border border-slate-700 bg-slate-950/90 px-3.5 py-3 font-mono text-sm text-slate-100 outline-none transition placeholder:font-sans placeholder:text-slate-600 focus:border-cyan-400/70 focus:ring-2 focus:ring-cyan-400/15 disabled:opacity-60"
            />
          </label>

          {error && (
            <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-rose-400/25 bg-rose-500/10 p-3 text-xs leading-relaxed text-rose-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex flex-col-reverse gap-2 border-t border-slate-800/80 pt-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onCancel}
              disabled={loading}
              className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-bold text-slate-300 transition hover:border-slate-500 hover:bg-slate-800 disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-rose-300/20 bg-gradient-to-r from-rose-600 to-rose-500 px-4 py-2.5 text-xs font-extrabold text-white shadow-lg shadow-rose-950/40 transition hover:from-rose-500 hover:to-pink-500 focus:outline-none focus:ring-2 focus:ring-rose-300/40 disabled:cursor-wait disabled:opacity-60"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {loading ? 'Verificando...' : 'Verificar y eliminar'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
};
