import React, { useState } from 'react';
import { Copy, Check, MessageCircle, X, Download, FileText } from 'lucide-react';
import { Ticket, TicketConfig } from '../../types/ticket';
import { copyTicketImageToClipboard, downloadTicketImage, downloadTicketPDF } from '../../utils/ticketCanvas';
import { getWhatsAppUrl } from '../../utils/whatsapp';

interface WhatsAppVerifyModalProps {
  ticket: Ticket | null;
  config: TicketConfig;
  isOpen: boolean;
  onClose: () => void;
  onMarkAsDelivered: (ticketId: string) => void;
}

export const WhatsAppVerifyModal: React.FC<WhatsAppVerifyModalProps> = ({
  ticket,
  config,
  isOpen,
  onClose,
  onMarkAsDelivered,
}) => {
  const [copiedImage, setCopiedImage] = useState(false);
  const [hasOpenedWhatsApp, setHasOpenedWhatsApp] = useState(false);

  if (!isOpen || !ticket) return null;

  const handleCopyImage = async () => {
    const ok = await copyTicketImageToClipboard(ticket, config);
    if (ok) {
      setCopiedImage(true);
      setTimeout(() => setCopiedImage(false), 3000);
    } else {
      await downloadTicketImage(ticket, config);
      setCopiedImage(true);
    }
  };

  const handleOpenWhatsApp = () => {
    const url = getWhatsAppUrl(ticket, config);
    window.open(url, '_blank', 'noopener,noreferrer');
    setHasOpenedWhatsApp(true);
    onMarkAsDelivered(ticket.id);
  };

  const handleDownloadPNG = async () => {
    await downloadTicketImage(ticket, config);
  };

  const handleDownloadPDF = async () => {
    await downloadTicketPDF(ticket, config);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white border border-amber-300 rounded-2xl max-w-md w-full shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-amber-100 bg-amber-50/60 flex items-center justify-between">
          <div>
            <h3 className="text-base font-black text-amber-950 flex items-center gap-2">
              <span>Enviar Boleto por WhatsApp</span>
              <span className="text-xs px-2 py-0.5 rounded-md bg-[#ffb700]/30 text-[#b45309] font-mono font-bold border border-amber-300">
                {config.numberPrefix}{ticket.formattedNumber}
              </span>
            </h3>
            <p className="text-xs text-amber-800 mt-0.5 font-medium">
              Participante: <strong className="text-amber-950">{ticket.nombre}</strong> ({ticket.countryCode} {ticket.telefono})
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-neutral-400 hover:text-neutral-700 rounded-lg hover:bg-amber-100 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 2-Step Actions */}
        <div className="p-4 sm:p-5 space-y-3.5">
          <p className="text-xs text-amber-900 font-medium">
            Sigue estos 2 sencillos pasos para enviar el boleto al participante:
          </p>

          {/* Paso 1: Copiar Imagen */}
          <div className="p-3.5 bg-amber-50/50 rounded-xl border border-amber-200/90 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-amber-950 flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-[#ffb700] text-amber-950 flex items-center justify-center text-[11px] font-black">
                  1
                </span>
                Copiar imagen del boleto
              </span>
              {copiedImage && (
                <span className="text-[11px] font-bold text-emerald-700 flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" /> ¡Copiada!
                </span>
              )}
            </div>

            <button
              onClick={handleCopyImage}
              className={`w-full py-3 px-4 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer shadow-xs ${
                copiedImage
                  ? 'bg-emerald-600 text-white font-extrabold'
                  : 'bg-white hover:bg-amber-100/70 text-amber-950 border border-amber-300'
              }`}
            >
              {copiedImage ? (
                <>
                  <Check className="w-4 h-4 stroke-[3]" />
                  <span>Imagen Copiada en el Portapapeles</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 text-[#ffb700]" />
                  <span>Hacer Clic para Copiar Imagen</span>
                </>
              )}
            </button>
          </div>

          {/* Paso 2: Abrir Chat WhatsApp */}
          <div className="p-3.5 bg-amber-50/50 rounded-xl border border-amber-200/90 space-y-2">
            <span className="text-xs font-bold text-amber-950 flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center text-[11px] font-black">
                2
              </span>
              Abrir chat y presionar Pegar (Ctrl + V)
            </span>

            <button
              onClick={handleOpenWhatsApp}
              className="w-full py-3.5 px-4 bg-[#ffb700] hover:bg-[#f5a800] active:scale-[0.99] text-amber-950 font-black rounded-xl text-xs sm:text-sm transition flex items-center justify-center gap-2 cursor-pointer shadow-sm shadow-amber-200"
            >
              <MessageCircle className="w-4 h-4 fill-amber-950 text-[#ffb700]" />
              <span>Abrir Chat por WhatsApp</span>
            </button>

            {hasOpenedWhatsApp && (
              <p className="text-[11px] text-emerald-800 text-center pt-1 font-semibold">
                ✓ Chat abierto. Presiona <kbd className="bg-amber-100 px-1 py-0.5 rounded text-amber-900 font-mono font-bold">Ctrl + V</kbd> y Enviar.
              </p>
            )}
          </div>

          {/* Export alternatives: PDF and PNG */}
          <div className="flex items-center justify-between pt-2 border-t border-amber-100">
            <div className="flex items-center gap-2">
              <button
                onClick={handleDownloadPDF}
                className="text-[11px] font-bold text-amber-900 hover:text-amber-950 flex items-center gap-1 cursor-pointer bg-amber-100/60 hover:bg-amber-100 px-2 py-1 rounded-lg transition"
              >
                <FileText className="w-3.5 h-3.5 text-[#d97706]" />
                <span>Boleto en PDF</span>
              </button>
              <button
                onClick={handleDownloadPNG}
                className="text-[11px] font-bold text-amber-900 hover:text-amber-950 flex items-center gap-1 cursor-pointer bg-amber-100/60 hover:bg-amber-100 px-2 py-1 rounded-lg transition"
              >
                <Download className="w-3.5 h-3.5 text-[#ffb700]" />
                <span>Boleto PNG</span>
              </button>
            </div>

            <button
              onClick={onClose}
              className="px-3 py-1.5 bg-amber-100/80 hover:bg-amber-200 text-amber-950 rounded-lg text-xs font-bold cursor-pointer transition"
            >
              Listo
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
