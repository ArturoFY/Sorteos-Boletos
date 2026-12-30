import React from 'react';
import type { Customization } from '../types';
import type { OperatorPermissions, UserRole } from '../utils/auth';

interface MobileBottomNavProps {
  currentTab: string;
  setCurrentTab: (tab: string) => void;
  customization: Customization;
  userRole?: UserRole;
  userPermissions?: OperatorPermissions;
  stats: {
    ticketsCount: number;
    participantsCount: number;
    prizesCount: number;
  };
}

export default function MobileBottomNav({
  currentTab,
  setCurrentTab,
  customization,
  userRole = 'admin',
  userPermissions,
  stats,
}: MobileBottomNavProps) {
  const allItems = [
    { id: 'sessions', label: 'Sorteos', faIcon: 'fa-solid fa-folder-open' },
    { id: 'tickets', label: 'Boletos', faIcon: 'fa-solid fa-ticket', badge: stats.ticketsCount },
    { id: 'participants', label: 'Lista', faIcon: 'fa-solid fa-users', badge: stats.participantsCount },
    { id: 'prizes', label: 'Premios', faIcon: 'fa-solid fa-gift', badge: stats.prizesCount },
    { id: 'raffle', label: 'Sortear', faIcon: 'fa-solid fa-play' },
    { id: 'history', label: 'Ganadores', faIcon: 'fa-solid fa-trophy' },
  ];

  const items =
    userRole === 'operator'
      ? allItems
          .filter((item) =>
            userPermissions
              ? Boolean(userPermissions.tabs[item.id as keyof OperatorPermissions['tabs']])
              : item.id === 'tickets'
          )
          .slice(0, 5)
      : allItems.slice(0, 5);

  if (items.length <= 1) return null;

  return (
    <nav
      aria-label="Navegación rápida móvil"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#FFFDFB] border-t border-[#F0E6DF] safe-bottom shadow-[0_-6px_20px_rgba(180,140,110,0.08)]"
    >
      <div
        className="grid gap-1 px-2 pt-1.5"
        style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
      >
        {items.map((item) => {
          const active = currentTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (!active) {
                  setCurrentTab(item.id);
                }
              }}
              aria-current={active ? 'page' : undefined}
              className="min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-2xl text-[10px] font-bold relative cursor-pointer select-none"
              style={{
                backgroundColor: active ? 'var(--color-primary)' : 'transparent',
                color: active ? 'var(--color-on-primary)' : '#7C6E65',
                boxShadow: active ? '0 4px 12px -2px var(--color-primary-shadow)' : 'none',
              }}
            >
              <div className="relative">
                <i className={`${item.faIcon} text-sm`} aria-hidden="true" />
                {item.badge !== undefined && item.badge > 0 && !active && (
                  <span
                    className="absolute -top-1.5 -right-2.5 min-w-[15px] h-[15px] px-1 rounded-full text-white text-[9px] font-bold flex items-center justify-center tabular-nums"
                    style={{ backgroundColor: 'var(--text-main)' }}
                  >
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                )}
              </div>
              <span className="truncate max-w-full px-0.5">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
