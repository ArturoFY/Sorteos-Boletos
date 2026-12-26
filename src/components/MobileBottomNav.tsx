import React from 'react';
import type { Customization } from '../types';
import type { UserRole } from '../utils/auth';

interface MobileBottomNavProps {
  currentTab: string;
  setCurrentTab: (tab: string) => void;
  customization: Customization;
  userRole?: UserRole;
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
  stats,
}: MobileBottomNavProps) {
  if (userRole === 'operator') return null;

  const items = [
    { id: 'sessions', label: 'Sorteos', faIcon: 'fa-solid fa-folder-open' },
    { id: 'tickets', label: 'Boletos', faIcon: 'fa-solid fa-ticket', badge: stats.ticketsCount },
    { id: 'participants', label: 'Lista', faIcon: 'fa-solid fa-users', badge: stats.participantsCount },
    { id: 'prizes', label: 'Premios', faIcon: 'fa-solid fa-gift', badge: stats.prizesCount },
    { id: 'raffle', label: 'Sortear', faIcon: 'fa-solid fa-play' },
  ];

  return (
    <nav
      aria-label="Navegación rápida móvil"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-slate-200 safe-bottom shadow-[0_-4px_16px_rgba(15,23,42,0.06)]"
    >
      <div className="grid grid-cols-5 gap-1 px-2 pt-1.5">
        {items.map((item) => {
          const active = currentTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setCurrentTab(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-bold relative cursor-pointer ${
                active ? 'text-white shadow-xs' : 'text-slate-500 hover:text-slate-900'
              }`}
              style={{
                backgroundColor: active ? customization.primaryColor : 'transparent',
              }}
            >
              <div className="relative">
                <i className={`${item.faIcon} text-sm`} aria-hidden="true" />
                {item.badge !== undefined && item.badge > 0 && !active && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[15px] h-[15px] px-1 rounded-full bg-slate-900 text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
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
