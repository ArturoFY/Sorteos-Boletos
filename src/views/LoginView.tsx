import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Eye,
  EyeOff,
  AlertCircle,
  Tv,
  Ticket,
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  ShieldCheck,
} from 'lucide-react';
import { AuthUser, loginWithCredentials } from '../utils/auth';
import { Customization } from '../types';

interface LoginViewProps {
  initialMode?: 'admin' | 'screen';
  onLoginSuccess: (user: AuthUser) => void;
  onEnterScreenMode?: (roomCode: string) => void;
  onBackToLanding?: () => void;
  customization?: Customization;
}

interface CarouselSlide {
  id: string;
  tag: string;
  title: string;
  subtitle: string;
  image: string;
}

const SLIDES: CarouselSlide[] = [
  {
    id: 'tickets-3d',
    tag: 'Boletos Digitales + QR',
    title: 'Emite boletos en segundos',
    subtitle: 'Correlativo atómico multi-vendedor, envío por WhatsApp y código QR verificable.',
    image: '/login-slides/slide-tickets.jpg',
  },
  {
    id: 'raffle-3d',
    tag: 'Sorteos en Vivo',
    title: 'Proyección en tiempo real',
    subtitle: 'Conecta televisores o proyectores por código de sala con sonido y animaciones.',
    image: '/login-slides/slide-live-draw.jpg',
  },
  {
    id: 'security-3d',
    tag: 'Transparencia & Control',
    title: 'Resultados 100% auditables',
    subtitle: 'Selección criptográfica justa, actas oficiales PDF y respaldos automáticos.',
    image: '/login-slides/slide-security.jpg',
  },
];

