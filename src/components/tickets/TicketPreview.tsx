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

  const isLightStyle = config.ticketVariant === 'light';

  return (
    <div className="bg-white border border-amber-200/90 rounded-2xl p-4 sm:p-6 shadow-sm flex flex-col gap-3.5 sm:gap-4">
      {/* Header bar with Style Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-amber-100">
        <div>
          <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-[#b45309] bg-amber-100/70 px-2.5 py-0.5 rounded-full">
            Vista Previa en Vivo
          </span>
          <h2 className="text-base sm:text-lg font-black text-amber-950 mt-1 flex items-center gap-2">
            <span>Boleto Digital</span>
            <span className="text-xs px-2 py-0.5 rounded-md bg-amber-50 text-[#b45309] border border-amber-300 font-mono font-bold">
              {config.numberPrefix}{currentTicket.formattedNumber}
            </span>
          </h2>
        </div>

        {/* Ticket Style Selector (Original vs Light) */}
        {onUpdateVariant && (
          <div className="flex items-center gap-1 bg-amber-50/80 p-1 rounded-xl border border-amber-200 text-xs">
            <button
              onClick={() => onUpdateVariant('original')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                !isLightStyle
                  ? 'bg-[#ffb700] text-amber-950 shadow-xs'
                  : 'text-amber-800 hover:text-amber-950'
              }`}
              title="Estilo Original Prestige (Predeterminado)"
            >
              <Moon className="w-3.5 h-3.5 text-amber-950" />
              <span>Estilo Original</span>
            </button>
            <button
              onClick={() => onUpdateVariant('light')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                isLightStyle
                  ? 'bg-[#ffb700] text-amber-950 shadow-xs'
                  : 'text-amber-800 hover:text-amber-950'
              }`}
              title="Estilo Claro Blanco & Dorado"
            >
              <Sun className="w-3.5 h-3.5 text-amber-950" />
              <span>Estilo Claro</span>
            </button>
          </div>
        )}
      </div>

      {/* Canvas container */}
      <div className="relative group overflow-hidden rounded-xl border border-amber-300/80 bg-amber-50/20 p-2 sm:p-3 shadow-inner">
        <div className="relative overflow-x-auto overflow-y-hidden rounded-lg flex items-center justify-center">
          <canvas
            ref={canvasRef}
            className="w-full max-w-full h-auto rounded-lg shadow-md block object-contain select-none"
            style={{ maxHeight: '310px' }}
          />
        </div>

        {/* Dynamic participant line status */}
        <div className="mt-2 pt-2 border-t border-amber-200/60 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5 text-amber-900">
            <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>Participante:</span>
            <strong className="text-amber-950 font-bold">
              {currentTicket.nombre.trim() || '(Esperando nombre...)'}
            </strong>
          </div>
          {currentTicket.telefono && (
            <div className="text-amber-800">
              Tel:{' '}
              <span className="text-emerald-700 font-mono font-bold">
                {currentTicket.countryCode} {currentTicket.telefono}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Export Options: PNG, PDF and Copy */}
      <div className="grid grid-cols-3 gap-2 pt-1">
        {/* Copy Image Button */}
        <button
          onClick={handleCopyImage}
          className="flex items-center justify-center gap-1.5 py-2.5 sm:py-3 px-2 bg-amber-50 hover:bg-amber-100 text-amber-950 font-bold rounded-xl text-xs transition cursor-pointer border border-amber-200 shadow-xs"
        >
          {copiedImage ? (
            <>
              <Check className="w-4 h-4 text-emerald-700 stroke-[3]" />
              <span className="text-emerald-800 font-extrabold">¡Copiada!</span>
            </>
          ) : (
            <>
              <Copy className="w-4 h-4 text-[#ffb700]" />
              <span className="truncate">Copiar Imagen</span>
            </>
          )}
        </button>

        {/* Download PNG Button */}
        <button
          onClick={handleDownloadPNG}
          className="flex items-center justify-center gap-1.5 py-2.5 sm:py-3 px-2 bg-[#ffb700] hover:bg-[#f5a800] text-amber-950 font-black rounded-xl text-xs transition cursor-pointer shadow-xs"
          title="Descargar imagen nítida PNG"
        >
          <Download className="w-4 h-4 stroke-[2.5]" />
          <span className="truncate">Descargar PNG</span>
        </button>

        {/* Download PDF Button (NEW!) */}
        <button
          onClick={handleDownloadPDF}
          disabled={isPdfLoading}
          className="flex items-center justify-center gap-1.5 py-2.5 sm:py-3 px-2 bg-amber-50 hover:bg-amber-100 text-amber-950 font-bold rounded-xl text-xs transition cursor-pointer border border-amber-200 shadow-xs disabled:opacity-50"
          title="Descargar boleto en formato PDF listo para imprimir"
        >
          <FileText className="w-4 h-4 text-[#d97706]" />
          <span className="truncate">{isPdfLoading ? 'Creando PDF...' : 'Descargar PDF'}</span>
        </button>
      </div>

      {/* Fullscreen / Expanded preview Modal */}
      {isFullscreen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex flex-col p-4 sm:p-6"
          onClick={() => setIsFullscreen(false)}
        >
          <div
            className="relative max-w-5xl w-full m-auto bg-white border border-amber-300 rounded-2xl p-4 sm:p-6 shadow-2xl flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-amber-100 pb-3">
              <div>
                <h3 className="text-base sm:text-lg font-black text-amber-950">
                  Boleto N° {config.numberPrefix}{currentTicket.formattedNumber}
                </h3>
                <p className="text-xs text-amber-800">
                  {currentTicket.nombre || 'Sin nombre asignado'} • {currentTicket.telefono ? `${currentTicket.countryCode} ${currentTicket.telefono}` : 'Sin teléfono'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleDownloadPNG}
                  className="px-3 py-1.5 bg-[#ffb700] text-amber-950 font-bold text-xs rounded-lg cursor-pointer"
                >
                  Descargar PNG
                </button>
                <button
                  onClick={handleDownloadPDF}
                  className="px-3 py-1.5 bg-amber-50 border border-amber-200 text-amber-950 font-bold text-xs rounded-lg cursor-pointer"
                >
                  Descargar PDF
                </button>
                <button
                  onClick={() => setIsFullscreen(false)}
                  className="p-1.5 text-neutral-400 hover:text-neutral-700 rounded-lg text-xs cursor-pointer"
                >
                  ✕ Cerrar
                </button>
              </div>
            </div>

            <div className="overflow-auto max-h-[75vh] flex items-center justify-center p-2 bg-amber-50/30 rounded-xl border border-amber-200">
              <img
                src={canvasRef.current?.toDataURL('image/png')}
                alt="Boleto Sorteo"
                className="max-w-full h-auto rounded shadow-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
