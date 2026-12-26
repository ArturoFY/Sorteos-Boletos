import React, { useState } from 'react';
import { ArrowRight, Plus, Minus, Check, AlertCircle } from 'lucide-react';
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
  ticketRangeStart?: number | null;
  ticketRangeEnd?: number | null;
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
  ticketRangeStart = null,
  ticketRangeEnd = null,
}) => {
  const [formError, setFormError] = useState<string | null>(null);

  const isPeru = currentData.countryCode === '+51';
  const hasRange = ticketRangeStart != null && ticketRangeEnd != null;
  const minTicket = hasRange ? ticketRangeStart : 1;
  const maxTicket = hasRange ? ticketRangeEnd : Number.MAX_SAFE_INTEGER;

  const handleFieldChange = (field: keyof ParticipantData, value: string) => {
    if (field === 'telefono') {
      const cleaned = isPeru ? value.replace(/\D/g, '').slice(0, 9) : value.replace(/[^\d\s-]/g, '').slice(0, 15);
      onChangeData({ ...currentData, telefono: cleaned });
    } else if (field === 'countryCode') {
      const nextTelefono =
        value === '+51' ? currentData.telefono.replace(/\D/g, '').slice(0, 9) : currentData.telefono;
      onChangeData({ ...currentData, countryCode: value, telefono: nextTelefono });
    } else {
      onChangeData({ ...currentData, [field]: value });
    }
    if (formError) setFormError(null);
  };

  const handleAdjustNumber = (delta: number) => {
    const nextVal = Math.min(maxTicket, Math.max(minTicket, currentNumber + delta));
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

    const cleanPhone = currentData.telefono.trim();
    if (action === 'share' && !cleanPhone) {
      setFormError('Por favor ingresa el Teléfono para enviar el boleto por WhatsApp.');
      return;
    }

    if (isPeru && (action === 'share' || cleanPhone.length > 0)) {
      if (!/^\d{9}$/.test(cleanPhone)) {
        setFormError('Para Perú (+51) ingresa exactamente 9 dígitos numéricos (ej. 987654321).');
        return;
      }
    }

    if (hasRange && (currentNumber < minTicket || currentNumber > maxTicket)) {
      setFormError(
        `Tu rango asignado es del ${config.numberPrefix}${padTicketNumber(minTicket, config.numberPadding)} al ${config.numberPrefix}${padTicketNumber(maxTicket, config.numberPadding)}.`
      );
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
  const peruDigitCount = currentData.telefono.replace(/\D/g, '').length;

  return (
    <div className="bg-white border border-amber-200/90 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col justify-between gap-4 h-full">
      <div className="space-y-4">
        {/* Header bar with number badge */}
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-amber-100">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-[#b45309] bg-amber-100/70 px-2.5 py-0.5 rounded-full">
                Registro de Participante
              </span>
              {hasRange && (
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                  Rango {config.numberPrefix}{padTicketNumber(minTicket, config.numberPadding)}–{config.numberPrefix}{padTicketNumber(maxTicket, config.numberPadding)}
                </span>
              )}
            </div>
            <h2 className="text-base sm:text-lg font-black text-amber-950 mt-1">
              Emitir Nuevo Boleto
            </h2>
          </div>

          {/* Touch-Friendly Ticket Number Pill */}
          <div className="flex items-center gap-1.5 bg-amber-50 border border-amber-300 rounded-xl px-2.5 py-1.5 shadow-xs shrink-0">
            <div className="text-right">
              <span className="text-[9px] uppercase font-bold text-amber-800/80 block leading-none">Boleto</span>
              <span className="text-base sm:text-lg font-black text-[#b45309] font-mono tabular-nums leading-none">
                {config.numberPrefix}{formattedNum}
              </span>
            </div>

            <div className="flex flex-col gap-0.5 pl-1.5 border-l border-amber-200">
              <button
                type="button"
                onClick={() => handleAdjustNumber(1)}
                disabled={currentNumber >= maxTicket}
                aria-label="Aumentar número de boleto"
                className="p-1 hover:bg-amber-200/60 text-amber-800 rounded cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                title="Aumentar (+1)"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => handleAdjustNumber(-1)}
                disabled={currentNumber <= minTicket}
                aria-label="Disminuir número de boleto"
                className="p-1 hover:bg-amber-200/60 text-amber-800 rounded cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                title="Disminuir (-1)"
              >
                <Minus className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {formError && (
          <div role="alert" className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-600" aria-hidden="true" />
            <span>{formError}</span>
          </div>
        )}

        {/* Main Form Fields */}
        <form id="ticket-emit-form" onSubmit={(e) => handleSubmit(e, 'share')} className="space-y-4">
          <div>
            <label htmlFor="ticket-participant-name" className="text-xs font-bold text-amber-950 mb-1.5 flex items-center gap-1.5">
              <i className="fa-solid fa-user text-[#d97706] text-xs" aria-hidden="true" />
              <span>Nombres completos</span>
              <span className="text-red-500" aria-hidden="true">*</span>
            </label>
            <input
              id="ticket-participant-name"
              name="participantName"
              type="text"
              required
              autoComplete="off"
              value={currentData.nombre}
              onChange={(e) => handleFieldChange('nombre', e.target.value)}
              placeholder="Ej. Carmen Rosa Mendoza…"
              className="w-full min-h-11 bg-[#fffdfa] border border-amber-200 focus:border-[#ffb700] focus:ring-2 focus:ring-[#ffb700]/25 rounded-xl px-3.5 py-2.5 text-amber-950 placeholder-neutral-400 text-sm font-semibold"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="ticket-participant-phone" className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                <i className="fa-brands fa-whatsapp text-emerald-600 text-sm" aria-hidden="true" />
                <span>Teléfono / WhatsApp</span>
                <span className="text-red-500" aria-hidden="true">*</span>
              </label>
              {isPeru && (
                <span
                  className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full ${
                    peruDigitCount === 9
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100/80 text-amber-800'
                  }`}
                >
                  {peruDigitCount}/9 dígitos
                </span>
              )}
            </div>
            <div className="flex gap-2">
              <select
                aria-label="Código de país"
                value={currentData.countryCode}
                onChange={(e) => handleFieldChange('countryCode', e.target.value)}
                className="min-h-11 bg-[#fffdfa] border border-amber-200 text-amber-950 text-xs font-semibold rounded-xl px-2.5 py-2.5 focus:border-[#ffb700] cursor-pointer"
              >
                {COUNTRY_CODES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.flag} {c.code}
                  </option>
                ))}
              </select>

              <input
                id="ticket-participant-phone"
                name="participantPhone"
                type="tel"
                inputMode="numeric"
                pattern={isPeru ? '[0-9]{9}' : undefined}
                maxLength={isPeru ? 9 : 15}
                autoComplete="off"
                spellCheck={false}
                value={currentData.telefono}
                onChange={(e) => handleFieldChange('telefono', e.target.value)}
                placeholder={isPeru ? '987654321 (9 dígitos)' : 'Número de teléfono…'}
                className="flex-1 min-w-0 min-h-11 bg-[#fffdfa] border border-amber-200 focus:border-[#ffb700] focus:ring-2 focus:ring-[#ffb700]/25 rounded-xl px-3.5 py-2.5 text-amber-950 placeholder-neutral-400 text-sm font-semibold font-mono tabular-nums"
              />
            </div>
          </div>

          {/* Action Buttons */}
          <div className="pt-2 space-y-2.5">
            <button
              type="submit"
              className="w-full min-h-12 py-3 px-4 bg-[#25D366] hover:bg-[#1ebe5d] text-white font-black rounded-xl text-sm shadow-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <i className="fa-brands fa-whatsapp text-lg" aria-hidden="true" />
              <span>Emitir y Enviar por WhatsApp</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={(e) => handleSubmit(e, 'regular')}
              className="w-full min-h-11 py-2.5 px-4 bg-amber-50/80 hover:bg-amber-100/90 text-amber-900 border border-amber-300/80 font-bold rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <Check className="w-4 h-4 text-emerald-700" aria-hidden="true" />
              <span>Solo Guardar Boleto {config.numberPrefix}{formattedNum}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Compact Footer Info */}
      <div className="flex items-center justify-between pt-3 border-t border-amber-100 text-xs text-amber-800/80">
        <span className="tabular-nums">
          Próximo:{' '}
          <strong className="font-mono">
            {currentNumber < maxTicket
              ? `${config.numberPrefix}${padTicketNumber(currentNumber + 1, config.numberPadding)}`
              : 'Último de tu rango'}
          </strong>
        </span>
        <button
          type="button"
          onClick={onResetFields}
          className="hover:text-amber-950 inline-flex items-center gap-1.5 cursor-pointer font-semibold py-1"
        >
          <i className="fa-solid fa-rotate-left text-xs" aria-hidden="true" />
          <span>Limpiar</span>
        </button>
      </div>
    </div>
  );
};

