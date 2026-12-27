import React, { useState, useMemo } from 'react';
import { Prize, Customization, WinnerRecord } from '../types';
import { Plus, Edit2, Trash2, Gift, Play, Minus, Package, CheckCircle2 } from 'lucide-react';
import { useNotification } from '../context/NotificationContext';

interface PrizesViewProps {
  prizes: Prize[];
  setPrizes: React.Dispatch<React.SetStateAction<Prize[]>>;
  winners?: WinnerRecord[];
  customization: Customization;
  onNextStep?: () => void;
}

export default function PrizesView({ prizes, setPrizes, winners = [], customization, onNextStep }: PrizesViewProps) {
  const { success, warning } = useNotification();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editQuantity, setEditQuantity] = useState<number>(1);

  const [newPrizeName, setNewPrizeName] = useState('');
  const [newPrizeQty, setNewPrizeQty] = useState<number>(1);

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
    };
    setPrizes(prev => [...prev, newPrize]);
    setNewPrizeName('');
    setNewPrizeQty(1);
    success(`Premio "${trimmed}" (${validQty} ${validQty === 1 ? 'unidad' : 'unidades'}) añadido.`);
  };

  const handleStartEdit = (prize: Prize) => {
    setEditingId(prize.id);
    setEditName(prize.name);
    setEditQuantity(Math.max(1, prize.quantity ?? 1));
  };

  const handleSave = (id: string) => {
    if (!editName.trim()) {
      warning('El nombre del premio no puede estar vacío.');
      return;
    }
    const validQty = Math.max(1, Number(editQuantity) || 1);
    setPrizes(prizes.map(p => p.id === id ? { ...p, name: editName.trim(), quantity: validQty } : p));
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
    <div className="w-full">
      <div className="flex items-center justify-between mb-4 sm:mb-6 gap-3">
        <div className="min-w-0">
          <h2 className="text-xl sm:text-3xl font-extrabold text-[var(--text-main)] truncate">Premios y Stock</h2>
          <p className="text-xs sm:text-sm text-[#7C6E65] mt-0.5">
            Configura los premios y cuántas unidades se sortearán.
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

      {/* Horizontal 3-column KPI Summary Bar (Soft Clay + Circular Pastel Icons) */}
      {prizes.length > 0 && (
        <div className="grid grid-cols-3 gap-2 sm:gap-4 mb-5">
          <div className="clay-card-sm p-2.5 sm:p-4 flex flex-col sm:flex-row items-center gap-1.5 sm:gap-3 text-center sm:text-left">
            <div className="clay-icon-circle w-9 h-9 sm:w-11 sm:h-11 shrink-0">
              <i className="fa-solid fa-gift text-sm sm:text-base" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] sm:text-xs font-bold text-[#7C6E65] uppercase leading-tight truncate">
                <span className="sm:hidden">Tipos</span>
                <span className="hidden sm:inline">Tipos de Premio</span>
              </div>
              <div className="text-lg sm:text-xl font-black text-[var(--text-main)] tabular-nums leading-tight mt-0.5">
                {prizes.length}
              </div>
            </div>
          </div>

          <div className="clay-card-sm p-2.5 sm:p-4 flex flex-col sm:flex-row items-center gap-1.5 sm:gap-3 text-center sm:text-left">
            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-full flex items-center justify-center bg-emerald-50 text-emerald-600 shrink-0">
              <i className="fa-solid fa-boxes-stacked text-sm sm:text-base" aria-hidden="true" />
            </div>
            <div className="min-w-0">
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

          <div className="clay-card-sm p-2.5 sm:p-4 flex flex-col sm:flex-row items-center gap-1.5 sm:gap-3 text-center sm:text-left">
            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-full flex items-center justify-center bg-amber-50 text-amber-600 shrink-0">
              <i className="fa-solid fa-circle-check text-sm sm:text-base" aria-hidden="true" />
            </div>
            <div className="min-w-0">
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

      {/* Quick Add Prize Form */}
      <form
        onSubmit={handleCreatePrize}
        className="clay-card p-5 mb-6 flex flex-col sm:flex-row items-stretch sm:items-end gap-4"
      >
        <div className="flex-1">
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

        <div className="w-full sm:w-36">
          <label className="block text-xs font-bold text-[#6B5D54] uppercase tracking-wider mb-1.5">
            Cantidad (Stock)
          </label>
          <input
            type="number"
            min={1}
            max={999}
            value={newPrizeQty}
            onChange={(e) => setNewPrizeQty(Math.max(1, parseInt(e.target.value) || 1))}
            className="clay-input w-full px-4 py-2.5 text-sm font-bold text-center"
          />
        </div>

        <button
          type="submit"
          className="clay-btn-primary flex items-center justify-center gap-2 px-5 py-2.5 text-sm cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Añadir Premio</span>
        </button>
      </form>

      <div className="clay-card overflow-hidden">
        {prizes.length === 0 ? (
          <div className="p-12 text-center flex flex-col items-center">
            <div className="clay-icon-circle w-16 h-16 mb-4">
              <Gift className="w-8 h-8" />
            </div>
            <h3 className="text-lg font-bold text-[var(--text-main)]">No hay premios registrados</h3>
            <p className="text-[#7C6E65] mt-1 text-sm">
              Usa el formulario superior para añadir tus premios y definir su stock.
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
                <li key={prize.id} className="clay-row-hover p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  {editingId === prize.id ? (
                    <div className="flex-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="clay-input flex-1 px-4 py-2 text-sm"
                        autoFocus
                        onKeyDown={(e) => e.key === 'Enter' && handleSave(prize.id)}
                      />
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-[#7C6E65]">Stock:</span>
                        <input
                          type="number"
                          min={Math.max(1, awarded)}
                          max={999}
                          value={editQuantity}
                          onChange={(e) => setEditQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                          className="clay-input w-24 px-3 py-2 text-center font-bold text-sm"
                          onKeyDown={(e) => e.key === 'Enter' && handleSave(prize.id)}
                        />
                        <button
                          type="button"
                          onClick={() => handleSave(prize.id)}
                          className="clay-btn-primary px-4 py-2 text-sm cursor-pointer"
                        >
                          Guardar
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="clay-btn-neutral px-3 py-2 text-sm cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex-1 flex items-center gap-3.5 min-w-0">
                        <div
                          className="w-11 h-11 rounded-full flex items-center justify-center shrink-0 font-bold"
                          style={{
                            backgroundColor: isDepleted ? '#FAF6F3' : 'var(--color-primary-soft)',
                            color: isDepleted ? '#A6978D' : 'var(--color-primary)',
                          }}
                        >
                          <Gift className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className={`text-base sm:text-lg font-extrabold truncate ${isDepleted ? 'text-[#A6978D] line-through' : 'text-[var(--text-main)]'}`}>
                              {prize.name}
                            </span>
                            {isDepleted ? (
                              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#FAF6F3] text-[#7C6E65] border border-[#F0E6DF]">
                                Agotado ({awarded}/{totalQty})
                              </span>
                            ) : (
                              <span className="clay-badge-mint px-2.5 py-0.5 text-xs">
                                {remaining} {remaining === 1 ? 'disponible' : 'disponibles'} {totalQty > 1 ? `(de ${totalQty})` : ''}
                              </span>
                            )}
                            {awarded > 0 && !isDepleted && (
                              <span className="clay-badge-primary px-2.5 py-0.5 text-xs">
                                {awarded} {awarded === 1 ? 'entregado' : 'entregados'}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2 shrink-0">
                        {/* Quick stock stepper */}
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
                          <span className="px-3 text-xs font-bold text-[var(--text-main)] tabular-nums" title="Stock total configurado">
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

                        <button
                          type="button"
                          onClick={() => handleStartEdit(prize)}
                          className="p-2 text-[#7C6E65] hover:text-[var(--text-main)] hover:bg-[#FAF6F3] rounded-full cursor-pointer"
                          title="Editar premio"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(prize.id)}
                          className="p-2 text-rose-400 hover:text-rose-600 hover:bg-rose-50 rounded-full cursor-pointer"
                          title="Eliminar premio"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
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
