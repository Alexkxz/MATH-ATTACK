import React, { useState } from 'react';
import { LockKeyhole } from 'lucide-react';

export const AccessGate: React.FC<{ onUnlock: (password: string) => Promise<boolean> }> = ({ onUnlock }) => {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!password) return setError('Escribe la contraseña del maestro.');
    setError('');
    setLoading(true);
    const ok = await onUnlock(password);
    if (!ok) {
      setError('No se pudo entrar. Revisa la contraseña y la conexión.');
      setLoading(false);
    }
  };

  return (
    <div className="ranking-app min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
      <form onSubmit={handleSubmit} className="w-full max-w-sm rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-4">
        <div className="flex items-center gap-3">
          <LockKeyhole className="w-6 h-6 text-cyan-400 shrink-0" />
          <div>
            <h1 className="text-lg font-bold">Ranking protegido</h1>
            <p className="text-xs text-slate-400">Solo el maestro puede ver el historial.</p>
          </div>
        </div>
        <label className="block text-xs text-slate-300">
          Contraseña del maestro
          <input type="password" autoFocus autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-cyan-500" />
        </label>
        {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}
        <button type="submit" disabled={loading} className="w-full rounded-xl bg-cyan-600 py-2 text-sm font-bold hover:bg-cyan-500 disabled:opacity-50">
          {loading ? 'Verificando…' : 'Entrar'}
        </button>
      </form>
    </div>
  );
};
