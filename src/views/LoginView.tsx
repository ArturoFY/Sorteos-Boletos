import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  Eye,
  EyeOff,
  AlertCircle,
  Tv,
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  ShieldCheck,
  Pause,
  Play,
} from 'lucide-react';
import {
  AuthUser,
  clearRememberedCredentials,
  getRememberedCredentials,
  loginWithCredentials,
} from '../utils/auth';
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
    tag: 'Transparencia y Control',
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
  const prefersReducedMotion = useReducedMotion();
  const initialSaved = getRememberedCredentials();
  const [mode, setMode] = useState<'admin' | 'screen'>(initialMode);
  const [screenCode, setScreenCode] = useState('');
  const [email, setEmail] = useState(initialSaved?.email ?? '');
  const [password, setPassword] = useState(initialSaved?.password ?? '');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(Boolean(initialSaved));
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const [activeSlide, setActiveSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (isPaused || prefersReducedMotion) return;
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % SLIDES.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [isPaused, prefersReducedMotion]);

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
    <main
      id="main-content"
      tabIndex={-1}
      className="min-h-dvh w-full relative overflow-x-clip flex items-center justify-center p-3 sm:p-6 lg:p-8 bg-gradient-to-br from-[#FBD5BC] via-[#FDE1CE] to-[#F9CBB0]"
      style={{ fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif" }}
    >
      {/* Ambient softly blurred background echo */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <AnimatePresence mode="wait">
          <motion.img
            key={`bg-${currentSlide.id}`}
            src={currentSlide.image}
            alt=""
            width={560}
            height={560}
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.38 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.7 }}
            className="absolute -left-24 -bottom-24 w-[520px] h-[520px] object-cover rounded-full blur-2xl scale-110 select-none"
          />
        </AnimatePresence>
        <div className="absolute -top-24 -right-24 w-96 h-96 rounded-full bg-orange-300/35 blur-3xl" />
      </div>

      {/* Main Frosted Glass Stage Container filling viewport comfortably */}
      <div className="relative z-10 w-full max-w-6xl rounded-[28px] sm:rounded-[34px] bg-[#FFF2E8]/68 backdrop-blur-2xl border border-white/80 shadow-[0_30px_80px_-20px_rgba(154,52,18,0.18)] p-4 sm:p-7 lg:p-10 xl:p-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center">
          {/* LEFT COLUMN: Frosted Glass Login Card */}
          <div className="lg:col-span-5 w-full">
            <div className="rounded-[24px] bg-white/80 backdrop-blur-xl border border-white/95 shadow-[0_20px_50px_-15px_rgba(194,65,12,0.14)] p-5 sm:p-7 lg:p-8">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2.5">
                  <img
                    src="/favicon.png"
                    alt="SorteoFlow"
                    width={36}
                    height={36}
                    className="w-9 h-9 rounded-xl shadow-xs object-cover"
                  />
                  <span className="text-sm font-extrabold text-[#EA580C] tracking-tight" translate="no">
                    SorteoFlow
                  </span>
                </div>

                {onBackToLanding && (
                  <button
                    type="button"
                    onClick={onBackToLanding}
                    className="min-h-9 px-2.5 rounded-lg text-xs font-bold text-slate-600 hover:text-[#EA580C] hover:bg-orange-50 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Inicio</span>
                  </button>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 mb-5">
                {mode === 'admin' ? 'Iniciar Sesión' : 'Modo Pantalla'}
              </h1>

              {onEnterScreenMode && (
                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-orange-100/75 mb-5" role="tablist" aria-label="Tipo de acceso">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'admin'}
                    onClick={() => {
                      setMode('admin');
                      setError(null);
                    }}
                    className={`min-h-10 py-2 px-2.5 rounded-lg text-xs font-bold cursor-pointer ${
                      mode === 'admin'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-orange-950/70 hover:text-orange-950'
                    }`}
                  >
                    Cuenta / Equipo
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'screen'}
                    onClick={() => {
                      setMode('screen');
                      setError(null);
                    }}
                    className={`min-h-10 py-2 px-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                      mode === 'screen'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-orange-950/70 hover:text-orange-950'
                    }`}
                  >
                    <Tv className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Pantalla TV</span>
                  </button>
                </div>
              )}

              {error && (
                <div role="alert" className="mb-4 flex items-start gap-2.5 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-500 mt-0.5" aria-hidden="true" />
                  <p className="font-semibold leading-snug">{error}</p>
                </div>
              )}

              {mode === 'admin' ? (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label htmlFor="login-email" className="block text-xs font-bold text-slate-700 mb-1.5">
                      Correo electrónico
                    </label>
                    <input
                      id="login-email"
                      name="email"
                      type="email"
                      inputMode="email"
                      spellCheck={false}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="correo@empresa.com…"
                      required
                      autoComplete="email"
                      className="w-full min-h-11 px-3.5 py-2.5 rounded-xl bg-white border border-orange-200/80 focus:border-[#F25019] focus:ring-2 focus:ring-orange-500/15 text-slate-900 placeholder-slate-400 text-sm"
                    />
                  </div>

                  <div>
                    <label htmlFor="login-password" className="block text-xs font-bold text-slate-700 mb-1.5">
                      Contraseña
                    </label>
                    <div className="relative">
                      <input
                        id="login-password"
                        name="password"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        required
                        autoComplete="current-password"
                        className="w-full min-h-11 pl-3.5 pr-11 py-2.5 rounded-xl bg-white border border-orange-200/80 focus:border-[#F25019] focus:ring-2 focus:ring-orange-500/15 text-slate-900 placeholder-slate-400 text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                        className="absolute inset-y-0 right-0 w-11 flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                      </button>
                    </div>
                  </div>

                  <div className="pt-0.5">
                    <label htmlFor="login-remember" className="inline-flex items-center gap-2.5 min-h-9 cursor-pointer select-none text-slate-600 text-xs font-medium">
                      <input
                        id="login-remember"
                        type="checkbox"
                        checked={remember}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setRemember(checked);
                          if (!checked) {
                            clearRememberedCredentials();
                          }
                        }}
                        className="w-4 h-4 rounded border-orange-300 text-[#F25019] focus:ring-[#F25019]"
                      />
                      <span>Recordarme en este dispositivo</span>
                    </label>
                  </div>

                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full min-h-12 py-3 px-4 rounded-xl bg-[#F25019] hover:bg-[#DC4310] text-white font-bold text-sm shadow-md shadow-orange-600/25 flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                  >
                    {isLoading ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" aria-hidden="true" />
                        <span>Ingresando…</span>
                      </>
                    ) : (
                      <span>Ingresar</span>
                    )}
                  </button>

                  <div className="pt-3 border-t border-orange-100/80 flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                    <span>Acceso protegido por empresa y rol</span>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleConnectScreen} className="space-y-4">
                  <div>
                    <label htmlFor="screen-room-code" className="block text-xs font-bold text-slate-700 mb-1.5">
                      Código de sala (6 caracteres)
                    </label>
                    <input
                      id="screen-room-code"
                      name="roomCode"
                      type="text"
                      spellCheck={false}
                      autoComplete="off"
                      value={screenCode}
                      onChange={(e) => setScreenCode(e.target.value.toUpperCase())}
                      placeholder="EJ: VIDA26…"
                      maxLength={12}
                      className="w-full min-h-14 px-4 py-3 rounded-xl bg-white border-2 border-orange-200 focus:border-[#F25019] text-slate-900 font-mono text-2xl font-black tracking-[0.25em] text-center uppercase"
                    />
                    <p className="text-[11px] text-slate-500 mt-2 text-center leading-relaxed">
                      Encuentra este código en el botón <strong>Proyectar</strong> del panel administrador.
                    </p>
                  </div>

                  <button
                    type="submit"
                    className="w-full min-h-12 py-3 px-4 rounded-xl bg-[#F25019] hover:bg-[#DC4310] text-white font-bold text-sm shadow-md shadow-orange-600/25 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Tv className="w-4 h-4" aria-hidden="true" />
                    <span>Conectar Proyección</span>
                  </button>
                </form>
              )}
            </div>
          </div>

          {/* RIGHT COLUMN: Animated 3D Corporate Carousel */}
          <section
            aria-roledescription="carousel"
            aria-label="Beneficios de SorteoFlow"
            className="lg:col-span-7 flex flex-col items-center justify-center text-center px-2 sm:px-4"
            onMouseEnter={() => setIsPaused(true)}
            onMouseLeave={() => setIsPaused(false)}
          >
            <div className="relative w-full max-w-[260px] sm:max-w-[340px] lg:max-w-[400px] aspect-square flex items-center justify-center">
              <AnimatePresence mode="wait">
                <motion.div
                  key={currentSlide.id}
                  initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 12 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: -8 }}
                  transition={{ duration: 0.35, ease: [0.23, 1, 0.32, 1] }}
                  className="w-full h-full flex items-center justify-center"
                >
                  <motion.img
                    src={currentSlide.image}
                    alt={currentSlide.title}
                    width={400}
                    height={400}
                    fetchPriority="high"
                    animate={
                      prefersReducedMotion || isPaused
                        ? { y: 0, rotate: 0 }
                        : { y: [0, -10, 0], rotate: [0, 1, 0, -1, 0] }
                    }
                    transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
                    className="w-full h-full object-contain rounded-[32px] drop-shadow-[0_24px_34px_rgba(194,65,12,0.16)] select-none"
                  />
                </motion.div>
              </AnimatePresence>
            </div>

            <div className="mt-4 max-w-md min-h-[82px]">
              <AnimatePresence mode="wait">
                <motion.div
                  key={`text-${currentSlide.id}`}
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -5 }}
                  transition={{ duration: 0.25 }}
                >
                  <span className="inline-block text-[11px] font-extrabold uppercase tracking-wider text-[#EA580C] bg-white/80 border border-white px-3 py-1 rounded-full mb-2">
                    {currentSlide.tag}
                  </span>
                  <h2 className="text-lg sm:text-2xl font-black text-slate-900 tracking-tight">
                    {currentSlide.title}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-700/85 mt-1 leading-relaxed">
                    {currentSlide.subtitle}
                  </p>
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Accessible Carousel Controls with explicit Pause/Play */}
            <div className="mt-4 flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setActiveSlide((prev) => (prev - 1 + SLIDES.length) % SLIDES.length)}
                aria-label="Diapositiva anterior"
                className="min-h-9 min-w-9 rounded-full bg-white/80 hover:bg-white border border-white text-slate-700 flex items-center justify-center shadow-xs cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>

              <div className="flex items-center gap-2 px-1">
                {SLIDES.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setActiveSlide(idx)}
                    aria-label={`Ver diapositiva ${idx + 1}: ${s.tag}`}
                    aria-current={idx === activeSlide ? 'true' : undefined}
                    className={`h-2.5 rounded-full transition-all duration-300 cursor-pointer ${
                      idx === activeSlide
                        ? 'w-8 bg-[#F25019]'
                        : 'w-2.5 bg-orange-900/20 hover:bg-orange-900/40'
                    }`}
                  />
                ))}
              </div>

              <button
                type="button"
                onClick={() => setActiveSlide((prev) => (prev + 1) % SLIDES.length)}
                aria-label="Siguiente diapositiva"
                className="min-h-9 min-w-9 rounded-full bg-white/80 hover:bg-white border border-white text-slate-700 flex items-center justify-center shadow-xs cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => setIsPaused((p) => !p)}
                aria-label={isPaused ? 'Reanudar carrusel' : 'Pausar carrusel'}
                title={isPaused ? 'Reanudar' : 'Pausar'}
                className="min-h-9 min-w-9 rounded-full bg-white/80 hover:bg-white border border-white text-slate-600 flex items-center justify-center shadow-xs cursor-pointer"
              >
                {isPaused ? <Play className="w-3.5 h-3.5" aria-hidden="true" /> : <Pause className="w-3.5 h-3.5" aria-hidden="true" />}
              </button>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
