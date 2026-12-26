import React, { useRef, useState } from 'react';
import {
  Sparkles,
  Check,
  Users,
  Sliders,
  RotateCcw,
  Gift,
  ArrowRight,
  Ticket as TicketIcon,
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

  return (
    <div className="w-full space-y-5 sm:space-y-6 pb-8">
      {/* Header Toolbar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div
            className="w-11 h-11 rounded-2xl flex items-center justify-center text-white shadow-sm shrink-0"
            style={{ backgroundColor: customization.primaryColor }}
          >
            <TicketIcon className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900">Emisión de Boletos</h2>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 font-bold border border-amber-300">
                {tickets.length} emitidos
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-500">
              Correlativo atómico en servidor con QR verificable y sincronización automática con Participantes.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.xlsx,.xls,.json"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={isImporting}
            className="px-3 py-2 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
            title="Importar boletos emitidos previamente desde CSV, Excel o JSON"
          >
            <Upload className="w-4 h-4 text-emerald-700" />
            <span>{isImporting ? 'Importando...' : 'Importar CSV / Excel'}</span>
          </button>

          <button
            onClick={() => setIsBatchOpen(true)}
            className="px-3 py-2 bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-950 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
          >
            <Users className="w-4 h-4 text-amber-700" />
            <span>Emisión por Lote</span>
          </button>

          {!isOperator && prizes.length > 0 && (
            <button
              onClick={handleSyncPrizesFromRaffle}
              className="px-3 py-2 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
              title="Copiar los primeros 3 premios de la pestaña Premios al diseño del boleto"
            >
              <Gift className="w-4 h-4" />
              <span>Usar Premios del Sorteo</span>
            </button>
          )}

          {!isOperator && (
            <button
              onClick={() => setIsSettingsOpen(true)}
              className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
            >
              <Sliders className="w-4 h-4" />
              <span>Diseño del Boleto</span>
            </button>
          )}

          {!isOperator && (
            <button
              onClick={handleResetTo0001}
              className="px-2.5 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-600 rounded-xl text-xs font-semibold flex items-center gap-1 transition cursor-pointer"
              title="Reiniciar numeración correlativa al 0001"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>0001</span>
            </button>
          )}

          {!isOperator && tickets.length > 0 && onNextStep && (
            <button
              onClick={onNextStep}
              className="px-3.5 py-2 rounded-xl text-white text-xs font-bold flex items-center gap-1.5 shadow-xs hover:opacity-95 transition cursor-pointer"
              style={{ backgroundColor: customization.primaryColor }}
            >
              <span>Ver Participantes</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Friendly Success Notification Banner */}
      {lastEmittedNotification && (
        <div className="p-3 sm:p-4 bg-white border border-amber-300 rounded-2xl flex flex-wrap items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
              <Check className="w-4 h-4 stroke-[3]" />
            </div>
            <div className="text-xs sm:text-sm">
              <p className="font-extrabold text-amber-950">
                ¡Boleto guardado con QR!{' '}
                <span className="font-mono text-[#b45309] font-black">
                  {ticketConfig.numberPrefix}
                  {lastEmittedNotification.formattedNumber}
                </span>
                {lastEmittedNotification.verificationCode && (
                  <span className="ml-2 text-[11px] font-mono bg-amber-100 px-2 py-0.5 rounded text-amber-900">
                    {lastEmittedNotification.verificationCode}
                  </span>
                )}
              </p>
              <p className="text-amber-800 text-xs">
                Participante: <strong className="text-amber-950">{lastEmittedNotification.nombre}</strong> • Ya está registrado en el servidor.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setVerifyModalTicket(lastEmittedNotification)}
              className="px-3 py-1.5 bg-[#ffb700] hover:bg-[#f5a800] text-amber-950 rounded-xl text-xs font-black transition cursor-pointer shadow-xs"
            >
              Enviar por WhatsApp
            </button>
            <button
              onClick={() => downloadTicketPDF(lastEmittedNotification, ticketConfig)}
              className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 rounded-xl text-xs font-bold transition cursor-pointer"
            >
              PDF
            </button>
            <button
              onClick={() => setLastEmittedNotification(null)}
              className="p-1 text-neutral-400 hover:text-neutral-700 rounded text-xs cursor-pointer"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Side-by-Side Form & Live Ticket Preview */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        <div className="lg:col-span-5 w-full">
          <TicketForm
            currentData={formData}
            onChangeData={setFormData}
            currentNumber={ticketConfig.nextNumber}
            config={ticketConfig}
            onUpdateConfig={setTicketConfig}
            onSaveTicketAndNext={handleSaveTicketAndNext}
            onResetFields={handleResetFields}
          />

          <div className="mt-2 text-right">
            <button
              onClick={handleLoadSampleData}
              className="text-[11px] text-[#b45309] hover:underline inline-flex items-center gap-1 cursor-pointer transition font-semibold"
            >
              <Sparkles className="w-3 h-3 text-[#ffb700]" />
              <span>Rellenar con datos de prueba</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-7 w-full">
          <TicketPreview
            currentTicket={previewTicket}
            config={ticketConfig}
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
          config={ticketConfig}
          onSelectTicket={handleSelectTicketFromHistory}
          onDeleteTicket={handleDeleteTicket}
          onClearAllTickets={handleClearAllTickets}
          onOpenWhatsAppModal={(t) => setVerifyModalTicket(t)}
        />
      </section>

      {/* Modals */}
      <TicketSettingsModal
        config={ticketConfig}
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        onSaveConfig={setTicketConfig}
      />

      <BatchGeneratorModal
        isOpen={isBatchOpen}
        onClose={() => setIsBatchOpen(false)}
        config={ticketConfig}
        onAddBatchTickets={handleAddBatchTickets}
      />

      <WhatsAppVerifyModal
        ticket={verifyModalTicket}
        config={ticketConfig}
        isOpen={!!verifyModalTicket}
        onClose={() => setVerifyModalTicket(null)}
        onMarkAsDelivered={handleMarkTicketDelivered}
      />
    </div>
  );
}
