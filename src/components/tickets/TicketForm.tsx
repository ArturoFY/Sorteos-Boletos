import React, { useState } from 'react';
import { User, Phone, ArrowRight, RotateCcw, Plus, Minus, MessageCircle, Check, AlertCircle } from 'lucide-react';
import confetti from 'canvas-confetti';
import { ParticipantData, TicketConfig } from '../../types/ticket';
import { padTicketNumber } from '../../utils/ticketStorage';

interface TicketFormProps {
  currentData: ParticipantData;
  onChangeData: (data: ParticipantData) => void;
  currentNumber: number;
  config: TicketConfig;
  onUpdateConfig: (newConfig: TicketConfig) => void;
  onSaveTicketAndNext: (options?: { andShareWhatsApp?: boolean }) => void;
  onResetFields: () => void;
}

const COUNTRY_CODES = [
  { code: '+51', country: 'Perú', flag: '🇵🇪' },
  { code: '+52', country: 'México', flag: '🇲🇽' },
  { code: '+57', country: 'Colombia', flag: '🇨🇴' },
  { code: '+54', country: 'Argentina', flag: '🇦🇷' },
  { code: '+56', country: 'Chile', flag: '🇨🇱' },
  { code: '+593', country: 'Ecuador', flag: '🇪🇨' },
  { code: '+591', country: 'Bolivia', flag: '🇧🇴' },
  { code: '+1', country: 'EE.UU.', flag: '🇺🇸' },
  { code: '+34', country: 'España', flag: '🇪🇸' },
];

