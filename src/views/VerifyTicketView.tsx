import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  Trophy,
  Ticket,
  Calendar,
  Building2,
  ShieldCheck,
  ArrowLeft,
  Loader2,
} from 'lucide-react';

interface VerifiedTicketData {
  valid: boolean;
  verificationCode: string;
  ticketNumber: number;
  formattedNumber: string;
  numberPrefix: string;
  maskedName: string;
  status: string;
  createdAt: string;
  sessionName: string;
  companyName: string;
  eventTitle: string;
  eventDate: string;
  eventTime: string;
  isWinner: boolean;
  prizeName: string | null;
}

interface VerifyTicketViewProps {
  code: string;
  onBackHome: () => void;
}

export default function VerifyTicketView({ code, onBackHome }: VerifyTicketViewProps) {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<VerifiedTicketData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    fetch(`/api/public/verify/${encodeURIComponent(code)}`)
      .then(async (res) => {
        const json = await res.json().catch(() => ({}));
        if (!active) return;
        if (!res.ok || !json?.valid) {
          setError(json?.error || 'Este código de boleto no se encuentra registrado o fue anulado.');
          setData(null);
        } else {
          setData(json as VerifiedTicketData);
        }
      })
      .catch(() => {
        if (active) setError('No se pudo conectar con el servidor de verificación.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [code]);

  return (
    <div
      className="min-h-screen w-full bg-gradient-to-br from-[#FDE6D4] via-[#FCE1CE] to-[#F9D5BC] flex flex-col items-center justify-center p-4 sm:p-6"
      style={{ fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}
    >
      <div className="w-full max-w-lg bg-white/85 backdrop-blur-xl rounded-3xl shadow-2xl border border-white/80 overflow-hidden">
        <div className="bg-[#0B1120] text-white px-6 py-5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 flex items-center justify-center shadow-sm">
              <ShieldCheck className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-sm font-extrabold tracking-tight">Verificación Oficial de Boleto</h1>
              <p className="text-[11px] text-slate-400 font-mono">{code.toUpperCase()}</p>
            </div>
          </div>

          <button
            onClick={onBackHome}
            className="text-xs font-semibold text-slate-300 hover:text-white inline-flex items-center gap-1 transition cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Inicio</span>
          </button>
        </div>

        <div className="p-6 sm:p-8">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-slate-500">
              <Loader2 className="w-8 h-8 animate-spin text-orange-500" />
              <p className="text-sm font-medium">Validando autenticidad del boleto...</p>
            </div>
          ) : error || !data ? (
            <div className="py-6 text-center space-y-4">
              <div className="w-16 h-16 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
                <XCircle className="w-9 h-9" />
              </div>
              <div>
                <h2 className="text-xl font-extrabold text-slate-900">Boleto no válido</h2>
                <p className="text-sm text-slate-600 mt-1.5">{error}</p>
              </div>
              <button
                onClick={onBackHome}
                className="px-5 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition cursor-pointer"
              >
                Volver al inicio
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex items-center gap-3.5 p-4 rounded-2xl bg-emerald-50 border border-emerald-200">
                <CheckCircle2 className="w-9 h-9 text-emerald-600 shrink-0" />
                <div>
                  <p className="text-sm font-extrabold text-emerald-950">Boleto Auténtico y Registrado</p>
                  <p className="text-xs text-emerald-700 mt-0.5">
                    Este boleto participa oficialmente en el sorteo correspondiente.
                  </p>
                </div>
              </div>

              {data.isWinner && (
                <div className="flex items-center gap-3.5 p-4 rounded-2xl bg-amber-50 border border-amber-300">
                  <Trophy className="w-9 h-9 text-amber-600 shrink-0" />
                  <div>
                    <p className="text-sm font-extrabold text-amber-950">¡Boleto Ganador!</p>
                    <p className="text-xs text-amber-800 mt-0.5">
                      Premio adjudicado: <strong>{data.prizeName}</strong>
                    </p>
                  </div>
                </div>
              )}

              <div className="bg-slate-50 rounded-2xl border border-slate-200/80 p-5 space-y-3.5">
                <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Número de Boleto
                  </span>
                  <span className="text-2xl font-black font-mono text-orange-600">
                    {data.numberPrefix}
                    {data.formattedNumber}
                  </span>
                </div>

                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-500 flex items-center gap-1.5">
                    <Ticket className="w-4 h-4 text-slate-400" />
                    Participante
                  </span>
                  <span className="font-bold text-slate-900">{data.maskedName}</span>
                </div>

                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-500 flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-slate-400" />
                    Organizador
                  </span>
                  <span className="font-bold text-slate-900">{data.companyName}</span>
                </div>

                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-500 flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-slate-400" />
                    Campaña
                  </span>
                  <span className="font-semibold text-slate-800 text-right">{data.sessionName}</span>
                </div>

                <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-200 text-slate-500">
                  <span>Emitido el</span>
                  <span className="font-mono">{new Date(data.createdAt).toLocaleString('es-PE')}</span>
                </div>
              </div>

              <p className="text-[11px] text-center text-slate-400">
                Por privacidad, el nombre se muestra parcialmente oculto y el teléfono nunca se expone públicamente.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
