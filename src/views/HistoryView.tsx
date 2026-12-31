import React, { useState, useMemo, useEffect } from 'react';
import { RaffleConfig, Customization, WinnerRecord, Participant, Prize, RaffleSession } from '../types';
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
  Copy,
  Check,
  Download,
  FileText,
} from 'lucide-react';
import Papa from 'papaparse';
import { useNotification } from '../context/NotificationContext';
import { getParticipantName, NAME_ALIASES, normalizeHeader } from '../utils/participantHelpers';
import {
  formatClaimDeadlineSpanish,
  generateCorporateCertificateImage,
  generateCorporateCertificatePdf,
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
  canEditDeadline?: boolean;
  canUpdateStatus?: boolean;
  winnerSessions?: RaffleSession[];
  activeSessionId?: string | null;
  onUpdateWinnerStatus?: (
    sessionId: string,
    winnerIndex: number,
    patch: { whatsappSent?: boolean; claimed?: boolean }
  ) => Promise<void> | void;
  onUpdateClaimDeadline?: (sessionId: string, deadline: string) => Promise<void> | void;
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
  winners: activeWinners, 
  setWinners, 
  config: activeConfig, 
  customization, 
  rawParticipants: activeRawParticipants, 
  columns: activeColumns,
  setRawParticipants,
  tenantName,
  sessionName: activeSessionName,
  prizes: activePrizes = [],
  canShare = true,
  canExport = true,
  canDelete: rawCanDelete = true,
  canEditDeadline = true,
  canUpdateStatus = true,
  winnerSessions = [],
  activeSessionId = null,
  onUpdateWinnerStatus,
  onUpdateClaimDeadline,
}: HistoryViewProps) {
  const { success, error, info, confirm } = useNotification();

  // Selected saved raffle to inspect winners from (supports operator per-session grants)
  const [selectedSessionId, setSelectedSessionId] = useState<string>(() => {
    if (activeSessionId && winnerSessions.some((s) => s.id === activeSessionId)) {
      return activeSessionId;
    }
    return winnerSessions[0]?.id || activeSessionId || '';
  });

  useEffect(() => {
    if (winnerSessions.length === 0) return;
    if (!winnerSessions.some((s) => s.id === selectedSessionId)) {
      const nextId =
        activeSessionId && winnerSessions.some((s) => s.id === activeSessionId)
          ? activeSessionId
          : winnerSessions[0].id;
      setSelectedSessionId(nextId);
    }
  }, [winnerSessions, activeSessionId, selectedSessionId]);

  const selectedSessionObj = useMemo(
    () => winnerSessions.find((s) => s.id === selectedSessionId) || null,
    [winnerSessions, selectedSessionId]
  );

  const isViewingActiveSession =
    !selectedSessionObj || (Boolean(activeSessionId) && selectedSessionObj.id === activeSessionId);

  const effectiveSessionId = isViewingActiveSession
    ? activeSessionId || selectedSessionObj?.id || ''
    : selectedSessionObj.id;

  const winners = isViewingActiveSession ? activeWinners : selectedSessionObj.winners || [];
  const rawParticipants = isViewingActiveSession
    ? activeRawParticipants
    : selectedSessionObj.participants || [];
  const columns = isViewingActiveSession ? activeColumns : selectedSessionObj.columns || [];
  const config = isViewingActiveSession ? activeConfig : selectedSessionObj.config || activeConfig;
  const prizes = isViewingActiveSession ? activePrizes : selectedSessionObj.prizes || [];
  const sessionName = isViewingActiveSession ? activeSessionName : selectedSessionObj.name;
  const canDelete = rawCanDelete && isViewingActiveSession;
  const claimDeadline = config.prizeClaimDeadline || '';
  const formattedClaimDeadline = formatClaimDeadlineSpanish(claimDeadline);

  // Removal modal state
  const [selectedWinnerIndex, setSelectedWinnerIndex] = useState<number | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  // WhatsApp Certificate Share Modal state (2-step flow like Tickets)
  const [whatsAppWinner, setWhatsAppWinner] = useState<WinnerRecord | null>(null);
  const [whatsAppWinnerIndex, setWhatsAppWinnerIndex] = useState<number | null>(null);
  const [waPhone, setWaPhone] = useState('');
  const [waMessage, setWaMessage] = useState('');
  const [waPreviewUrl, setWaPreviewUrl] = useState<string | null>(null);
  const [waImageBlob, setWaImageBlob] = useState<Blob | null>(null);
  const [waImageFileName, setWaImageFileName] = useState('certificado.png');
  const [isPreparingWa, setIsPreparingWa] = useState(false);
  const [copiedWaImage, setCopiedWaImage] = useState(false);
  const [hasOpenedWaChat, setHasOpenedWaChat] = useState(false);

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
        prizeClaimDeadline: claimDeadline,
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
        WhatsApp_Enviado: w.whatsappSent ? 'Sí' : 'No',
        Premio_Reclamado: w.claimed ? 'Sí' : 'Pendiente',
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
        prizeClaimDeadline: claimDeadline,
        getUnencryptedParticipant,
      });
      success('Certificado corporativo descargado en PDF.');
    } catch {
      error('No se pudo generar el certificado PDF.');
    }
  };

  const handleToggleWinnerFlag = async (
    winnerIndex: number,
    patch: { whatsappSent?: boolean; claimed?: boolean }
  ) => {
    if (!canUpdateStatus || !effectiveSessionId || !onUpdateWinnerStatus) return;
    await onUpdateWinnerStatus(effectiveSessionId, winnerIndex, patch);
  };

  const openWhatsAppModal = async (winner: WinnerRecord, winnerIndex: number) => {
    const rawP = getUnencryptedParticipant(winner);
    const winnerName = getParticipantName(rawP) || 'Participante';
    const detectedPhone = extractWinnerPhone(rawP);
    const companyText = tenantName ? ` de *${tenantName}*` : '';
    const eventText = sessionName ? ` (${sessionName})` : '';
    const deadlineLine = formattedClaimDeadline
      ? `\n\n📅 Recuerda que tienes plazo hasta el *${formattedClaimDeadline}* para recoger tu premio.`
      : '';

    setWhatsAppWinner(winner);
    setWhatsAppWinnerIndex(winnerIndex);
    setWaPhone(detectedPhone);
    setWaMessage(
      `🎉 ¡Muchas felicidades *${winnerName}*!\n\nHas resultado ganador(a) del premio *${winner.prize.name}* en el sorteo${companyText}${eventText}.\n\nTe compartimos tu certificado oficial de ganador. 🏆✨${deadlineLine}`
    );
    setWaPreviewUrl(null);
    setWaImageBlob(null);
    setCopiedWaImage(false);
    setHasOpenedWaChat(false);
    setIsPreparingWa(true);

    try {
      const matchedPrize = prizes.find((p) => p.id === winner.prize?.id);
      const img = await generateCorporateCertificateImage({
        winner,
        customization,
        tenantName,
        sessionName,
        prizeImageUrl: winner.prize?.imageUrl || matchedPrize?.imageUrl || null,
        prizeClaimDeadline: claimDeadline,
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

  // Paso 1: Copiar imagen del certificado al portapapeles (con fallback a descarga)
  const handleCopyCertificateImage = async () => {
    if (!waImageBlob) return;
    try {
      if (
        typeof navigator !== 'undefined' &&
        navigator.clipboard &&
        typeof ClipboardItem !== 'undefined'
      ) {
        await navigator.clipboard.write([
          new ClipboardItem({ 'image/png': waImageBlob }),
        ]);
        setCopiedWaImage(true);
        success('Imagen del certificado copiada al portapapeles.');
        return;
      }
    } catch {
      // Fallback below if browser blocks clipboard image write
    }

    triggerBlobDownload(waImageBlob, waImageFileName);
    setCopiedWaImage(true);
    info('Tu navegador no permitió copiar directo; se descargó la imagen PNG para adjuntarla.');
  };

  // Paso 2: Abrir chat directo de WhatsApp con esa persona y marcar como enviado
  const handleOpenWinnerWhatsApp = () => {
    const digits = waPhone.replace(/\D/g, '');
    const normalizedPhone = digits.length === 9 && digits.startsWith('9') ? `51${digits}` : digits;
    const encodedText = encodeURIComponent(waMessage);
    const url = normalizedPhone
      ? `https://wa.me/${normalizedPhone}?text=${encodedText}`
      : `https://wa.me/?text=${encodedText}`;
    window.open(url, '_blank', 'noopener,noreferrer');
    setHasOpenedWaChat(true);

    if (whatsAppWinnerIndex !== null && !whatsAppWinner?.whatsappSent) {
      handleToggleWinnerFlag(whatsAppWinnerIndex, { whatsappSent: true });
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

      {/* Saved Raffle Selector (allows sellers with per-session grants to view winners without Mis Sorteos) */}
      {(winnerSessions.length > 1 || (winnerSessions.length === 1 && !isViewingActiveSession)) && (
        <div className="clay-card-sm p-3 sm:p-3.5 mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <i className="fa-solid fa-folder-open text-sm" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#7C6E65]">
                Sorteo consultado
              </p>
              <p className="text-xs font-bold text-[var(--text-main)] truncate">
                {sessionName || 'Sorteo actual'}
              </p>
            </div>
          </div>

          {winnerSessions.length > 1 && (
            <select
              aria-label="Seleccionar sorteo para ver ganadores"
              value={selectedSessionId}
              onChange={(e) => {
                setSelectedSessionId(e.target.value);
                setCurrentPage(1);
                setSearchQuery('');
              }}
              className="clay-input px-3 py-2 bg-white text-xs sm:text-sm font-bold text-[var(--text-main)] cursor-pointer sm:min-w-[260px]"
            >
              {winnerSessions.map((s) => {
                const count = s.id === activeSessionId ? activeWinners.length : (s.winners?.length || 0);
                return (
                  <option key={s.id} value={s.id}>
                    {s.name} ({count} {count === 1 ? 'ganador' : 'ganadores'})
                  </option>
                );
              })}
            </select>
          )}
        </div>
      )}

      {/* Prize Claim Deadline Bar (editable by Admin, visible in Acta & Certificates in fine print) */}
      {(canEditDeadline || formattedClaimDeadline) && (
        <div className="clay-card-sm p-3 sm:p-3.5 mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border border-amber-200/80 bg-amber-50/40">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <i className="fa-solid fa-calendar-check text-sm" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-900">
                Fecha límite para recoger el premio
              </p>
              <p className="text-xs text-amber-800/90 break-words">
                {formattedClaimDeadline ? (
                  <>
                    Plazo vigente: <strong className="text-amber-950">hasta el {formattedClaimDeadline}</strong>{' '}
                    <span className="text-[11px] opacity-80">(aparece en letras pequeñas en el Acta y Certificados)</span>
                  </>
                ) : (
                  'Sin fecha límite configurada. Define una fecha para incluirla en el Acta y Certificados.'
                )}
              </p>
            </div>
          </div>

          {canEditDeadline && effectiveSessionId && onUpdateClaimDeadline && (
            <div className="flex items-center gap-1.5 shrink-0">
              <input
                type="date"
                aria-label="Fecha límite para recoger el premio"
                value={claimDeadline}
                onChange={(e) => {
                  onUpdateClaimDeadline(effectiveSessionId, e.target.value);
                  if (e.target.value) {
                    success('Fecha límite de recojo actualizada.');
                  }
                }}
                className="clay-input px-3 py-1.5 bg-white text-xs sm:text-sm font-bold text-[var(--text-main)] cursor-pointer"
              />
              {claimDeadline && (
                <button
                  type="button"
                  onClick={() => {
                    onUpdateClaimDeadline(effectiveSessionId, '');
                    info('Fecha límite eliminada.');
                  }}
                  className="p-2 rounded-xl border border-amber-200 bg-white hover:bg-amber-100 text-amber-800 cursor-pointer"
                  title="Quitar fecha límite"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>
      )}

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
                            onClick={() => openWhatsAppModal(w, originalIndex)}
                            className="min-h-8 px-2.5 rounded-lg bg-[#25D366]/15 hover:bg-[#25D366]/25 text-[#128C7E] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            title="Enviar certificado por WhatsApp (2 pasos)"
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

                    {/* Interactive Status Pills: WhatsApp Sent & Prize Claimed */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <button
                        type="button"
                        disabled={!canUpdateStatus}
                        onClick={() =>
                          handleToggleWinnerFlag(originalIndex, { whatsappSent: !w.whatsappSent })
                        }
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1 transition-colors ${
                          w.whatsappSent
                            ? 'bg-[#25D366]/15 text-[#128C7E] border border-[#25D366]/35'
                            : 'bg-slate-100 text-slate-500 border border-slate-200'
                        } ${canUpdateStatus ? 'cursor-pointer hover:opacity-85' : 'cursor-default'}`}
                        title={
                          w.whatsappSent
                            ? 'Enviado a WhatsApp (clic para desmarcar)'
                            : 'Aún no enviado por WhatsApp (clic para marcar)'
                        }
                      >
                        <i className="fa-brands fa-whatsapp text-xs" aria-hidden="true" />
                        <span>{w.whatsappSent ? 'Enviado WA' : 'Sin enviar'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={!canUpdateStatus}
                        onClick={() =>
                          handleToggleWinnerFlag(originalIndex, { claimed: !w.claimed })
                        }
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1 transition-colors ${
                          w.claimed
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                        } ${canUpdateStatus ? 'cursor-pointer hover:opacity-85' : 'cursor-default'}`}
                        title={
                          w.claimed
                            ? 'Premio reclamado/entregado (clic para cambiar a pendiente)'
                            : 'Premio pendiente de reclamo (clic para marcar como reclamado)'
                        }
                      >
                        <i
                          className={`fa-solid ${w.claimed ? 'fa-circle-check text-emerald-600' : 'fa-hourglass-half text-amber-600'} text-[11px]`}
                          aria-hidden="true"
                        />
                        <span>{w.claimed ? 'Reclamado' : 'Pendiente'}</span>
                      </button>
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
                  <th className="py-3.5 px-4 lg:px-6 font-semibold border-b border-gray-100 text-center">Estado</th>
                  <th className="py-3.5 px-4 lg:px-6 font-semibold border-b border-gray-100 text-right">Hora</th>
                  <th className="py-3.5 px-4 lg:px-6 font-semibold border-b border-gray-100 text-center">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {paginatedWinners.length === 0 ? (
                  <tr>
                    <td colSpan={tableColumns.length + 5} className="py-12 text-center text-gray-500">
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
                        <td className="py-3.5 px-4 lg:px-6 text-center">
                          <div className="inline-flex flex-wrap items-center justify-center gap-1.5">
                            <button
                              type="button"
                              disabled={!canUpdateStatus}
                              onClick={() =>
                                handleToggleWinnerFlag(originalIndex, { whatsappSent: !w.whatsappSent })
                              }
                              className={`px-2 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap transition-colors ${
                                w.whatsappSent
                                  ? 'bg-[#25D366]/15 text-[#128C7E] border border-[#25D366]/35'
                                  : 'bg-slate-100 text-slate-500 border border-slate-200'
                              } ${canUpdateStatus ? 'cursor-pointer hover:opacity-85' : 'cursor-default'}`}
                              title={
                                w.whatsappSent
                                  ? 'Certificado enviado por WhatsApp (clic para desmarcar)'
                                  : 'Sin enviar por WhatsApp (clic para marcar como enviado)'
                              }
                            >
                              <i className="fa-brands fa-whatsapp text-xs" aria-hidden="true" />
                              <span>{w.whatsappSent ? 'Enviado' : 'No enviado'}</span>
                            </button>

                            <button
                              type="button"
                              disabled={!canUpdateStatus}
                              onClick={() =>
                                handleToggleWinnerFlag(originalIndex, { claimed: !w.claimed })
                              }
                              className={`px-2 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap transition-colors ${
                                w.claimed
                                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                  : 'bg-amber-50 text-amber-800 border border-amber-200'
                              } ${canUpdateStatus ? 'cursor-pointer hover:opacity-85' : 'cursor-default'}`}
                              title={
                                w.claimed
                                  ? 'Premio reclamado (clic para marcar pendiente)'
                                  : 'Premio pendiente de reclamo (clic para marcar reclamado)'
                              }
                            >
                              <i
                                className={`fa-solid ${w.claimed ? 'fa-circle-check text-emerald-600' : 'fa-hourglass-half text-amber-600'} text-[11px]`}
                                aria-hidden="true"
                              />
                              <span>{w.claimed ? 'Reclamado' : 'Pendiente'}</span>
                            </button>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 lg:px-6 font-mono text-xs text-gray-400 text-right whitespace-nowrap">
                          {new Date(w.date).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })}
                        </td>
                        <td className="py-3.5 px-4 lg:px-6 text-center">
                          <div className="inline-flex items-center gap-1.5 justify-center">
                            {canShare && (
                              <button
                                type="button"
                                onClick={() => openWhatsAppModal(w, originalIndex)}
                                className="px-2.5 py-1.5 rounded-lg bg-[#25D366]/15 hover:bg-[#25D366]/25 text-[#128C7E] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                                title="Enviar certificado por WhatsApp (2 pasos)"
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

      {/* Modal to Send Winner Certificate via WhatsApp (2-Step flow matching Ticket Generation) */}
      {whatsAppWinner && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Enviar certificado por WhatsApp"
          className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-3 sm:p-4 backdrop-blur-xs animate-in fade-in"
          onClick={() => setWhatsAppWinner(null)}
        >
          <div
            className="bg-white border border-amber-300 rounded-2xl max-w-lg w-full max-h-[92vh] overflow-y-auto shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="p-4 sm:p-5 border-b border-amber-100 bg-amber-50/60 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-base font-black text-amber-950 flex items-center gap-2">
                  <i className="fa-brands fa-whatsapp text-[#25D366] text-lg shrink-0" aria-hidden="true" />
                  <span className="truncate">Enviar Certificado por WhatsApp</span>
                </h3>
                <p className="text-xs text-amber-800 mt-0.5 font-medium truncate">
                  Ganador: <strong className="text-amber-950">{getParticipantName(getUnencryptedParticipant(whatsAppWinner))}</strong> · {whatsAppWinner.prize.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWhatsAppWinner(null)}
                aria-label="Cerrar ventana"
                className="p-1.5 text-neutral-400 hover:text-neutral-700 rounded-lg hover:bg-amber-100 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-4 sm:p-5 space-y-3.5">
              {/* Live Certificate Preview */}
              <div className="rounded-xl border border-amber-200/80 bg-[#FAF6F3] p-2 flex items-center justify-center min-h-[140px] overflow-hidden">
                {isPreparingWa ? (
                  <div className="flex flex-col items-center gap-2 py-6 text-amber-900/70">
                    <Loader2 className="w-6 h-6 animate-spin text-[#25D366]" />
                    <span className="text-xs font-semibold">Generando imagen del certificado…</span>
                  </div>
                ) : waPreviewUrl ? (
                  <img
                    src={waPreviewUrl}
                    alt="Vista previa del certificado de ganador"
                    className="w-full h-auto max-h-[200px] object-contain rounded-lg shadow-xs"
                  />
                ) : (
                  <span className="text-xs text-slate-400">Vista previa no disponible</span>
                )}
              </div>

              {/* Phone + Message */}
              <div className="grid grid-cols-1 gap-2.5">
                <div>
                  <label htmlFor="wa-winner-phone" className="block text-[11px] font-bold text-amber-950 mb-1">
                    WhatsApp del ganador (ej. 51987654321)
                  </label>
                  <input
                    id="wa-winner-phone"
                    type="tel"
                    inputMode="numeric"
                    value={waPhone}
                    onChange={(e) => setWaPhone(e.target.value)}
                    placeholder="Ej. 51987654321"
                    className="w-full min-h-9 px-3 py-1.5 rounded-xl border border-amber-200 bg-white text-sm font-mono focus:border-[#25D366] outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="wa-winner-msg" className="block text-[11px] font-bold text-amber-950 mb-1">
                    Mensaje de felicitación
                  </label>
                  <textarea
                    id="wa-winner-msg"
                    rows={2}
                    value={waMessage}
                    onChange={(e) => setWaMessage(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-xl border border-amber-200 bg-white text-xs focus:border-[#25D366] outline-none resize-none"
                  />
                </div>
              </div>

              <p className="text-xs text-amber-900 font-medium">
                Sigue estos 2 sencillos pasos para enviar el certificado al ganador:
              </p>

              {/* Paso 1: Copiar Imagen */}
              <div className="p-3.5 bg-amber-50/50 rounded-xl border border-amber-200/90 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-amber-950 flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-[#ffb700] text-amber-950 flex items-center justify-center text-[11px] font-black">
                      1
                    </span>
                    Copiar imagen del certificado
                  </span>
                  {copiedWaImage && (
                    <span className="text-[11px] font-bold text-emerald-700 flex items-center gap-1">
                      <Check className="w-3.5 h-3.5" /> ¡Copiada!
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  disabled={isPreparingWa || !waImageBlob}
                  onClick={handleCopyCertificateImage}
                  className={`w-full py-3 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer shadow-xs disabled:opacity-50 ${
                    copiedWaImage
                      ? 'bg-emerald-600 text-white font-extrabold'
                      : 'bg-white hover:bg-amber-100/70 text-amber-950 border border-amber-300'
                  }`}
                >
                  {copiedWaImage ? (
                    <>
                      <Check className="w-4 h-4 stroke-[3]" />
                      <span>Imagen Copiada en el Portapapeles</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4 text-[#ffb700]" />
                      <span>Hacer Clic para Copiar Imagen</span>
                    </>
                  )}
                </button>
              </div>

              {/* Paso 2: Abrir Chat Directo de WhatsApp */}
              <div className="p-3.5 bg-amber-50/50 rounded-xl border border-amber-200/90 space-y-2">
                <span className="text-xs font-bold text-amber-950 flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-[#25D366] text-white flex items-center justify-center text-[11px] font-black">
                    2
                  </span>
                  Abrir chat y presionar Pegar (Ctrl + V)
                </span>

                <button
                  type="button"
                  onClick={handleOpenWinnerWhatsApp}
                  className="w-full py-3.5 px-4 bg-[#25D366] hover:bg-[#1ebe5d] text-white font-black rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                >
                  <i className="fa-brands fa-whatsapp text-lg" aria-hidden="true" />
                  <span>Abrir Chat por WhatsApp</span>
                </button>

                {hasOpenedWaChat && (
                  <p className="text-[11px] text-emerald-800 text-center pt-1 font-semibold">
                    ✓ Chat abierto. Presiona{' '}
                    <kbd className="bg-amber-100 px-1 py-0.5 rounded text-amber-900 font-mono font-bold">
                      Ctrl + V
                    </kbd>{' '}
                    y Enviar.
                  </p>
                )}
              </div>

              {/* Export alternatives: PDF and PNG + Close */}
              <div className="flex items-center justify-between pt-2 border-t border-amber-100 gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => exportCertificate(whatsAppWinner)}
                    className="text-[11px] font-bold text-amber-900 hover:text-amber-950 flex items-center gap-1 cursor-pointer bg-amber-100/60 hover:bg-amber-100 px-2.5 py-1.5 rounded-lg"
                  >
                    <FileText className="w-3.5 h-3.5 text-[#d97706]" />
                    <span>Certificado PDF</span>
                  </button>
                  {waImageBlob && (
                    <button
                      type="button"
                      onClick={() => {
                        triggerBlobDownload(waImageBlob, waImageFileName);
                        success('Certificado descargado en imagen PNG.');
                      }}
                      className="text-[11px] font-bold text-amber-900 hover:text-amber-950 flex items-center gap-1 cursor-pointer bg-amber-100/60 hover:bg-amber-100 px-2.5 py-1.5 rounded-lg"
                    >
                      <Download className="w-3.5 h-3.5 text-[#ffb700]" />
                      <span>Certificado PNG</span>
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setWhatsAppWinner(null)}
                  className="px-3.5 py-1.5 bg-amber-100/80 hover:bg-amber-200 text-amber-950 rounded-lg text-xs font-bold cursor-pointer"
                >
                  Listo
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