export const TicketForm: React.FC<TicketFormProps> = ({
  currentData,
  onChangeData,
  currentNumber,
  config,
  onUpdateConfig,
  onSaveTicketAndNext,
  onResetFields,
}) => {
  const [formError, setFormError] = useState<string | null>(null);

  const handleFieldChange = (field: keyof ParticipantData, value: string) => {
    onChangeData({
      ...currentData,
      [field]: value,
    });
    if (formError) setFormError(null);
  };

  const handleAdjustNumber = (delta: number) => {
    const nextVal = Math.max(1, currentNumber + delta);
    onUpdateConfig({
      ...config,
      nextNumber: nextVal,
    });
  };

  const handleSubmit = (e: React.FormEvent, action: 'share' | 'regular' = 'share') => {
    e.preventDefault();

    if (!currentData.nombre.trim()) {
      setFormError('Por favor ingresa los Nombres del participante.');
      return;
    }

    if (action === 'share' && !currentData.telefono.trim()) {
      setFormError('Por favor ingresa el Teléfono para enviar el boleto por WhatsApp.');
      return;
    }

    try {
      confetti({
        particleCount: 45,
        spread: 60,
        origin: { y: 0.65 },
        colors: ['#ffb700', '#ffd875', '#ffffff', '#22c55e'],
      });
    } catch {
      // Optional
    }

    if (action === 'share') {
      onSaveTicketAndNext({ andShareWhatsApp: true });
    } else {
      onSaveTicketAndNext();
    }
  };

  const formattedNum = padTicketNumber(currentNumber, config.numberPadding);

  return (
    <div className="bg-white border border-amber-200/90 rounded-2xl p-4 sm:p-6 shadow-sm flex flex-col gap-4 sm:gap-5">
      {/* Header bar with number badge */}
      <div className="flex items-center justify-between pb-3 border-b border-amber-100">
        <div>
          <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-[#b45309] bg-amber-100/70 px-2.5 py-0.5 rounded-full">
            Registro de Participante
          </span>
          <h2 className="text-base sm:text-lg font-black text-amber-950 mt-1">
            Emitir Nuevo Boleto
          </h2>
        </div>

        {/* Big Touch-Friendly Ticket Number Pill */}
        <div className="flex items-center gap-1.5 bg-amber-50 border border-amber-300 rounded-xl px-2.5 py-1.5 sm:px-3 sm:py-2 shadow-xs">
          <div className="text-right">
            <span className="text-[9px] uppercase font-bold text-amber-800/80 block leading-none">Boleto</span>
            <span className="text-base sm:text-lg font-black text-[#b45309] font-mono leading-none">
              {config.numberPrefix}{formattedNum}
            </span>
          </div>

          <div className="flex flex-col gap-0.5 pl-1.5 border-l border-amber-200">
            <button
              type="button"
              onClick={() => handleAdjustNumber(1)}
              className="p-1 hover:bg-amber-200/60 text-amber-800 rounded transition cursor-pointer"
              title="Aumentar (+1)"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleAdjustNumber(-1)}
              className="p-1 hover:bg-amber-200/60 text-amber-800 rounded transition cursor-pointer"
              title="Disminuir (-1)"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {formError && (
        <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800 animate-pulse">
          <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
          <span>{formError}</span>
        </div>
      )}

      {/* Main Form Fields: Nombres & Teléfono ONLY */}
      <form onSubmit={(e) => handleSubmit(e, 'share')} className="space-y-3.5 sm:space-y-4">
        {/* Field 1: Nombres */}
        <div>
          <label className="block text-xs font-bold text-amber-950 mb-1.5 flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-[#ffb700]" />
              NOMBRES COMPLETOS <span className="text-red-500">*</span>
            </span>
          </label>
          <input
            type="text"
            required
            value={currentData.nombre}
            onChange={(e) => handleFieldChange('nombre', e.target.value)}
            placeholder="Ej. Carmen Rosa Mendoza Morales"
            className="w-full bg-[#fffdfa] border border-amber-200 focus:border-[#ffb700] focus:ring-2 focus:ring-[#ffb700]/25 rounded-xl px-3.5 py-3 text-amber-950 placeholder-neutral-400 text-sm font-semibold transition-all outline-none"
            autoFocus
          />
        </div>

        {/* Field 2: Teléfono WhatsApp */}
        <div>
          <label className="block text-xs font-bold text-amber-950 mb-1.5 flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <Phone className="w-3.5 h-3.5 text-[#ffb700]" />
              TELÉFONO / WHATSAPP <span className="text-red-500">*</span>
            </span>
          </label>
          <div className="flex gap-2">
            <select
              value={currentData.countryCode}
              onChange={(e) => handleFieldChange('countryCode', e.target.value)}
              className="bg-[#fffdfa] border border-amber-200 text-amber-950 text-xs font-medium rounded-xl px-2.5 py-3 focus:border-[#ffb700] outline-none cursor-pointer"
            >
              {COUNTRY_CODES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.flag} {c.code}
                </option>
              ))}
            </select>

            <input
              type="tel"
              value={currentData.telefono}
              onChange={(e) => handleFieldChange('telefono', e.target.value)}
              placeholder="Ej. 987654321"
              className="flex-1 bg-[#fffdfa] border border-amber-200 focus:border-[#ffb700] focus:ring-2 focus:ring-[#ffb700]/25 rounded-xl px-3.5 py-3 text-amber-950 placeholder-neutral-400 text-sm font-semibold transition-all outline-none font-mono"
            />
          </div>
        </div>

        {/* Action Buttons for Mobile/Tablet: Large, touchable, no clutter */}
        <div className="pt-2 space-y-2.5">
          {/* Main Primary Button: WhatsApp */}
          <button
            type="submit"
            className="w-full py-3.5 sm:py-4 px-4 bg-[#ffb700] hover:bg-[#f5a800] active:scale-[0.99] text-amber-950 font-black rounded-xl text-sm sm:text-base transition-all shadow-md shadow-amber-300/40 flex items-center justify-center gap-2 cursor-pointer"
          >
            <MessageCircle className="w-5 h-5 fill-amber-950 text-[#ffb700]" />
            <span>Enviar Boleto por WhatsApp</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          {/* Secondary Button: Save and next */}
          <button
            type="button"
            onClick={(e) => handleSubmit(e, 'regular')}
            className="w-full py-2.5 sm:py-3 px-4 bg-amber-50/80 hover:bg-amber-100/90 text-amber-900 border border-amber-300/80 font-bold rounded-xl text-xs sm:text-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <Check className="w-4 h-4 text-emerald-700" />
            <span>Solo Guardar Boleto #{config.numberPrefix}{formattedNum} y Siguiente</span>
          </button>

          {/* Reset button */}
          <div className="flex items-center justify-between pt-1 text-xs text-amber-800/70">
            <span>Siguiente número: {config.numberPrefix}{padTicketNumber(currentNumber + 1, config.numberPadding)}</span>
            <button
              type="button"
              onClick={onResetFields}
              className="hover:text-amber-950 flex items-center gap-1 cursor-pointer transition font-medium"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Limpiar campos</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
