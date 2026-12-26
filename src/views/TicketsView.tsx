import React, { useMemo, useRef, useState } from 'react';
import {
  Sparkles,
  Check,
  Users,
  Sliders,
  RotateCcw,
  Gift,
  ArrowRight,
  Upload,
} from 'lucide-react';
import { ParticipantData, Ticket, TicketConfig } from '../types/ticket';
import { Customization, Participant, Prize } from '../types';
import { padTicketNumber } from '../utils/ticketStorage';
import { downloadTicketPDF } from '../utils/ticketCanvas';
import { importTicketsFromFile } from '../utils/ticketImport';
import {
  clearSessionTicketsApi,
  deleteTicketApi,
  emitBatchTicketsApi,
  emitTicketApi,
  updateTicketStatusApi,
} from '../utils/api';
import type { UserRole } from '../utils/auth';
import ActionMenu, { ActionMenuItem } from '../components/ActionMenu';
import { TicketPreview } from '../components/tickets/TicketPreview';
import { TicketForm } from '../components/tickets/TicketForm';
import { TicketHistory } from '../components/tickets/TicketHistory';
import { TicketSettingsModal } from '../components/tickets/TicketSettingsModal';
import { BatchGeneratorModal } from '../components/tickets/BatchGeneratorModal';
import { WhatsAppVerifyModal } from '../components/tickets/WhatsAppVerifyModal';
import { useNotification } from '../context/NotificationContext';

interface TicketsViewProps {
  sessionId: string | null;
  userRole?: UserRole;
  ticketRangeStart?: number | null;
  ticketRangeEnd?: number | null;
  tickets: Ticket[];
  setTickets: React.Dispatch<React.SetStateAction<Ticket[]>>;
  ticketConfig: TicketConfig;
  setTicketConfig: React.Dispatch<React.SetStateAction<TicketConfig>>;
  prizes: Prize[];
  customization: Customization;
  onSyncTicketsToParticipants: (newTickets: Ticket[], ticketConfigSnapshot: TicketConfig) => void;
  onUpdateTicketParticipantStatus: (ticketId: string, status: 'delivered' | 'issued') => void;
  onDeleteTicketParticipant: (ticketId: string) => void;
  onClearTicketParticipants: () => void;
  onNextStep?: () => void;
}

export function ticketToParticipant(ticket: Ticket, config: TicketConfig): Participant {
  const fullPhone = ticket.telefono
    ? `${ticket.countryCode ? ticket.countryCode + ' ' : ''}${ticket.telefono}`.trim()
    : '';
  return {
    _id: ticket.id,
    _ticketId: ticket.id,
    'N° Boleto': `${config.numberPrefix}${ticket.formattedNumber}`,
    Nombre: ticket.nombre,
    Teléfono: fullPhone,
    Estado: ticket.status === 'delivered' ? 'Enviado por WhatsApp' : 'Emitido',
    Fecha: new Date(ticket.createdAt).toLocaleString('es-PE'),
    ...(ticket.verificationCode ? { Código: ticket.verificationCode } : {}),
  };
}

