import React, { useState, useMemo } from 'react';
import { RaffleConfig, Customization, WinnerRecord, Participant, Prize } from '../types';
import { 
  AlertTriangle, 
  X, 
  RefreshCw,
  Search,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  UserMinus,
  Loader2,
} from 'lucide-react';
import Papa from 'papaparse';
import { useNotification } from '../context/NotificationContext';
import { getParticipantName, NAME_ALIASES, normalizeHeader } from '../utils/participantHelpers';
import {
  generateCorporateCertificateImage,
  generateCorporateCertificatePdf,
  generateCorporateCertificatePdfBlob,
  generateCorporateMinutesPdf,
} from '../utils/pdfExport';

interface HistoryViewProps {
  winners: WinnerRecord[];
  setWinners: React.Dispatch<React.SetStateAction<WinnerRecord[]>>;
  config: RaffleConfig;
  customization: Customization;
  rawParticipants: Participant[];
  columns: string[];
  setRawParticipants?: React.Dispatch<React.SetStateAction<Participant[]>>;
  tenantName?: string;
  sessionName?: string;
  prizes?: Prize[];
  canShare?: boolean;
  canExport?: boolean;
  canDelete?: boolean;
}

function extractWinnerPhone(participant: Participant): string {
  const phoneKeyPattern = /(tel[eé]fono|celular|whatsapp|m[oó]vil|phone|fono|contacto)/i;
  for (const [key, val] of Object.entries(participant || {})) {
    if (key.startsWith('_') || !val) continue;
    if (phoneKeyPattern.test(key)) {
      const digits = String(val).replace(/\D/g, '');
      if (digits.length === 9 && digits.startsWith('9')) {
        return `51${digits}`;
      }
      if (digits.length >= 8) {
        return digits;
      }
    }
  }
  return '';
}

function triggerBlobDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export default function HistoryView({ 
  winners, 
  setWinners, 
  config, 
  customization, 
  rawParticipants, 
  columns,
  setRawParticipants,
  tenantName,
  sessionName,
  prizes = [],
  canShare = true,
  canExport = true,
  canDelete = true,
}: HistoryViewProps) {
  const { success, error, info, confirm } = useNotification();
  // Removal modal state
  const [selectedWinnerIndex, setSelectedWinnerIndex] = useState<number | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  // WhatsApp Certificate Share Modal state
  const [whatsAppWinner, setWhatsAppWinner] = useState<WinnerRecord | null>(null);
  const [waPhone, setWaPhone] = useState('');
  const [waMessage, setWaMessage] = useState('');
  const [waPreviewUrl, setWaPreviewUrl] = useState<string | null>(null);
  const [waImageBlob, setWaImageBlob] = useState<Blob | null>(null);
  const [waImageFileName, setWaImageFileName] = useState('certificado.png');
  const [isPreparingWa, setIsPreparingWa] = useState(false);
  const [isSendingWaPdf, setIsSendingWaPdf] = useState(false);

  // Search and Pagination state
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState<number>(10);

  const getDisplayData = (data: any, isSensitive: boolean, maskedData?: string) => {
    if (isSensitive && maskedData) return maskedData;
    if (data !== undefined && data !== null && String(data).trim() !== '') return String(data);
    return '-';
  };

  const getUnencryptedParticipant = (winner: WinnerRecord) => {
    const raw = rawParticipants.find(p => p._id === winner.participant._id);
    return raw || winner.participant;
  };

  // Derive accurate columns that strictly belong to the actual winners' participant data
  const tableColumns = useMemo(() => {
    const allWinnerKeys = new Set<string>();
    winners.forEach(w => {
      const raw = getUnencryptedParticipant(w);
      Object.keys(raw || {}).forEach(k => {
        if (!k.startsWith('_')) allWinnerKeys.add(k);
      });
      Object.keys(w.participant || {}).forEach(k => {
        if (!k.startsWith('_')) allWinnerKeys.add(k);
      });
    });

    const isNameCol = (c: string) => {
      const norm = normalizeHeader(c);
      return NAME_ALIASES.some(alias => normalizeHeader(alias) === norm || norm.includes(normalizeHeader(alias)));
    };

    const secondaryKeys = Array.from(allWinnerKeys).filter(k => !isNameCol(k));
    const selectedSecondary = config.selectedColumns.filter(c => secondaryKeys.includes(c));
    const activeSecondary = selectedSecondary.length > 0 ? selectedSecondary : secondaryKeys;

    return ['Participante', ...activeSecondary];
  }, [winners, columns, config.selectedColumns, rawParticipants]);

  // Filter winners while keeping track of their original index in `winners`
  const indexedFilteredWinners = useMemo(() => {
    const withIndex = winners.map((winner, originalIndex) => ({
      winner,
      originalIndex,
    }));

    const q = searchQuery.trim().toLowerCase();
    if (!q) return withIndex;

    return withIndex.filter(({ winner }) => {
      const rawP = getUnencryptedParticipant(winner);
      const name = getParticipantName(rawP).toLowerCase();
      const prizeName = (winner.prize?.name || '').toLowerCase();
      const matchesSecondary = tableColumns.some(col => {
        if (col === 'Participante') return false;
        const val = String(rawP[col] ?? winner.participant[col] ?? '').toLowerCase();
        return val.includes(q);
      });
      return name.includes(q) || prizeName.includes(q) || matchesSecondary;
    });
  }, [winners, searchQuery, rawParticipants, tableColumns]);

  const totalPages = Math.max(1, Math.ceil(indexedFilteredWinners.length / itemsPerPage));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const startIndex = (safeCurrentPage - 1) * itemsPerPage;
  const paginatedWinners = indexedFilteredWinners.slice(startIndex, startIndex + itemsPerPage);

  const handleRemoveWinner = (index: number, deleteFromParticipants: boolean) => {
    const winnerToRemove = winners[index];
    if (!winnerToRemove) return;

    setWinners(prev => prev.filter((_, idx) => idx !== index));

    if (deleteFromParticipants && setRawParticipants && winnerToRemove.participant?._id) {
      setRawParticipants(prev => prev.filter(p => p._id !== winnerToRemove.participant._id));
      success('Ganador anulado y participante descalificado del sorteo.');
    } else {
      success('Ganador quitado. El participante ahora vuelve a estar disponible para el sorteo.');
    }

    setSelectedWinnerIndex(null);
  };

  const exportPDF = async () => {
    if (isExportingPdf) return;
    setIsExportingPdf(true);
    try {
      await generateCorporateMinutesPdf({
        winners,
        customization,
        tenantName,
        sessionName,
        tableColumns,
        getUnencryptedParticipant,
      });
      success('Acta oficial corporativa generada en PDF.');
    } catch {
      error('No se pudo generar el Acta en PDF.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const exportCSV = () => {
    const csvData = winners.map((w, index) => {
      const rawP = getUnencryptedParticipant(w);
      const row: any = {
        Sorteo_Num: index + 1,
        Fecha: new Date(w.date).toLocaleString(),
        Premio: w.prize.name,
        Participante: getParticipantName(rawP),
      };
      
      tableColumns.filter(c => c !== 'Participante').forEach(col => {
        const val = rawP[col] !== undefined ? rawP[col] : (w.participant[col] || '');
        row[col] = String(val || '');
      });
      
      return row;
    });

    const csv = Papa.unparse(csvData);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `ganadores-sorteo-${new Date().getTime()}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const exportCertificate = async (winner: WinnerRecord) => {
    try {
      const matchedPrize = prizes.find((p) => p.id === winner.prize?.id);
      await generateCorporateCertificatePdf({
        winner,
        customization,
        tenantName,
        sessionName,
        prizeImageUrl: winner.prize?.imageUrl || matchedPrize?.imageUrl || null,
        getUnencryptedParticipant,
      });
      success('Certificado corporativo descargado en PDF.');
    } catch {
      error('No se pudo generar el certificado PDF.');
    }
  };

  const openWhatsAppModal = async (winner: WinnerRecord) => {
    const rawP = getUnencryptedParticipant(winner);
    const winnerName = getParticipantName(rawP) || 'Participante';
    const detectedPhone = extractWinnerPhone(rawP);
    const companyText = tenantName ? ` de *${tenantName}*` : '';
    const eventText = sessionName ? ` (${sessionName})` : '';

    setWhatsAppWinner(winner);
    setWaPhone(detectedPhone);
    setWaMessage(
      `🎉 ¡Muchas felicidades *${winnerName}*!\n\nHas resultado ganador(a) del premio *${winner.prize.name}* en el sorteo${companyText}${eventText}.\n\nTe compartimos tu certificado oficial de ganador. 🏆✨`
    );
    setWaPreviewUrl(null);
    setWaImageBlob(null);
    setIsPreparingWa(true);

    try {
      const matchedPrize = prizes.find((p) => p.id === winner.prize?.id);
      const img = await generateCorporateCertificateImage({
        winner,
        customization,
        tenantName,
        sessionName,
        prizeImageUrl: winner.prize?.imageUrl || matchedPrize?.imageUrl || null,
        getUnencryptedParticipant,
      });
      setWaPreviewUrl(img.dataUrl);
      setWaImageBlob(img.blob);
      setWaImageFileName(img.fileName);
    } catch {
      error('No se pudo generar la vista previa del certificado en imagen.');
    } finally {
      setIsPreparingWa(false);
    }
  };

  const openWhatsAppChatUrl = (phoneRaw: string, message: string) => {
    const digits = phoneRaw.replace(/\D/g, '');
    const normalizedPhone = digits.length === 9 && digits.startsWith('9') ? `51${digits}` : digits;
    const encodedText = encodeURIComponent(message);
    const url = normalizedPhone
      ? `https://wa.me/${normalizedPhone}?text=${encodedText}`
      : `https://wa.me/?text=${encodedText}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleSendWhatsAppImage = async () => {
    if (!waImageBlob) return;
    const file = new File([waImageBlob], waImageFileName, { type: 'image/png' });

    // Mobile / native share sheet supports attaching the PNG directly into WhatsApp
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [file] })
    ) {
      try {
        await navigator.share({
          title: 'Certificado de Ganador',
          text: waMessage,
          files: [file],
        });
        success('Certificado compartido correctamente.');
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
      }
    }

    // Desktop / fallback: download PNG immediately + open WhatsApp chat with message
    triggerBlobDownload(waImageBlob, waImageFileName);
    openWhatsAppChatUrl(waPhone, waMessage);
    info('Imagen PNG descargada. Solo arrástrala o adjúntala en el chat de WhatsApp que se abrió.');
  };

  const handleSendWhatsAppPdf = async () => {
    if (!whatsAppWinner || isSendingWaPdf) return;
    setIsSendingWaPdf(true);
    try {
      const matchedPrize = prizes.find((p) => p.id === whatsAppWinner.prize?.id);
      const { blob, fileName } = await generateCorporateCertificatePdfBlob({
        winner: whatsAppWinner,
        customization,
        tenantName,
        sessionName,
        prizeImageUrl: whatsAppWinner.prize?.imageUrl || matchedPrize?.imageUrl || null,
        getUnencryptedParticipant,
      });

      const file = new File([blob], fileName, { type: 'application/pdf' });
      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] })
      ) {
        try {
          await navigator.share({
            title: 'Certificado de Ganador (PDF)',
            text: waMessage,
            files: [file],
          });
          success('Certificado PDF compartido correctamente.');
          return;
        } catch (err: any) {
          if (err?.name === 'AbortError') return;
        }
      }

      triggerBlobDownload(blob, fileName);
      openWhatsAppChatUrl(waPhone, waMessage);
      info('Certificado PDF descargado. Adjúntalo en el chat de WhatsApp que se abrió.');
    } catch {
      error('No se pudo generar el certificado PDF para WhatsApp.');
    } finally {
      setIsSendingWaPdf(false);
    }
  };

  const selectedWinner = selectedWinnerIndex !== null ? winners[selectedWinnerIndex] : null;

  const uniquePrizesWon = useMemo(() => {
    return new Set(winners.map((w) => w.prize?.id || w.prize?.name)).size;
  }, [winners]);

  const lastWinnerTime = winners.length > 0
    ? new Date(winners[winners.length - 1].date).toLocaleTimeString('es-PE', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : '—';

  return (
    <div className="w-full">
      <div className="flex flex-col md:flex-row md:items-center justify-between mb-5 gap-3 min-w-0">
        <div className="min-w-0">
          <h2 className="text-xl sm:text-3xl font-extrabold text-[var(--text-main)] truncate">Historial y Actas</h2>
          <p className="text-xs sm:text-sm text-[#7C6E65] mt-0.5 break-words">
            Actas oficiales corporativas, certificados con logo y control de ganadores.
          </p>
        </div>

        {winners.length > 0 && (canExport || canDelete) && (
          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-0.5 shrink-0">
            {canExport && (
              <>
                <button
                  type="button"
                  onClick={exportPDF}
                  disabled={isExportingPdf}
                  className="clay-btn-neutral min-h-9 sm:min-h-10 px-3 sm:px-3.5 py-1.5 sm:py-2 flex items-center gap-1.5 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  {isExportingPdf ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-500" />
                  ) : (
                    <i className="fa-solid fa-file-pdf text-rose-500" aria-hidden="true" />
                  )}
                  <span>{isExportingPdf ? 'Generando...' : 'Acta PDF'}</span>
                </button>
                <button
                  type="button"
                  onClick={exportCSV}
                  className="clay-btn-neutral min-h-9 sm:min-h-10 px-3 sm:px-3.5 py-1.5 sm:py-2 flex items-center gap-1.5 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                >
                  <i className="fa-solid fa-file-csv text-emerald-600" aria-hidden="true" />
                  <span>CSV</span>
                </button>
              </>
            )}
            {canDelete && (
              <button
                type="button"
                onClick={() => {
                  confirm({
                    title: '¿Limpiar todo el historial de ganadores?',
                    message: 'Todos los ganadores serán eliminados de esta lista y los participantes volverán a estar disponibles para ser seleccionados.',
                    confirmText: 'Limpiar Todo',
                    cancelText: 'Cancelar',
                    variant: 'danger',
                    onConfirm: () => {
                      setWinners([]);
                      setCurrentPage(1);
                      success('Historial de ganadores limpiado correctamente.');
                    }
                  });
                }}
                className="min-h-9 sm:min-h-10 px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-2xl font-bold hover:bg-rose-100 border border-rose-200 flex items-center gap-1.5 text-xs text-rose-600 bg-rose-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                <i className="fa-solid fa-trash-can" aria-hidden="true" />
                <span className="sm:hidden">Limpiar</span>
                <span className="hidden sm:inline">Limpiar Todo</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Horizontal 3-column KPI Summary Bar */}
      <div className="grid grid-cols-3 gap-2 sm:gap-4 mb-5">
        <div className="clay-card-sm p-2.5 sm:p-4 flex flex-col sm:flex-row items-center gap-1.5 sm:gap-3 text-center sm:text-left min-w-0">
          <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-full flex items-center justify-center bg-amber-50 text-amber-600 shrink-0">
            <i className="fa-solid fa-trophy text-sm sm:text-base" aria-hidden="true" />
          </div>
          <div className="min-w-0 w-full">
            <div className="text-[10px] sm:text-xs font-bold text-[#7C6E65] uppercase leading-tight truncate">
              Ganadores
            </div>
            <div className="text-lg sm:text-xl font-black text-[var(--text-main)] tabular-nums leading-tight mt-0.5">
              {winners.length}
            </div>
          </div>
        </div>

        <div className="clay-card-sm p-2.5 sm:p-4 flex flex-col sm:flex-row items-center gap-1.5 sm:gap-3 text-center sm:text-left min-w-0">
          <div className="clay-icon-circle w-9 h-9 sm:w-11 sm:h-11 shrink-0">
            <i className="fa-solid fa-gift text-sm sm:text-base" aria-hidden="true" />
          </div>
          <div className="min-w-0 w-full">
            <div className="text-[10px] sm:text-xs font-bold text-[#7C6E65] uppercase leading-tight truncate">
              Premios
            </div>
            <div className="text-lg sm:text-xl font-black tabular-nums leading-tight mt-0.5" style={{ color: 'var(--color-primary)' }}>
              {uniquePrizesWon}
            </div>
          </div>
        </div>

        <div className="clay-card-sm p-2.5 sm:p-4 flex flex-col sm:flex-row items-center gap-1.5 sm:gap-3 text-center sm:text-left min-w-0">
          <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-full flex items-center justify-center bg-emerald-50 text-emerald-600 shrink-0">
            <i className="fa-solid fa-clock text-sm sm:text-base" aria-hidden="true" />
          </div>
          <div className="min-w-0 w-full">
            <div className="text-[10px] sm:text-xs font-bold text-[#7C6E65] uppercase leading-tight truncate">
              Último
            </div>
            <div className="text-base sm:text-xl font-black text-[var(--text-main)] tabular-nums leading-tight mt-0.5">
              {lastWinnerTime}
            </div>
          </div>
        </div>
      </div>

      {winners.length === 0 ? (
        <div className="clay-card p-8 sm:p-14 text-center flex flex-col items-center">
          <div className="clay-icon-circle w-16 h-16 mb-4">
            <i className="fa-solid fa-file-signature text-2xl" aria-hidden="true" />
          </div>
          <h3 className="text-lg sm:text-2xl font-extrabold text-[var(--text-main)] mb-1.5">
            Listo para el sorteo en vivo
          </h3>
          <p className="text-xs sm:text-sm text-[#7C6E65] max-w-md">
            Cuando realices el sorteo en la pestaña "Sorteo en Vivo", cada ganador aparecerá aquí con su certificado corporativo en PDF y el acta oficial.
          </p>
        </div>
      ) : (
        <div className="clay-card overflow-hidden">
          {/* Search and Page Size Header */}
          <div className="p-3 sm:p-4 border-b border-[#F0E6DF] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-[#FAF6F3]">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-[#A6978D] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Buscar ganador por nombre o premio..."
                className="clay-input w-full pl-10 pr-8 py-2 text-xs sm:text-sm bg-white"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setCurrentPage(1);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#A6978D] hover:text-[var(--text-main)] rounded-full cursor-pointer"
                  title="Limpiar búsqueda"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-3 text-xs text-[#7C6E65]">
              <span>
                Total: <strong className="text-[var(--text-main)]">{indexedFilteredWinners.length}</strong>{' '}
                {indexedFilteredWinners.length === 1 ? 'ganador' : 'ganadores'}
              </span>
              <div className="flex items-center gap-1.5">
                <span>Mostrar:</span>
                <select
                  value={itemsPerPage}
                  onChange={(e) => {
                    setItemsPerPage(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  className="clay-input px-2.5 py-1.5 bg-white font-bold text-xs cursor-pointer"
                >
                  <option value={10}>10 / pág.</option>
                  <option value={25}>25 / pág.</option>
                  <option value={50}>50 / pág.</option>
                  <option value={100}>100 / pág.</option>
                </select>
              </div>
            </div>
          </div>

          {/* Mobile Winner Cards View (< md) */}
          <div className="md:hidden divide-y divide-slate-100">
            {paginatedWinners.length === 0 ? (
              <div className="py-10 px-4 text-center text-xs text-gray-500">
                No se encontraron ganadores que coincidan con "{searchQuery}".
              </div>
            ) : (
              paginatedWinners.map(({ winner: w, originalIndex }) => {
                const rawP = getUnencryptedParticipant(w);
                const winnerName = getParticipantName(rawP);
                const extraCols = tableColumns.filter((c) => c !== 'Participante').slice(0, 3);
                const matchedPrizeImg = w.prize.imageUrl || prizes.find((p) => p.id === w.prize.id)?.imageUrl;
                return (
                  <article key={`m-${w.seedUsed}-${originalIndex}`} className="p-3.5 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[11px] font-mono font-bold text-slate-400">
                            #{originalIndex + 1}
                          </span>
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 font-bold text-[11px] max-w-full">
                            {matchedPrizeImg ? (
                              <img src={matchedPrizeImg} alt="" className="w-4 h-4 rounded object-cover shrink-0" />
                            ) : (
                              <i className="fa-solid fa-gift text-[10px] shrink-0" aria-hidden="true" />
                            )}
                            <span className="break-words">{w.prize.name}</span>
                          </span>
                        </div>
                        <p className="font-extrabold text-sm text-slate-900 mt-1 break-words leading-snug">
                          {winnerName}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {canShare && (
                          <button
                            type="button"
                            onClick={() => openWhatsAppModal(w)}
                            className="min-h-8 px-2.5 rounded-lg bg-[#25D366]/15 hover:bg-[#25D366]/25 text-[#128C7E] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            title="Enviar certificado por WhatsApp (Imagen o PDF)"
                          >
                            <i className="fa-brands fa-whatsapp text-sm text-[#25D366]" aria-hidden="true" />
                            <span>WhatsApp</span>
                          </button>
                        )}
                        {canExport && (
                          <button
                            type="button"
                            onClick={() => exportCertificate(w)}
                            className="min-h-8 min-w-8 px-2 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                            title="Descargar Certificado PDF"
                          >
                            <i className="fa-solid fa-award" aria-hidden="true" />
                            <span className="hidden xs:inline">PDF</span>
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setSelectedWinnerIndex(originalIndex)}
                            className="min-h-8 min-w-8 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 inline-flex items-center justify-center cursor-pointer"
                            title="Quitar / Anular ganador"
                          >
                            <i className="fa-solid fa-user-minus text-xs" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>

                    {extraCols.length > 0 && (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
                        {extraCols.map((col) => {
                          const isSensitive = config.sensitiveColumns.includes(col);
                          const val = rawP[col] !== undefined ? rawP[col] : w.participant[col];
                          const maskedVal = w.participant[`_masked_${col}`];
                          const display = getDisplayData(val, isSensitive, maskedVal);
                          if (display === '-') return null;
                          return (
                            <span key={col} className="break-words">
                              <strong className="text-slate-400">{col}:</strong> {display}
                            </span>
                          );
                        })}
                      </div>
                    )}

                    <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-slate-50">
                      <span>{new Date(w.date).toLocaleDateString('es-PE')}</span>
                      <span className="font-mono">{new Date(w.date).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                  </article>
                );
              })
            )}
          </div>

          {/* Desktop / Tablet Table View (md+) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead className="bg-gray-50 text-gray-500 uppercase text-xs">
                <tr>
                  <th className="py-3.5 px-4 lg:px-6 font-semibold border-b border-gray-100">#</th>
                  <th className="py-3.5 px-4 lg:px-6 font-semibold border-b border-gray-100">Premio</th>
                  {tableColumns.map(col => (
                    <th key={col} className="py-3.5 px-4 lg:px-6 font-semibold border-b border-gray-100">{col}</th>
                  ))}
                  <th className="py-3.5 px-4 lg:px-6 font-semibold border-b border-gray-100 text-right">Hora</th>
                  <th className="py-3.5 px-4 lg:px-6 font-semibold border-b border-gray-100 text-center">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {paginatedWinners.length === 0 ? (
                  <tr>
                    <td colSpan={tableColumns.length + 4} className="py-12 text-center text-gray-500">
                      No se encontraron ganadores que coincidan con "{searchQuery}".
                    </td>
                  </tr>
                ) : (
                  paginatedWinners.map(({ winner: w, originalIndex }) => {
                    const rawP = getUnencryptedParticipant(w);
                    const matchedPrizeImg = w.prize.imageUrl || prizes.find((p) => p.id === w.prize.id)?.imageUrl;
                    return (
                      <tr key={`${w.seedUsed}-${originalIndex}`} className="hover:bg-gray-50/80">
                        <td className="py-3.5 px-4 lg:px-6 font-medium text-gray-400 tabular-nums">{originalIndex + 1}</td>
                        <td className="py-3.5 px-4 lg:px-6">
                          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-semibold text-xs max-w-[240px]">
                            {matchedPrizeImg ? (
                              <img src={matchedPrizeImg} alt="" className="w-5 h-5 rounded object-cover shrink-0 border border-slate-200" />
                            ) : (
                              <i className="fa-solid fa-gift text-indigo-600 text-[11px] shrink-0" aria-hidden="true" />
                            )}
                            <span className="break-words">{w.prize.name}</span>
                          </div>
                        </td>
                        {tableColumns.map(col => {
                          const isSensitive = config.sensitiveColumns.includes(col);
                          const isPrimaryName = col === 'Participante';
                          const val = isPrimaryName
                            ? getParticipantName(rawP)
                            : (rawP[col] !== undefined ? rawP[col] : w.participant[col]);
                          const maskedVal = isPrimaryName ? undefined : w.participant[`_masked_${col}`];
                          return (
                            <td key={col} className={`py-3.5 px-4 lg:px-6 font-medium break-words max-w-[260px] ${isPrimaryName ? 'text-gray-900 font-bold' : 'text-gray-700'}`}>
                              {getDisplayData(val, isSensitive, maskedVal)}
                            </td>
                          );
                        })}
                        <td className="py-3.5 px-4 lg:px-6 font-mono text-xs text-gray-400 text-right whitespace-nowrap">
                          {new Date(w.date).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })}
                        </td>
                        <td className="py-3.5 px-4 lg:px-6 text-center">
                          <div className="inline-flex items-center gap-1.5 justify-center">
                            {canShare && (
                              <button
                                type="button"
                                onClick={() => openWhatsAppModal(w)}
                                className="px-2.5 py-1.5 rounded-lg bg-[#25D366]/15 hover:bg-[#25D366]/25 text-[#128C7E] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                                title="Enviar certificado por WhatsApp (Imagen PNG o PDF)"
                              >
                                <i className="fa-brands fa-whatsapp text-sm text-[#25D366]" aria-hidden="true" />
                                <span className="hidden xl:inline">WhatsApp</span>
                              </button>
                            )}
                            {canExport && (
                              <button
                                type="button"
                                onClick={() => exportCertificate(w)}
                                className="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                                title="Descargar Certificado corporativo en PDF"
                              >
                                <i className="fa-solid fa-award text-sm" aria-hidden="true" />
                                <span className="hidden lg:inline">Certificado</span>
                              </button>
                            )}
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => setSelectedWinnerIndex(originalIndex)}
                                className="p-1.5 rounded-lg hover:bg-red-50 text-red-500 hover:text-red-700 inline-flex items-center justify-center cursor-pointer"
                                title="Quitar / Anular este ganador"
                              >
                                <i className="fa-solid fa-user-minus text-sm" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          {indexedFilteredWinners.length > 0 && (
            <div className="px-4 sm:px-6 py-3.5 bg-gray-50/60 border-t border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-gray-600">
              <div className="text-center sm:text-left">
                Mostrando{' '}
                <span className="font-bold text-gray-900">
                  {startIndex + 1}
                </span>{' '}
                a{' '}
                <span className="font-bold text-gray-900">
                  {Math.min(startIndex + itemsPerPage, indexedFilteredWinners.length)}
                </span>{' '}
                de <span className="font-bold text-gray-900">{indexedFilteredWinners.length}</span>{' '}
                ganadores
              </div>

              <div className="flex flex-wrap items-center justify-center sm:justify-end gap-1.5">
                <button
                  onClick={() => setCurrentPage(1)}
                  disabled={safeCurrentPage === 1}
                  className="p-2 rounded-lg border border-gray-200 bg-white hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  title="Primera página"
                >
                  <ChevronsLeft className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                  disabled={safeCurrentPage === 1}
                  className="px-3 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Anterior</span>
                </button>

                <span className="px-3 py-1.5 rounded-lg bg-white border border-gray-200 font-bold text-gray-800 tabular-nums">
                  Página {safeCurrentPage} de {totalPages}
                </span>

                <button
                  onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                  disabled={safeCurrentPage === totalPages}
                  className="px-3 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <span>Siguiente</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => setCurrentPage(totalPages)}
                  disabled={safeCurrentPage === totalPages}
                  className="p-2 rounded-lg border border-gray-200 bg-white hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  title="Última página"
                >
                  <ChevronsRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal to Remove Winner */}
      {selectedWinnerIndex !== null && selectedWinner && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-100 animate-in zoom-in-95 duration-200">
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center gap-2.5 text-amber-600">
                <AlertTriangle className="w-6 h-6 shrink-0" />
                <h3 className="text-lg font-bold text-slate-800">Quitar Ganador del Sorteo</h3>
              </div>
              <button 
                onClick={() => setSelectedWinnerIndex(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm text-slate-600 mb-4">
              Estás a punto de retirar al ganador de <strong>{selectedWinner.prize.name}</strong>. ¿Cómo deseas gestionar este caso?
            </p>

            <div className="space-y-3 mb-6">
              <button
                onClick={() => handleRemoveWinner(selectedWinnerIndex, false)}
                className="w-full text-left p-3.5 rounded-xl border-2 border-indigo-100 hover:border-indigo-500 hover:bg-indigo-50/50 transition-all flex items-start gap-3 cursor-pointer"
              >
                <div className="p-2 bg-indigo-100 text-indigo-700 rounded-lg shrink-0">
                  <RefreshCw className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-bold text-slate-800 text-sm">Anular premio y reintegrar al sorteo</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Se borra de la lista de ganadores y vuelve a la bolsa de participantes para poder volver a sortearlo.
                  </div>
                </div>
              </button>

              <button
                onClick={() => handleRemoveWinner(selectedWinnerIndex, true)}
                className="w-full text-left p-3.5 rounded-xl border-2 border-red-100 hover:border-red-500 hover:bg-red-50/50 transition-all flex items-start gap-3 cursor-pointer"
              >
                <div className="p-2 bg-red-100 text-red-600 rounded-lg shrink-0">
                  <UserMinus className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-bold text-red-700 text-sm">Descalificar completamente</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Se anula el premio y se elimina al participante del padrón para que no participe nunca más en este sorteo.
                  </div>
                </div>
              </button>
            </div>

            <div className="flex justify-end">
              <button
                onClick={() => setSelectedWinnerIndex(null)}
                className="px-4 py-2 text-sm text-slate-500 hover:text-slate-700 font-medium transition-colors cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal to Send Winner Certificate via WhatsApp (PNG Image or PDF) */}
      {whatsAppWinner && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Enviar certificado por WhatsApp"
          className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-3 sm:p-4 backdrop-blur-xs animate-in fade-in"
          onClick={() => setWhatsAppWinner(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-xl w-full max-h-[92vh] overflow-y-auto p-5 sm:p-6 shadow-2xl border border-slate-100 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-[#25D366]/15 text-[#25D366] flex items-center justify-center shrink-0">
                  <i className="fa-brands fa-whatsapp text-xl" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base sm:text-lg font-extrabold text-slate-900 truncate">
                    Enviar Certificado por WhatsApp
                  </h3>
                  <p className="text-xs text-slate-500 truncate">
                    {getParticipantName(getUnencryptedParticipant(whatsAppWinner))} · {whatsAppWinner.prize.name}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setWhatsAppWinner(null)}
                aria-label="Cerrar"
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Live Certificate Image Preview */}
            <div className="rounded-2xl border border-[#F0E6DF] bg-[#FAF6F3] p-2.5 flex items-center justify-center min-h-[180px] sm:min-h-[220px] overflow-hidden">
              {isPreparingWa ? (
                <div className="flex flex-col items-center gap-2 py-8 text-slate-500">
                  <Loader2 className="w-7 h-7 animate-spin text-[#25D366]" />
                  <span className="text-xs font-semibold">Generando certificado con logo…</span>
                </div>
              ) : waPreviewUrl ? (
                <img
                  src={waPreviewUrl}
                  alt="Vista previa del certificado de ganador"
                  className="w-full h-auto max-h-[280px] object-contain rounded-xl shadow-sm"
                />
              ) : (
                <span className="text-xs text-slate-400">Vista previa no disponible</span>
              )}
            </div>

            {/* Phone + Message */}
            <div className="space-y-3">
              <div>
                <label htmlFor="wa-winner-phone" className="block text-xs font-bold text-slate-700 mb-1">
                  Número de WhatsApp (con código de país, ej. 51987654321)
                </label>
                <input
                  id="wa-winner-phone"
                  type="tel"
                  inputMode="numeric"
                  value={waPhone}
                  onChange={(e) => setWaPhone(e.target.value)}
                  placeholder="Ej. 51987654321 (opcional: si lo dejas vacío eliges el contacto en WhatsApp)"
                  className="w-full min-h-10 px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:border-[#25D366] outline-none"
                />
              </div>

              <div>
                <label htmlFor="wa-winner-msg" className="block text-xs font-bold text-slate-700 mb-1">
                  Mensaje de felicitación
                </label>
                <textarea
                  id="wa-winner-msg"
                  rows={3}
                  value={waMessage}
                  onChange={(e) => setWaMessage(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm focus:border-[#25D366] outline-none resize-none"
                />
              </div>
            </div>

            {/* Action Buttons: Send PNG Image or PDF */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                disabled={isPreparingWa || !waImageBlob}
                onClick={handleSendWhatsAppImage}
                className="min-h-11 px-4 py-2.5 rounded-xl bg-[#25D366] hover:bg-[#1FB858] text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 cursor-pointer"
              >
                <i className="fa-brands fa-whatsapp text-base" aria-hidden="true" />
                <span>Enviar Imagen (PNG)</span>
              </button>

              <button
                type="button"
                disabled={isSendingWaPdf}
                onClick={handleSendWhatsAppPdf}
                className="min-h-11 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 cursor-pointer"
              >
                {isSendingWaPdf ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <i className="fa-solid fa-file-pdf text-sm" aria-hidden="true" />
                )}
                <span>{isSendingWaPdf ? 'Preparando PDF…' : 'Enviar en PDF'}</span>
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-slate-500">
              <span className="leading-snug">
                En celular adjunta directo; en PC descarga el archivo y abre el chat de WhatsApp listo para pegar.
              </span>
              {waImageBlob && (
                <button
                  type="button"
                  onClick={() => {
                    triggerBlobDownload(waImageBlob, waImageFileName);
                    success('Certificado descargado en imagen PNG.');
                  }}
                  className="shrink-0 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <i className="fa-solid fa-image text-xs" aria-hidden="true" />
                  <span>Guardar PNG</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

