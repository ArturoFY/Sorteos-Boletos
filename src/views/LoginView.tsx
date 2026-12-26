import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Lock,
  Mail,
  Eye,
  EyeOff,
  ShieldCheck,
  AlertCircle,
  ArrowRight,
  Tv,
  Ticket,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import { loginWithCredentials } from '../utils/auth';
import { Customization } from '../types';

interface LoginViewProps {
  onLoginSuccess: (email: string) => void;
  onEnterScreenMode?: (roomCode: string) => void;
  customization?: Customization;
}

interface CarouselSlide {
  id: string;
  badge: string;
  title: string;
  description: string;
  image: string;
  highlights: string[];
  accent: 'gold' | 'cyan' | 'emerald';
}

const SLIDES: CarouselSlide[] = [
  {
    id: 'tickets',
    badge: 'Emisión Digital de Boletos',
    title: 'Genera, personaliza y entrega boletos en segundos.',
    description:
      'Numeración correlativa automática, exportación en alta resolución PNG/PDF, carga masiva por lote y envío directo por WhatsApp sincronizado con tu padrón.',
    image: '/login-slides/slide-tickets.jpg',
    highlights: ['Correlativo automático', 'Envío por WhatsApp', 'Importación CSV / Excel'],
    accent: 'gold',
  },
  {
    id: 'live-draw',
    badge: 'Sorteo en Vivo & Proyector',
    title: 'Proyecta cada ganador en tiempo real en cualquier pantalla.',
    description:
      'Vincula televisores o proyectores con un código de sala mediante WebSockets. Controla stock de premios, intentos al agua, sonido y animaciones sin lag.',
    image: '/login-slides/slide-live-draw.jpg',
    highlights: ['Sincronización WebSocket', 'Modo Pantalla sin login', 'Control de premios'],
    accent: 'cyan',
  },
  {
    id: 'audit',
    badge: 'Transparencia & Actas Oficiales',
    title: 'Aleatoriedad criptográfica auditable y datos protegidos.',
    description:
      'Selección sin sesgo con Web Crypto CSPRNG, enmascaramiento de datos sensibles en vivo y emisión instantánea de actas oficiales en PDF y CSV.',
    image: '/login-slides/slide-security.jpg',
    highlights: ['Web Crypto CSPRNG', 'Actas oficiales PDF', 'Base de datos aislada'],
    accent: 'emerald',
  },
];

const ACCENT_STYLES: Record<CarouselSlide['accent'], { badge: string; dot: string; bar: string }> = {
  gold: {
    badge: 'bg-amber-500/15 text-amber-300 border-amber-400/30',
    dot: 'bg-amber-400',
    bar: 'bg-gradient-to-r from-amber-400 to-emerald-400',
  },
  cyan: {
    badge: 'bg-cyan-500/15 text-cyan-300 border-cyan-400/30',
    dot: 'bg-cyan-400',
    bar: 'bg-gradient-to-r from-cyan-400 to-amber-400',
  },
  emerald: {
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
    dot: 'bg-emerald-400',
    bar: 'bg-gradient-to-r from-emerald-400 to-teal-300',
  },
};