export default function TicketsView({
  sessionId,
  userRole = 'admin',
  ticketRangeStart = null,
  ticketRangeEnd = null,
  tickets,
  setTickets,
  ticketConfig,
  setTicketConfig,
  prizes,
  customization,
  onSyncTicketsToParticipants,
  onUpdateTicketParticipantStatus,
  onDeleteTicketParticipant,
  onClearTicketParticipants,
  onNextStep,
}: TicketsViewProps) {
  const { success, info, warning, error, confirm } = useNotification();
  const isOperator = userRole === 'operator';
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isImporting, setIsImporting] = useState(false);

  const [formData, setFormData] = useState<ParticipantData>({
    nombre: '',
    telefono: '',
    countryCode: '+51',
  });

  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isBatchOpen, setIsBatchOpen] = useState(false);
  const [verifyModalTicket, setVerifyModalTicket] = useState<Ticket | null>(null);
  const [lastEmittedNotification, setLastEmittedNotification] = useState<Ticket | null>(null);

  // Automatically apply the company's configured logo to Digital Tickets
  const effectiveTicketConfig = useMemo<TicketConfig>(
    () => ({
      ...ticketConfig,
      customLogoUrl: customization.logoUrl || ticketConfig.customLogoUrl || null,
    }),
    [ticketConfig, customization.logoUrl]
  );

  const usedTicketNumbers = useMemo(
    () => new Set(tickets.map((t) => t.ticketNumber)),
    [tickets]
  );

  const previewTicket: Ticket = {
    id: 'live-preview',
    ticketNumber: ticketConfig.nextNumber,
    formattedNumber: padTicketNumber(ticketConfig.nextNumber, ticketConfig.numberPadding),
    nombre: formData.nombre,
    telefono: formData.telefono,
    countryCode: formData.countryCode,
    createdAt: new Date().toISOString(),
    status: 'pending',
  };

  const handleSaveTicketAndNext = async (options?: { andShareWhatsApp?: boolean }) => {
    if (!sessionId) {
      error('No hay una sesión de sorteo activa para emitir boletos.');
      return;
    }

    try {
      const res = await emitTicketApi(sessionId, {
        nombre: formData.nombre.trim(),
        telefono: formData.telefono.trim(),
        countryCode: formData.countryCode,
        status: options?.andShareWhatsApp ? 'delivered' : 'issued',
        requestedNumber: ticketConfig.nextNumber,
      });

      const createdTicket = res.ticket;
      setTickets((prev) => [createdTicket, ...prev]);
      setTicketConfig((prev) => ({
        ...prev,
        nextNumber: res.nextNumber,
      }));
      onSyncTicketsToParticipants([createdTicket], ticketConfig);

      setLastEmittedNotification(createdTicket);
      success(
        `Boleto ${ticketConfig.numberPrefix}${createdTicket.formattedNumber} emitido (QR ${createdTicket.verificationCode}) y registrado en Participantes.`
      );

      if (options?.andShareWhatsApp) {
        setVerifyModalTicket(createdTicket);
      }

      setFormData({
        nombre: '',
        telefono: '',
        countryCode: formData.countryCode,
      });
    } catch (err: any) {
      error(err?.message || 'No se pudo emitir el boleto en el servidor.');
    }
  };

  const handleResetFields = () => {
    setFormData({
      nombre: '',
      telefono: '',
      countryCode: '+51',
    });
  };

  const handleResetTo0001 = () => {
    confirm({
      title: '¿Reiniciar correlativo a 0001?',
      message: 'El próximo boleto que emitas volverá a iniciar desde el número 0001 si está libre. Los boletos ya emitidos no se borrarán.',
      confirmText: 'Reiniciar a 0001',
      cancelText: 'Cancelar',
      variant: 'warning',
      onConfirm: () => {
        setTicketConfig((prev) => ({ ...prev, nextNumber: 1 }));
        info('Correlativo reiniciado al 0001.');
      },
    });
  };

  const handleSyncPrizesFromRaffle = () => {
    if (prizes.length === 0) {
      info('Primero agrega premios en la pestaña "Premios" para sincronizarlos al boleto.');
      return;
    }
    setTicketConfig((prev) => ({
      ...prev,
      firstPrize: prizes[0]?.name || prev.firstPrize,
      secondPrize: prizes[1]?.name || prev.secondPrize,
      thirdPrize: prizes[2]?.name || prev.thirdPrize,
    }));
    success('Premios del sorteo sincronizados al diseño del boleto.');
  };

  const handleSelectTicketFromHistory = (selected: Ticket) => {
    setFormData({
      nombre: selected.nombre,
      telefono: selected.telefono,
      countryCode: selected.countryCode || '+51',
    });
    setTicketConfig((prev) => ({
      ...prev,
      nextNumber: selected.ticketNumber,
    }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteTicket = (ticketId: string) => {
    if (!sessionId) return;
    confirm({
      title: '¿Eliminar boleto emitido?',
      message: 'Este boleto también será retirado de la lista de participantes del sorteo activo.',
      confirmText: 'Eliminar Boleto',
      cancelText: 'Cancelar',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await deleteTicketApi(sessionId, ticketId);
          setTickets((prev) => prev.filter((t) => t.id !== ticketId));
          onDeleteTicketParticipant(ticketId);
          success('Boleto eliminado y sincronizado con Participantes.');
        } catch (err: any) {
          error(err?.message || 'No se pudo eliminar el boleto.');
        }
      },
    });
  };

  const handleClearAllTickets = async () => {
    if (!sessionId || isOperator) return;
    try {
      await clearSessionTicketsApi(sessionId);
      setTickets([]);
      setTicketConfig((prev) => ({ ...prev, nextNumber: 1 }));
      setFormData({ nombre: '', telefono: '', countryCode: '+51' });
      onClearTicketParticipants();
      success('Todos los boletos emitidos fueron eliminados y el correlativo volvió a 0001.');
    } catch (err: any) {
      error(err?.message || 'No se pudieron limpiar los boletos.');
    }
  };

  const handleAddBatchTickets = async (newTickets: Ticket[], _newNextNumber: number) => {
    if (!sessionId) return;
    try {
      const res = await emitBatchTicketsApi(
        sessionId,
        newTickets.map((t) => ({
          nombre: t.nombre,
          telefono: t.telefono,
          countryCode: t.countryCode,
          status: t.status === 'delivered' ? 'delivered' : 'issued',
        }))
      );
      setTickets((prev) =>
        [...res.importedTickets, ...prev].sort((a, b) => b.ticketNumber - a.ticketNumber)
      );
      setTicketConfig((prev) => ({ ...prev, nextNumber: res.nextNumber }));
      onSyncTicketsToParticipants(res.importedTickets, ticketConfig);
      success(`${res.importedTickets.length} boletos emitidos en lote con QR único y sincronizados.`);
    } catch (err: any) {
      error(err?.message || 'Error al emitir boletos en lote.');
    }
  };

  const handleMarkTicketDelivered = async (ticketId: string) => {
    if (!sessionId) return;
    try {
      await updateTicketStatusApi(sessionId, ticketId, 'delivered');
      setTickets((prev) =>
        prev.map((t) => (t.id === ticketId ? { ...t, status: 'delivered' } : t))
      );
      onUpdateTicketParticipantStatus(ticketId, 'delivered');
    } catch (err: any) {
      error(err?.message || 'No se pudo actualizar el estado del boleto.');
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !sessionId) return;

    setIsImporting(true);
    try {
      const parsed = await importTicketsFromFile(file, tickets, ticketConfig);
      if (parsed.importedTickets.length === 0) {
        warning(
          `Todos los boletos del archivo (${parsed.skippedDuplicates}) ya estaban registrados en esta sesión.`
        );
        return;
      }

      const res = await emitBatchTicketsApi(
        sessionId,
        parsed.importedTickets.map((t) => ({
          ticketNumber: t.ticketNumber,
          nombre: t.nombre,
          telefono: t.telefono,
          countryCode: t.countryCode,
          status: t.status === 'delivered' ? 'delivered' : 'issued',
          createdAt: t.createdAt,
        }))
      );

      if (res.importedTickets.length > 0) {
        setTickets((prev) =>
          [...res.importedTickets, ...prev].sort((a, b) => b.ticketNumber - a.ticketNumber)
        );
        setTicketConfig((prev) => ({
          ...prev,
          nextNumber: Math.max(prev.nextNumber, res.nextNumber),
        }));
        onSyncTicketsToParticipants(res.importedTickets, ticketConfig);

        const totalSkipped = parsed.skippedDuplicates + res.skippedDuplicates;
        const dupMsg = totalSkipped > 0 ? ` (${totalSkipped} duplicados omitidos)` : '';
        success(
          `Se importaron ${res.importedTickets.length} boletos en SQLite con QR único${dupMsg}. Próximo correlativo: ${padTicketNumber(res.nextNumber, ticketConfig.numberPadding)}.`
        );
      } else {
        warning('Todos los boletos del archivo ya existían en la base de datos.');
      }
    } catch (err: any) {
      error(err?.message || 'No se pudo importar el archivo de boletos.');
    } finally {
      setIsImporting(false);
    }
  };

  const handleLoadSampleData = () => {
    setFormData({
      nombre: 'Carmen Rosa Mendoza',
      telefono: '987654321',
      countryCode: '+51',
    });
  };

  const ticketOverflowActions: ActionMenuItem[] = [
    {
      id: 'import',
      label: isImporting ? 'Importando…' : 'Importar CSV / Excel / JSON',
      icon: Upload,
      disabled: isImporting,
      onClick: () => fileInputRef.current?.click(),
    },
    ...(!isOperator
      ? [
          {
            id: 'design',
            label: 'Personalizar diseño del boleto',
            icon: Sliders,
            onClick: () => setIsSettingsOpen(true),
          },
          ...(prizes.length > 0
            ? [
                {
                  id: 'sync-prizes',
                  label: 'Sincronizar premios del sorteo',
                  icon: Gift,
                  onClick: handleSyncPrizesFromRaffle,
                },
              ]
            : []),
          {
            id: 'reset-0001',
            label: 'Reiniciar correlativo a 0001',
            icon: RotateCcw,
            onClick: handleResetTo0001,
          },
        ]
      : []),
    {
      id: 'sample',
      label: 'Rellenar con datos de prueba',
      icon: Sparkles,
      onClick: handleLoadSampleData,
    },
  ];

  return (
    <div className="w-full space-y-5 pb-6">
      {/* Compact Header Toolbar (1 primary CTA + 1 clean menu, no button overload) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center text-white shadow-xs shrink-0"
            style={{ backgroundColor: customization.primaryColor }}
            aria-hidden="true"
          >
            <i className="fa-solid fa-ticket text-base" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg sm:text-xl font-extrabold text-slate-900">Emisión de Boletos</h1>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 font-bold tabular-nums border border-amber-300">
                {tickets.length} emitidos
              </span>
              {ticketRangeStart != null && ticketRangeEnd != null && (
                <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-mono font-bold border border-indigo-200">
                  Mi rango: {effectiveTicketConfig.numberPrefix}{padTicketNumber(ticketRangeStart, effectiveTicketConfig.numberPadding)}–{effectiveTicketConfig.numberPrefix}{padTicketNumber(ticketRangeEnd, effectiveTicketConfig.numberPadding)}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">
              Correlativo atómico con QR verificable y sincronización automática con Participantes.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.xlsx,.xls,.json"
            onChange={handleImportFile}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => setIsBatchOpen(true)}
            className="min-h-10 px-3.5 py-2 bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-950 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Users className="w-4 h-4 text-amber-700" aria-hidden="true" />
            <span>Por Lote</span>
          </button>

          {!isOperator && tickets.length > 0 && onNextStep && (
            <button
              type="button"
              onClick={onNextStep}
              className="min-h-10 px-3.5 py-2 rounded-xl text-white text-xs font-bold flex items-center gap-1.5 shadow-xs hover:opacity-95 cursor-pointer"
              style={{ backgroundColor: customization.primaryColor }}
            >
              <span>Participantes</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}

          <ActionMenu
            label="Opciones"
            ariaLabel="Más opciones de emisión de boletos"
            items={ticketOverflowActions}
          />
        </div>
      </div>

      {/* Friendly Success Notification Banner */}
      {lastEmittedNotification && (
        <div
          role="status"
          aria-live="polite"
          className="p-3.5 sm:p-4 bg-white border border-amber-300 rounded-2xl flex flex-wrap items-center justify-between gap-3 shadow-xs"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
              <Check className="w-4 h-4 stroke-[3]" aria-hidden="true" />
            </div>
            <div className="text-xs sm:text-sm min-w-0">
              <p className="font-extrabold text-amber-950 flex items-center gap-1.5 flex-wrap">
                <span>Boleto guardado con QR</span>
                <span className="font-mono tabular-nums text-[#b45309] font-black">
                  {effectiveTicketConfig.numberPrefix}
                  {lastEmittedNotification.formattedNumber}
                </span>
                {lastEmittedNotification.verificationCode && (
                  <span className="text-[11px] font-mono bg-amber-100 px-2 py-0.5 rounded text-amber-900">
                    {lastEmittedNotification.verificationCode}
                  </span>
                )}
              </p>
              <p className="text-amber-800 text-xs truncate">
                Participante: <strong className="text-amber-950">{lastEmittedNotification.nombre}</strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setVerifyModalTicket(lastEmittedNotification)}
              className="min-h-9 px-3 py-1.5 bg-[#25D366] hover:bg-[#1ebe5d] text-white rounded-xl text-xs font-black cursor-pointer shadow-xs inline-flex items-center gap-1.5"
            >
              <i className="fa-brands fa-whatsapp text-sm" aria-hidden="true" />
              <span>WhatsApp</span>
            </button>
            <button
              type="button"
              onClick={() => downloadTicketPDF(lastEmittedNotification, effectiveTicketConfig)}
              className="min-h-9 px-3 py-1.5 bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 rounded-xl text-xs font-bold cursor-pointer inline-flex items-center gap-1"
            >
              <i className="fa-solid fa-file-pdf text-red-600" aria-hidden="true" />
              <span>PDF</span>
            </button>
            <button
              type="button"
              onClick={() => setLastEmittedNotification(null)}
              aria-label="Cerrar aviso de boleto emitido"
              className="min-h-9 min-w-9 text-slate-400 hover:text-slate-700 rounded-lg text-xs cursor-pointer flex items-center justify-center"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Side-by-Side Form & Live Ticket Preview (Equal height, 100% width, zero wasted space) */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5 items-stretch">
        <div className="xl:col-span-5 w-full flex flex-col">
          <TicketForm
            currentData={formData}
            onChangeData={setFormData}
            currentNumber={ticketConfig.nextNumber}
            config={effectiveTicketConfig}
            onUpdateConfig={setTicketConfig}
            onSaveTicketAndNext={handleSaveTicketAndNext}
            onResetFields={handleResetFields}
            ticketRangeStart={ticketRangeStart}
            ticketRangeEnd={ticketRangeEnd}
            usedTicketNumbers={usedTicketNumbers}
          />
        </div>

        <div className="xl:col-span-7 w-full flex flex-col">
          <TicketPreview
            currentTicket={previewTicket}
            config={effectiveTicketConfig}
            onUpdateVariant={(variant) =>
              setTicketConfig((prev) => ({ ...prev, ticketVariant: variant }))
            }
            onOpenWhatsAppModal={() => setVerifyModalTicket(previewTicket)}
          />
        </div>
      </section>

      {/* Complete Control List of Issued Tickets */}
      <section className="pt-1">
        <TicketHistory
          tickets={tickets}
          config={effectiveTicketConfig}
          onSelectTicket={handleSelectTicketFromHistory}
          onDeleteTicket={handleDeleteTicket}
          onClearAllTickets={handleClearAllTickets}
          onOpenWhatsAppModal={(t) => setVerifyModalTicket(t)}
          canClearAll={!isOperator}
        />
      </section>

      {/* Modals */}
      <TicketSettingsModal
        config={effectiveTicketConfig}
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        onSaveConfig={setTicketConfig}
      />

      <BatchGeneratorModal
        isOpen={isBatchOpen}
        onClose={() => setIsBatchOpen(false)}
        config={effectiveTicketConfig}
        onAddBatchTickets={handleAddBatchTickets}
      />

      <WhatsAppVerifyModal
        ticket={verifyModalTicket}
        config={effectiveTicketConfig}
        isOpen={!!verifyModalTicket}
        onClose={() => setVerifyModalTicket(null)}
        onMarkAsDelivered={handleMarkTicketDelivered}
      />
    </div>
  );
}
