import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Tv,
  Copy,
  Check,
  RefreshCw,
  ExternalLink,
  X,
  Radio,
  Monitor,
  Smartphone,
  ShieldCheck,
} from 'lucide-react';
import { Customization } from '../types';
import { getShareScreenUrl } from '../utils/screenSync';
import { useNotification } from '../context/NotificationContext';

interface ShareScreenModalProps {
  isOpen: boolean;
  onClose: () => void;
  roomCode: string;
  onRegenerateCode: () => void;
  viewerCount: number;
  isConnected: boolean;
  customization: Customization;
}

export default function ShareScreenModal({
  isOpen,
  onClose,
  roomCode,
  onRegenerateCode,
  viewerCount,
  isConnected,
  customization,
}: ShareScreenModalProps) {
  const { success } = useNotification();
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedTvLink, setCopiedTvLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  if (!isOpen) return null;

  const shareUrl = getShareScreenUrl(roomCode);
  const smartTvUrl = `${window.location.origin}/tv/${encodeURIComponent(roomCode)}`;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      success('Enlace de pantalla copiado al portapapeles.');
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // Fallback
    }
  };

  const handleCopyTvLink = async () => {
    try {
      await navigator.clipboard.writeText(smartTvUrl);
      setCopiedTvLink(true);
      success('Enlace directo para Smart TV copiado.');
      setTimeout(() => setCopiedTvLink(false), 2500);
    } catch {
      // Fallback
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(roomCode);
      setCopiedCode(true);
      success(`Código "${roomCode}" copiado.`);
      setTimeout(() => setCopiedCode(false), 2500);
    } catch {
      // Fallback
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-100 overflow-hidden animate-in zoom-in-95 duration-200 my-auto">
        {/* Header */}
        <div
          className="px-5 sm:px-6 py-4 sm:py-5 text-white flex items-center justify-between gap-3 shrink-0"
          style={{
            background: `linear-gradient(135deg, ${customization.primaryColor}, ${customization.secondaryColor})`,
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-white/20 backdrop-blur-xs flex items-center justify-center shrink-0">
              <Tv className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base sm:text-xl font-black tracking-tight leading-tight break-words">
                Compartir Sorteo a Pantalla / Smart TV
              </h3>
              <p className="text-xs text-white/85 font-medium break-words">
                Proyecta el sorteo en vivo en Smart TV Samsung/LG, proyector o monitor
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer shrink-0"
            aria-label="Cerrar modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 space-y-5 overflow-y-auto">
          {/* Status Banner */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 sm:p-4 rounded-2xl bg-slate-50 border border-slate-200/80">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="relative flex h-3 w-3 shrink-0">
                <span
                  className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                    isConnected ? 'bg-emerald-400' : 'bg-amber-400'
                  }`}
                />
                <span
                  className={`relative inline-flex rounded-full h-3 w-3 ${
                    isConnected ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                />
              </span>
              <span className="text-sm font-bold text-slate-800 break-words">
                {isConnected ? 'Transmisión en Vivo Activa' : 'Sincronización Local Activa'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                <Radio className="w-3.5 h-3.5" />
                <span>
                  {viewerCount} {viewerCount === 1 ? 'pantalla conectada' : 'pantallas conectadas'}
                </span>
              </span>
            </div>
          </div>

          {/* Main Grid: QR + Code & Link */}
          <div className="grid grid-cols-1 md:grid-cols-5 gap-5 items-center">
            {/* QR Code Box */}
            <div className="md:col-span-2 flex flex-col items-center justify-center p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 text-center">
              <div className="bg-white p-3 rounded-2xl shadow-xs border border-slate-100 mb-3">
                <QRCodeSVG
                  value={shareUrl}
                  size={148}
                  level="M"
                  fgColor="#0f172a"
                  bgColor="#ffffff"
                />
              </div>
              <p className="text-xs font-bold text-slate-700">Escanear con Cámara o Smart TV</p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Abre directamente la vista de pantalla sin requerir contraseña
              </p>
            </div>

            {/* Code & Actions */}
            <div className="md:col-span-3 space-y-4 min-w-0">
              {/* Room Code */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Código de Vinculación
                  </label>
                  <button
                    type="button"
                    onClick={onRegenerateCode}
                    className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 cursor-pointer shrink-0"
                    title="Generar un nuevo código y desconectar pantallas anteriores"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Cambiar código</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex-1 min-w-0 px-3 sm:px-4 py-2.5 sm:py-3 rounded-xl bg-slate-900 text-white font-mono text-xl sm:text-2xl font-black tracking-[0.2em] text-center select-all truncate">
                    {roomCode}
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="px-3.5 py-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                  >
                    {copiedCode ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-600" />
                        <span>Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        <span>Copiar</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Smart TV Direct URL (Short & Compatible) */}
              <div>
                <label className="flex items-center justify-between gap-2 text-xs font-bold uppercase tracking-wider text-emerald-700 mb-1.5">
                  <span>Enlace Directo Smart TV (Samsung / LG)</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 normal-case">
                    Recomendado TV
                  </span>
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={smartTvUrl}
                    className="flex-1 min-w-0 px-3 py-2.5 rounded-xl border border-emerald-200 bg-emerald-50/40 text-xs text-slate-800 font-mono truncate focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleCopyTvLink}
                    className="px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                  >
                    {copiedTvLink ? (
                      <>
                        <Check className="w-4 h-4" />
                        <span>Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        <span>Copiar TV</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Standard Direct URL */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Enlace Estándar (PC / Proyector / Tablet)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={shareUrl}
                    className="flex-1 min-w-0 px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-700 font-mono truncate focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="px-3.5 py-2.5 rounded-xl text-white font-bold text-xs flex items-center gap-1.5 transition-opacity hover:opacity-95 cursor-pointer shrink-0"
                    style={{ backgroundColor: customization.primaryColor }}
                  >
                    {copiedLink ? (
                      <>
                        <Check className="w-4 h-4" />
                        <span>Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        <span>Copiar</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Open in Second Tab / Monitor */}
              <div className="pt-1">
                <a
                  href={shareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 sm:py-3 px-4 rounded-xl border-2 border-indigo-100 hover:border-indigo-500 hover:bg-indigo-50/60 text-indigo-950 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all text-center"
                >
                  <Monitor className="w-4 h-4 text-indigo-600 shrink-0" />
                  <span>Abrir Pantalla en Nueva Pestaña (Monitor / HDMI)</span>
                  <ExternalLink className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                </a>
              </div>
            </div>
          </div>

          {/* Instructions Footer */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 text-xs text-slate-600">
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50">
              <Smartphone className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <span className="font-bold text-slate-800 block">En Smart TV Samsung / LG:</span>
                En el navegador <strong>Internet</strong> del televisor escribe el enlace corto{' '}
                <strong className="break-all">/tv/{roomCode}</strong>. También detecta Smart TVs automáticamente desde el enlace normal.
              </div>
            </div>
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <span className="font-bold text-slate-800 block">Modo Solo Vista Protegido:</span>
                Muestra el sorteo en pantalla completa con datos sensibles ocultos (****) y ganadores desplegables cuando lo requieras.
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
