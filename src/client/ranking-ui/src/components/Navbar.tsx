import React, { useState } from 'react';
import {
  Download,
  Upload,
  RotateCw,
  Trash2,
  ExternalLink,
  Menu,
  X,
  Wifi,
  WifiOff,
  Palette
} from 'lucide-react';

interface NavbarProps {
  connStatus: 'online' | 'offline' | 'loading';
  connStatusText: string;
  totalResults: number;
  onRefresh: () => void;
  onExportExcel: () => void;
  onImportClick: () => void;
  onClearClick: () => void;
  rankingTheme: 'actual' | 'maestro';
  onToggleTheme: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  connStatus,
  connStatusText,
  totalResults,
  onRefresh,
  onExportExcel,
  onImportClick,
  onClearClick,
  rankingTheme,
  onToggleTheme
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 bg-slate-950/90 backdrop-blur-md border-b border-cyan-500/20 shadow-lg shadow-black/20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* Brand Zone */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-cyan-500 via-indigo-600 to-violet-600 flex items-center justify-center text-white shadow-md shadow-cyan-500/20 text-lg">
            🏆
          </div>
          <div>
            <a href="/" className="flex items-baseline gap-2 group">
              <span className="font-extrabold text-base sm:text-lg tracking-tight bg-gradient-to-r from-cyan-400 via-sky-300 to-indigo-300 bg-clip-text text-transparent group-hover:from-cyan-300 transition-all">
                Math Attack
              </span>
              <span className="hidden sm:inline-block text-xs font-medium text-slate-400">
                · Registro de Alumnos
              </span>
            </a>
            <div className="text-[11px] text-slate-500 hidden md:block">
              {totalResults} {totalResults === 1 ? 'resultado registrado' : 'resultados registrados'}
            </div>
          </div>
        </div>

        {/* Desktop Actions */}
        <div className="hidden lg:flex items-center gap-2.5">
          <button onClick={onToggleTheme} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-fuchsia-200 bg-fuchsia-500/10 hover:bg-fuchsia-500/20 border border-fuchsia-500/30 transition-all" aria-label={`Cambiar al estilo ${rankingTheme === 'actual' ? 'del Panel Maestro' : 'actual'}`} title="Alternar estilo del ranking">
            <Palette className="w-3.5 h-3.5" /><span>{rankingTheme === 'actual' ? 'Estilo Maestro' : 'Estilo actual'}</span>
          </button>
          {/* Connection Status */}
          <div
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold border ${
              connStatus === 'online'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                : connStatus === 'loading'
                ? 'bg-amber-500/10 border-amber-500/30 text-amber-400'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-400'
            }`}
          >
            {connStatus === 'online' ? (
              <Wifi className="w-3.5 h-3.5 animate-pulse" />
            ) : connStatus === 'loading' ? (
              <RotateCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <WifiOff className="w-3.5 h-3.5" />
            )}
            <span className="truncate max-w-[140px]">{connStatusText}</span>
          </div>

          <a
            href="/maestro"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-indigo-300 hover:text-white bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/25 transition-all"
            title="Ir al Panel Maestro"
          >
            <span>📋 Panel Maestro</span>
            <ExternalLink className="w-3.5 h-3.5 opacity-70" />
          </a>

          <button
            onClick={onExportExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 hover:border-emerald-500/50 shadow-sm transition-all"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Excel / CSV</span>
          </button>

          <button
            onClick={onImportClick}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-sky-300 bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/30 hover:border-sky-500/50 shadow-sm transition-all"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Importar</span>
          </button>

          <button
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-300 bg-slate-800/80 hover:bg-slate-700 border border-slate-700/80 hover:text-white shadow-sm transition-all"
            title="Recargar datos"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>Actualizar</span>
          </button>

          <button
            onClick={onClearClick}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-rose-300 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 hover:border-rose-500/50 transition-all"
            title="Borrar todo el ranking (requiere contraseña)"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Limpiar</span>
          </button>
        </div>

        {/* Mobile Menu Button */}
        <div className="flex items-center gap-2 lg:hidden">
          <div
            className={`w-2.5 h-2.5 rounded-full ${
              connStatus === 'online'
                ? 'bg-emerald-400 shadow-emerald-400/50 shadow-sm'
                : connStatus === 'loading'
                ? 'bg-amber-400'
                : 'bg-rose-400'
            }`}
            title={connStatusText}
          />
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 border border-slate-700/50 transition-colors"
            aria-label="Abrir menú"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden px-4 pt-2 pb-4 bg-slate-900 border-b border-slate-800 space-y-2">
          <button onClick={onToggleTheme} className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg text-xs font-semibold text-fuchsia-200 bg-fuchsia-500/10 border border-fuchsia-500/30" aria-label={`Cambiar al estilo ${rankingTheme === 'actual' ? 'del Panel Maestro' : 'actual'}`}>
            <Palette className="w-4 h-4" /><span>{rankingTheme === 'actual' ? 'Usar estilo del Panel Maestro' : 'Volver al estilo actual'}</span>
          </button>
          <div className="flex items-center justify-between py-2 px-3 bg-slate-950/60 rounded-lg text-xs text-slate-300">
            <span>Estado:</span>
            <span className="font-semibold text-cyan-400">{connStatusText}</span>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <a
              href="/maestro"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg text-xs font-semibold text-indigo-300 bg-indigo-500/10 border border-indigo-500/25"
            >
              <span>📋 Panel Maestro</span>
            </a>
            <button
              onClick={() => {
                onExportExcel();
                setMobileMenuOpen(false);
              }}
              className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg text-xs font-semibold text-emerald-300 bg-emerald-500/10 border border-emerald-500/30"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exportar</span>
            </button>
            <button
              onClick={() => {
                onImportClick();
                setMobileMenuOpen(false);
              }}
              className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg text-xs font-semibold text-sky-300 bg-sky-500/10 border border-sky-500/30"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Importar CSV</span>
            </button>
            <button
              onClick={() => {
                onRefresh();
                setMobileMenuOpen(false);
              }}
              className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg text-xs font-semibold text-slate-300 bg-slate-800 border border-slate-700"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>Actualizar</span>
            </button>
          </div>

          <button
            onClick={() => {
              onClearClick();
              setMobileMenuOpen(false);
            }}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg text-xs font-semibold text-rose-300 bg-rose-500/10 border border-rose-500/30 mt-2"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Limpiar todo el ranking</span>
          </button>
        </div>
      )}
    </header>
  );
};
