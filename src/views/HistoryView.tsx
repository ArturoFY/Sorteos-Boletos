import React, { useState, useMemo } from 'react';
import { RaffleConfig, Customization, WinnerRecord, Participant } from '../types';
import { 
  Download, 
  FileText, 
  Trash2, 
  History, 
  Gift, 
  Award, 
  UserMinus, 
  AlertTriangle, 
  X, 
  RefreshCw,
  Search,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight
} from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import Papa from 'papaparse';
import { useNotification } from '../context/NotificationContext';
import { getParticipantName, NAME_ALIASES, normalizeHeader } from '../utils/participantHelpers';

interface HistoryViewProps {
  winners: WinnerRecord[];
  setWinners: React.Dispatch<React.SetStateAction<WinnerRecord[]>>;
  config: RaffleConfig;
  customization: Customization;
  rawParticipants: Participant[];
  columns: string[];
  setRawParticipants?: React.Dispatch<React.SetStateAction<Participant[]>>;
}

export default function HistoryView({ 
  winners, 
  setWinners, 
  config, 
  customization, 
  rawParticipants, 
  columns,
  setRawParticipants 
}: HistoryViewProps) {
  const { success, confirm } = useNotification();
  // Removal modal state
  const [selectedWinnerIndex, setSelectedWinnerIndex] = useState<number | null>(null);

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
      const seed = (winner.seedUsed || '').toLowerCase();
      const matchesSecondary = tableColumns.some(col => {
        if (col === 'Participante') return false;
        const val = String(rawP[col] ?? winner.participant[col] ?? '').toLowerCase();
        return val.includes(q);
      });
      return name.includes(q) || prizeName.includes(q) || seed.includes(q) || matchesSecondary;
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

  const exportPDF = () => {
    const doc = new jsPDF();
    
    doc.setFontSize(20);
    doc.setTextColor(customization.primaryColor);
    doc.text('Acta Oficial de Sorteos', 14, 22);
    
    doc.setFontSize(12);
    doc.setTextColor(0, 0, 0);
    doc.text(`Fecha de exportación: ${new Date().toLocaleString()}`, 14, 32);
    doc.text(`Total de ganadores: ${winners.length}`, 14, 40);
    
    const tableData = winners.map((w, index) => {
      const rawP = getUnencryptedParticipant(w);
      const rowData = tableColumns.map(col => {
        if (col === 'Participante') {
          return getParticipantName(rawP);
        }
        const val = rawP[col] !== undefined ? rawP[col] : (w.participant[col] || '');
        return String(val || '-');
      });
      return [index + 1, new Date(w.date).toLocaleTimeString(), w.prize.name, ...rowData, w.seedUsed];
    });

    autoTable(doc, {
      startY: 50,
      head: [['#', 'Hora', 'Premio', ...tableColumns, 'Semilla']],
      body: tableData,
      theme: 'grid',
      headStyles: { fillColor: customization.primaryColor },
    });
    
    const finalY = (doc as any).lastAutoTable?.finalY || 50;
    doc.setFontSize(10);
    doc.setTextColor(100, 100, 100);
    doc.text('Este documento certifica la validez y transparencia de los sorteos realizados.', 14, finalY + 20);
    
    doc.save(`acta-sorteos-${new Date().getTime()}.pdf`);
  };

  const exportCSV = () => {
    const csvData = winners.map((w, index) => {
      const rawP = getUnencryptedParticipant(w);
      const row: any = {
        Sorteo_Num: index + 1,
        Fecha: new Date(w.date).toLocaleString(),
        Premio: w.prize.name,
        Participante: getParticipantName(rawP),
        Semilla: w.seedUsed,
        Intento_Ganador: w.attempt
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

  const exportCertificate = (winner: WinnerRecord) => {
    const doc = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a4'
    });
    
    doc.setDrawColor(customization.primaryColor);
    doc.setLineWidth(2);
    doc.rect(10, 10, 277, 190);
    
    doc.setDrawColor(customization.secondaryColor);
    doc.setLineWidth(0.5);
    doc.rect(15, 15, 267, 180);

    doc.setFontSize(40);
    doc.setTextColor(customization.primaryColor);
    doc.text('Certificado de Ganador', 148.5, 50, { align: 'center' });
    
    doc.setFontSize(16);
    doc.setTextColor(100, 100, 100);
    doc.text('Este documento certifica que', 148.5, 70, { align: 'center' });
    
    const rawP = getUnencryptedParticipant(winner);
    const winnerName = getParticipantName(rawP);
    
    doc.setFontSize(30);
    doc.setTextColor(0, 0, 0);
    doc.text(String(winnerName), 148.5, 90, { align: 'center' });
    
    doc.setFontSize(16);
    doc.setTextColor(100, 100, 100);
    doc.text('Ha ganado el premio:', 148.5, 110, { align: 'center' });
    
    doc.setFontSize(24);
    doc.setTextColor(customization.secondaryColor);
    doc.text(winner.prize.name, 148.5, 125, { align: 'center' });
    
    doc.setFontSize(12);
    doc.setTextColor(150, 150, 150);
    doc.text(`Fecha: ${new Date(winner.date).toLocaleString()}`, 148.5, 150, { align: 'center' });
    doc.text(`Semilla de validación: ${winner.seedUsed}`, 148.5, 160, { align: 'center' });
    doc.text(`Intento ganador: ${winner.attempt}`, 148.5, 170, { align: 'center' });
    
    doc.setFontSize(10);
    doc.setTextColor(200, 200, 200);
    doc.text('Generado por APP SORTEOS', 148.5, 185, { align: 'center' });
    
    doc.save(`certificado-${String(winnerName).replace(/\s+/g, '-')}-${new Date().getTime()}.pdf`);
  };

  const selectedWinner = selectedWinnerIndex !== null ? winners[selectedWinnerIndex] : null;

  return (
    <div className="w-full animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-6 gap-4">
        <div>
          <h2 className="text-3xl font-bold text-gray-800">Historial de Ganadores</h2>
          <p className="text-gray-500 mt-1">
            Consulta, busca, pagina, exporta actas y administra a los ganadores del sorteo.
          </p>
        </div>
        {winners.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <button 
              onClick={exportPDF}
              className="px-3.5 py-2 rounded-xl font-medium transition-all hover:bg-gray-100 border border-gray-200 flex items-center gap-1.5 text-xs text-gray-700 bg-white shadow-xs cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Acta PDF
            </button>
            <button 
              onClick={exportCSV}
              className="px-3.5 py-2 rounded-xl font-medium transition-all hover:bg-gray-100 border border-gray-200 flex items-center gap-1.5 text-xs text-gray-700 bg-white shadow-xs cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              CSV
            </button>
            <button 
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
              className="px-3.5 py-2 rounded-xl font-medium transition-all hover:bg-red-100 border border-red-200 flex items-center gap-1.5 text-xs text-red-600 bg-red-50 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Limpiar Todo
            </button>
          </div>
        )}
      </div>

      {winners.length === 0 ? (
        <div className="bg-white rounded-3xl p-16 text-center border border-gray-100 shadow-sm flex flex-col items-center">
          <History className="w-20 h-20 text-gray-200 mb-6" />
          <h3 className="text-2xl font-bold text-gray-800 mb-2">Aún no hay ganadores</h3>
          <p className="text-gray-500 max-w-md">Realiza tu primer sorteo en la pestaña "Sorteo en Vivo" para ver los resultados aquí.</p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          {/* Search and Page Size Header */}
          <div className="p-4 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-gray-50/50">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Buscar ganador por nombre, premio o semilla..."
                className="w-full pl-10 pr-8 py-2 rounded-xl border border-gray-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
              />
              {searchQuery && (
                <button
                  onClick={() => {
                    setSearchQuery('');
                    setCurrentPage(1);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600 rounded-md cursor-pointer"
                  title="Limpiar búsqueda"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-3 text-xs text-gray-500">
              <span>
                Total: <strong className="text-gray-800">{indexedFilteredWinners.length}</strong>{' '}
                {indexedFilteredWinners.length === 1 ? 'ganador' : 'ganadores'}
              </span>
              <div className="flex items-center gap-1.5">
                <span className="text-gray-500">Mostrar:</span>
                <select
                  value={itemsPerPage}
                  onChange={(e) => {
                    setItemsPerPage(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white font-semibold text-gray-700 focus:outline-none cursor-pointer"
                >
                  <option value={10}>10 / pág.</option>
                  <option value={25}>25 / pág.</option>
                  <option value={50}>50 / pág.</option>
                  <option value={100}>100 / pág.</option>
                </select>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead className="bg-gray-50 text-gray-500 uppercase text-xs">
                <tr>
                  <th className="py-3.5 px-6 font-semibold border-b border-gray-100">#</th>
                  <th className="py-3.5 px-6 font-semibold border-b border-gray-100">Premio</th>
                  {tableColumns.map(col => (
                    <th key={col} className="py-3.5 px-6 font-semibold border-b border-gray-100">{col}</th>
                  ))}
                  <th className="py-3.5 px-6 font-semibold border-b border-gray-100 text-right">Semilla</th>
                  <th className="py-3.5 px-6 font-semibold border-b border-gray-100 text-center">Acciones</th>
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
                    return (
                      <tr key={`${w.seedUsed}-${originalIndex}`} className="hover:bg-gray-50/80 transition-colors">
                        <td className="py-3.5 px-6 font-medium text-gray-400 tabular-nums">{originalIndex + 1}</td>
                        <td className="py-3.5 px-6">
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100 text-slate-800 font-medium text-xs">
                            <Gift className="w-3.5 h-3.5 text-indigo-600" />
                            <span>{w.prize.name}</span>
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
                            <td key={col} className={`py-3.5 px-6 font-medium ${isPrimaryName ? 'text-gray-900 font-bold' : 'text-gray-700'}`}>
                              {getDisplayData(val, isSensitive, maskedVal)}
                            </td>
                          );
                        })}
                        <td className="py-3.5 px-6 font-mono text-xs text-gray-400 text-right">{w.seedUsed}</td>
                        <td className="py-3.5 px-6 text-center">
                          <div className="inline-flex items-center gap-1.5 justify-center">
                            <button
                              onClick={() => exportCertificate(w)}
                              className="p-1.5 rounded-lg hover:bg-indigo-50 text-indigo-600 transition-colors inline-flex items-center justify-center cursor-pointer"
                              title="Descargar Certificado individual en PDF"
                            >
                              <Award className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => setSelectedWinnerIndex(originalIndex)}
                              className="p-1.5 rounded-lg hover:bg-red-50 text-red-500 hover:text-red-700 transition-colors inline-flex items-center justify-center cursor-pointer"
                              title="Quitar / Anular este ganador"
                            >
                              <UserMinus className="w-4 h-4" />
                            </button>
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
            <div className="px-6 py-4 bg-gray-50/60 border-t border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-gray-600">
              <div>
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

              <div className="flex items-center gap-1.5">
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
    </div>
  );
}

