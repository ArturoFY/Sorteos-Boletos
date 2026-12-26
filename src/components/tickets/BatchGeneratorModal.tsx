import React, { useState } from 'react';
import { Users, X, AlertCircle, Sparkles } from 'lucide-react';
import { Ticket, TicketConfig } from '../../types/ticket';
import { padTicketNumber } from '../../utils/ticketStorage';

interface BatchGeneratorModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: TicketConfig;
  onAddBatchTickets: (newTickets: Ticket[], newNextNumber: number) => void;
}

export const BatchGeneratorModal: React.FC<BatchGeneratorModalProps> = ({
  isOpen,
  onClose,
  config,
  onAddBatchTickets,
}) => {
  const [rawText, setRawText] = useState('');
  const [defaultCountryCode, setDefaultCountryCode] = useState('+51');
  const [parseError, setParseError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleGenerate = () => {
    const lines = rawText
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    if (lines.length === 0) {
      setParseError('Ingresa al menos una línea con datos de participante.');
      return;
    }

    const created: Ticket[] = [];
    let currentNum = config.nextNumber;

    for (const line of lines) {
      const parts = line.split(/[,;\t]/).map((p) => p.trim());
      const nombre = parts[0] || 'Invitado(a)';
      const telefono = parts[1] || '';

      const formattedNumber = padTicketNumber(currentNum, config.numberPadding);

      created.push({
        id: `ticket-${Date.now()}-${currentNum}-${Math.random().toString(36).slice(2, 6)}`,
        ticketNumber: currentNum,
        formattedNumber,
        nombre,
        telefono,
        countryCode: defaultCountryCode,
        createdAt: new Date().toISOString(),
        status: 'issued',
      });

      currentNum++;
    }

    onAddBatchTickets(created, currentNum);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white border border-amber-300 rounded-2xl max-w-lg w-full shadow-2xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between p-4 sm:p-5 border-b border-amber-100 bg-amber-50/50">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-[#ffb700]/20 border border-amber-300 text-amber-900 rounded-xl">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-black text-amber-950">Emisión Rápida por Lote</h3>
              <p className="text-xs text-amber-800">Genera múltiples boletos correlativos a la vez</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-neutral-400 hover:text-neutral-700 rounded-lg hover:bg-amber-100 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-3 text-xs text-amber-950">
          <p className="font-medium text-amber-900">
            Pega una lista de participantes (uno por línea):
            <br />
            <code className="text-[#b45309] font-bold bg-amber-100 px-2 py-0.5 rounded mt-1 inline-block">
              Nombre, Teléfono
            </code>
          </p>

          <textarea
            rows={7}
            value={rawText}
            onChange={(e) => {
              setRawText(e.target.value);
              if (parseError) setParseError(null);
            }}
            placeholder={`María García, 987111222\nCarlos Quispe, 999333444\nRosa Fernandez, 912555666`}
            className="w-full bg-[#fffdfa] border border-amber-200 rounded-xl p-3 text-amber-950 font-mono text-xs outline-none focus:border-[#ffb700] placeholder-neutral-400"
          />

          {parseError && (
            <div className="flex items-center gap-2 p-2 bg-red-50 border border-red-200 rounded-lg text-red-700 text-[11px]">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 text-red-600" />
              <span>{parseError}</span>
            </div>
          )}

          <div className="flex items-center justify-between p-2.5 bg-amber-50 rounded-xl border border-amber-200 text-amber-900 font-bold">
            <span>Prefijo de país:</span>
            <select
              value={defaultCountryCode}
              onChange={(e) => setDefaultCountryCode(e.target.value)}
              className="bg-white border border-amber-200 text-amber-950 rounded-lg px-2 py-1 text-xs outline-none"
            >
              <option value="+51">🇵🇪 +51 Perú</option>
              <option value="+52">🇲🇽 +52 México</option>
              <option value="+57">🇨🇴 +57 Colombia</option>
              <option value="+54">🇦🇷 +54 Argentina</option>
              <option value="+56">🇨🇱 +56 Chile</option>
              <option value="+1">🇺🇸 +1 EE.UU.</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 p-4 border-t border-amber-100 bg-amber-50/50">
          <button
            onClick={onClose}
            className="px-3.5 py-2 bg-neutral-100 hover:bg-neutral-200 text-neutral-800 rounded-xl text-xs font-bold cursor-pointer"
          >
            Cancelar
          </button>
          <button
            onClick={handleGenerate}
            className="px-4 py-2 bg-[#ffb700] hover:bg-[#f5a800] text-amber-950 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Emitir Boletos</span>
          </button>
        </div>
      </div>
    </div>
  );
};
