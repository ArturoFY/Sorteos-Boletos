import React, { useCallback, useState, useMemo, useDeferredValue } from 'react';
import { useDropzone } from 'react-dropzone';
import Papa from 'papaparse';
import { Participant, RaffleConfig, Customization } from '../types';
import { 
  UploadCloud, 
  FileText, 
  Trash2, 
  Users, 
  AlertCircle, 
  Search, 
  Edit2, 
  Plus, 
  ChevronLeft, 
  ChevronRight, 
  Save, 
  X,
  Sparkles,
  ArrowRight,
  Layers
} from 'lucide-react';
import { useNotification } from '../context/NotificationContext';
import { 
  getParticipantName, 
  suggestColumnMatch, 
  applyColumnMapping, 
  NAME_ALIASES, 
  normalizeHeader 
} from '../utils/participantHelpers';

interface ParticipantsViewProps {
  rawParticipants: Participant[];
  setRawParticipants: React.Dispatch<React.SetStateAction<Participant[]>>;
  columns: string[];
  setColumns: React.Dispatch<React.SetStateAction<string[]>>;
  config: RaffleConfig;
  setConfig: React.Dispatch<React.SetStateAction<RaffleConfig>>;
  customization: Customization;
  onNextStep?: () => void;
  canEdit?: boolean;
  canDelete?: boolean;
}