export default function LoginView({ onLoginSuccess, onEnterScreenMode }: LoginViewProps) {
  const [mode, setMode] = useState<'admin' | 'screen'>('admin');
  const [screenCode, setScreenCode] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // Carousel state
  const [activeSlide, setActiveSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    if (isPaused) return;
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % SLIDES.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [isPaused]);

  const currentSlide = SLIDES[activeSlide];
  const accent = ACCENT_STYLES[currentSlide.accent];

  const handlePrevSlide = () => {
    setActiveSlide((prev) => (prev - 1 + SLIDES.length) % SLIDES.length);
  };

  const handleNextSlide = () => {
    setActiveSlide((prev) => (prev + 1) % SLIDES.length);
  };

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
    if (result.ok && result.email) {
      onLoginSuccess(result.email);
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
      className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-12 bg-[#F8FAFC] text-slate-900"
      style={{ fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif" }}
    >
      {/* LEFT COLUMN: Clean SaaS Auth Panel (Independent of tenant panel colors) */}
      <section className="lg:col-span-5 xl:col-span-5 flex flex-col justify-between bg-white px-6 py-8 sm:px-10 md:px-14 lg:px-12 xl:px-16 border-r border-slate-200/80 relative z-10">
        {/* Top SaaS Brand Mark */}
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#0B1120] flex items-center justify-center shadow-sm ring-1 ring-slate-900/10">
              <Ticket className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <span className="font-extrabold text-base tracking-tight text-slate-950 block leading-none">
                SorteoFlow
              </span>
              <span className="text-[11px] font-semibold tracking-wider uppercase text-slate-400">
                Boletos &amp; Sorteos Cloud
              </span>
            </div>
          </div>

          <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-2.5 py-1 rounded-full">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            Plataforma Activa
          </span>
        </header>

        {/* Center Auth Form Container */}
        <div className="w-full max-w-md mx-auto my-10 lg:my-auto">
          <div className="mb-7">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950">
              {mode === 'admin' ? 'Bienvenido de nuevo' : 'Conectar Pantalla en Vivo'}
            </h1>
            <p className="text-sm text-slate-500 mt-2 leading-relaxed">
              {mode === 'admin'
                ? 'Accede a tu espacio de trabajo para emitir boletos, administrar campañas y ejecutar sorteos.'
                : 'Vincula un televisor o proyector con el código de sala para mostrar el sorteo en tiempo real.'}
            </p>
          </div>

          {/* Mode Switcher */}
          {onEnterScreenMode && (
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200/70 mb-7">
              <button
                type="button"
                onClick={() => {
                  setMode('admin');
                  setError(null);
                }}
                className={`py-2.5 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  mode === 'admin'
                    ? 'bg-white text-slate-950 shadow-xs ring-1 ring-slate-900/5'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                Panel Administrador
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('screen');
                  setError(null);
                }}
                className={`py-2.5 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  mode === 'screen'
                    ? 'bg-white text-slate-950 shadow-xs ring-1 ring-slate-900/5'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <Tv className="w-3.5 h-3.5" />
                <span>Modo Pantalla</span>
              </button>
            </div>
          )}

          {error && (
            <div className="mb-5 flex items-start gap-3 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-500 mt-0.5" />
              <div>
                <p className="font-bold text-xs">No se pudo continuar</p>
                <p className="text-xs text-rose-600 mt-0.5">{error}</p>
              </div>
            </div>
          )}

          {mode === 'admin' ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Correo electrónico
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Mail className="w-4 h-4" />
                  </div>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nombre@empresa.com"
                    required
                    autoComplete="email"
                    className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-white focus:bg-white focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 outline-none text-slate-950 placeholder-slate-400 text-sm transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Contraseña
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    required
                    autoComplete="current-password"
                    className="w-full pl-10 pr-11 py-3 rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-white focus:bg-white focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 outline-none text-slate-950 placeholder-slate-400 text-sm transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
                    title={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <label className="flex items-center gap-2 cursor-pointer select-none text-slate-600 text-xs font-medium">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                  />
                  <span>Mantener sesión iniciada (30 días)</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full mt-2 py-3.5 px-4 rounded-xl bg-[#0B1120] hover:bg-slate-800 active:scale-[0.99] text-white font-bold text-sm shadow-sm transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {isLoading ? (
                  <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <>
                    <span>Ingresar al Panel</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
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
                  className="w-full px-4 py-4 rounded-xl border-2 border-slate-200 focus:border-slate-900 outline-none text-slate-950 font-mono text-2xl font-black tracking-[0.25em] text-center uppercase bg-slate-50 focus:bg-white transition-all"
                />
                <p className="text-xs text-slate-500 mt-2.5 text-center leading-relaxed">
                  Obtén el código desde el panel del administrador haciendo clic en{' '}
                  <strong className="text-slate-800">Compartir a Pantalla</strong>.
                </p>
              </div>

              <button
                type="submit"
                className="w-full py-3.5 px-4 rounded-xl bg-[#0B1120] hover:bg-slate-800 active:scale-[0.99] text-white font-bold text-sm shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <Tv className="w-4 h-4 text-emerald-400" />
                <span>Conectar Proyección</span>
              </button>
            </form>
          )}

          {/* Mobile compact carousel preview */}
          <div className="mt-8 lg:hidden rounded-2xl overflow-hidden bg-[#0B1120] border border-slate-800 text-white">
            <div className="relative h-40 w-full overflow-hidden">
              <img
                src={currentSlide.image}
                alt={currentSlide.title}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0B1120] via-[#0B1120]/40 to-transparent" />
              <span
                className={`absolute top-3 left-3 text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full border backdrop-blur-sm ${accent.badge}`}
              >
                {currentSlide.badge}
              </span>
            </div>
            <div className="p-4">
              <h3 className="text-sm font-bold leading-snug">{currentSlide.title}</h3>
              <div className="flex items-center justify-between mt-3">
                <div className="flex items-center gap-1.5">
                  {SLIDES.map((s, i) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setActiveSlide(i)}
                      aria-label={`Ver slide ${i + 1}`}
                      className={`h-1.5 rounded-full transition-all cursor-pointer ${
                        i === activeSlide ? 'w-6 bg-emerald-400' : 'w-1.5 bg-slate-600'
                      }`}
                    />
                  ))}
                </div>
                <span className="text-[11px] text-slate-400 font-medium">
                  {activeSlide + 1} / {SLIDES.length}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Trust Footer */}
        <footer className="flex items-center justify-between gap-2 pt-6 border-t border-slate-100 text-[11px] text-slate-400">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Sesión cifrada y respaldada en servidor</span>
          </div>
          <span className="font-mono text-[10px] text-slate-400">v2.0</span>
        </footer>
      </section>

      {/* RIGHT COLUMN: Immersive Dark Obsidian SaaS Showcase Carousel */}
      <aside
        className="hidden lg:flex lg:col-span-7 xl:col-span-7 bg-[#090D16] text-white relative overflow-hidden flex-col justify-between p-10 xl:p-14 select-none"
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
      >
        {/* Subtle architectural grid overlay */}
        <div
          className="absolute inset-0 opacity-[0.06] pointer-events-none"
          style={{
            backgroundImage:
              'linear-gradient(to right, #94a3b8 1px, transparent 1px), linear-gradient(to bottom, #94a3b8 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }}
        />

        {/* Ambient glow */}
        <div className="absolute -top-24 -right-24 w-96 h-96 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-96 h-96 rounded-full bg-amber-500/10 blur-3xl pointer-events-none" />

        {/* Top Bar inside Showcase */}
        <div className="relative z-10 flex items-center justify-between">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs font-semibold text-slate-300 backdrop-blur-sm">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>Suite integral para campañas y sorteos</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrevSlide}
              aria-label="Imagen anterior"
              className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center text-slate-300 hover:text-white transition cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleNextSlide}
              aria-label="Siguiente imagen"
              className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center text-slate-300 hover:text-white transition cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Main Visual Carousel Stage */}
        <div className="relative z-10 my-auto py-8 flex flex-col gap-7 max-w-2xl mx-auto w-full">
          <div className="relative aspect-[4/3] w-full rounded-3xl overflow-hidden border border-white/10 bg-[#0B1120] shadow-2xl shadow-black/60">
            <AnimatePresence mode="wait">
              <motion.img
                key={currentSlide.id}
                src={currentSlide.image}
                alt={currentSlide.title}
                initial={{ opacity: 0, scale: 1.03 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.98 }}
                transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                className="w-full h-full object-cover"
              />
            </AnimatePresence>

            {/* Soft edge vignette */}
            <div className="absolute inset-0 bg-gradient-to-t from-[#090D16]/90 via-transparent to-[#090D16]/20 pointer-events-none" />

            {/* Floating Category Pill */}
            <div className="absolute top-5 left-5">
              <span
                className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold border backdrop-blur-md ${accent.badge}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${accent.dot}`} />
                {currentSlide.badge}
              </span>
            </div>

            {/* Bottom Highlights inside Frame */}
            <div className="absolute bottom-5 left-5 right-5 flex flex-wrap gap-2">
              {currentSlide.highlights.map((item) => (
                <span
                  key={item}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-black/55 border border-white/10 text-[11px] font-semibold text-slate-200 backdrop-blur-md"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  {item}
                </span>
              ))}
            </div>
          </div>

          {/* Slide Copy */}
          <div className="min-h-[108px]">
            <AnimatePresence mode="wait">
              <motion.div
                key={currentSlide.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.35 }}
              >
                <h2 className="text-2xl xl:text-3xl font-extrabold tracking-tight text-white leading-tight">
                  {currentSlide.title}
                </h2>
                <p className="text-sm text-slate-400 mt-3 leading-relaxed">
                  {currentSlide.description}
                </p>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        {/* Bottom Carousel Indicators & Progress */}
        <div className="relative z-10 flex items-center justify-between gap-4 pt-4 border-t border-white/10">
          <div className="flex items-center gap-2.5">
            {SLIDES.map((slide, idx) => {
              const isCurrent = idx === activeSlide;
              return (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => setActiveSlide(idx)}
                  aria-label={`Ir a ${slide.badge}`}
                  className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                    isCurrent ? `w-10 ${accent.bar}` : 'w-2 bg-slate-700 hover:bg-slate-500'
                  }`}
                />
              );
            })}
          </div>

          <p className="text-xs text-slate-500 font-medium">
            Cada administrador personaliza su propia marca dentro del panel
          </p>
        </div>
      </aside>
    </div>
  );
}
