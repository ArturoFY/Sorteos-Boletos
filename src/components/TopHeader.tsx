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
    <header className="h-14 shrink-0 bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-3 sm:px-5 flex items-center justify-between gap-3 sticky top-0 z-30 select-none">
      {/* Left: Drawer/Sidebar Toggle + Current View Context */}
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="min-h-10 min-w-10 flex items-center justify-center rounded-xl text-slate-600 hover:text-slate-950 hover:bg-slate-100 cursor-pointer shrink-0"
          aria-label={isSidebarCollapsed ? 'Expandir menú lateral' : 'Contraer menú lateral'}
          title={isSidebarCollapsed ? 'Expandir menú' : 'Contraer menú'}
        >
          <Menu className="w-5 h-5 lg:hidden" aria-hidden="true" />
          {isSidebarCollapsed ? (
            <PanelLeftOpen className="w-5 h-5 hidden lg:block" aria-hidden="true" />
          ) : (
            <PanelLeftClose className="w-5 h-5 hidden lg:block" aria-hidden="true" />
          )}
        </button>

        <div className="flex items-center gap-2.5 min-w-0">
          <span className="font-extrabold text-sm sm:text-base text-slate-900 truncate">
            {currentTitle}
          </span>

          {activeSession && (
            <span
              className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg truncate max-w-[180px] md:max-w-[260px]"
              title={`Sorteo activo: ${activeSession.name}`}
            >
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: customization.primaryColor }}
                aria-hidden="true"
              />
              <span className="truncate">{activeSession.name}</span>
            </span>
          )}

          {isSyncing && (
            <span
              role="status"
              aria-live="polite"
              className="text-[11px] font-semibold text-indigo-600 animate-pulse shrink-0"
            >
              Guardando…
            </span>
          )}
        </div>
      </div>

      {/* Right: Compact Essential Controls (no duplicate nav buttons) */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {userRole !== 'operator' && onOpenShareScreen && (
          <button
            type="button"
            onClick={onOpenShareScreen}
            className="min-h-10 flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border border-indigo-200 bg-indigo-50/80 text-indigo-700 hover:bg-indigo-100 cursor-pointer"
            aria-label="Compartir sorteo a pantalla o televisor"
            title="Proyectar en TV o proyector"
          >
            <Tv className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">Proyectar</span>
            {viewerCount > 0 && (
              <span
                className="px-1.5 py-0.5 rounded-full text-[10px] font-black text-white tabular-nums"
                style={{ backgroundColor: customization.primaryColor }}
              >
                {viewerCount}
              </span>
            )}
          </button>
        )}

        <button
          type="button"
          onClick={toggleFullScreen}
          className="hidden sm:flex min-h-10 min-w-10 items-center justify-center rounded-xl text-slate-600 hover:text-slate-950 hover:bg-slate-100 cursor-pointer"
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
            className={`min-h-10 min-w-10 sm:px-3 flex items-center justify-center gap-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
              currentTab === 'settings'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:text-slate-950 hover:bg-slate-100'
            }`}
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
