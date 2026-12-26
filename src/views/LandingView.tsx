import React, { useState } from 'react';
import { motion } from 'motion/react';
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
  const [verifyInput, setVerifyInput] = useState('');

  const handleVerifySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = verifyInput.trim().toUpperCase();
    if (!clean) return;
    onVerifyCode(clean);
  };

  return (
    <div
      className="min-h-screen w-full bg-[#FFF9F4] text-slate-900 flex flex-col"
      style={{ fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif" }}
    >
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 bg-[#FFF9F4]/85 backdrop-blur-xl border-b border-orange-100/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#F25019] to-amber-500 flex items-center justify-center shadow-sm">
              <Ticket className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="font-extrabold text-base tracking-tight text-slate-950 block leading-none">
                SorteoFlow
              </span>
              <span className="text-[10px] font-bold uppercase tracking-wider text-orange-600">
                Boletos &amp; Sorteos Cloud
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              onClick={() => onGoToLogin('screen')}
              className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-700 hover:text-slate-950 hover:bg-orange-100/60 transition inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Tv className="w-4 h-4 text-orange-600" />
              <span className="hidden sm:inline">Modo Pantalla</span>
            </button>
            <button
              onClick={() => onGoToLogin('admin')}
              className="px-4 py-2 rounded-xl bg-[#F25019] hover:bg-[#DC4310] text-white text-xs font-bold shadow-sm transition inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>Iniciar Sesión</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1">
        <section className="relative overflow-hidden py-14 sm:py-20 lg:py-24">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-6 space-y-6">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-orange-100/80 border border-orange-200 text-orange-800 text-xs font-bold">
                <Sparkles className="w-3.5 h-3.5 text-[#F25019]" />
                <span>Plataforma SaaS para campañas, boletos QR y sorteos en vivo</span>
              </div>

              <h1 className="text-4xl sm:text-5xl font-black tracking-tight text-slate-950 leading-[1.08]">
                Emite boletos digitales y realiza{' '}
                <span className="text-[#F25019]">sorteos transparentes</span> en un solo lugar.
              </h1>

              <p className="text-base text-slate-600 leading-relaxed max-w-xl">
                Centraliza vendedores en tiempo real con correlativo atómico, entrega boletos en alta resolución por WhatsApp con código QR verificable y proyecta ganadores en vivo en cualquier televisor o proyector.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  onClick={() => onGoToLogin('admin')}
                  className="px-6 py-3.5 rounded-2xl bg-[#F25019] hover:bg-[#DC4310] text-white font-bold text-sm shadow-lg shadow-orange-500/25 transition inline-flex items-center gap-2 cursor-pointer"
                >
                  <span>Ingresar al Panel</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  onClick={() => onGoToLogin('screen')}
                  className="px-5 py-3.5 rounded-2xl bg-white hover:bg-orange-50 border border-orange-200 text-slate-800 font-bold text-sm transition inline-flex items-center gap-2 cursor-pointer"
                >
                  <Tv className="w-4 h-4 text-[#F25019]" />
                  <span>Vincular Pantalla TV</span>
                </button>
              </div>

              {/* Public QR Ticket Verification Quick Box */}
              <form
                onSubmit={handleVerifySubmit}
                className="mt-6 p-4 rounded-2xl bg-white border border-orange-200/80 shadow-sm max-w-lg"
              >
                <label className="block text-xs font-bold text-slate-700 mb-2 flex items-center gap-1.5">
                  <QrCode className="w-4 h-4 text-[#F25019]" />
                  <span>¿Tienes un boleto? Verifica su autenticidad aquí</span>
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={verifyInput}
                    onChange={(e) => setVerifyInput(e.target.value)}
                    placeholder="Ej: SF-0001-A9F2C1"
                    className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#F25019] outline-none text-sm font-mono uppercase"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>Verificar</span>
                  </button>
                </div>
              </form>
            </div>

            {/* Right Visual Showcase */}
            <div className="lg:col-span-6">
              <div className="relative rounded-[32px] bg-gradient-to-br from-[#FDE3D2] via-[#FCE1CE] to-[#F9CEB4] p-6 sm:p-10 border border-white shadow-2xl shadow-orange-900/10 overflow-hidden">
                <motion.img
                  src="/login-slides/slide-tickets.jpg"
                  alt="Emisión digital de boletos 3D"
                  animate={{ y: [0, -10, 0] }}
                  transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
                  className="w-full max-w-md mx-auto rounded-3xl shadow-xl shadow-orange-900/10"
                />

                <div className="mt-6 grid grid-cols-3 gap-2.5">
                  {[
                    { label: 'Multi-vendedor', sub: 'Correlativo atómico' },
                    { label: 'QR Verificable', sub: 'Validación pública' },
                    { label: 'Proyector Live', sub: 'WebSockets en vivo' },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="bg-white/75 backdrop-blur-md rounded-2xl p-3 text-center border border-white"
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
        <section className="py-12 border-t border-orange-100 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-3 gap-6">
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
                <div
                  key={feat.title}
                  className="p-6 rounded-2xl bg-[#FFF9F4] border border-orange-100 space-y-3"
                >
                  <div className="w-11 h-11 rounded-2xl bg-orange-100 text-[#F25019] flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-base font-extrabold text-slate-900">{feat.title}</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{feat.desc}</p>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-orange-100 bg-[#FFF9F4] py-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>SorteoFlow Cloud • Plataforma oficial de emisión de boletos y sorteos</span>
          </div>
          <span>© {new Date().getFullYear()} SorteoFlow</span>
        </div>
      </footer>
    </div>
  );
}
