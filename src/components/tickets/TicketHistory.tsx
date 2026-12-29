import React, { useDeferredValue, useMemo, useState } from 'react';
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
  ChevronLeft,
  ChevronRight,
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
  const deferredSearchTerm = useDeferredValue(searchTerm);
  const [filterStatus, setFilterStatus] = useState<'all' | 'delivered' | 'issued'>('all');
  const [confirmClear, setConfirmClear] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(25);

  const filtered = useMemo(() => {
    const term = deferredSearchTerm.toLowerCase().trim();
    return tickets.filter((t) => {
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
  }, [tickets, deferredSearchTerm, filterStatus]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / itemsPerPage));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * itemsPerPage;
  const paginatedTickets = useMemo(
    () => filtered.slice(startIndex, startIndex + itemsPerPage),
    [filtered, startIndex, itemsPerPage]
  );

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
    <div className="clay-card p-4 sm:p-5 flex flex-col gap-4">
      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#F0E6DF]">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-base sm:text-lg font-extrabold text-[var(--text-main)]">
              Control de Boletos Emitidos
            </h2>
            <span className="clay-badge-primary text-xs px-2.5 py-0.5 font-mono tabular-nums">
              {tickets.length}
            </span>
          </div>
          <p className="text-xs text-[#7C6E65] mt-0.5">
            Reenvía por WhatsApp, descarga en PNG/PDF o exporta el padrón a Excel.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => exportTicketsToCSV(tickets, config)}
            disabled={tickets.length === 0}
            className="clay-btn-primary min-h-10 px-4 py-2 text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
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
                  className="min-h-10 px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-2xl text-xs font-bold cursor-pointer"
                >
                  Confirmar borrado
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="clay-btn-neutral min-h-10 px-3 py-1.5 text-xs cursor-pointer"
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
                className="min-h-10 min-w-10 p-2 text-[#A6978D] hover:text-rose-600 hover:bg-rose-50 rounded-2xl cursor-pointer flex items-center justify-center"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
              </button>
            ))}
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#A6978D] pointer-events-none" aria-hidden="true" />
          <input
            type="search"
            aria-label="Buscar boletos emitidos"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar por nombre, teléfono, número o QR…"
            className="clay-input w-full min-h-10 pl-9 pr-3.5 py-2 text-xs sm:text-sm"
          />
        </div>

        <div className="grid grid-cols-3 sm:flex items-center gap-1 bg-[#FAF6F3] border border-[#F0E6DF] p-1 rounded-2xl shrink-0" role="group" aria-label="Filtrar por estado">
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
              className={`min-h-8 px-3 py-1 rounded-xl text-xs font-bold cursor-pointer truncate ${
                filterStatus === tab.id ? 'text-white' : 'text-[#6B5D54] hover:text-[var(--text-main)]'
              }`}
              style={
                filterStatus === tab.id
                  ? {
                      backgroundColor: 'var(--color-primary)',
                      boxShadow: '0 4px 10px -2px var(--color-primary-shadow)',
                    }
                  : undefined
              }
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Responsive List: Soft Clay Cards on Mobile (<md), Soft Spaced Table on Tablet/Desktop (md+) */}
      {filtered.length === 0 ? (
        <div className="p-8 text-center text-[#7C6E65] text-xs flex flex-col items-center gap-2 rounded-2xl border border-[#F0E6DF] bg-[#FAF6F3]">
          <AlertTriangle className="w-6 h-6" style={{ color: 'var(--color-primary)' }} aria-hidden="true" />
          <p>No hay boletos que coincidan con tu búsqueda.</p>
        </div>
      ) : (
        <>
          {/* Mobile Cards View (Paginated: max 25 items in DOM) */}
          <div className="md:hidden space-y-2.5 max-h-[520px] overflow-y-auto pr-0.5">
            {paginatedTickets.map((ticket) => (
              <article
                key={ticket.id}
                className="p-3.5 rounded-2xl border border-[#F0E6DF] bg-[#FAF6F3]/60 flex flex-col gap-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="clay-badge-primary font-mono tabular-nums px-2.5 py-0.5 text-xs">
                        {config.numberPrefix}{ticket.formattedNumber}
                      </span>
                      {ticket.status === 'delivered' ? (
                        <span className="clay-badge-mint inline-flex items-center gap-1 text-[11px] px-2.5 py-0.5">
                          <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                          Enviado
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#7C6E65] bg-white border border-[#F0E6DF] px-2.5 py-0.5 rounded-full">
                          <Clock className="w-3 h-3" aria-hidden="true" />
                          Emitido
                        </span>
                      )}
                    </div>
                    <p className="font-bold text-sm text-[var(--text-main)] mt-1 truncate">{ticket.nombre}</p>
                    {ticket.telefono && (
                      <p className="text-xs font-mono text-emerald-700 mt-0.5 flex items-center gap-1">
                        <Phone className="w-3 h-3" style={{ color: 'var(--color-primary)' }} aria-hidden="true" />
                        {ticket.countryCode} {ticket.telefono}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleShare(ticket)}
                      aria-label={`Enviar boleto ${ticket.formattedNumber} por WhatsApp`}
                      className="min-h-10 px-3 rounded-full bg-[#25D366] hover:bg-[#1ebe5d] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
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

          {/* Tablet / Desktop Table View (Paginated: max 25 rows in DOM) */}
          <div
            role="region"
            aria-label="Tabla de boletos emitidos"
            tabIndex={0}
            className="hidden md:block overflow-x-auto max-h-[460px] overflow-y-auto rounded-2xl border border-[#F0E6DF] bg-white"
          >
            <table className="w-full text-left text-xs text-[var(--text-main)]">
              <thead className="bg-[#FAF6F3] text-[#7C6E65] uppercase text-[10px] font-extrabold tracking-wider sticky top-0 border-b border-[#F0E6DF] z-10">
                <tr>
                  <th scope="col" className="py-3.5 px-4">Boleto</th>
                  <th scope="col" className="py-3.5 px-4">Participante</th>
                  <th scope="col" className="py-3.5 px-4">WhatsApp</th>
                  <th scope="col" className="py-3.5 px-4 hidden lg:table-cell">Código QR</th>
                  <th scope="col" className="py-3.5 px-4">Estado</th>
                  <th scope="col" className="py-3.5 px-4 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F7F0EA] font-sans">
                {paginatedTickets.map((ticket) => (
                  <tr key={ticket.id} className="clay-row-hover">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="clay-badge-primary font-mono tabular-nums px-2.5 py-0.5 text-xs">
                        {config.numberPrefix}{ticket.formattedNumber}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-bold text-[var(--text-main)] max-w-[240px] truncate">
                      {ticket.nombre}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap font-mono tabular-nums">
                      {ticket.telefono ? (
                        <span className="inline-flex items-center gap-1.5 text-emerald-700 font-semibold">
                          <Phone className="w-3 h-3" style={{ color: 'var(--color-primary)' }} aria-hidden="true" />
                          {ticket.countryCode} {ticket.telefono}
                        </span>
                      ) : (
                        <span className="text-[#A6978D]">—</span>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap font-mono text-[11px] text-[#7C6E65] hidden lg:table-cell">
                      {ticket.verificationCode || '—'}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {ticket.status === 'delivered' ? (
                        <span className="clay-badge-mint inline-flex items-center gap-1 text-[11px] px-2.5 py-0.5">
                          <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                          Enviado
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#7C6E65] bg-[#FAF6F3] border border-[#F0E6DF] px-2.5 py-0.5 rounded-full">
                          <Clock className="w-3 h-3" aria-hidden="true" />
                          Emitido
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleShare(ticket)}
                          aria-label={`Enviar boleto ${ticket.formattedNumber} por WhatsApp`}
                          className="min-h-9 px-3 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-bold inline-flex items-center gap-1.5 cursor-pointer"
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

          {/* Pagination Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-[#7C6E65]">
            <div className="flex items-center gap-2">
              <span className="tabular-nums">
                Mostrando <strong className="text-[var(--text-main)]">{startIndex + 1}</strong>–
                <strong className="text-[var(--text-main)]">
                  {Math.min(startIndex + itemsPerPage, filtered.length)}
                </strong>{' '}
                de <strong className="text-[var(--text-main)]">{filtered.length}</strong>
              </span>
              <select
                aria-label="Boletos por página"
                value={itemsPerPage}
                onChange={(e) => {
                  setItemsPerPage(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="clay-input px-2 py-1 text-xs font-bold cursor-pointer"
              >
                <option value={15}>15 / pág.</option>
                <option value={25}>25 / pág.</option>
                <option value={50}>50 / pág.</option>
                <option value={100}>100 / pág.</option>
              </select>
            </div>

            {totalPages > 1 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={safePage <= 1}
                  className="clay-btn-neutral min-h-8 px-2.5 py-1 text-xs inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Anterior</span>
                </button>
                <span className="px-2 font-mono font-bold text-[var(--text-main)] tabular-nums">
                  {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={safePage >= totalPages}
                  className="clay-btn-neutral min-h-8 px-2.5 py-1 text-xs inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                >
                  <span className="hidden sm:inline">Siguiente</span>
                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
