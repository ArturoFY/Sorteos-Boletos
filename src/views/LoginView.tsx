import React, { useState } from 'react';
import { Lock, Mail, Eye, EyeOff, ShieldCheck, Sparkles, AlertCircle, ArrowRight, Tv } from 'lucide-react';
import { verifyCredentials, saveAuthSession } from '../utils/auth';
import { Customization } from '../types';

interface LoginViewProps {
  onLoginSuccess: (email: string) => void;
  onEnterScreenMode?: (roomCode: string) => void;
  customization: Customization;
}

export default function LoginView({ onLoginSuccess, onEnterScreenMode, customization }: LoginViewProps) {
  const [mode, setMode] = useState<'admin' | 'screen'>('admin');
  const [screenCode, setScreenCode] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.trim()) {
      setError('Por favor, ingresa tu correo electrónico.');
      return;
    }
    if (!password) {
      setError('Por favor, ingresa tu contraseña.');
      return;
    }

    setIsLoading(true);

    setTimeout(() => {
      const isValid = verifyCredentials(email, password);
      if (isValid) {
        saveAuthSession(email, remember);
        onLoginSuccess(email.trim().toLowerCase());
      } else {
        setError('Credenciales inválidas. Verifica tu correo y contraseña.');
        setIsLoading(false);
      }
    }, 350);
  };

  const handleConnectScreen = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = screenCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (clean.length < 4) {
      setError('Ingresa un código de pantalla válido (ej. VIDA26).');
      return;
    }
    if (onEnterScreenMode) {
      onEnterScreenMode(clean);
    }
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 bg-slate-900 relative overflow-hidden">
      {/* Decorative background glow */}
      <div 
        className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 rounded-full blur-3xl opacity-20 pointer-events-none"
        style={{ backgroundColor: customization.primaryColor }}
      />
      <div 
        className="absolute bottom-10 right-10 w-80 h-80 rounded-full blur-3xl opacity-15 pointer-events-none"
        style={{ backgroundColor: customization.secondaryColor }}
      />

      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-gray-100 overflow-hidden relative z-10 animate-in fade-in zoom-in-95 duration-300">
        {/* Header */}
        <div 
          className="p-8 text-white relative overflow-hidden"
          style={{ 
            background: `linear-gradient(135deg, ${customization.primaryColor}, ${customization.secondaryColor})` 
          }}
        >
          <div className="flex items-center gap-3 mb-4">
            {customization.logoUrl ? (
              <img src={customization.logoUrl} alt="Logo" className="h-10 object-contain max-w-[140px] bg-white/10 rounded-lg p-1 backdrop-blur-sm" />
            ) : (
              <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center shadow-inner">
                <Sparkles className="w-6 h-6 text-white" />
              </div>
            )}
            <div>
              <h1 className="text-2xl font-black tracking-tight leading-none">APP SORTEOS</h1>
              <p className="text-xs text-white/80 mt-1 font-medium">Plataforma Privada de Sorteos</p>
            </div>
          </div>
          <p className="text-sm text-white/90 leading-relaxed">
            {mode === 'admin'
              ? 'Ingresa con tus credenciales de administrador para gestionar sorteos, participantes y actas.'
              : 'Ingresa el código de vinculación para proyectar el sorteo en vivo en este dispositivo o televisor.'}
          </p>

          {/* Mode Switcher */}
          {onEnterScreenMode && (
            <div className="mt-5 grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-black/20 backdrop-blur-xs">
              <button
                type="button"
                onClick={() => {
                  setMode('admin');
                  setError(null);
                }}
                className={`py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  mode === 'admin' ? 'bg-white text-slate-900 shadow-xs' : 'text-white/80 hover:text-white'
                }`}
              >
                Administrador
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('screen');
                  setError(null);
                }}
                className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  mode === 'screen' ? 'bg-white text-slate-900 shadow-xs' : 'text-white/80 hover:text-white'
                }`}
              >
                <Tv className="w-3.5 h-3.5" />
                <span>Modo Pantalla</span>
              </button>
            </div>
          )}
        </div>

        {mode === 'admin' ? (
          /* Admin Login Form */
          <form onSubmit={handleSubmit} className="p-8 space-y-5">
            {error && (
              <div className="flex items-start gap-3 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm animate-in fade-in slide-in-from-top-2">
                <AlertCircle className="w-5 h-5 flex-shrink-0 text-red-500 mt-0.5" />
                <div>
                  <p className="font-semibold">Acceso Denegado</p>
                  <p className="text-xs text-red-600 mt-0.5">{error}</p>
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-2">
                Correo Electrónico
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                  <Mail className="w-5 h-5" />
                </div>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@vidacplus.com"
                  required
                  autoComplete="email"
                  className="w-full pl-11 pr-4 py-3 rounded-xl border border-gray-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none text-gray-900 placeholder-gray-400 text-sm transition-all bg-gray-50/50 hover:bg-white focus:bg-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-2">
                Contraseña
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                  <Lock className="w-5 h-5" />
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  required
                  autoComplete="current-password"
                  className="w-full pl-11 pr-11 py-3 rounded-xl border border-gray-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none text-gray-900 placeholder-gray-400 text-sm transition-all bg-gray-50/50 hover:bg-white focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-gray-400 hover:text-gray-600 transition-colors"
                  title={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-sm pt-1">
              <label className="flex items-center gap-2 cursor-pointer select-none text-gray-600 text-xs">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                  className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-gray-300"
                />
                <span>Recordar sesión en este equipo</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3.5 px-4 rounded-xl text-white font-semibold text-sm shadow-md transition-all flex items-center justify-center gap-2 hover:opacity-95 active:scale-[0.99] disabled:opacity-50 cursor-pointer"
              style={{ backgroundColor: customization.primaryColor }}
            >
              {isLoading ? (
                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <>
                  <span>Iniciar Sesión</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>

            <div className="pt-4 border-t border-gray-100 flex items-center gap-2 text-[11px] text-gray-500 justify-center">
              <ShieldCheck className="w-4 h-4 text-emerald-600 flex-shrink-0" />
              <span>Tus archivos y datos están protegidos y aislados localmente</span>
            </div>
          </form>
        ) : (
          /* Connect as Display Screen Form */
          <form onSubmit={handleConnectScreen} className="p-8 space-y-5">
            {error && (
              <div className="flex items-start gap-3 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm animate-in fade-in slide-in-from-top-2">
                <AlertCircle className="w-5 h-5 flex-shrink-0 text-red-500 mt-0.5" />
                <div>
                  <p className="font-semibold">Código inválido</p>
                  <p className="text-xs text-red-600 mt-0.5">{error}</p>
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-2">
                Código de Pantalla (6 caracteres)
              </label>
              <input
                type="text"
                value={screenCode}
                onChange={(e) => setScreenCode(e.target.value.toUpperCase())}
                placeholder="EJ: VIDA26"
                maxLength={12}
                autoFocus
                className="w-full px-4 py-4 rounded-xl border-2 border-slate-200 focus:border-indigo-500 outline-none text-slate-900 font-mono text-2xl font-black tracking-[0.25em] text-center uppercase bg-slate-50 focus:bg-white transition-all"
              />
              <p className="text-xs text-slate-500 mt-2 text-center">
                Obtén este código desde el panel del administrador en el botón <strong>"Compartir a Pantalla"</strong>.
              </p>
            </div>

            <button
              type="submit"
              className="w-full py-3.5 px-4 rounded-xl text-white font-bold text-sm shadow-md transition-all flex items-center justify-center gap-2 hover:opacity-95 cursor-pointer"
              style={{ backgroundColor: customization.primaryColor }}
            >
              <Tv className="w-4 h-4" />
              <span>Conectar Pantalla en Vivo</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

