import React from 'react';
import {
  Menu,
  Maximize,
  Minimize,
  Tv,
  Settings,
  Lock,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { Customization, RaffleSession } from '../types';

const TAB_TITLES: Record<string, string> = {
  sessions: 'Mis Sorteos',
  tickets: 'Emisión de Boletos',
  participants: 'Participantes',
  prizes: 'Premios y Stock',
  raffle: 'Sorteo en Vivo',
  history: 'Historial y Actas',
  'admin-saas': 'SaaS y Equipo',
  settings: 'Configuración',
};

interface TopHeaderProps {
  currentTab: string;
  setCurrentTab: (tab: string) => void;
  onRequestSettingsTab?: () => void;
  onToggleSidebar: () => void;
  isSidebarCollapsed: boolean;
  activeSession: RaffleSession | undefined;
  ticketsCount: number;
  participantsCount: number;
  prizesCount: number;
  winnersCount: number;
  customization: Customization;
  onOpenShareScreen?: () => void;
  viewerCount?: number;
  isSyncing?: boolean;
  userRole?: 'superadmin' | 'admin' | 'operator';
}

export default function TopHeader({
  currentTab,
  setCurrentTab,
  onRequestSettingsTab,
  onToggleSidebar,
  isSidebarCollapsed,
  activeSession,
  customization,
  onOpenShareScreen,
  viewerCount = 0,
  isSyncing = false,
  userRole = 'admin',
}: TopHeaderProps) {
  const [isFullscreen, setIsFullscreen] = React.useState(false);

  React.useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const toggleFullScreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else if (document.exitFullscreen) {
      document.exitFullscreen();
    }
  };

  const currentTitle = TAB_TITLES[currentTab] || 'Panel';

  return (
    <header className="h-14 shrink-0 bg-[#FFFDFB] border-b border-[#F0E6DF] px-3 sm:px-5 flex items-center justify-between gap-3 sticky top-0 z-30 select-none">
      {/* Left: Drawer/Sidebar Toggle + Current View Context */}
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="min-h-10 min-w-10 flex items-center justify-center rounded-2xl text-[#6B5D54] hover:text-[var(--text-main)] hover:bg-[var(--color-primary-soft)] cursor-pointer shrink-0"
          aria-label={isSidebarCollapsed ? 'Expandir menú lateral' : 'Contraer menú lateral'}
          title={isSidebarCollapsed ? 'Expandir menú' : 'Contraer menú'}
        >
          <i className="fa-solid fa-bars text-base lg:hidden" aria-hidden="true" />
          {isSidebarCollapsed ? (
            <PanelLeftOpen className="w-5 h-5 hidden lg:block" aria-hidden="true" />
          ) : (
            <PanelLeftClose className="w-5 h-5 hidden lg:block" aria-hidden="true" />
          )}
        </button>

        <div className="flex items-center gap-2.5 min-w-0">
          <span className="font-extrabold text-sm sm:text-base text-[var(--text-main)] truncate">
            {currentTitle}
          </span>

          {activeSession && (
            <span
              className="hidden sm:inline-flex items-center gap-1.5 text-xs font-bold text-[#6B5D54] bg-[#FAF6F3] border border-[#F0E6DF] px-3 py-1 rounded-full truncate max-w-[180px] md:max-w-[260px]"
              title={`Sorteo activo: ${activeSession.name}`}
            >
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: 'var(--color-primary)' }}
                aria-hidden="true"
              />
              <span className="truncate">{activeSession.name}</span>
            </span>
          )}

          {isSyncing && (
            <span
              role="status"
              aria-live="polite"
              className="text-[11px] font-bold shrink-0"
              style={{ color: 'var(--color-primary)' }}
            >
              Guardando…
            </span>
          )}
        </div>
      </div>

      {/* Right: Compact Essential Controls */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {userRole !== 'operator' && onOpenShareScreen && (
          <button
            type="button"
            onClick={onOpenShareScreen}
            className="clay-btn-soft min-h-10 flex items-center gap-1.5 px-3.5 py-1.5 text-xs cursor-pointer"
            aria-label="Compartir sorteo a pantalla o televisor"
            title="Proyectar en TV o proyector"
          >
            <i className="fa-solid fa-tv text-xs shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">Proyectar</span>
            {viewerCount > 0 && (
              <span
                className="px-1.5 py-0.5 rounded-full text-[10px] font-black text-white tabular-nums"
                style={{ backgroundColor: 'var(--color-primary)' }}
              >
                {viewerCount}
              </span>
            )}
          </button>
        )}

        <button
          type="button"
          onClick={toggleFullScreen}
          className="hidden sm:flex min-h-10 min-w-10 items-center justify-center rounded-2xl text-[#6B5D54] hover:text-[var(--text-main)] hover:bg-[#FAF6F3] cursor-pointer"
          aria-label={isFullscreen ? 'Salir de pantalla completa' : 'Activar pantalla completa'}
          title={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
        >
          {isFullscreen ? (
            <Minimize className="w-4 h-4" aria-hidden="true" />
          ) : (
            <Maximize className="w-4 h-4" aria-hidden="true" />
          )}
        </button>

        {userRole !== 'operator' && (
          <button
            type="button"
            onClick={() => {
              if (onRequestSettingsTab) {
                onRequestSettingsTab();
              } else {
                setCurrentTab('settings');
              }
            }}
            className={`min-h-10 min-w-10 sm:px-3.5 flex items-center justify-center gap-1.5 rounded-2xl text-xs font-bold cursor-pointer ${
              currentTab === 'settings'
                ? ''
                : 'text-[#6B5D54] hover:text-[var(--text-main)] hover:bg-[#FAF6F3]'
            }`}
            style={{
              backgroundColor: currentTab === 'settings' ? 'var(--color-primary)' : 'transparent',
              color: currentTab === 'settings' ? 'var(--color-on-primary)' : undefined,
              boxShadow: currentTab === 'settings' ? '0 6px 14px -4px var(--color-primary-shadow)' : 'none',
            }}
            aria-label="Configuración protegida"
            title="Configuración"
          >
            <Settings className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="hidden md:inline">Ajustes</span>
            <Lock className="w-3 h-3 hidden md:inline opacity-60" aria-hidden="true" />
          </button>
        )}
      </div>
    </header>
  );
}
