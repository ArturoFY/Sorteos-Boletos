import React from 'react';
import { 
  Menu, 
  FolderOpen, 
  Users, 
  Gift, 
  Play, 
  History, 
  Settings, 
  Maximize, 
  Minimize, 
  ChevronRight,
  Lock,
  Tv,
  Ticket
} from 'lucide-react';
import { Customization, RaffleSession } from '../types';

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
  ticketsCount,
  participantsCount,
  prizesCount,
  winnersCount,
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
      document.documentElement.requestFullscreen().catch((err) => {
        console.warn(`Fullscreen error: ${err.message}`);
      });
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen();
      }
    }
  };

  const allSteps = [
    {
      id: 'sessions',
      name: 'Sorteos',
      isReady: Boolean(activeSession),
      icon: FolderOpen,
    },
    {
      id: 'tickets',
      name: 'Boletos',
      isReady: ticketsCount > 0,
      icon: Ticket,
    },
    {
      id: 'participants',
      name: 'Participantes',
      isReady: participantsCount > 0,
      icon: Users,
    },
    {
      id: 'prizes',
      name: 'Premios',
      isReady: prizesCount > 0,
      icon: Gift,
    },
    {
      id: 'raffle',
      name: 'Sorteo en Vivo',
      isReady: participantsCount > 0 && prizesCount > 0,
      icon: Play,
    },
    {
      id: 'history',
      name: 'Historial',
      isReady: winnersCount > 0,
      icon: History,
    },
  ];

  const steps = userRole === 'operator' ? allSteps.filter((s) => s.id === 'tickets') : allSteps;

  return (
    <header className="h-16 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-4 sticky top-0 z-30 shadow-xs select-none">
      {/* Left: Sidebar toggle & Current Context */}
      <div className="flex items-center gap-3 shrink-0">
        <button
          onClick={onToggleSidebar}
          className="p-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
          title={isSidebarCollapsed ? 'Desplegar barra lateral' : 'Plegar barra lateral'}
          aria-label="Alternar barra lateral"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="hidden sm:flex items-center gap-2 text-xs">
          <span className="text-slate-400 font-medium">Sorteo Activo:</span>
          {activeSession ? (
            <span className="font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded-md truncate max-w-[140px] md:max-w-[200px]" title={activeSession.name}>
              {activeSession.name}
            </span>
          ) : (
            <span className="text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md font-medium">
              Sin guardar
            </span>
          )}
          {isSyncing && (
            <span className="text-[11px] text-indigo-600 font-semibold animate-pulse">
              Guardando...
            </span>
          )}
        </div>
      </div>

      {/* Center: Stepper / Flow Bar (no "Paso 1, Paso 2", just clean names) */}
      <nav className="hidden md:flex items-center gap-1.5 overflow-x-auto py-1">
        {steps.map((step, idx) => {
          const isActive = currentTab === step.id;
          const Icon = step.icon;

          return (
            <React.Fragment key={step.id}>
              {idx > 0 && (
                <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />
              )}
              <button
                onClick={() => setCurrentTab(step.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'text-white shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
                style={{
                  backgroundColor: isActive ? customization.primaryColor : 'transparent',
                }}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{step.name}</span>
                {step.isReady ? (
                  <span className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-white' : 'bg-emerald-500'}`} />
                ) : (
                  <span className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-white/60' : 'bg-slate-300'}`} />
                )}
              </button>
            </React.Fragment>
          );
        })}
      </nav>

      {/* Right: Actions */}
      <div className="flex items-center gap-2">
        {userRole !== 'operator' && onOpenShareScreen && (
          <button
            onClick={onOpenShareScreen}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border border-indigo-200 bg-indigo-50/80 text-indigo-700 hover:bg-indigo-100 transition-colors cursor-pointer"
            title="Compartir sorteo a una pantalla, televisor o proyector"
          >
            <Tv className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Compartir a Pantalla</span>
            {viewerCount > 0 && (
              <span
                className="px-1.5 py-0.2 rounded-full text-[10px] font-black text-white"
                style={{ backgroundColor: customization.primaryColor }}
              >
                {viewerCount}
              </span>
            )}
          </button>
        )}

        <button
          onClick={toggleFullScreen}
          className="p-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
          title={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa para proyección'}
          aria-label="Pantalla completa"
        >
          {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
        </button>

        {userRole !== 'operator' && (
          <button
            onClick={() => {
              if (onRequestSettingsTab) {
                onRequestSettingsTab();
              } else {
                setCurrentTab('settings');
              }
            }}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              currentTab === 'settings' 
                ? 'bg-slate-900 text-white' 
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
            title="Configuración protegida"
          >
            <Settings className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Configuración</span>
            <Lock className="w-3 h-3 text-slate-400" />
          </button>
        )}
      </div>
    </header>
  );
}