export default function LoginView({
  initialMode = 'admin',
  onLoginSuccess,
  onEnterScreenMode,
  onBackToLanding,
}: LoginViewProps) {
  const [mode, setMode] = useState<'admin' | 'screen'>(initialMode);
  const [screenCode, setScreenCode] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const [activeSlide, setActiveSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (isPaused) return;
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % SLIDES.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [isPaused]);

  const currentSlide = SLIDES[activeSlide];

  const handleSubmit = async (e: React.FormEvent) => {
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
    const result = await loginWithCredentials(email, password, remember);
    if (result.ok && result.user) {
      onLoginSuccess(result.user);
    } else {
      setError(result.error || 'Credenciales inválidas. Verifica tu correo y contraseña.');
      setIsLoading(false);
    }
  };

  const handleConnectScreen = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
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
    <div
      className="min-h-screen w-full relative overflow-hidden flex items-center justify-center p-4 sm:p-6 lg:p-10 bg-gradient-to-br from-[#FBD5BC] via-[#FDE1CE] to-[#F9CBB0]"
      style={{ fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif" }}
    >
      {/* Ambient softly blurred background echo of the active 3D illustration */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <AnimatePresence mode="wait">
          <motion.img
            key={`bg-${currentSlide.id}`}
            src={currentSlide.image}
            alt=""
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.42 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.9 }}
            className="absolute -left-24 -bottom-24 w-[560px] h-[560px] object-cover rounded-full blur-2xl scale-110 select-none"
          />
        </AnimatePresence>
        <div className="absolute -top-24 -right-24 w-96 h-96 rounded-full bg-orange-300/35 blur-3xl" />
      </div>

      {/* Main Frosted Glass Stage Container (exact 2-column reference layout) */}
      <div className="relative z-10 w-full max-w-5xl rounded-[32px] bg-[#FFF2E8]/65 backdrop-blur-2xl border border-white/75 shadow-[0_30px_80px_-20px_rgba(154,52,18,0.18)] p-5 sm:p-8 lg:p-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* LEFT COLUMN: Frosted Glass Login Card (independent SaaS colors) */}
          <div className="lg:col-span-5">
            <div className="rounded-[26px] bg-white/75 backdrop-blur-xl border border-white/90 shadow-[0_20px_50px_-15px_rgba(194,65,12,0.14)] p-6 sm:p-8">
              {/* Top brand + back button */}
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-[#F25019] flex items-center justify-center shadow-xs">
                    <Ticket className="w-4 h-4 text-white" />
                  </div>
                  <span className="text-sm font-extrabold text-[#EA580C] tracking-tight">
                    SorteoFlow
                  </span>
                </div>

                {onBackToLanding && (
                  <button
                    type="button"
                    onClick={onBackToLanding}
                    className="text-[11px] font-bold text-slate-500 hover:text-[#EA580C] inline-flex items-center gap-1 transition cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Inicio</span>
                  </button>
                )}
              </div>

              <h1 className="text-3xl font-black tracking-tight text-slate-900 mb-5">
                {mode === 'admin' ? 'Iniciar Sesión' : 'Modo Pantalla'}
              </h1>

              {/* Clean Mode Switcher */}
              {onEnterScreenMode && (
                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-orange-100/70 mb-5">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('admin');
                      setError(null);
                    }}
                    className={`py-2 px-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      mode === 'admin'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-orange-900/70 hover:text-orange-950'
                    }`}
                  >
                    Cuenta / Equipo
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('screen');
                      setError(null);
                    }}
                    className={`py-2 px-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      mode === 'screen'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-orange-900/70 hover:text-orange-950'
                    }`}
                  >
                    <Tv className="w-3.5 h-3.5" />
                    <span>Pantalla TV</span>
                  </button>
                </div>
              )}

              {error && (
                <div className="mb-4 flex items-start gap-2.5 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-500 mt-0.5" />
                  <p className="font-medium leading-snug">{error}</p>
                </div>
              )}

              {mode === 'admin' ? (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Correo electrónico
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="correo@empresa.com"
                      required
                      autoComplete="email"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-orange-100 focus:border-[#F25019] focus:ring-2 focus:ring-orange-500/15 outline-none text-slate-900 placeholder-slate-400 text-sm transition-all"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Contraseña
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Contraseña"
                        required
                        autoComplete="current-password"
                        className="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-white border border-orange-100 focus:border-[#F25019] focus:ring-2 focus:ring-orange-500/15 outline-none text-slate-900 placeholder-slate-400 text-sm transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-700 cursor-pointer"
                        title={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-0.5">
                    <label className="flex items-center gap-2 cursor-pointer select-none text-slate-600 text-xs font-medium">
                      <input
                        type="checkbox"
                        checked={remember}
                        onChange={(e) => setRemember(e.target.checked)}
                        className="w-3.5 h-3.5 rounded border-orange-200 text-[#F25019] focus:ring-[#F25019]"
                      />
                      <span>Recordar sesión</span>
                    </label>
                  </div>

                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full py-3 px-4 rounded-xl bg-[#F25019] hover:bg-[#DC4310] active:scale-[0.99] text-white font-bold text-sm shadow-md shadow-orange-600/25 transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    {isLoading ? (
                      <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                    ) : (
                      <span>Ingresar</span>
                    )}
                  </button>

                  <div className="pt-3 border-t border-orange-100/80 flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>Acceso protegido por empresa y rol</span>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleConnectScreen} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Código de sala (6 caracteres)
                    </label>
                    <input
                      type="text"
                      value={screenCode}
                      onChange={(e) => setScreenCode(e.target.value.toUpperCase())}
                      placeholder="EJ: VIDA26"
                      maxLength={12}
                      autoFocus
                      className="w-full px-4 py-3.5 rounded-xl bg-white border-2 border-orange-200 focus:border-[#F25019] outline-none text-slate-900 font-mono text-2xl font-black tracking-[0.25em] text-center uppercase transition-all"
                    />
                    <p className="text-[11px] text-slate-500 mt-2 text-center leading-relaxed">
                      Encuentra este código en el botón <strong>Compartir a Pantalla</strong> del panel administrador.
                    </p>
                  </div>

                  <button
                    type="submit"
                    className="w-full py-3 px-4 rounded-xl bg-[#F25019] hover:bg-[#DC4310] text-white font-bold text-sm shadow-md shadow-orange-600/25 transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Tv className="w-4 h-4" />
                    <span>Conectar Proyección</span>
                  </button>
                </form>
              )}
            </div>
          </div>

          {/* RIGHT COLUMN: Animated 3D Corporate Carousel */}
          <div
            className="lg:col-span-7 flex flex-col items-center justify-center text-center px-2 sm:px-6"
            onMouseEnter={() => setIsPaused(true)}
            onMouseLeave={() => setIsPaused(false)}
          >
            {/* Floating Animated 3D Illustration */}
            <div className="relative w-full max-w-[360px] sm:max-w-[400px] aspect-square flex items-center justify-center">
              <AnimatePresence mode="wait">
                <motion.div
                  key={currentSlide.id}
                  initial={{ opacity: 0, scale: 0.9, y: 16 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.92, y: -12 }}
                  transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                  className="w-full h-full flex items-center justify-center"
                >
                  <motion.img
                    src={currentSlide.image}
                    alt={currentSlide.title}
                    animate={{ y: [0, -12, 0], rotate: [0, 1.2, 0, -1.2, 0] }}
                    transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
                    className="w-full h-full object-contain rounded-[36px] drop-shadow-[0_24px_34px_rgba(194,65,12,0.16)] select-none"
                  />
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Slide Caption */}
            <div className="mt-4 max-w-md min-h-[86px]">
              <AnimatePresence mode="wait">
                <motion.div
                  key={`text-${currentSlide.id}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.3 }}
                >
                  <span className="inline-block text-[11px] font-extrabold uppercase tracking-wider text-[#EA580C] bg-white/75 border border-white px-3 py-1 rounded-full mb-2">
                    {currentSlide.tag}
                  </span>
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                    {currentSlide.title}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-700/85 mt-1 leading-relaxed">
                    {currentSlide.subtitle}
                  </p>
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Carousel Controls */}
            <div className="mt-5 flex items-center gap-4">
              <button
                type="button"
                onClick={() => setActiveSlide((prev) => (prev - 1 + SLIDES.length) % SLIDES.length)}
                aria-label="Anterior"
                className="w-8 h-8 rounded-full bg-white/75 hover:bg-white border border-white text-slate-700 flex items-center justify-center shadow-xs transition cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-2">
                {SLIDES.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setActiveSlide(idx)}
                    aria-label={s.tag}
                    className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                      idx === activeSlide
                        ? 'w-8 bg-[#F25019]'
                        : 'w-2 bg-orange-900/20 hover:bg-orange-900/40'
                    }`}
                  />
                ))}
              </div>

              <button
                type="button"
                onClick={() => setActiveSlide((prev) => (prev + 1) % SLIDES.length)}
                aria-label="Siguiente"
                className="w-8 h-8 rounded-full bg-white/75 hover:bg-white border border-white text-slate-700 flex items-center justify-center shadow-xs transition cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
