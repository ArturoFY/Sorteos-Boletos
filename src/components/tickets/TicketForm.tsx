import React, { useMemo, useState } from 'react';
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
  usedTicketNumbers?: Set<number>;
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

function findFreeStep(
  from: number,
  direction: 1 | -1,
  usedSet: Set<number>,
  minTicket: number,
  maxTicket: number
): number | null {
  let cursor = from + direction;
  let guard = 0;
  while (cursor >= minTicket && cursor <= maxTicket && guard < 100000) {
    if (!usedSet.has(cursor)) return cursor;
    cursor += direction;
    guard++;
  }
  return null;
}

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
  usedTicketNumbers,
}) => {
  const [formError, setFormError] = useState<string | null>(null);

  const usedSet = usedTicketNumbers ?? new Set<number>();
  const isPeru = currentData.countryCode === '+51';
  const hasRange = ticketRangeStart != null && ticketRangeEnd != null;
  const minTicket = hasRange ? ticketRangeStart : 1;
  const maxTicket = hasRange ? ticketRangeEnd : Number.MAX_SAFE_INTEGER;

  // Compute preferred next free number (after highest emitted in range, fallback to earlier gap)
  // and detect free gaps before the highest emitted ticket
  const { preferredFreeNumber, freeGaps, totalGapCount } = useMemo(() => {
    let maxInScope: number | null = null;
    for (const num of usedSet) {
      if (num >= minTicket && num <= maxTicket) {
        if (maxInScope === null || num > maxInScope) {
          maxInScope = num;
        }
      }
    }

    const gaps: number[] = [];
    let gapTotal = 0;
    if (maxInScope !== null && maxInScope > minTicket) {
      const scanLimit = Math.min(maxInScope - 1, minTicket + 50000);
      for (let n = minTicket; n <= scanLimit; n++) {
        if (!usedSet.has(n)) {
          gapTotal++;
          if (gaps.length < 4) {
            gaps.push(n);
          }
        }
      }
    }

    let preferred: number | null = null;
    if (maxInScope !== null) {
      preferred = findFreeStep(maxInScope, 1, usedSet, minTicket, maxTicket);
    }
    if (preferred === null) {
      preferred = findFreeStep(minTicket - 1, 1, usedSet, minTicket, maxTicket);
    }

    return {
      preferredFreeNumber: preferred,
      freeGaps: gaps,
      totalGapCount: gapTotal,
    };
  }, [usedSet, minTicket, maxTicket]);

  const isCurrentTaken = usedSet.has(currentNumber);
  const nextFreeUp = useMemo(
    () => findFreeStep(currentNumber, 1, usedSet, minTicket, maxTicket),
    [currentNumber, usedSet, minTicket, maxTicket]
  );
  const nextFreeDown = useMemo(
    () => findFreeStep(currentNumber, -1, usedSet, minTicket, maxTicket),
    [currentNumber, usedSet, minTicket, maxTicket]
  );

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

  const handleSelectNumber = (targetNum: number) => {
    onUpdateConfig({
      ...config,
      nextNumber: targetNum,
    });
    if (formError) setFormError(null);
  };

  const handleAdjustNumber = (delta: 1 | -1) => {
    const nextVal = delta === 1 ? nextFreeUp : nextFreeDown;
    if (nextVal === null) return;
    handleSelectNumber(nextVal);
  };

  const handleSubmit = (e: React.FormEvent, action: 'share' | 'regular' = 'share') => {
    e.preventDefault();

    if (isCurrentTaken) {
      setFormError(
        `El boleto ${config.numberPrefix}${padTicketNumber(currentNumber, config.numberPadding)} ya fue emitido. Selecciona un número libre.`
      );
      return;
    }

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
    <div className="clay-card p-4 sm:p-5 flex flex-col justify-between gap-4 h-full">
      <div className="space-y-3.5">
        {/* Header bar with number badge */}
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#F0E6DF]">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="clay-badge-primary text-[10px] sm:text-xs uppercase tracking-wider px-2.5 py-0.5">
                Registro de Participante
              </span>
              {hasRange && (
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#FAF6F3] text-[#6B5D54] border border-[#F0E6DF]">
                  Rango {config.numberPrefix}{padTicketNumber(minTicket, config.numberPadding)}–{config.numberPrefix}{padTicketNumber(maxTicket, config.numberPadding)}
                </span>
              )}
            </div>
            <h2 className="text-base sm:text-lg font-extrabold text-[var(--text-main)] mt-1">
              Emitir Nuevo Boleto
            </h2>
          </div>

          {/* Touch-Friendly Ticket Number Pill (skips already-emitted tickets) */}
          <div
            className={`flex items-center gap-1.5 rounded-2xl px-3 py-1.5 shrink-0 border ${
              isCurrentTaken
                ? 'bg-rose-50 border-rose-200'
                : 'border-[var(--color-primary-border)]'
            }`}
            style={!isCurrentTaken ? { backgroundColor: 'var(--color-primary-soft)' } : undefined}
          >
            <div className="text-right">
              <span
                className={`text-[9px] uppercase font-bold block leading-none ${
                  isCurrentTaken ? 'text-rose-600' : 'text-[#7C6E65]'
                }`}
              >
                {isCurrentTaken ? 'Ya emitido' : 'Boleto libre'}
              </span>
              <span
                className={`text-base sm:text-lg font-black font-mono tabular-nums leading-none ${
                  isCurrentTaken ? 'text-rose-700 line-through' : ''
                }`}
                style={!isCurrentTaken ? { color: 'var(--color-primary)' } : undefined}
              >
                {config.numberPrefix}{formattedNum}
              </span>
            </div>

            <div className="flex flex-col gap-0.5 pl-1.5 border-l border-[#F0E6DF]">
              <button
                type="button"
                onClick={() => handleAdjustNumber(1)}
                disabled={nextFreeUp === null}
                aria-label="Siguiente boleto libre"
                className="p-1 hover:bg-white/70 rounded-lg cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                style={{ color: 'var(--color-primary)' }}
                title={
                  nextFreeUp !== null
                    ? `Siguiente libre (${config.numberPrefix}${padTicketNumber(nextFreeUp, config.numberPadding)})`
                    : 'No hay boletos libres superiores'
                }
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => handleAdjustNumber(-1)}
                disabled={nextFreeDown === null}
                aria-label="Boleto libre anterior"
                className="p-1 hover:bg-white/70 rounded-lg cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                style={{ color: 'var(--color-primary)' }}
                title={
                  nextFreeDown !== null
                    ? `Libre anterior (${config.numberPrefix}${padTicketNumber(nextFreeDown, config.numberPadding)})`
                    : 'No hay boletos libres anteriores'
                }
              >
                <Minus className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {/* Compact alert when current number is already issued */}
        {isCurrentTaken && (
          <div className="flex items-center justify-between gap-2 px-3 py-2 bg-rose-50 border border-rose-200 rounded-2xl text-[11px] text-rose-800">
            <span className="font-semibold">
              <i className="fa-solid fa-ban mr-1.5" aria-hidden="true" />
              El boleto <strong>{config.numberPrefix}{formattedNum}</strong> ya está registrado.
            </span>
            {preferredFreeNumber !== null && (
              <button
                type="button"
                onClick={() => handleSelectNumber(preferredFreeNumber)}
                className="px-2.5 py-1 rounded-full bg-rose-600 hover:bg-rose-700 text-white font-bold whitespace-nowrap cursor-pointer"
              >
                Ir a {config.numberPrefix}{padTicketNumber(preferredFreeNumber, config.numberPadding)}
              </button>
            )}
          </div>
        )}

        {/* Small visual alert when earlier free gaps exist inside the range */}
        {totalGapCount > 0 && !isCurrentTaken && (
          <div
            className="flex flex-wrap items-center justify-between gap-1.5 px-3 py-2 rounded-2xl text-[11px] border border-[var(--color-primary-border)]"
            style={{ backgroundColor: 'var(--color-primary-softer)', color: 'var(--text-main)' }}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <i className="fa-solid fa-circle-info shrink-0" style={{ color: 'var(--color-primary)' }} aria-hidden="true" />
              <span className="font-semibold">
                {totalGapCount === 1
                  ? 'Hay 1 espacio libre anterior:'
                  : `Hay ${totalGapCount} espacios libres anteriores:`}
              </span>
            </div>
            <div className="flex items-center gap-1 flex-wrap">
              {freeGaps.map((gapNum) => (
                <button
                  key={gapNum}
                  type="button"
                  onClick={() => handleSelectNumber(gapNum)}
                  className={`px-2 py-0.5 rounded-full font-mono font-bold text-[10px] border cursor-pointer ${
                    currentNumber === gapNum
                      ? 'text-white border-transparent'
                      : 'bg-white hover:bg-[#FAF6F3] text-[var(--text-main)] border-[#F0E6DF]'
                  }`}
                  style={
                    currentNumber === gapNum
                      ? { backgroundColor: 'var(--color-primary)' }
                      : undefined
                  }
                  title={`Usar boleto libre ${config.numberPrefix}${padTicketNumber(gapNum, config.numberPadding)}`}
                >
                  {config.numberPrefix}{padTicketNumber(gapNum, config.numberPadding)}
                </button>
              ))}
              {totalGapCount > freeGaps.length && (
                <span className="text-[10px] font-bold" style={{ color: 'var(--color-primary)' }}>
                  +{totalGapCount - freeGaps.length}
                </span>
              )}
              {preferredFreeNumber !== null && currentNumber !== preferredFreeNumber && (
                <button
                  type="button"
                  onClick={() => handleSelectNumber(preferredFreeNumber)}
                  className="clay-badge-primary ml-1 px-2 py-0.5 text-[10px] cursor-pointer"
                  title="Volver al correlativo actual"
                >
                  Seguir en {config.numberPrefix}{padTicketNumber(preferredFreeNumber, config.numberPadding)}
                </button>
              )}
            </div>
          </div>
        )}

        {formError && (
          <div role="alert" className="flex items-center gap-2 p-3 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-800">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" aria-hidden="true" />
            <span>{formError}</span>
          </div>
        )}

        {/* Main Form Fields */}
        <form id="ticket-emit-form" onSubmit={(e) => handleSubmit(e, 'share')} className="space-y-4">
          <div>
            <label htmlFor="ticket-participant-name" className="text-xs font-bold text-[var(--text-main)] mb-1.5 flex items-center gap-1.5">
              <i className="fa-solid fa-user text-xs" style={{ color: 'var(--color-primary)' }} aria-hidden="true" />
              <span>Nombres completos</span>
              <span className="text-rose-500" aria-hidden="true">*</span>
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
              className="clay-input w-full min-h-11 px-3.5 py-2.5 text-sm font-semibold"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="ticket-participant-phone" className="text-xs font-bold text-[var(--text-main)] flex items-center gap-1.5">
                <i className="fa-brands fa-whatsapp text-[#25D366] text-sm" aria-hidden="true" />
                <span>Teléfono / WhatsApp</span>
                <span className="text-rose-500" aria-hidden="true">*</span>
              </label>
              {isPeru && (
                <span
                  className={`text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full ${
                    peruDigitCount === 9
                      ? 'clay-badge-mint'
                      : 'clay-badge-primary'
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
                className="clay-input min-h-11 text-xs font-semibold px-2.5 py-2.5 cursor-pointer"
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
                className="clay-input flex-1 min-w-0 min-h-11 px-3.5 py-2.5 text-sm font-semibold font-mono tabular-nums"
              />
            </div>
          </div>

          {/* Action Buttons */}
          <div className="pt-2 space-y-2.5">
            <button
              type="submit"
              disabled={isCurrentTaken}
              className="w-full min-h-12 py-3 px-4 bg-[#25D366] hover:bg-[#1ebe5d] disabled:opacity-45 disabled:cursor-not-allowed text-white font-extrabold rounded-2xl text-sm shadow-[0_6px_16px_-4px_rgba(37,211,102,0.45)] flex items-center justify-center gap-2 cursor-pointer"
            >
              <i className="fa-brands fa-whatsapp text-lg" aria-hidden="true" />
              <span>Emitir y Enviar por WhatsApp</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              disabled={isCurrentTaken}
              onClick={(e) => handleSubmit(e, 'regular')}
              className="clay-btn-soft w-full min-h-11 py-2.5 px-4 disabled:opacity-45 disabled:cursor-not-allowed text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <Check className="w-4 h-4" aria-hidden="true" />
              <span>Solo Guardar Boleto {config.numberPrefix}{formattedNum}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Compact Footer Info */}
      <div className="flex items-center justify-between pt-3 border-t border-[#F0E6DF] text-xs text-[#7C6E65]">
        <span className="tabular-nums">
          Siguiente libre:{' '}
          <strong className="font-mono text-[var(--text-main)]">
            {nextFreeUp !== null
              ? `${config.numberPrefix}${padTicketNumber(nextFreeUp, config.numberPadding)}`
              : preferredFreeNumber !== null && preferredFreeNumber !== currentNumber
              ? `${config.numberPrefix}${padTicketNumber(preferredFreeNumber, config.numberPadding)}`
              : 'Rango completo'}
          </strong>
        </span>
        <button
          type="button"
          onClick={onResetFields}
          className="hover:text-[var(--text-main)] inline-flex items-center gap-1.5 cursor-pointer font-semibold py-1"
        >
          <i className="fa-solid fa-rotate-left text-xs" aria-hidden="true" />
          <span>Limpiar</span>
        </button>
      </div>
    </div>
  );
};

