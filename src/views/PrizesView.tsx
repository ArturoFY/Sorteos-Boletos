import React, { useState, useMemo, useRef } from 'react';
import { Prize, Customization, WinnerRecord } from '../types';
import { Plus, Edit2, Trash2, Gift, Minus, ImagePlus, X, Loader2 } from 'lucide-react';
import { useNotification } from '../context/NotificationContext';
import { compressPrizeImage } from '../utils/imageCompress';

interface PrizesViewProps {
  prizes: Prize[];
  setPrizes: React.Dispatch<React.SetStateAction<Prize[]>>;
  winners?: WinnerRecord[];
  customization: Customization;
  onNextStep?: () => void;
  canEdit?: boolean;
  canDelete?: boolean;
}

export default function PrizesView({
  prizes,
  setPrizes,
  winners = [],
  onNextStep,
  canEdit = true,
  canDelete = true,
}: PrizesViewProps) {
  const { success, warning, error } = useNotification();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editQuantity, setEditQuantity] = useState<number>(1);
  const [editImageUrl, setEditImageUrl] = useState<string | null>(null);
  const [isCompressingEdit, setIsCompressingEdit] = useState(false);

  const [newPrizeName, setNewPrizeName] = useState('');
  const [newPrizeQty, setNewPrizeQty] = useState<number>(1);
  const [newPrizeImage, setNewPrizeImage] = useState<string | null>(null);
  const [isCompressingNew, setIsCompressingNew] = useState(false);

  const newFileInputRef = useRef<HTMLInputElement | null>(null);
  const editFileInputRef = useRef<HTMLInputElement | null>(null);

  // Count how many times each prize has been awarded
  const awardedCounts = useMemo(() => {
    const map: Record<string, number> = {};
    winners.forEach(w => {
      if (w.prize?.id) {
        map[w.prize.id] = (map[w.prize.id] || 0) + 1;
      }
    });
    return map;
  }, [winners]);

  const totalUnits = useMemo(() => {
    return prizes.reduce((acc, p) => acc + Math.max(1, p.quantity ?? 1), 0);
  }, [prizes]);

  const totalAwarded = useMemo(() => {
    return prizes.reduce((acc, p) => {
      const qty = Math.max(1, p.quantity ?? 1);
      const awarded = awardedCounts[p.id] || 0;
      return acc + Math.min(qty, awarded);
    }, 0);
  }, [prizes, awardedCounts]);

  const handleSelectNewImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsCompressingNew(true);
    try {
      const compressed = await compressPrizeImage(file);
      setNewPrizeImage(compressed);
    } catch (err: any) {
      error(err?.message || 'No se pudo procesar la imagen del premio.');
    } finally {
      setIsCompressingNew(false);
    }
  };

  const handleSelectEditImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsCompressingEdit(true);
    try {
      const compressed = await compressPrizeImage(file);
      setEditImageUrl(compressed);
    } catch (err: any) {
      error(err?.message || 'No se pudo procesar la imagen del premio.');
    } finally {
      setIsCompressingEdit(false);
    }
  };

  const handleCreatePrize = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPrizeName.trim();
    if (!trimmed) {
      warning('Ingresa un nombre para el premio.');
      return;
    }
    const validQty = Math.max(1, Number(newPrizeQty) || 1);
    const newPrize: Prize = {
      id: Math.random().toString(36).substring(2, 9),
      name: trimmed,
      quantity: validQty,
      imageUrl: newPrizeImage || null,
    };
    setPrizes(prev => [...prev, newPrize]);
    setNewPrizeName('');
    setNewPrizeQty(1);
    setNewPrizeImage(null);
    success(`Premio "${trimmed}" (${validQty} ${validQty === 1 ? 'unidad' : 'unidades'}) añadido.`);
  };

  const handleStartEdit = (prize: Prize) => {
    setEditingId(prize.id);
    setEditName(prize.name);
    setEditQuantity(Math.max(1, prize.quantity ?? 1));
    setEditImageUrl(prize.imageUrl ?? null);
  };

  const handleSave = (id: string) => {
    if (!editName.trim()) {
      warning('El nombre del premio no puede estar vacío.');
      return;
    }
    const validQty = Math.max(1, Number(editQuantity) || 1);
    setPrizes(
      prizes.map(p =>
        p.id === id
          ? { ...p, name: editName.trim(), quantity: validQty, imageUrl: editImageUrl ?? null }
          : p
      )
    );
    setEditingId(null);
    success('Premio actualizado.');
  };

  const handleAdjustQuantity = (id: string, delta: number) => {
    setPrizes(prev =>
      prev.map(p => {
        if (p.id !== id) return p;
        const currentQty = Math.max(1, p.quantity ?? 1);
        const awarded = awardedCounts[p.id] || 0;
        const nextQty = Math.max(1, Math.max(awarded, currentQty + delta));
        return { ...p, quantity: nextQty };
      })
    );
  };

  const handleDelete = (id: string) => {
    setPrizes(prizes.filter(p => p.id !== id));
  };

  return (
    <div className="w-full min-w-0">
      <div className="flex items-center justify-between mb-4 sm:mb-6 gap-3">
        <div className="min-w-0">
          <h2 className="text-xl sm:text-3xl font-extrabold text-[var(--text-main)] truncate">Premios y Stock</h2>
          <p className="text-xs sm:text-sm text-[#7C6E65] mt-0.5 break-words">
            Configura los premios, su fotografía (máx. 2 MB) y las unidades disponibles.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {prizes.length > 0 && onNextStep && (
            <button
              type="button"
              onClick={onNextStep}
              className="clay-btn-primary flex items-center gap-1.5 px-3.5 sm:px-5 py-2 sm:py-2.5 text-xs sm:text-sm cursor-pointer whitespace-nowrap"
            >
              <span>Ir al Sorteo</span>
              <i className="fa-solid fa-play text-[11px]" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Horizontal 3-column KPI Summary Bar */}
      {prizes.length > 0 && (
        <div className="grid grid-cols-3 gap-2 sm:gap-4 mb-5">
          <div className="clay-card-sm p-2.5 sm:p-4 flex flex-col sm:flex-row items-center gap-1.5 sm:gap-3 text-center sm:text-left min-w-0">
            <div className="clay-icon-circle w-9 h-9 sm:w-11 sm:h-11 shrink-0">
              <i className="fa-solid fa-gift text-sm sm:text-base" aria-hidden="true" />
            </div>
            <div className="min-w-0 w-full">
              <div className="text-[10px] sm:text-xs font-bold text-[#7C6E65] uppercase leading-tight truncate">
                <span className="sm:hidden">Tipos</span>
                <span className="hidden sm:inline">Tipos de Premio</span>
              </div>
              <div className="text-lg sm:text-xl font-black text-[var(--text-main)] tabular-nums leading-tight mt-0.5">
                {prizes.length}
              </div>
            </div>
          </div>

          <div className="clay-card-sm p-2.5 sm:p-4 flex flex-col sm:flex-row items-center gap-1.5 sm:gap-3 text-center sm:text-left min-w-0">
            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-full flex items-center justify-center bg-emerald-50 text-emerald-600 shrink-0">
              <i className="fa-solid fa-boxes-stacked text-sm sm:text-base" aria-hidden="true" />
            </div>
            <div className="min-w-0 w-full">
              <div className="text-[10px] sm:text-xs font-bold text-[#7C6E65] uppercase leading-tight truncate">
                <span className="sm:hidden">Disponibles</span>
                <span className="hidden sm:inline">Unidades Disponibles</span>
              </div>
              <div className="text-lg sm:text-xl font-black text-emerald-700 tabular-nums leading-tight mt-0.5">
                {Math.max(0, totalUnits - totalAwarded)}{' '}
                <span className="text-xs sm:text-sm font-normal text-[#A6978D]">/ {totalUnits}</span>
              </div>
            </div>
          </div>

          <div className="clay-card-sm p-2.5 sm:p-4 flex flex-col sm:flex-row items-center gap-1.5 sm:gap-3 text-center sm:text-left min-w-0">
            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-full flex items-center justify-center bg-amber-50 text-amber-600 shrink-0">
              <i className="fa-solid fa-circle-check text-sm sm:text-base" aria-hidden="true" />
            </div>
            <div className="min-w-0 w-full">
              <div className="text-[10px] sm:text-xs font-bold text-[#7C6E65] uppercase leading-tight truncate">
                <span className="sm:hidden">Entregados</span>
                <span className="hidden sm:inline">Premios Entregados</span>
              </div>
              <div className="text-lg sm:text-xl font-black text-[var(--text-main)] tabular-nums leading-tight mt-0.5">
                {totalAwarded}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Quick Add Prize Form with Image Upload (Max 2 MB, auto-compressed) */}
      <form
        onSubmit={handleCreatePrize}
        className="clay-card p-4 sm:p-5 mb-6 flex flex-col lg:flex-row items-stretch lg:items-end gap-3.5 sm:gap-4"
      >
        {/* Image Uploader Thumbnail */}
        <div className="shrink-0">
          <label className="block text-xs font-bold text-[#6B5D54] uppercase tracking-wider mb-1.5">
            Foto (Opcional)
          </label>
          <input
            ref={newFileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleSelectNewImage}
            className="hidden"
          />
          {newPrizeImage ? (
            <div className="relative w-14 h-14 rounded-2xl border border-[#F0E6DF] bg-[#FAF6F3] overflow-hidden">
              <img src={newPrizeImage} alt="Vista previa" className="w-full h-full object-cover" />
              <button
                type="button"
                onClick={() => setNewPrizeImage(null)}
                className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-slate-900/80 text-white flex items-center justify-center cursor-pointer hover:bg-rose-600"
                title="Quitar imagen"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => newFileInputRef.current?.click()}
              disabled={isCompressingNew}
              className="w-full lg:w-auto h-[42px] px-3.5 rounded-xl border border-dashed border-[#D9C8BC] bg-[#FAF6F3] hover:bg-white text-[#6B5D54] text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              title="Subir imagen del premio (máx. 2 MB, optimizada automáticamente)"
            >
              {isCompressingNew ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ImagePlus className="w-4 h-4" />
              )}
              <span>{isCompressingNew ? 'Optimizando...' : 'Subir Foto'}</span>
            </button>
          )}
        </div>

        <div className="flex-1 min-w-0">
          <label className="block text-xs font-bold text-[#6B5D54] uppercase tracking-wider mb-1.5">
            Nombre del Premio
          </label>
          <input
            type="text"
            value={newPrizeName}
            onChange={(e) => setNewPrizeName(e.target.value)}
            placeholder="Ej. Canasta Navideña, Televisor 55'', Vale de Consumo..."
            className="clay-input w-full px-4 py-2.5 text-sm font-medium"
          />
        </div>

        <div className="flex items-end gap-3">
          <div className="w-28 sm:w-32 shrink-0">
            <label className="block text-xs font-bold text-[#6B5D54] uppercase tracking-wider mb-1.5">
              Stock
            </label>
            <input
              type="number"
              min={1}
              max={999}
              value={newPrizeQty}
              onChange={(e) => setNewPrizeQty(Math.max(1, parseInt(e.target.value) || 1))}
              className="clay-input w-full px-3 py-2.5 text-sm font-bold text-center"
            />
          </div>

          <button
            type="submit"
            disabled={isCompressingNew}
            className="clay-btn-primary flex-1 lg:flex-initial flex items-center justify-center gap-2 px-5 py-2.5 text-sm cursor-pointer whitespace-nowrap disabled:opacity-60"
          >
            <Plus className="w-4 h-4" />
            <span>Añadir Premio</span>
          </button>
        </div>
      </form>

      <div className="clay-card overflow-hidden">
        {prizes.length === 0 ? (
          <div className="p-10 sm:p-12 text-center flex flex-col items-center">
            <div className="clay-icon-circle w-16 h-16 mb-4">
              <Gift className="w-8 h-8" />
            </div>
            <h3 className="text-lg font-bold text-[var(--text-main)]">No hay premios registrados</h3>
            <p className="text-[#7C6E65] mt-1 text-sm max-w-md">
              Usa el formulario superior para añadir tus premios, adjuntar su foto (máx. 2 MB) y definir su stock.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-[#F7F0EA]">
            {prizes.map(prize => {
              const totalQty = Math.max(1, prize.quantity ?? 1);
              const awarded = awardedCounts[prize.id] || 0;
              const remaining = Math.max(0, totalQty - awarded);
              const isDepleted = remaining === 0;

              return (
                <li key={prize.id} className="clay-row-hover p-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
                  {editingId === prize.id ? (
                    <div className="flex-1 flex flex-col md:flex-row items-stretch md:items-center gap-3 min-w-0">
                      <input
                        ref={editFileInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleSelectEditImage}
                        className="hidden"
                      />
                      <div className="flex items-center gap-2.5 shrink-0">
                        {editImageUrl ? (
                          <div className="relative w-12 h-12 rounded-xl border border-[#F0E6DF] bg-[#FAF6F3] overflow-hidden shrink-0">
                            <img src={editImageUrl} alt="Premio" className="w-full h-full object-cover" />
                            <button
                              type="button"
                              onClick={() => setEditImageUrl(null)}
                              className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-slate-900/80 text-white flex items-center justify-center cursor-pointer hover:bg-rose-600"
                              title="Quitar imagen"
                            >
                              <X className="w-2.5 h-2.5" />
                            </button>
                          </div>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => editFileInputRef.current?.click()}
                          disabled={isCompressingEdit}
                          className="px-3 py-2 rounded-xl border border-dashed border-[#D9C8BC] bg-[#FAF6F3] hover:bg-white text-[#6B5D54] text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
                        >
                          {isCompressingEdit ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <ImagePlus className="w-3.5 h-3.5" />
                          )}
                          <span>{editImageUrl ? 'Cambiar foto' : 'Añadir foto'}</span>
                        </button>
                      </div>

                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="clay-input flex-1 min-w-0 px-3.5 py-2 text-sm"
                        autoFocus
                        onKeyDown={(e) => e.key === 'Enter' && handleSave(prize.id)}
                      />

                      <div className="flex items-center flex-wrap gap-2 shrink-0">
                        <span className="text-xs font-semibold text-[#7C6E65]">Stock:</span>
                        <input
                          type="number"
                          min={Math.max(1, awarded)}
                          max={999}
                          value={editQuantity}
                          onChange={(e) => setEditQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                          className="clay-input w-20 px-2.5 py-2 text-center font-bold text-sm"
                          onKeyDown={(e) => e.key === 'Enter' && handleSave(prize.id)}
                        />
                        <button
                          type="button"
                          onClick={() => handleSave(prize.id)}
                          disabled={isCompressingEdit}
                          className="clay-btn-primary px-3.5 py-2 text-xs sm:text-sm cursor-pointer"
                        >
                          Guardar
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="clay-btn-neutral px-3 py-2 text-xs sm:text-sm cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex-1 flex items-center gap-3 min-w-0">
                        {prize.imageUrl ? (
                          <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl border border-[#F0E6DF] bg-[#FAF6F3] overflow-hidden shrink-0 shadow-2xs">
                            <img
                              src={prize.imageUrl}
                              alt={prize.name}
                              className={`w-full h-full object-cover ${isDepleted ? 'opacity-50 grayscale' : ''}`}
                            />
                          </div>
                        ) : (
                          <div
                            className="w-11 h-11 rounded-full flex items-center justify-center shrink-0 font-bold"
                            style={{
                              backgroundColor: isDepleted ? '#FAF6F3' : 'var(--color-primary-soft)',
                              color: isDepleted ? '#A6978D' : 'var(--color-primary)',
                            }}
                          >
                            <Gift className="w-5 h-5" />
                          </div>
                        )}

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                            <span className={`text-sm sm:text-base font-extrabold break-words leading-snug ${isDepleted ? 'text-[#A6978D] line-through' : 'text-[var(--text-main)]'}`}>
                              {prize.name}
                            </span>
                            {isDepleted ? (
                              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FAF6F3] text-[#7C6E65] border border-[#F0E6DF]">
                                Agotado ({awarded}/{totalQty})
                              </span>
                            ) : (
                              <span className="clay-badge-mint px-2.5 py-0.5 text-[11px]">
                                {remaining} {remaining === 1 ? 'disponible' : 'disponibles'} {totalQty > 1 ? `(de ${totalQty})` : ''}
                              </span>
                            )}
                            {awarded > 0 && !isDepleted && (
                              <span className="clay-badge-primary px-2.5 py-0.5 text-[11px]">
                                {awarded} {awarded === 1 ? 'entregado' : 'entregados'}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-1.5 sm:gap-2 shrink-0">
                        {/* Quick stock stepper */}
                        {canEdit && (
                          <div className="flex items-center border border-[#F0E6DF] rounded-full bg-[#FAF6F3] overflow-hidden mr-1">
                            <button
                              type="button"
                              onClick={() => handleAdjustQuantity(prize.id, -1)}
                              disabled={totalQty <= Math.max(1, awarded)}
                              className="p-2 text-[#6B5D54] hover:bg-white disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                              title="Reducir stock"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="px-2.5 sm:px-3 text-xs font-bold text-[var(--text-main)] tabular-nums" title="Stock total configurado">
                              {totalQty} u.
                            </span>
                            <button
                              type="button"
                              onClick={() => handleAdjustQuantity(prize.id, 1)}
                              className="p-2 text-[#6B5D54] hover:bg-white cursor-pointer"
                              title="Aumentar stock"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}

                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => handleStartEdit(prize)}
                            className="p-2 text-[#7C6E65] hover:text-[var(--text-main)] hover:bg-[#FAF6F3] rounded-full cursor-pointer"
                            title="Editar premio o foto"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => handleDelete(prize.id)}
                            className="p-2 text-rose-400 hover:text-rose-600 hover:bg-rose-50 rounded-full cursor-pointer"
                            title="Eliminar premio"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