export default function ParticipantsView({ 
  rawParticipants, setRawParticipants, columns, setColumns, config, setConfig, customization, onNextStep,
  canEdit = true, canDelete = true
}: ParticipantsViewProps) {
  const { success, warning, error: notifyError, confirm } = useNotification();
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchColumn, setSearchColumn] = useState<string>('__ALL__');
  const [showOnlyDuplicates, setShowOnlyDuplicates] = useState(false);
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(25);

  // Edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editData, setEditData] = useState<Record<string, any>>({});

  // Add state
  const [isAdding, setIsAdding] = useState(false);
  const [newData, setNewData] = useState<Record<string, any>>({});

  // Pending data state for append/replace modal
  const [pendingData, setPendingData] = useState<any[] | null>(null);

  // Detect column mapping between incoming file and existing columns
  const detectedMappings = useMemo(() => {
    if (!pendingData || pendingData.length === 0 || columns.length === 0) return [];
    const newCols = Object.keys(pendingData[0] || {}).filter(k => !k.startsWith('_'));
    const mappings: { from: string; to: string }[] = [];
    newCols.forEach(newCol => {
      const match = suggestColumnMatch(newCol, columns);
      if (match && match !== newCol) {
        mappings.push({ from: newCol, to: match });
      }
    });
    return mappings;
  }, [pendingData, columns]);

  // Check if current participants list has multiple conflicting name columns
  const hasMixedNameColumns = useMemo(() => {
    if (columns.length <= 1) return false;
    const nameCols = columns.filter(c => {
      const norm = normalizeHeader(c);
      return NAME_ALIASES.some(alias => normalizeHeader(alias) === norm || norm.includes(normalizeHeader(alias)));
    });
    return nameCols.length > 1;
  }, [columns]);

  const activeColumns = useMemo(() => {
    if (columns.length > 0) return columns;
    if (rawParticipants.length > 0) {
      return Object.keys(rawParticipants[0]).filter(k => !k.startsWith('_'));
    }
    return ['Nombre', 'Fecha'];
  }, [columns, rawParticipants]);

  // Duplicate detection across participants (by normalized name or key identifier)
  const duplicateAnalysis = useMemo(() => {
    const duplicateIds = new Set<string>();
    const firstSeenMap = new Map<string, string>();

    // Determine best key columns for duplicate detection (DNI/Doc/Email/Name)
    const idCol = activeColumns.find(c => {
      const n = normalizeHeader(c);
      return ['dni', 'documento', 'cedula', 'rut', 'correo', 'email', 'codigo'].some(k => n.includes(k));
    });

    rawParticipants.forEach((p, idx) => {
      const pId = p._id || `idx_${idx}`;
      const nameVal = normalizeHeader(getParticipantName(p));
      const idVal = idCol && p[idCol] ? normalizeHeader(String(p[idCol])) : '';

      // Build composite key if idCol exists, otherwise use normalized participant name
      const key = idVal ? `id:${idVal}` : (nameVal && nameVal !== 'participante' ? `name:${nameVal}` : '');
      if (!key) return;

      if (firstSeenMap.has(key)) {
        duplicateIds.add(pId);
      } else {
        firstSeenMap.set(key, pId);
      }
    });

    return {
      duplicateIds,
      count: duplicateIds.size,
      criteriaLabel: idCol ? `columna "${idCol}"` : 'nombre del participante',
    };
  }, [rawParticipants, activeColumns]);

  const handleRemoveDuplicates = () => {
    if (duplicateAnalysis.count === 0) return;
    confirm({
      title: '¿Eliminar participantes duplicados?',
      message: `Se detectaron ${duplicateAnalysis.count} registros repetidos según ${duplicateAnalysis.criteriaLabel}. Se conservará el primer registro de cada participante y se eliminarán las copias duplicadas.`,
      confirmText: `Eliminar ${duplicateAnalysis.count} Duplicados`,
      cancelText: 'Cancelar',
      variant: 'warning',
      onConfirm: () => {
        setRawParticipants(prev => prev.filter((p, idx) => !duplicateAnalysis.duplicateIds.has(p._id || `idx_${idx}`)));
        setShowOnlyDuplicates(false);
        setCurrentPage(1);
        success(`Se eliminaron ${duplicateAnalysis.count} participantes duplicados.`);
      }
    });
  };

  const handleHarmonizeExistingColumns = () => {
    if (rawParticipants.length === 0) return;
    
    // Find all name alias columns present in columns
    const nameCols = columns.filter(c => {
      const norm = normalizeHeader(c);
      return NAME_ALIASES.some(alias => normalizeHeader(alias) === norm || norm.includes(normalizeHeader(alias)));
    });

    // Consolidate into 'Nombre'
    const updated = rawParticipants.map(p => {
      const name = getParticipantName(p);
      const newP = { ...p, Nombre: name };
      // Remove redundant name alias keys other than 'Nombre'
      nameCols.forEach(col => {
        if (col !== 'Nombre') delete newP[col];
      });
      return newP;
    });

    const otherCols = columns.filter(c => !nameCols.includes(c));
    const newColumns = ['Nombre', ...otherCols];

    setRawParticipants(updated);
    setColumns(newColumns);
    setConfig(prev => ({
      ...prev,
      selectedColumns: prev.selectedColumns.filter(c => newColumns.includes(c))
    }));
    success('Columnas de participantes unificadas correctamente bajo "Nombre".');
  };

  const processData = (data: any[]) => {
    if (data.length === 0) {
      setError('El archivo está vacío');
      return;
    }

    const validData = data.filter(row => 
      Object.values(row).some(val => val !== null && val !== '')
    );

    const uniqueData = Array.from(new Set(validData.map(a => JSON.stringify(a))))
      .map(a => JSON.parse(a));

    if (rawParticipants.length > 0) {
      setPendingData(uniqueData);
      return;
    }

    applyData(uniqueData, false);
  };

  const applyData = (uniqueData: any[], append: boolean, unifyColumns: boolean = true) => {
    let processedData = uniqueData;

    // If appending and unification is enabled, map synonymous columns to existing columns
    if (append && unifyColumns && columns.length > 0) {
      const newCols = Object.keys(uniqueData[0] || {});
      const mapping: Record<string, string> = {};
      newCols.forEach(newCol => {
        const match = suggestColumnMatch(newCol, columns);
        if (match) {
          mapping[newCol] = match;
        }
      });

      if (Object.keys(mapping).length > 0) {
        processedData = applyColumnMapping(uniqueData, mapping);
      }
    }

    const dataWithIds = processedData.map(p => {
      const name = getParticipantName(p);
      return {
        ...p,
        Nombre: p.Nombre || name,
        _id: Math.random().toString(36).substring(2, 15)
      };
    });

    if (append) {
      const newCols = Object.keys(dataWithIds[0] || {}).filter(k => !k.startsWith('_'));
      const mergedCols = Array.from(new Set([...columns, ...newCols]));
      setColumns(mergedCols);
      setRawParticipants(prev => [...prev, ...dataWithIds]);
      
      // Update config, keeping only columns that actually exist in the merged columns
      setConfig(prev => {
        const validSelected = prev.selectedColumns.filter(c => mergedCols.includes(c));
        return {
          ...prev,
          selectedColumns: validSelected.length > 0 ? validSelected : mergedCols.slice(0, 3),
          sensitiveColumns: prev.sensitiveColumns.filter(c => mergedCols.includes(c))
        };
      });
      success(`Se añadieron ${uniqueData.length} participantes con encabezados unificados.`);
    } else {
      const cols = Object.keys(dataWithIds[0] || {}).filter(k => !k.startsWith('_'));
      setRawParticipants(dataWithIds);
      setColumns(cols);
      setConfig(prev => ({
        ...prev,
        selectedColumns: cols.slice(0, 3),
        sensitiveColumns: prev.sensitiveColumns.filter(c => cols.includes(c))
      }));
      success(`Se cargaron ${uniqueData.length} participantes con éxito.`);
    }
    
    setError(null);
    setCurrentPage(1);
    setPendingData(null);
  };

  const onDrop = useCallback((acceptedFiles: File[]) => {
    const file = acceptedFiles[0];
    if (!file) return;

    setError(null);

    if (file.name.endsWith('.csv')) {
      Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        worker: true,
        complete: (results) => {
          processData(results.data);
        },
        error: (err) => {
          setError(`Error al leer CSV: ${err.message}`);
          notifyError(`Error al leer CSV: ${err.message}`);
        }
      });
    } else if (file.name.endsWith('.xlsx') || file.name.endsWith('.xls')) {
      const reader = new FileReader();
      reader.onload = async (e) => {
        try {
          const XLSX = await import('xlsx');
          const data = new Uint8Array(e.target?.result as ArrayBuffer);
          const workbook = XLSX.read(data, { type: 'array' });
          const firstSheetName = workbook.SheetNames[0];
          const worksheet = workbook.Sheets[firstSheetName];
          const json = XLSX.utils.sheet_to_json(worksheet);
          processData(json);
        } catch (err) {
          setError('Error al leer el archivo Excel. Asegúrate de que el formato sea correcto.');
          notifyError('Error al leer el archivo Excel.');
        }
      };
      reader.readAsArrayBuffer(file);
    } else {
      setError('Formato de archivo no soportado. Usa .csv, .xlsx o .xls');
      notifyError('Formato de archivo no soportado.');
    }
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'text/csv': ['.csv'],
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
      'application/vnd.ms-excel': ['.xls']
    },
    multiple: false
  } as any);

  const clearData = () => {
    confirm({
      title: '¿Limpiar lista de participantes?',
      message: `Se eliminarán los ${rawParticipants.length} participantes cargados actualmente.`,
      confirmText: 'Limpiar Lista',
      cancelText: 'Cancelar',
      variant: 'danger',
      onConfirm: () => {
        setRawParticipants([]);
        setColumns([]);
        setSearchQuery('');
        setShowOnlyDuplicates(false);
        setCurrentPage(1);
        success('Lista de participantes vaciada.');
      }
    });
  };

  const filteredParticipants = useMemo(() => {
    let base = rawParticipants;

    if (showOnlyDuplicates && duplicateAnalysis.count > 0) {
      base = base.filter((p, idx) => duplicateAnalysis.duplicateIds.has(p._id || `idx_${idx}`));
    }

    if (!deferredSearchQuery.trim()) return base;
    const lowerQuery = deferredSearchQuery.toLowerCase();

    return base.filter(p => {
      if (searchColumn !== '__ALL__' && activeColumns.includes(searchColumn)) {
        const cellVal = String(p[searchColumn] ?? (searchColumn.toLowerCase().includes('nombre') ? getParticipantName(p) : '')).toLowerCase();
        return cellVal.includes(lowerQuery);
      }
      return (
        getParticipantName(p).toLowerCase().includes(lowerQuery) ||
        activeColumns.some(col => String(p[col] || '').toLowerCase().includes(lowerQuery))
      );
    });
  }, [rawParticipants, deferredSearchQuery, activeColumns, searchColumn, showOnlyDuplicates, duplicateAnalysis]);

  const totalPages = Math.max(1, Math.ceil(filteredParticipants.length / itemsPerPage));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const paginatedParticipants = filteredParticipants.slice(
    (safeCurrentPage - 1) * itemsPerPage,
    safeCurrentPage * itemsPerPage
  );

  const handleEditClick = (participant: Participant) => {
    setEditingId(participant._id!);
    setEditData({ ...participant });
  };

  const handleSaveEdit = () => {
    setRawParticipants(prev => prev.map(p => p._id === editingId ? { ...editData, _id: p._id } : p));
    setEditingId(null);
  };

  const handleDelete = (id: string) => {
    setRawParticipants(prev => prev.filter(p => p._id !== id));
  };

  const handleAddClick = () => {
    let currentCols = columns;
    if (currentCols.length === 0) {
      currentCols = ['Nombre', 'Fecha'];
      setColumns(currentCols);
      setConfig(prev => {
        const validSelected = prev.selectedColumns.filter(c => currentCols.includes(c));
        return {
          ...prev, 
          selectedColumns: validSelected.length > 0 ? validSelected : ['Nombre'],
          sensitiveColumns: prev.sensitiveColumns.filter(c => currentCols.includes(c))
        };
      });
    }
    setIsAdding(true);
    
    // Auto-fill date if a date column exists
    const initialData: Record<string, any> = {};
    currentCols.forEach(col => {
      if (col.toLowerCase().includes('fecha') || col.toLowerCase().includes('date')) {
        initialData[col] = new Date().toLocaleDateString();
      } else {
        initialData[col] = '';
      }
    });
    setNewData(initialData);
  };

  const handleSaveNew = () => {
    const hasValues = Object.entries(newData).some(([k, v]) => !k.startsWith('_') && String(v || '').trim() !== '');
    if (!hasValues) {
      warning('Por favor ingresa al menos un dato para el participante.');
      return;
    }
    const currentCols = columns.length > 0 ? columns : Object.keys(newData).filter(k => !k.startsWith('_'));
    if (columns.length === 0 && currentCols.length > 0) {
      setColumns(currentCols);
      if (config.selectedColumns.length === 0) {
        setConfig(prev => ({ ...prev, selectedColumns: [currentCols[0]] }));
      }
    }
    const newParticipant: Participant = {
      ...newData,
      _id: Math.random().toString(36).substring(2, 15)
    };
    setRawParticipants(prev => [newParticipant, ...prev]);
    setIsAdding(false);
    setNewData({});
    success('Participante añadido con éxito.');
  };

  return (
    <div className="w-full">
      <div className="flex flex-col md:flex-row md:items-center justify-between mb-5 gap-3">
        <div className="min-w-0">
          <h2 className="text-xl sm:text-3xl font-extrabold text-[var(--text-main)]">Participantes</h2>
          <p className="text-xs sm:text-sm text-[#7C6E65] mt-0.5">
            Sube, busca, depura duplicados y gestiona la lista del sorteo.
          </p>
        </div>

        {/* Single-line compact horizontal action bar on mobile & desktop */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 overflow-x-auto pb-0.5 shrink-0">
          {rawParticipants.length > 0 && onNextStep && (
            <button
              type="button"
              onClick={onNextStep}
              className="clay-btn-primary min-h-9 sm:min-h-10 flex items-center gap-1.5 px-3 sm:px-4 py-1.5 sm:py-2 text-xs cursor-pointer whitespace-nowrap shrink-0"
            >
              <i className="fa-solid fa-gift text-[11px]" aria-hidden="true" />
              <span className="sm:hidden">Premios</span>
              <span className="hidden sm:inline">Configurar Premios</span>
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
          {canEdit && (
            <button
              type="button"
              onClick={handleAddClick}
              className="clay-btn-neutral min-h-9 sm:min-h-10 flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 sm:py-2 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
            >
              <i className="fa-solid fa-user-plus text-[11px]" style={{ color: 'var(--color-primary)' }} aria-hidden="true" />
              <span className="sm:hidden">Añadir</span>
              <span className="hidden sm:inline">Añadir Manualmente</span>
            </button>
          )}
          {canDelete && rawParticipants.length > 0 && (
            <button
              type="button"
              onClick={clearData}
              className="min-h-9 sm:min-h-10 flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-2xl text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
            >
              <i className="fa-solid fa-trash-can text-[11px]" aria-hidden="true" />
              <span className="sm:hidden">Limpiar</span>
              <span className="hidden sm:inline">Limpiar Lista</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl flex items-center gap-3 text-red-700">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          <p>{error}</p>
        </div>
      )}

      {/* Duplicate Detection Banner */}
      {duplicateAnalysis.count > 0 && (
        <div className="mb-4 p-4 bg-amber-50 border border-amber-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-amber-950 text-sm animate-in fade-in">
          <div className="flex items-center gap-2.5">
            <Layers className="w-5 h-5 text-amber-600 shrink-0" />
            <div>
              <span className="font-bold">
                Se detectaron {duplicateAnalysis.count} {duplicateAnalysis.count === 1 ? 'participante duplicado' : 'participantes duplicados'}:{' '}
              </span>
              <span>
                Identificados por {duplicateAnalysis.criteriaLabel}. Puedes filtrarlos para revisarlos o eliminar las copias repetidas en un clic.
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => {
                setShowOnlyDuplicates(prev => !prev);
                setCurrentPage(1);
              }}
              className={`px-3.5 py-2 rounded-xl font-bold text-xs transition-colors cursor-pointer border ${
                showOnlyDuplicates
                  ? 'bg-amber-900 text-white border-amber-900'
                  : 'bg-white text-amber-900 border-amber-300 hover:bg-amber-100'
              }`}
            >
              {showOnlyDuplicates ? 'Mostrar Todos' : 'Ver Duplicados'}
            </button>
            <button
              onClick={handleRemoveDuplicates}
              className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-bold text-xs whitespace-nowrap shadow-xs transition-colors cursor-pointer"
            >
              Eliminar {duplicateAnalysis.count} Duplicados
            </button>
          </div>
        </div>
      )}

      {/* Banner if existing data has conflicting name columns */}
      {hasMixedNameColumns && (
        <div className="mb-4 p-4 bg-indigo-50 border border-indigo-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-indigo-950 text-sm animate-in fade-in">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-5 h-5 text-indigo-600 shrink-0" />
            <div>
              <span className="font-bold">Encabezados de nombres diferentes detectados: </span>
              <span>Hay participantes con 'Nombre' y otros con 'Nombres y Apellidos'. Puedes unificarlos para que compartan la misma columna.</span>
            </div>
          </div>
          <button
            onClick={handleHarmonizeExistingColumns}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs whitespace-nowrap shadow-xs transition-colors shrink-0 cursor-pointer"
          >
            Unificar en "Nombre"
          </button>
        </div>
      )}

      {pendingData && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 backdrop-blur-xs">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-lg w-full shadow-2xl animate-in zoom-in-95 duration-200 border border-gray-100">
            <h3 className="text-2xl font-bold text-gray-800 mb-2">¿Cómo deseas integrar el archivo?</h3>
            <p className="text-gray-600 mb-4 text-sm">
              Has cargado un nuevo archivo con <strong>{pendingData.length}</strong> participantes, y ya tienes participantes registrados.
            </p>

            {detectedMappings.length > 0 && (
              <div className="p-3.5 bg-indigo-50/80 border border-indigo-200 rounded-2xl mb-4 text-xs">
                <div className="font-bold text-indigo-900 flex items-center gap-1.5 mb-1.5">
                  <Sparkles className="w-4 h-4 text-indigo-600 shrink-0" />
                  <span>Unificación Automática de Columnas</span>
                </div>
                <p className="text-indigo-700 mb-2">
                  Detectamos campos equivalentes. Se unificarán para que todos los participantes compartan las mismas columnas y ningún nombre se pierda:
                </p>
                <div className="space-y-1.5">
                  {detectedMappings.map(({ from, to }) => (
                    <div key={from} className="flex items-center justify-between font-mono text-[11px] bg-white px-3 py-1.5 rounded-lg border border-indigo-100 shadow-2xs">
                      <span className="text-amber-800 font-semibold">{from} (Excel)</span>
                      <ArrowRight className="w-3 h-3 text-indigo-400 shrink-0" />
                      <span className="text-emerald-800 font-bold">{to} (Lista Actual)</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2.5">
              <button
                onClick={() => applyData(pendingData, true, true)}
                className="w-full text-left p-3.5 rounded-xl border-2 border-indigo-500 bg-indigo-50/60 hover:bg-indigo-50 transition-colors flex items-start gap-3 cursor-pointer"
              >
                <div className="p-2 bg-indigo-600 text-white rounded-lg shrink-0 mt-0.5">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-bold text-indigo-950 text-sm">Añadir unificando columnas (Recomendado)</div>
                  <div className="text-xs text-indigo-700 mt-0.5">
                    Unifica los nombres del Excel con la columna actual para que todos figuren juntos sin perder ningún dato.
                  </div>
                </div>
              </button>

              <button
                onClick={() => applyData(pendingData, true, false)}
                className="w-full text-left p-3.5 rounded-xl border border-gray-200 hover:border-gray-400 hover:bg-gray-50 transition-colors flex items-start gap-3 cursor-pointer"
              >
                <div className="p-2 bg-gray-100 text-gray-700 rounded-lg shrink-0 mt-0.5">
                  <Plus className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-bold text-gray-800 text-sm">Añadir manteniendo columnas separadas</div>
                  <div className="text-xs text-gray-500 mt-0.5">Agrega las columnas del Excel como columnas nuevas e independientes.</div>
                </div>
              </button>
              
              <button
                onClick={() => applyData(pendingData, false, false)}
                className="w-full text-left p-3.5 rounded-xl border border-orange-200 hover:border-orange-400 hover:bg-orange-50/50 transition-colors flex items-start gap-3 cursor-pointer"
              >
                <div className="p-2 bg-orange-100 text-orange-700 rounded-lg shrink-0 mt-0.5">
                  <UploadCloud className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-bold text-orange-950 text-sm">Reemplazar lista actual</div>
                  <div className="text-xs text-orange-700 mt-0.5">Se borrará la lista actual y se usará solo el nuevo archivo.</div>
                </div>
              </button>
            </div>
            <div className="mt-5 flex justify-end">
              <button
                onClick={() => setPendingData(null)}
                className="px-4 py-2 text-sm text-gray-500 hover:text-gray-700 font-medium transition-colors cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {rawParticipants.length === 0 && !isAdding ? (
        <div 
          {...getRootProps()} 
          className={`clay-card border-2 border-dashed p-12 sm:p-16 text-center cursor-pointer ${
            isDragActive ? 'scale-[1.01]' : ''
          }`}
          style={{ 
            borderColor: isDragActive ? 'var(--color-primary)' : '#E7D8CD',
            backgroundColor: isDragActive ? 'var(--color-primary-soft)' : '#FFFFFF'
          }}
        >
          <input {...getInputProps()} />
          <div className="clay-icon-circle w-20 h-20 mx-auto mb-5">
            <UploadCloud className="w-10 h-10" />
          </div>
          <h3 className="text-xl sm:text-2xl font-extrabold text-[var(--text-main)] mb-2">
            {isDragActive ? 'Suelta el archivo aquí...' : 'Sube tu lista de participantes'}
          </h3>
          <p className="text-[#7C6E65] text-sm mb-6 max-w-md mx-auto">
            Arrastra y suelta un archivo CSV o Excel (.xlsx, .xls) con los datos de los participantes, o haz clic para seleccionar uno.
          </p>
          <div className="flex justify-center gap-3 text-xs font-bold text-[#7C6E65]">
            <span className="px-3 py-1 rounded-full bg-[#FAF6F3] border border-[#F0E6DF] flex items-center gap-1.5"><FileText className="w-3.5 h-3.5" /> CSV</span>
            <span className="px-3 py-1 rounded-full bg-[#FAF6F3] border border-[#F0E6DF] flex items-center gap-1.5"><FileText className="w-3.5 h-3.5" /> Excel</span>
          </div>
        </div>
      ) : (
        <div className="clay-card overflow-hidden flex flex-col h-[72vh]">
          {/* Search & Toolbar Header */}
          <div className="p-4 border-b border-[#F0E6DF] flex flex-col lg:flex-row lg:items-center justify-between bg-[#FAF6F3] gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2 text-[var(--text-main)] font-extrabold">
                <span className="clay-icon-circle w-8 h-8">
                  <Users className="w-4 h-4" />
                </span>
                <span>{filteredParticipants.length}</span>
                <span className="text-[#7C6E65] font-semibold text-sm">
                  {filteredParticipants.length !== rawParticipants.length
                    ? `de ${rawParticipants.length} participantes`
                    : 'Participantes'}
                </span>
              </div>
              <div 
                {...getRootProps()} 
                className="clay-btn-soft text-xs px-3 py-1.5 cursor-pointer"
              >
                <input {...getInputProps()} />
                + Cargar otro Excel/CSV
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Column Filter */}
              <select
                value={searchColumn}
                onChange={(e) => {
                  setSearchColumn(e.target.value);
                  setCurrentPage(1);
                }}
                className="clay-input px-3 py-2 bg-white text-xs font-semibold cursor-pointer"
              >
                <option value="__ALL__">Todas las columnas</option>
                {activeColumns.map(col => (
                  <option key={col} value={col}>Buscar en: {col}</option>
                ))}
              </select>

              {/* Search Input with clear button */}
              <div className="relative flex-1 sm:w-64">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#A6978D]" />
                <input 
                  type="text"
                  placeholder="Buscar por nombre, DNI, correo..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="clay-input pl-9 pr-8 py-2 bg-white text-sm w-full"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setCurrentPage(1);
                    }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#A6978D] hover:text-[var(--text-main)] cursor-pointer"
                    title="Limpiar búsqueda"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </div>
          
          <div className="overflow-auto flex-1 p-0">
            <table className="w-full text-sm text-left">
              <thead className="text-[11px] text-[#7C6E65] uppercase bg-[#FAF6F3] sticky top-0 border-b border-[#F0E6DF] z-10 font-extrabold tracking-wider">
                <tr>
                  <th className="px-5 py-3.5 w-16">#</th>
                  {activeColumns.map(col => (
                    <th key={col} className="px-5 py-3.5">{col}</th>
                  ))}
                  <th className="px-5 py-3.5 text-right w-24">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F7F0EA]">
                {isAdding && (
                  <tr style={{ backgroundColor: 'var(--color-primary-softer)' }}>
                    <td className="px-5 py-3.5 font-bold text-xs" style={{ color: 'var(--color-primary)' }}>Nuevo</td>
                    {activeColumns.map(col => (
                      <td key={col} className="px-5 py-3.5">
                        <input 
                          type="text"
                          value={newData[col] || ''}
                          onChange={(e) => setNewData({ ...newData, [col]: e.target.value })}
                          className="clay-input w-full px-3 py-1.5 bg-white text-sm"
                          placeholder={col}
                        />
                      </td>
                    ))}
                    <td className="px-5 py-3.5 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button type="button" onClick={handleSaveNew} className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-full cursor-pointer" title="Guardar">
                          <Save className="w-4 h-4" />
                        </button>
                        <button type="button" onClick={() => setIsAdding(false)} className="p-1.5 text-[#A6978D] hover:bg-[#FAF6F3] rounded-full cursor-pointer" title="Cancelar">
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                )}
                
                {paginatedParticipants.map((p, i) => {
                  const isEditing = editingId === p._id;
                  const globalIndex = (safeCurrentPage - 1) * itemsPerPage + i + 1;
                  const isDuplicate = duplicateAnalysis.duplicateIds.has(p._id || '');
                  
                  return (
                    <tr key={p._id || globalIndex} className={`clay-row-hover ${isDuplicate ? 'bg-amber-50/40' : ''}`}>
                      <td className="px-5 py-3.5 text-[#A6978D] font-mono text-xs">
                        <div className="flex items-center gap-1.5">
                          <span>{globalIndex}</span>
                          {isDuplicate && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-sans font-bold text-[10px]" title="Participante duplicado">
                              Dup
                            </span>
                          )}
                        </div>
                      </td>
                      {activeColumns.map(col => {
                        const cellText = String(
                          p[col] !== undefined && String(p[col]).trim() !== ''
                            ? p[col]
                            : (col.toLowerCase().includes('nombre') ? getParticipantName(p) : '-')
                        );
                        const isWhatsAppSent = cellText.toLowerCase().includes('whatsapp');
                        const isEmittedStatus = col.toLowerCase() === 'estado' && cellText.toLowerCase() === 'emitido';
                        return (
                          <td key={col} className="px-5 py-3.5 text-[var(--text-main)] max-w-[220px]">
                            {isEditing ? (
                              <input 
                                type="text"
                                value={editData[col] || ''}
                                onChange={(e) => setEditData({ ...editData, [col]: e.target.value })}
                                className="clay-input w-full px-2.5 py-1 bg-white text-sm"
                              />
                            ) : isWhatsAppSent ? (
                              <span className="clay-badge-mint inline-flex items-center gap-1 text-[11px] px-2.5 py-0.5 whitespace-nowrap">
                                <i className="fa-brands fa-whatsapp text-xs text-[#25D366]" aria-hidden="true" />
                                {cellText}
                              </span>
                            ) : isEmittedStatus ? (
                              <span className="clay-badge-primary inline-flex items-center text-[11px] px-2.5 py-0.5 whitespace-nowrap">
                                {cellText}
                              </span>
                            ) : (
                              <div className="truncate font-medium" title={cellText}>
                                {cellText}
                              </div>
                            )}
                          </td>
                        );
                      })}
                      <td className="px-5 py-3.5 text-right">
                        {isEditing ? (
                          <div className="flex items-center justify-end gap-2">
                            <button type="button" onClick={handleSaveEdit} className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-full cursor-pointer" title="Guardar">
                              <Save className="w-4 h-4" />
                            </button>
                            <button type="button" onClick={() => setEditingId(null)} className="p-1.5 text-[#A6978D] hover:bg-[#FAF6F3] rounded-full cursor-pointer" title="Cancelar">
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-end gap-1.5">
                            {canEdit && (
                              <button type="button" onClick={() => handleEditClick(p)} className="p-1.5 text-[#7C6E65] hover:text-[var(--text-main)] hover:bg-[#FAF6F3] rounded-full cursor-pointer" title="Editar">
                                <Edit2 className="w-4 h-4" />
                              </button>
                            )}
                            {canDelete && (
                              <button onClick={() => handleDelete(p._id!)} className="p-1.5 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors" title="Eliminar">
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {paginatedParticipants.length === 0 && !isAdding && (
                  <tr>
                    <td colSpan={activeColumns.length + 2} className="px-6 py-12 text-center text-gray-500">
                      No se encontraron participantes con el criterio de búsqueda actual.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          
          {/* Pagination Footer */}
          <div className="p-4 border-t border-gray-100 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 text-xs sm:text-sm text-gray-500">
              <span>
                Mostrando{' '}
                <strong>{filteredParticipants.length === 0 ? 0 : (safeCurrentPage - 1) * itemsPerPage + 1}</strong> a{' '}
                <strong>{Math.min(safeCurrentPage * itemsPerPage, filteredParticipants.length)}</strong> de{' '}
                <strong>{filteredParticipants.length}</strong>
              </span>
              <select
                value={itemsPerPage}
                onChange={(e) => {
                  setItemsPerPage(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="px-2.5 py-1 rounded-lg border border-gray-200 bg-gray-50 text-xs font-semibold text-gray-700 focus:outline-none"
              >
                <option value={25}>25 por página</option>
                <option value={50}>50 por página</option>
                <option value={100}>100 por página</option>
                <option value={250}>250 por página</option>
              </select>
            </div>

            {totalPages > 1 && (
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setCurrentPage(1)}
                  disabled={safeCurrentPage === 1}
                  className="px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  Primera
                </button>
                <button 
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  disabled={safeCurrentPage === 1}
                  className="p-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-xs sm:text-sm font-bold text-gray-700 px-3">
                  Página {safeCurrentPage} de {totalPages}
                </span>
                <button 
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  disabled={safeCurrentPage === totalPages}
                  className="p-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setCurrentPage(totalPages)}
                  disabled={safeCurrentPage === totalPages}
                  className="px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  Última
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
