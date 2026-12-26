import React, { useEffect, useId, useRef, useState } from 'react';
import { MoreHorizontal } from 'lucide-react';

export interface ActionMenuItem {
  id: string;
  label: string;
  icon?: React.ElementType;
  onClick: () => void;
  variant?: 'default' | 'danger';
  disabled?: boolean;
}

interface ActionMenuProps {
  label?: string;
  ariaLabel?: string;
  items: ActionMenuItem[];
  align?: 'left' | 'right';
  compact?: boolean;
}

export default function ActionMenu({
  label,
  ariaLabel = 'Más acciones',
  items,
  align = 'right',
  compact = false,
}: ActionMenuProps) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;

    const handleOutside = (event: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  if (items.length === 0) return null;

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={ariaLabel}
        onClick={() => setOpen((prev) => !prev)}
        className={`inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold cursor-pointer ${
          compact ? 'min-h-9 min-w-9 p-2 text-xs' : 'min-h-10 px-3 py-2 text-xs'
        }`}
      >
        <MoreHorizontal className="w-4 h-4 shrink-0" aria-hidden="true" />
        {label && <span>{label}</span>}
      </button>

      {open && (
        <div
          id={menuId}
          role="menu"
          className={`absolute z-50 mt-1.5 min-w-[200px] rounded-2xl bg-white border border-slate-200 shadow-lg py-1.5 will-change-transform ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
          style={{
            animation: 'fadeScaleIn 90ms var(--ease-out)',
          }}
        >
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onClick={() => {
                  setOpen(false);
                  item.onClick();
                }}
                className={`w-full text-left px-3.5 py-2.5 text-xs font-semibold flex items-center gap-2.5 cursor-pointer disabled:opacity-40 ${
                  item.variant === 'danger'
                    ? 'text-rose-600 hover:bg-rose-50'
                    : 'text-slate-700 hover:bg-slate-50 hover:text-slate-950'
                }`}
              >
                {Icon && <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />}
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
