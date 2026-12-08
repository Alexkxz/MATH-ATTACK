import React, { useState } from 'react';
import { arcadeAudio } from '../../utils/arcadeAudio';

interface AddStudentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAdd: (name: string, grade: string, password: string, groupLabel: string) => void;
}

export const AddStudentModal: React.FC<AddStudentModalProps> = ({ isOpen, onClose, onAdd }) => {
  const [name, setName] = useState('');
  const [grade, setGrade] = useState('4° Grado');
  const [group, setGroup] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [err, setErr] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErr('Ingresa el nombre del alumno');
      arcadeAudio.playWarning();
      return;
    }
    const length=[...password].length;
    if(length<4||length>16||/\s/u.test(password)||(! /\p{L}/u.test(password)&&!/[0-9]/.test(password))){
      setErr('La contraseña debe tener de 4 a 16 caracteres, sin espacios, con al menos una letra o un número.');
      arcadeAudio.playWarning();
      return;
    }
    if(password!==confirmPassword){setErr('Las contraseñas no coinciden.');arcadeAudio.playWarning();return;}

    arcadeAudio.playCoin();
    onAdd(name.trim(), grade, password, group.trim().slice(0, 40));
    setName('');
    setGroup('');
    setPassword('');
    setConfirmPassword('');
    setErr('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/80 p-4 backdrop-blur-sm">
      <div className="relative my-auto max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-xl border-2 border-[#a78bfa] bg-[#0e0922] p-5 shadow-[0_0_30px_rgba(167,139,250,0.35)] sm:p-6">
        {/* Arcade Cabinet Header Corner Accents */}
        <div className="absolute top-0 left-0 w-4 h-4 border-t-2 border-l-2 border-[#00e5ff]" />
        <div className="absolute top-0 right-0 w-4 h-4 border-t-2 border-r-2 border-[#00e5ff]" />
        <div className="absolute bottom-0 left-0 w-4 h-4 border-b-2 border-l-2 border-[#00e5ff]" />
        <div className="absolute bottom-0 right-0 w-4 h-4 border-b-2 border-r-2 border-[#00e5ff]" />

        <div className="flex items-center justify-between pb-4 border-b border-purple-500/30">
          <div className="flex items-center gap-2">
            <span className="text-xl">👾</span>
            <h2 className="text-xs sm:text-sm font-['Press_Start_2P'] text-[#00e5ff] tracking-wider neon-glow-cyan">
              NUEVO JUGADOR
            </h2>
          </div>
          <button
            onClick={() => { arcadeAudio.playButton(); onClose(); }}
            className="text-slate-400 hover:text-rose-400 font-['Press_Start_2P'] text-xs p-1"
          >
            [X]
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="block text-[10px] font-['Press_Start_2P'] text-purple-300 uppercase tracking-wider mb-2">
              ▶ Nombre Completo
            </label>
            <input
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="Ej. Nombre del alumno"
              className="w-full bg-black/60 border border-purple-500/40 rounded px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-[#00e5ff] focus:ring-1 focus:ring-[#00e5ff]"
              autoFocus
            />
          </div>

          <div>
            <label className="block text-[10px] font-['Press_Start_2P'] text-purple-300 uppercase tracking-wider mb-2">
              ▶ Grado Escolar
            </label>
            <select
              value={grade}
              onChange={e => setGrade(e.target.value)}
              className="w-full bg-[#161033] border border-purple-500/40 rounded px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-[#00e5ff]"
            >
              <option value="1° Grado">1° Grado</option>
              <option value="2° Grado">2° Grado</option>
              <option value="3° Grado">3° Grado</option>
              <option value="4° Grado">4° Grado</option>
              <option value="5° Grado">5° Grado</option>
              <option value="6° Grado">6° Grado</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-['Press_Start_2P'] text-purple-300 uppercase tracking-wider mb-2">
              Grupo (opcional)
            </label>
            <input
              type="text"
              maxLength={40}
              value={group}
              onChange={e => setGroup(e.target.value)}
              placeholder="Ej. A, 3A o turno matutino"
              className="w-full bg-black/60 border border-purple-500/40 rounded px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-[#00e5ff] focus:ring-1 focus:ring-[#00e5ff]"
            />
          </div>

          <div>
            <label className="block text-[10px] font-['Press_Start_2P'] text-purple-300 uppercase tracking-wider mb-2">
              ▶ Contraseña de acceso
            </label>
            <p className="mb-2 text-[11px] leading-relaxed text-slate-400">4–16 caracteres, sin espacios, con al menos una letra o un número. El maestro podrá restablecerla, pero no verla.</p>
            <div className="flex gap-2">
              <input type={showPassword?'text':'password'} autoComplete="new-password" maxLength={16} value={password} onChange={e=>{setPassword(e.target.value);setErr('');}} placeholder="Crea una contraseña" className="min-w-0 flex-1 rounded border border-purple-500/40 bg-black/60 px-3 py-2 text-sm text-slate-100 focus:border-[#00e5ff] focus:outline-none" />
              <button type="button" onClick={()=>setShowPassword(v=>!v)} aria-label={showPassword?'Ocultar contraseña':'Mostrar contraseña'} className="rounded border border-cyan-500/40 px-3 text-[9px] text-cyan-200">{showPassword?'OCULTAR':'VER'}</button>
            </div>
          </div>
          <div>
            <label className="mb-2 block text-[10px] font-['Press_Start_2P'] uppercase tracking-wider text-purple-300">▶ Confirmar contraseña</label>
            <input type={showPassword?'text':'password'} autoComplete="new-password" maxLength={16} value={confirmPassword} onChange={e=>{setConfirmPassword(e.target.value);setErr('');}} placeholder="Repite la contraseña" className="w-full rounded border border-purple-500/40 bg-black/60 px-3 py-2 text-sm text-slate-100 focus:border-[#00e5ff] focus:outline-none" />
          </div>

          {err && (
            <p className="text-xs font-['Press_Start_2P'] text-rose-400 text-center animate-pulse">
              ⚠ {err}
            </p>
          )}

          <div className="flex gap-3 pt-3">
            <button
              type="button"
              onClick={() => { arcadeAudio.playButton(); onClose(); }}
              className="flex-1 py-2 px-4 rounded border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-300 font-['Press_Start_2P'] text-[9px] uppercase tracking-wider"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="flex-1 arcade-btn arcade-btn-lime py-2.5 px-4 rounded font-['Press_Start_2P'] text-[9px] uppercase tracking-wider font-bold"
            >
              [ REGISTRAR ]
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
