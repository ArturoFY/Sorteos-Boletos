import React, { useState } from 'react';
import { 
  Search, Download, Trash2, Eye, FileSpreadsheet, 
  MessageCircle, AlertTriangle, Phone, Copy, Check, CheckCircle2, Clock, FileText 
} from 'lucide-react';
import { Ticket, TicketConfig } from '../../types/ticket';
import { downloadTicketImage, downloadTicketPDF, copyTicketImageToClipboard } from '../../utils/ticketCanvas';
import { exportTicketsToCSV } from '../../utils/ticketStorage';

interface TicketHistoryProps {
  tickets: Ticket[];
  config: TicketConfig;
  onSelectTicket: (ticket: Ticket) => void;
  onDeleteTicket: (ticketId: string) => void;
  onClearAllTickets: () => void;
  onOpenWhatsAppModal?: (ticket: Ticket) => void;
}

export const TicketHistory: React.FC<TicketHistoryProps> = ({
  tickets,
  config,
  onSelectTicket,
  onDeleteTicket,
  onClearAllTickets,
  onOpenWhatsAppModal,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'delivered' | 'issued'>('all');
  const [confirmClear, setConfirmClear] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filtered = tickets.filter((t) => {
    const term = searchTerm.toLowerCase().trim();
    const matchesSearch =
      !term ||
      t.nombre.toLowerCase().includes(term) ||
      t.telefono.includes(term) ||
      t.formattedNumber.includes(term);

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

  const handleCopyImage = async (ticket: Ticket) => {
    const ok = await copyTicketImageToClipboard(ticket, config);
    if (ok) {
      setCopiedId(ticket.id);
      setTimeout(() => setCopiedId(null), 2500);
    } else {
      await downloadTicketImage(ticket, config);
    }
  };

  const handleShare = (ticket: Ticket) => {
    if (onOpenWhatsAppModal) {
      onOpenWhatsAppModal(ticket);
    }
  };

  return (
    <div className="bg-white border border-amber-200/90 rounded-2xl p-4 sm:p-6 shadow-sm flex flex-col gap-3.5 sm:gap-4">
      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-amber-100">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base sm:text-lg font-black text-amber-950">
              Control de Boletos Emitidos
            </h2>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-100 text-[#b45309] font-mono font-bold border border-amber-300">
              {tickets.length} participantes
            </span>
          </div>
          <p className="text-xs text-amber-800/80">
            Historial de boletos asignados con reenvío y exportación a Excel / PDF.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Export to CSV / Excel */}
          <button
            onClick={() => exportTicketsToCSV(tickets, config)}
            disabled={tickets.length === 0}
            className="px-3 py-1.5 sm:px-3.5 sm:py-2 bg-[#ffb700] hover:bg-[#f5a800] text-amber-950 font-black rounded-xl text-xs flex items-center gap-1.5 transition cursor-pointer disabled:opacity-40 shadow-xs"
            title="Exportar a Excel para control permanente"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Exportar Excel</span>
          </button>

          {/* Clear all */}
          {tickets.length > 0 && (
            confirmClear ? (
              <div className="flex items-center gap-1">
                <button
                  onClick={() => {
                    onClearAllTickets();
                    setConfirmClear(false);
                  }}
                  className="px-2.5 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-bold cursor-pointer"
                >
                  ¿Borrar todo y reiniciar al 0001?
                </button>
                <button
                  onClick={() => setConfirmClear(false)}
                  className="px-2 py-1.5 bg-neutral-200 text-neutral-800 rounded-lg text-xs cursor-pointer font-medium"
                >
                  Cancelar
                </button>
              </div>
            ) : (
              <button
                onClick={() => setConfirmClear(true)}
                className="p-2 text-neutral-400 hover:text-red-600 hover:bg-red-50 rounded-lg text-xs transition cursor-pointer"
                title="Vaciar control y reiniciar al 0001"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )
          )}
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3.5 top-3 text-amber-600" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar por nombres, teléfono o número (ej. 0001)..."
            className="w-full bg-[#fffdfa] border border-amber-200 focus:border-[#ffb700] rounded-xl pl-9 pr-3.5 py-2 text-xs sm:text-sm text-amber-950 placeholder-neutral-400 outline-none"
          />
        </div>

        <div className="flex items-center gap-1 bg-amber-50/70 border border-amber-200 p-1 rounded-xl shrink-0">
          <button
            onClick={() => setFilterStatus('all')}
            className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
              filterStatus === 'all' ? 'bg-[#ffb700] text-amber-950' : 'text-amber-800 hover:text-amber-950'
            }`}
          >
            Todos ({tickets.length})
          </button>
          <button
            onClick={() => setFilterStatus('delivered')}
            className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
              filterStatus === 'delivered' ? 'bg-[#ffb700] text-amber-950' : 'text-amber-800 hover:text-amber-950'
            }`}
          >
            Enviados
          </button>
          <button
            onClick={() => setFilterStatus('issued')}
            className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
              filterStatus === 'issued' ? 'bg-[#ffb700] text-amber-950' : 'text-amber-800 hover:text-amber-950'
            }`}
          >
            Pendientes
          </button>
        </div>
      </div>

      {/* Control List (Optimized for Mobile, Tablet and Desktop) */}
      <div className="overflow-x-auto max-h-[460px] overflow-y-auto rounded-xl border border-amber-200 bg-[#fffdfa]">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-amber-800 text-xs flex flex-col items-center gap-2">
            <AlertTriangle className="w-6 h-6 text-amber-500" />
            <p>No hay boletos que coincidan con la búsqueda.</p>
          </div>
        ) : (
          <table className="w-full text-left text-xs text-amber-950">
            <thead className="bg-amber-100/70 text-amber-900 uppercase text-[10px] font-black tracking-wider sticky top-0 backdrop-blur-xs border-b border-amber-200">
              <tr>
                <th className="py-2.5 px-3">Boleto</th>
                <th className="py-2.5 px-3">Participante</th>
                <th className="py-2.5 px-3">WhatsApp</th>
                <th className="py-2.5 px-3 hidden sm:table-cell">Fecha</th>
                <th className="py-2.5 px-3">Estado</th>
                <th className="py-2.5 px-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-amber-100 font-sans">
              {filtered.map((ticket) => (
                <tr
                  key={ticket.id}
                  className="hover:bg-amber-50/70 transition-colors"
                >
                  {/* Number */}
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <span className="font-mono font-bold text-[#b45309] bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-md text-xs">
                      {config.numberPrefix}{ticket.formattedNumber}
                    </span>
                  </td>

                  {/* Name */}
                  <td className="py-2.5 px-3 font-bold text-amber-950">
                    <span>{ticket.nombre}</span>
                  </td>

                  {/* Phone */}
                  <td className="py-2.5 px-3 whitespace-nowrap font-mono">
                    {ticket.telefono ? (
                      <span className="flex items-center gap-1 text-emerald-700 font-semibold">
                        <Phone className="w-3 h-3 text-[#ffb700]" />
                        {ticket.countryCode} {ticket.telefono}
                      </span>
                    ) : (
                      <span className="text-neutral-400">—</span>
                    )}
                  </td>

                  {/* Date (hidden on narrow screens) */}
                  <td className="py-2.5 px-3 whitespace-nowrap text-[11px] text-amber-800 hidden sm:table-cell">
                    {new Date(ticket.createdAt).toLocaleDateString('es-ES', {
                      day: '2-digit',
                      month: '2-digit',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </td>

                  {/* Status */}
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    {ticket.status === 'delivered' ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full">
                        <CheckCircle2 className="w-3 h-3" />
                        Enviado
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full">
                        <Clock className="w-3 h-3" />
                        Emitido
                      </span>
                    )}
                  </td>

                  {/* Actions */}
                  <td className="py-2.5 px-3 text-right whitespace-nowrap">
                    <div className="flex items-center justify-end gap-1">
                      {/* View in Preview */}
                      <button
                        onClick={() => onSelectTicket(ticket)}
                        className="p-1.5 hover:bg-amber-100 text-amber-800 hover:text-amber-950 rounded-lg transition cursor-pointer"
                        title="Ver boleto"
                      >
                        <Eye className="w-4 h-4" />
                      </button>

                      {/* Download PDF */}
                      <button
                        onClick={() => handleDownloadPDF(ticket)}
                        className="p-1.5 hover:bg-amber-100 text-amber-800 hover:text-amber-950 rounded-lg transition cursor-pointer"
                        title="Descargar PDF"
                      >
                        <FileText className="w-4 h-4 text-[#d97706]" />
                      </button>

                      {/* Download PNG */}
                      <button
                        onClick={() => handleDownloadPNG(ticket)}
                        className="p-1.5 hover:bg-amber-100 text-amber-800 hover:text-amber-950 rounded-lg transition cursor-pointer"
                        title="Descargar PNG"
                      >
                        <Download className="w-4 h-4 text-[#ffb700]" />
                      </button>

                      {/* WhatsApp modal */}
                      <button
                        onClick={() => handleShare(ticket)}
                        className="p-1.5 hover:bg-emerald-100 text-emerald-700 rounded-lg transition cursor-pointer"
                        title="Enviar por WhatsApp"
                      >
                        <MessageCircle className="w-4 h-4" />
                      </button>

                      {/* Delete */}
                      <button
                        onClick={() => onDeleteTicket(ticket.id)}
                        className="p-1.5 hover:bg-red-100 text-neutral-400 hover:text-red-700 rounded-lg transition cursor-pointer"
                        title="Eliminar registro"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
