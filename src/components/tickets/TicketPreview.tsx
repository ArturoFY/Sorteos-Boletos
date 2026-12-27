import React, { useEffect, useRef, useState } from 'react';
import { Download, FileText, Check, Copy, ZoomIn, Palette, Sun, Moon } from 'lucide-react';
import { Ticket, TicketConfig } from '../../types/ticket';
import { downloadTicketImage, downloadTicketPDF, renderTicketToCanvas, copyTicketImageToClipboard } from '../../utils/ticketCanvas';

interface TicketPreviewProps {
  currentTicket: Ticket;
  config: TicketConfig;
  onUpdateVariant?: (variant: 'original' | 'light') => void;
  onShareComplete?: () => void;
  onOpenWhatsAppModal?: () => void;
}

export const TicketPreview: React.FC<TicketPreviewProps> = ({
  currentTicket,
  config,
  onUpdateVariant,
  onShareComplete,
  onOpenWhatsAppModal,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [copiedImage, setCopiedImage] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isPdfLoading, setIsPdfLoading] = useState(false);

  // Render to canvas smoothly without flickering
  useEffect(() => {
    let animId: number;

    const render = () => {
      animId = requestAnimationFrame(async () => {
        if (!canvasRef.current) return;
        try {
          await renderTicketToCanvas(canvasRef.current, currentTicket, config);
        } catch (err) {
          console.error('Failed to render ticket to canvas:', err);
        }
      });
    };

    render();

    return () => {
      cancelAnimationFrame(animId);
    };
  }, [currentTicket, config]);

  const handleDownloadPNG = async () => {
    try {
      await downloadTicketImage(currentTicket, config);
    } catch (e) {
      console.error('Download PNG error:', e);
    }
  };

  const handleDownloadPDF = async () => {
    try {
      setIsPdfLoading(true);
      await downloadTicketPDF(currentTicket, config);
    } catch (e) {
      console.error('Download PDF error:', e);
    } finally {
      setIsPdfLoading(false);
    }
  };

  const handleCopyImage = async () => {
    try {
      const ok = await copyTicketImageToClipboard(currentTicket, config);
      if (ok) {
        setCopiedImage(true);
        setTimeout(() => setCopiedImage(false), 2500);
      } else {
        await downloadTicketImage(currentTicket, config);
      }
    } catch (e) {
      console.error('Copy image error:', e);
    }
  };

  useEffect(() => {
    if (!isFullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isFullscreen]);

  const isLightStyle = config.ticketVariant === 'light';

  return (
    <div className="clay-card p-4 sm:p-5 flex flex-col justify-between gap-3.5 h-full">
      {/* Header bar with Style Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-[#F0E6DF]">
        <div className="min-w-0">
          <span className="clay-badge-primary text-[10px] sm:text-xs uppercase tracking-wider px-2.5 py-0.5">
            Vista Previa en Vivo
          </span>
          <h2 className="text-base sm:text-lg font-extrabold text-[var(--text-main)] mt-1 flex items-center gap-2">
            <span>Boleto Digital</span>
            <span className="clay-badge-primary text-xs px-2.5 py-0.5 font-mono tabular-nums">
              {config.numberPrefix}{currentTicket.formattedNumber}
            </span>
          </h2>
        </div>

        <div className="flex items-center gap-1.5">
          {onUpdateVariant && (
            <div className="flex items-center gap-1 bg-[#FAF6F3] p-1 rounded-2xl border border-[#F0E6DF] text-xs" role="group" aria-label="Estilo visual del boleto">
              <button
                type="button"
                onClick={() => onUpdateVariant('original')}
                aria-pressed={!isLightStyle}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1.5 ${
                  !isLightStyle
                    ? 'text-white'
                    : 'text-[#6B5D54] hover:text-[var(--text-main)]'
                }`}
                style={
                  !isLightStyle
                    ? {
                        backgroundColor: 'var(--color-primary)',
                        boxShadow: '0 4px 10px -2px var(--color-primary-shadow)',
                      }
                    : undefined
                }
              >
                <Moon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Oscuro</span>
              </button>
              <button
                type="button"
                onClick={() => onUpdateVariant('light')}
                aria-pressed={isLightStyle}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1.5 ${
                  isLightStyle
                    ? 'text-white'
                    : 'text-[#6B5D54] hover:text-[var(--text-main)]'
                }`}
                style={
                  isLightStyle
                    ? {
                        backgroundColor: 'var(--color-primary)',
                        boxShadow: '0 4px 10px -2px var(--color-primary-shadow)',
                      }
                    : undefined
                }
              >
                <Sun className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Claro</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setIsFullscreen(true)}
            aria-label="Ampliar vista previa del boleto"
            title="Ver boleto ampliado"
            className="clay-btn-neutral min-h-9 min-w-9 p-2 flex items-center justify-center cursor-pointer"
          >
            <ZoomIn className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Canvas container filling 100% width with preserved 3:1 aspect ratio */}
      <div className="relative rounded-2xl border border-[#F0E6DF] bg-[#FAF6F3] p-2 sm:p-3 flex-1 flex flex-col justify-center">
        <div className="relative rounded-xl flex items-center justify-center w-full">
          <canvas
            ref={canvasRef}
            onClick={() => setIsFullscreen(true)}
            className="w-full h-auto aspect-[3/1] rounded-xl shadow-md block object-contain select-none cursor-zoom-in"
          />
        </div>

        {/* Dynamic participant line status */}
        <div className="mt-2.5 pt-2 border-t border-amber-200/60 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5 text-amber-900 min-w-0">
            <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
            <span>Participante:</span>
            <strong className="text-amber-950 font-bold truncate">
              {currentTicket.nombre.trim() || '(Esperando nombre…)'}
            </strong>
          </div>
          {currentTicket.telefono && (
            <div className="text-amber-800 shrink-0">
              Tel:{' '}
              <span className="text-emerald-700 font-mono tabular-nums font-bold">
                {currentTicket.countryCode} {currentTicket.telefono}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Compact Export Bar */}
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={handleCopyImage}
          className="min-h-10 flex items-center justify-center gap-1.5 py-2 px-2 bg-amber-50 hover:bg-amber-100 text-amber-950 font-bold rounded-xl text-xs cursor-pointer border border-amber-200"
        >
          {copiedImage ? (
            <>
              <Check className="w-4 h-4 text-emerald-700 stroke-[3]" aria-hidden="true" />
              <span className="text-emerald-800 font-extrabold">¡Copiado!</span>
            </>
          ) : (
            <>
              <Copy className="w-4 h-4 text-[#d97706]" aria-hidden="true" />
              <span className="truncate">Copiar</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={handleDownloadPNG}
          className="min-h-10 flex items-center justify-center gap-1.5 py-2 px-2 bg-[#ffb700] hover:bg-[#f5a800] text-amber-950 font-black rounded-xl text-xs cursor-pointer shadow-xs"
        >
          <Download className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
          <span className="truncate">PNG</span>
        </button>

        <button
          type="button"
          onClick={handleDownloadPDF}
          disabled={isPdfLoading}
          className="min-h-10 flex items-center justify-center gap-1.5 py-2 px-2 bg-amber-50 hover:bg-amber-100 text-amber-950 font-bold rounded-xl text-xs cursor-pointer border border-amber-200 disabled:opacity-50"
        >
          <FileText className="w-4 h-4 text-[#d97706]" aria-hidden="true" />
          <span className="truncate">{isPdfLoading ? 'Creando…' : 'PDF'}</span>
        </button>
      </div>

      {/* Fullscreen Preview Modal */}
      {isFullscreen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Vista ampliada del boleto"
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex flex-col p-3 sm:p-6 overscroll-contain"
          onClick={() => setIsFullscreen(false)}
        >
          <div
            className="relative max-w-5xl w-full m-auto bg-white border border-amber-300 rounded-2xl p-4 sm:p-6 shadow-2xl flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-100 pb-3">
              <div>
                <h3 className="text-base sm:text-lg font-black text-amber-950">
                  Boleto {config.numberPrefix}{currentTicket.formattedNumber}
                </h3>
                <p className="text-xs text-amber-800">
                  {currentTicket.nombre || 'Sin nombre asignado'} • {currentTicket.telefono ? `${currentTicket.countryCode} ${currentTicket.telefono}` : 'Sin teléfono'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadPNG}
                  className="px-3 py-2 bg-[#ffb700] text-amber-950 font-bold text-xs rounded-xl cursor-pointer"
                >
                  PNG
                </button>
                <button
                  type="button"
                  onClick={handleDownloadPDF}
                  className="px-3 py-2 bg-amber-50 border border-amber-200 text-amber-950 font-bold text-xs rounded-xl cursor-pointer"
                >
                  PDF
                </button>
                <button
                  type="button"
                  onClick={() => setIsFullscreen(false)}
                  aria-label="Cerrar vista ampliada"
                  className="px-3 py-2 text-slate-600 hover:text-slate-950 hover:bg-slate-100 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            </div>

            <div className="overflow-auto max-h-[75dvh] flex items-center justify-center p-2 bg-amber-50/30 rounded-xl border border-amber-200">
              <img
                src={canvasRef.current?.toDataURL('image/png')}
                alt={`Boleto ${config.numberPrefix}${currentTicket.formattedNumber}`}
                width={1800}
                height={600}
                className="max-w-full h-auto rounded shadow-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
