import React, { useState } from 'react';
import {
  Search,
  Download,
  Trash2,
  Eye,
  FileSpreadsheet,
  AlertTriangle,
  Phone,
  CheckCircle2,
  Clock,
  FileText,
} from 'lucide-react';
import { Ticket, TicketConfig } from '../../types/ticket';
import { downloadTicketImage, downloadTicketPDF } from '../../utils/ticketCanvas';
import { exportTicketsToCSV } from '../../utils/ticketStorage';
import ActionMenu from '../ActionMenu';

interface TicketHistoryProps {
  tickets: Ticket[];
  config: TicketConfig;
  onSelectTicket: (ticket: Ticket) => void;
  onDeleteTicket: (ticketId: string) => void;
  onClearAllTickets: () => void;
  onOpenWhatsAppModal?: (ticket: Ticket) => void;
  canClearAll?: boolean;
}

export const TicketHistory: React.FC<TicketHistoryProps> = ({
  tickets,
  config,
  onSelectTicket,
  onDeleteTicket,
  onClearAllTickets,
  onOpenWhatsAppModal,
  canClearAll = true,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'delivered' | 'issued'>('all');
  const [confirmClear, setConfirmClear] = useState(false);

  const filtered = tickets.filter((t) => {
    const term = searchTerm.toLowerCase().trim();
    const matchesSearch =
      !term ||
      t.nombre.toLowerCase().includes(term) ||
      t.telefono.includes(term) ||
      t.formattedNumber.includes(term) ||
      (t.verificationCode || '').toLowerCase().includes(term);

    const matchesStatus =
      filterStatus === 'all' ||
      (filterStatus === 'delivered' && t.status === 'delivered') ||
      (filterStatus === 'issued' && t.status !== 'delivered');

    return matchesSearch && matchesStatus;
  });

  const handleDownloadPNG = async (ticket: Ticket) => {
    await downloadTicketImage(ticket, config);
  };

  const handleDownloadPDF = async (ticket: Ticket) => {
    await downloadTicketPDF(ticket, config);
  };

  const handleShare = (ticket: Ticket) => {
    if (onOpenWhatsAppModal) {
      onOpenWhatsAppModal(ticket);
    }
  };

  const buildRowActions = (ticket: Ticket) => [
    {
      id: 'view',
      label: 'Cargar en vista previa',
      icon: Eye,
      onClick: () => onSelectTicket(ticket),
    },
    {
      id: 'png',
      label: 'Descargar imagen PNG',
      icon: Download,
      onClick: () => handleDownloadPNG(ticket),
    },
    {
      id: 'pdf',
      label: 'Descargar boleto PDF',
      icon: FileText,
      onClick: () => handleDownloadPDF(ticket),
    },
    {
      id: 'delete',
      label: 'Eliminar boleto',
      icon: Trash2,
      variant: 'danger' as const,
      onClick: () => onDeleteTicket(ticket.id),
    },
  ];

  return (
    <div className="bg-white border border-amber-200/90 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col gap-4">
      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-amber-100">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-base sm:text-lg font-black text-amber-950">
              Control de Boletos Emitidos
            </h2>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-100 text-[#b45309] font-mono tabular-nums font-bold border border-amber-300">
              {tickets.length}
            </span>
          </div>
          <p className="text-xs text-amber-800/80">
            Reenvía por WhatsApp, descarga en PNG/PDF o exporta el padrón a Excel.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => exportTicketsToCSV(tickets, config)}
            disabled={tickets.length === 0}
            className="min-h-10 px-3.5 py-2 bg-[#ffb700] hover:bg-[#f5a800] text-amber-950 font-black rounded-xl text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-40 shadow-xs"
          >
            <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
            <span>Exportar Excel</span>
          </button>

          {canClearAll && tickets.length > 0 &&
            (confirmClear ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onClearAllTickets();
                    setConfirmClear(false);
                  }}
                  className="min-h-10 px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  Confirmar borrado
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="min-h-10 px-3 py-1.5 bg-slate-100 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                aria-label="Vaciar todos los boletos"
                title="Vaciar control y reiniciar al 0001"
                className="min-h-10 min-w-10 p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl cursor-pointer flex items-center justify-center"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
              </button>
            ))}
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-amber-600 pointer-events-none" aria-hidden="true" />
          <input
            type="search"
            aria-label="Buscar boletos emitidos"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar por nombre, teléfono, número o QR…"
            className="w-full min-h-10 bg-[#fffdfa] border border-amber-200 focus:border-[#ffb700] rounded-xl pl-9 pr-3.5 py-2 text-xs sm:text-sm text-amber-950 placeholder-neutral-400"
          />
        </div>

        <div className="grid grid-cols-3 sm:flex items-center gap-1 bg-amber-50/70 border border-amber-200 p-1 rounded-xl shrink-0" role="group" aria-label="Filtrar por estado">
          {[
            { id: 'all', label: `Todos (${tickets.length})` },
            { id: 'delivered', label: 'Enviados' },
            { id: 'issued', label: 'Pendientes' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterStatus(tab.id as any)}
              aria-pressed={filterStatus === tab.id}
              className={`min-h-8 px-3 py-1 rounded-lg text-xs font-bold cursor-pointer truncate ${
                filterStatus === tab.id ? 'bg-[#ffb700] text-amber-950 shadow-2xs' : 'text-amber-800 hover:text-amber-950'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Responsive List: Cards on Mobile (<md), Semantic Table on Tablet/Desktop (md+) */}
      {filtered.length === 0 ? (
        <div className="p-8 text-center text-amber-800 text-xs flex flex-col items-center gap-2 rounded-xl border border-amber-200 bg-[#fffdfa]">
          <AlertTriangle className="w-6 h-6 text-amber-500" aria-hidden="true" />
          <p>No hay boletos que coincidan con tu búsqueda.</p>
        </div>
      ) : (
        <>
          {/* Mobile Cards View */}
          <div className="md:hidden space-y-2.5 max-h-[520px] overflow-y-auto pr-0.5">
            {filtered.map((ticket) => (
              <article
                key={ticket.id}
                className="p-3.5 rounded-xl border border-amber-200/80 bg-[#fffdfa] flex flex-col gap-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono tabular-nums font-bold text-[#b45309] bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-md text-xs">
                        {config.numberPrefix}{ticket.formattedNumber}
                      </span>
                      {ticket.status === 'delivered' ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full">
                          <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                          Enviado
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full">
                          <Clock className="w-3 h-3" aria-hidden="true" />
                          Emitido
                        </span>
                      )}
                    </div>
                    <p className="font-bold text-sm text-amber-950 mt-1 truncate">{ticket.nombre}</p>
                    {ticket.telefono && (
                      <p className="text-xs font-mono text-emerald-700 mt-0.5 flex items-center gap-1">
                        <Phone className="w-3 h-3 text-[#d97706]" aria-hidden="true" />
                        {ticket.countryCode} {ticket.telefono}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleShare(ticket)}
                      aria-label={`Enviar boleto ${ticket.formattedNumber} por WhatsApp`}
                      className="min-h-10 px-3 rounded-xl bg-[#25D366] hover:bg-[#1ebe5d] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <i className="fa-brands fa-whatsapp text-sm" aria-hidden="true" />
                      <span>WhatsApp</span>
                    </button>
                    <ActionMenu
                      compact
                      ariaLabel={`Más acciones para boleto ${ticket.formattedNumber}`}
                      items={buildRowActions(ticket)}
                    />
                  </div>
                </div>
              </article>
            ))}
          </div>

          {/* Tablet / Desktop Table View */}
          <div
            role="region"
            aria-label="Tabla de boletos emitidos"
            tabIndex={0}
            className="hidden md:block overflow-x-auto max-h-[460px] overflow-y-auto rounded-xl border border-amber-200 bg-[#fffdfa]"
          >
            <table className="w-full text-left text-xs text-amber-950">
              <thead className="bg-amber-100 text-amber-900 uppercase text-[10px] font-black tracking-wider sticky top-0 border-b border-amber-200 z-10">
                <tr>
                  <th scope="col" className="py-3 px-3">Boleto</th>
                  <th scope="col" className="py-3 px-3">Participante</th>
                  <th scope="col" className="py-3 px-3">WhatsApp</th>
                  <th scope="col" className="py-3 px-3 hidden lg:table-cell">Código QR</th>
                  <th scope="col" className="py-3 px-3">Estado</th>
                  <th scope="col" className="py-3 px-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-amber-100 font-sans">
                {filtered.map((ticket) => (
                  <tr key={ticket.id} className="hover:bg-amber-50/70">
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span className="font-mono tabular-nums font-bold text-[#b45309] bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-md text-xs">
                        {config.numberPrefix}{ticket.formattedNumber}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-bold text-amber-950 max-w-[240px] truncate">
                      {ticket.nombre}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap font-mono tabular-nums">
                      {ticket.telefono ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                          <Phone className="w-3 h-3 text-[#d97706]" aria-hidden="true" />
                          {ticket.countryCode} {ticket.telefono}
                        </span>
                      ) : (
                        <span className="text-neutral-400">—</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap font-mono text-[11px] text-slate-500 hidden lg:table-cell">
                      {ticket.verificationCode || '—'}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      {ticket.status === 'delivered' ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full">
                          <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                          Enviado
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full">
                          <Clock className="w-3 h-3" aria-hidden="true" />
                          Emitido
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleShare(ticket)}
                          aria-label={`Enviar boleto ${ticket.formattedNumber} por WhatsApp`}
                          className="min-h-9 px-2.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <i className="fa-brands fa-whatsapp text-sm text-[#25D366]" aria-hidden="true" />
                          <span>WhatsApp</span>
                        </button>
                        <ActionMenu
                          compact
                          ariaLabel={`Más acciones para boleto ${ticket.formattedNumber}`}
                          items={buildRowActions(ticket)}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};
