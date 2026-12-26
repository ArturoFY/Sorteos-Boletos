import React, { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  Ticket,
  Tv,
  ShieldCheck,
  QrCode,
  ArrowRight,
  Users,
  Sparkles,
  CheckCircle2,
  Search,
} from 'lucide-react';

interface LandingViewProps {
  onGoToLogin: (mode?: 'admin' | 'screen') => void;
  onVerifyCode: (code: string) => void;
}

export default function LandingView({ onGoToLogin, onVerifyCode }: LandingViewProps) {
  const prefersReducedMotion = useReducedMotion();
  const [verifyInput, setVerifyInput] = useState('');

  const handleVerifySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = verifyInput.trim().toUpperCase();
    if (!clean) return;
    onVerifyCode(clean);
  };

  return (
    <div
      className="min-h-dvh w-full bg-[#FFF9F4] text-slate-900 flex flex-col"
      style={{ fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif" }}
    >
      <a href="#main-content" className="skip-link">
        Saltar al contenido principal
      </a>

      {/* Top Navbar */}
      <header className="sticky top-0 z-30 bg-[#FFF9F4]/90 backdrop-blur-xl border-b border-orange-100/80">
        <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#F25019] to-amber-500 flex items-center justify-center shadow-xs" aria-hidden="true">
              <Ticket className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="font-extrabold text-base tracking-tight text-slate-950 block leading-none" translate="no">
                SorteoFlow
              </span>
              <span className="text-[10px] font-bold uppercase tracking-wider text-orange-600">
                Boletos &amp; Sorteos Cloud
              </span>
            </div>
          </div>

          <nav aria-label="Acciones principales" className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onGoToLogin('screen')}
              className="min-h-10 px-3.5 py-2 rounded-xl text-xs font-bold text-slate-700 hover:text-slate-950 hover:bg-orange-100/60 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Tv className="w-4 h-4 text-orange-600" aria-hidden="true" />
              <span className="hidden sm:inline">Pantalla TV</span>
            </button>
            <button
              type="button"
              onClick={() => onGoToLogin('admin')}
              className="min-h-10 px-4 py-2 rounded-xl bg-[#F25019] hover:bg-[#DC4310] text-white text-xs font-bold shadow-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>Iniciar Sesión</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main id="main-content" tabIndex={-1} className="flex-1 flex flex-col justify-between">
        <section className="py-10 sm:py-16 lg:py-20">
          <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-6 space-y-6">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-orange-100/80 border border-orange-200 text-orange-900 text-xs font-bold">
                <Sparkles className="w-3.5 h-3.5 text-[#F25019]" aria-hidden="true" />
                <span>Plataforma SaaS para campañas, boletos QR y sorteos en vivo</span>
              </div>

              <h1
                className="font-black tracking-tight text-slate-950 leading-[1.08]"
                style={{ fontSize: 'clamp(2rem, 1.4rem + 2.4vw, 3.4rem)' }}
              >
                Emite boletos digitales y realiza{' '}
                <span className="text-[#F25019]">sorteos transparentes</span> en un solo lugar.
              </h1>

              <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl">
                Centraliza vendedores en tiempo real con correlativo atómico, entrega boletos en alta resolución por WhatsApp con código QR verificable y proyecta ganadores en vivo en cualquier televisor o proyector.
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onGoToLogin('admin')}
                  className="min-h-12 px-6 py-3 rounded-2xl bg-[#F25019] hover:bg-[#DC4310] text-white font-bold text-sm shadow-lg shadow-orange-500/25 inline-flex items-center gap-2 cursor-pointer"
                >
                  <span>Ingresar al Panel</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onGoToLogin('screen')}
                  className="min-h-12 px-5 py-3 rounded-2xl bg-white hover:bg-orange-50 border border-orange-200 text-slate-800 font-bold text-sm inline-flex items-center gap-2 cursor-pointer"
                >
                  <Tv className="w-4 h-4 text-[#F25019]" aria-hidden="true" />
                  <span>Vincular Pantalla TV</span>
                </button>
              </div>

              {/* Public QR Ticket Verification Quick Box */}
              <form
                onSubmit={handleVerifySubmit}
                className="p-4 rounded-2xl bg-white border border-orange-200/80 shadow-xs max-w-lg"
              >
                <label
                  htmlFor="landing-verify-code"
                  className="text-xs font-bold text-slate-700 mb-2 flex items-center gap-1.5"
                >
                  <QrCode className="w-4 h-4 text-[#F25019]" aria-hidden="true" />
                  <span>¿Tienes un boleto? Verifica su autenticidad aquí</span>
                </label>
                <div className="flex gap-2">
                  <input
                    id="landing-verify-code"
                    name="verificationCode"
                    type="text"
                    spellCheck={false}
                    autoComplete="off"
                    value={verifyInput}
                    onChange={(e) => setVerifyInput(e.target.value)}
                    placeholder="Ej. SF-0001-A9F2C1…"
                    className="flex-1 min-w-0 min-h-11 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#F25019] text-sm font-mono uppercase"
                  />
                  <button
                    type="submit"
                    className="min-h-11 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <Search className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Verificar</span>
                  </button>
                </div>
              </form>
            </div>

            {/* Right Visual Showcase */}
            <div className="lg:col-span-6">
              <div className="relative rounded-[28px] sm:rounded-[32px] bg-gradient-to-br from-[#FDE3D2] via-[#FCE1CE] to-[#F9CEB4] p-5 sm:p-8 lg:p-10 border border-white shadow-2xl shadow-orange-900/10">
                <motion.img
                  src="/login-slides/slide-tickets.jpg"
                  alt="Emisión digital de boletos con código QR"
                  width={420}
                  height={420}
                  fetchPriority="high"
                  animate={prefersReducedMotion ? { y: 0 } : { y: [0, -8, 0] }}
                  transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
                  className="w-full max-w-[360px] mx-auto rounded-3xl shadow-xl shadow-orange-900/10 aspect-square object-cover"
                />

                <div className="mt-6 grid grid-cols-3 gap-2 sm:gap-3">
                  {[
                    { label: 'Multi-vendedor', sub: 'Correlativo atómico' },
                    { label: 'QR Verificable', sub: 'Validación pública' },
                    { label: 'Proyector Live', sub: 'WebSockets en vivo' },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="bg-white/80 backdrop-blur-md rounded-2xl p-2.5 sm:p-3 text-center border border-white"
                    >
                      <p className="text-xs font-extrabold text-slate-900">{item.label}</p>
                      <p className="text-[11px] text-slate-600 mt-0.5">{item.sub}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Feature Cards */}
        <section className="py-10 sm:py-12 border-t border-orange-100 bg-white">
          <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              {
                icon: Ticket,
                title: 'Emisión sin duplicados',
                desc: 'Múltiples operadores pueden emitir boletos al mismo tiempo desde distintos equipos con numeración atómica garantizada en servidor.',
              },
              {
                icon: Users,
                title: 'Multi-empresa y Roles',
                desc: 'Cada organización tiene su propia marca, campañas y equipo (Administradores y Operadores de venta) completamente aislados.',
              },
              {
                icon: ShieldCheck,
                title: 'Sorteos auditables',
                desc: 'Aleatoriedad criptográfica sin sesgo (Web Crypto CSPRNG), actas PDF oficiales, verificación QR y respaldos automáticos diarios.',
              },
            ].map((feat) => {
              const Icon = feat.icon;
              return (
                <article
                  key={feat.title}
                  className="p-5 sm:p-6 rounded-2xl bg-[#FFF9F4] border border-orange-100 space-y-2.5"
                >
                  <div className="w-10 h-10 rounded-xl bg-orange-100 text-[#F25019] flex items-center justify-center" aria-hidden="true">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h2 className="text-base font-extrabold text-slate-900">{feat.title}</h2>
                  <p className="text-sm text-slate-600 leading-relaxed">{feat.desc}</p>
                </article>
              );
            })}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-orange-100 bg-[#FFF9F4] py-5 safe-bottom">
        <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />
            <span>SorteoFlow Cloud • Plataforma oficial de emisión de boletos y sorteos</span>
          </div>
          <span>© {new Date().getFullYear()} SorteoFlow</span>
        </div>
      </footer>
    </div>
  );
}
