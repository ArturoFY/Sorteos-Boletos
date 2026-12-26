import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import localforage from 'localforage';
import { Participant, RaffleConfig, Customization, WinnerRecord, Prize, RaffleSession, LiveScreenState } from './types';
import { getParticipantName } from './utils/participantHelpers';
import Sidebar from './components/Sidebar';
import TopHeader from './components/TopHeader';
import PasswordModal from './components/PasswordModal';
import ShareScreenModal from './components/ShareScreenModal';
import ParticipantsView from './views/ParticipantsView';
import PrizesView from './views/PrizesView';
import SettingsView from './views/SettingsView';
import RaffleView from './views/RaffleView';
import HistoryView from './views/HistoryView';
import SessionsView from './views/SessionsView';
import LoginView from './views/LoginView';
import DisplayScreenView from './views/DisplayScreenView';
import { getAuthSession, clearAuthSession } from './utils/auth';
import { getOrCreateRoomCode, regenerateRoomCode, ScreenSyncHost } from './utils/screenSync';
import { NotificationProvider, useNotification } from './context/NotificationContext';

const DEFAULT_FONT = "'Baloo 2', 'Baloo', cursive, sans-serif";

interface MainAppContentProps {
  customization: Customization;
  setCustomization: React.Dispatch<React.SetStateAction<Customization>>;
}

function MainAppContent({ customization, setCustomization }: MainAppContentProps) {
  const { success, error } = useNotification();
  const [isLoaded, setIsLoaded] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [currentTab, setCurrentTab] = useState('sessions');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const [isMobileOpen, setIsMobileOpen] = useState<boolean>(false);

  // Screen viewer mode (?pantalla=CODE or selected from LoginView)
  const [viewerRoomCode, setViewerRoomCode] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('pantalla');
    return code ? code.trim().toUpperCase() : null;
  });

  // Host screen sharing state
  const [roomCode, setRoomCode] = useState<string>(() => getOrCreateRoomCode());
  const [isShareScreenModalOpen, setIsShareScreenModalOpen] = useState(false);
  const [viewerCount, setViewerCount] = useState(0);
  const [isScreenHostConnected, setIsScreenHostConnected] = useState(false);
  const screenHostRef = useRef<ScreenSyncHost | null>(null);

  // Protected settings modal state
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);

  const [sessions, setSessions] = useState<RaffleSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [rawParticipants, setRawParticipants] = useState<Participant[]>([]);
  const [columns, setColumns] = useState<string[]>([]);
  const [prizes, setPrizes] = useState<Prize[]>([]);
  const [winners, setWinners] = useState<WinnerRecord[]>([]);

  const [config, setConfig] = useState<RaffleConfig>({
    selectedColumns: [],
    sensitiveColumns: [],
    seed: Math.random().toString(36).substring(2, 10),
    winningAttempt: 1,
  });

  useEffect(() => {
    const loadData = async () => {
      try {
        const savedSessions = await localforage.getItem<RaffleSession[]>('sessions');
        if (savedSessions) setSessions(savedSessions);

        const savedActiveSessionId = await localforage.getItem<string | null>('activeSessionId');
        if (savedActiveSessionId !== null) setActiveSessionId(savedActiveSessionId);

        const savedParticipants = await localforage.getItem<Participant[]>('rawParticipants');
        if (savedParticipants) setRawParticipants(savedParticipants);

        const savedColumns = await localforage.getItem<string[]>('columns');
        if (savedColumns) setColumns(savedColumns);

        const savedPrizes = await localforage.getItem<Prize[]>('prizes');
        if (savedPrizes) setPrizes(savedPrizes);

        const savedWinners = await localforage.getItem<WinnerRecord[]>('winners');
        if (savedWinners) setWinners(savedWinners);

        const savedConfig = await localforage.getItem<RaffleConfig>('config');
        if (savedConfig) setConfig(savedConfig);

        const savedCustomization = await localforage.getItem<Customization>('customization');
        if (savedCustomization) {
          if (!savedCustomization.fontFamily || savedCustomization.fontFamily === 'Inter') {
            savedCustomization.fontFamily = DEFAULT_FONT;
          }
          setCustomization(savedCustomization);
        }

        const savedSidebarCollapsed = await localforage.getItem<boolean>('isSidebarCollapsed');
        if (savedSidebarCollapsed !== null) setIsSidebarCollapsed(savedSidebarCollapsed);

        const session = getAuthSession();
        if (session) {
          setIsAuthenticated(true);
          setUserEmail(session.email);
        }
      } catch (err) {
        console.error("Error loading data from localforage", err);
      } finally {
        setIsLoaded(true);
      }
    };
    loadData();
  }, [setCustomization]);

  useEffect(() => {
    if (isLoaded) localforage.setItem('sessions', sessions);
  }, [sessions, isLoaded]);

  useEffect(() => {
    if (isLoaded) localforage.setItem('activeSessionId', activeSessionId);
  }, [activeSessionId, isLoaded]);

  useEffect(() => {
    if (isLoaded) localforage.setItem('rawParticipants', rawParticipants);
  }, [rawParticipants, isLoaded]);

  useEffect(() => {
    if (isLoaded) localforage.setItem('columns', columns);
  }, [columns, isLoaded]);

  useEffect(() => {
    if (isLoaded) localforage.setItem('prizes', prizes);
  }, [prizes, isLoaded]);

  useEffect(() => {
    if (isLoaded) localforage.setItem('winners', winners);
  }, [winners, isLoaded]);

  useEffect(() => {
    if (isLoaded) localforage.setItem('config', config);
  }, [config, isLoaded]);

  useEffect(() => {
    if (isLoaded) localforage.setItem('customization', customization);
  }, [customization, isLoaded]);

  useEffect(() => {
    if (isLoaded) localforage.setItem('isSidebarCollapsed', isSidebarCollapsed);
  }, [isSidebarCollapsed, isLoaded]);

  // Auto-synchronize active session when participants, columns, prizes, winners, or config change
  useEffect(() => {
    if (!isLoaded || !activeSessionId) return;
    setSessions(prev => {
      const exists = prev.some(s => s.id === activeSessionId);
      if (!exists) return prev;
      return prev.map(s =>
        s.id === activeSessionId
          ? {
              ...s,
              participants: rawParticipants,
              columns,
              prizes,
              winners,
              config,
              updatedAt: new Date().toISOString(),
            }
          : s
      );
    });
  }, [isLoaded, activeSessionId, rawParticipants, columns, prizes, winners, config]);

  // Fast, lightweight participant masking without blocking the main thread with AES
  const participants = useMemo(() => {
    const hasSensitive = config.sensitiveColumns.length > 0;
    return rawParticipants.map((p, idx) => {
      const resolvedName = getParticipantName(p);
      const newP: Participant = {
        ...p,
        Nombre: p.Nombre || resolvedName,
        _id: p._id || `p_${idx}`,
      };
      if (hasSensitive) {
        config.sensitiveColumns.forEach(col => {
          if (newP[col] !== undefined && newP[col] !== null && newP[col] !== '') {
            const str = String(newP[col]);
            let masked = '***';
            if (str.includes('@')) {
              const [name, domain] = str.split('@');
              masked = `${name.substring(0, 2)}***@${domain}`;
            } else if (str.length > 4) {
              masked = `${str.substring(0, 2)}${'*'.repeat(Math.min(6, str.length - 4))}${str.substring(str.length - 2)}`;
            }
            newP[`_masked_${col}`] = masked;
          }
        });
      }
      return newP;
    });
  }, [rawParticipants, config.sensitiveColumns]);

  const activeSession = useMemo(() => {
    return sessions.find(s => s.id === activeSessionId);
  }, [sessions, activeSessionId]);

  // Initialize ScreenSyncHost when authenticated as Admin (and not in viewer mode)
  useEffect(() => {
    if (!isAuthenticated || viewerRoomCode) return;

    const host = new ScreenSyncHost(roomCode, {
      onViewerCountChange: (count) => setViewerCount(count),
      onConnectionChange: (connected) => setIsScreenHostConnected(connected),
    });
    screenHostRef.current = host;

    return () => {
      host.destroy();
      screenHostRef.current = null;
    };
  }, [isAuthenticated, viewerRoomCode, roomCode]);

  // Publish baseline idle state when not on RaffleView so connected screens always stay synced
  useEffect(() => {
    if (!isAuthenticated || viewerRoomCode || !screenHostRef.current || currentTab === 'raffle') return;

    const awardedCounts: Record<string, number> = {};
    winners.forEach(w => {
      if (w.prize?.id) {
        awardedCounts[w.prize.id] = (awardedCounts[w.prize.id] || 0) + 1;
      }
    });

    const prizeStockList = prizes.map(p => {
      const total = Math.max(1, p.quantity ?? 1);
      const awarded = awardedCounts[p.id] || 0;
      const remaining = Math.max(0, total - awarded);
      return { ...p, total, awarded, remaining };
    });

    const firstAvailablePrize = prizeStockList.find(p => p.remaining > 0) || prizeStockList[0] || null;
    const totalRemainingPrizes = prizeStockList.reduce((acc, p) => acc + p.remaining, 0);
    const availablePoolCount = Math.max(0, participants.length - winners.length);

    screenHostRef.current.publishState({
      roomCode,
      sessionName: activeSession?.name || 'Sorteo Oficial en Vivo',
      phase: 'idle',
      countdown: 3,
      attemptCount: 1,
      winningAttempt: config.winningAttempt,
      selectedPrize: firstAvailablePrize
        ? {
            id: firstAvailablePrize.id,
            name: firstAvailablePrize.name,
            remaining: firstAvailablePrize.remaining,
            total: firstAvailablePrize.total,
          }
        : null,
      totalRemainingPrizes,
      availablePoolCount,
      totalParticipantsCount: participants.length,
      activeParticipant: null,
      latestWinner: null,
      recentWinners: winners
        .slice(-10)
        .reverse()
        .map(w => ({
          participantName: getParticipantName(w.participant),
          prizeName: w.prize.name,
          date: w.date,
          seedUsed: w.seedUsed,
        })),
      customization,
      updatedAt: Date.now(),
    });
  }, [
    isAuthenticated,
    viewerRoomCode,
    currentTab,
    roomCode,
    activeSession,
    prizes,
    winners,
    participants.length,
    config.winningAttempt,
    customization,
  ]);

  const handleLiveScreenUpdate = useCallback(
    (partialState: Omit<LiveScreenState, 'roomCode'>) => {
      if (!screenHostRef.current) return;
      screenHostRef.current.publishState({
        ...partialState,
        roomCode,
      });
    },
    [roomCode]
  );

  const handleRegenerateRoomCode = () => {
    const nextCode = regenerateRoomCode();
    setRoomCode(nextCode);
    setViewerCount(0);
    success(`Nuevo código de pantalla generado: ${nextCode}`);
  };

  const handleLoadSession = (session: RaffleSession) => {
    setRawParticipants(session.participants || []);
    setColumns(session.columns || []);
    setPrizes(session.prizes || []);
    setWinners(session.winners || []);
    setConfig(session.config);
    setActiveSessionId(session.id);
    setCurrentTab('participants');
  };

  const handleNewSession = () => {
    setRawParticipants([]);
    setColumns([]);
    setPrizes([]);
    setWinners([]);
    setConfig({
      selectedColumns: [],
      sensitiveColumns: [],
      seed: Math.random().toString(36).substring(2, 10),
      winningAttempt: 1,
    });
    setActiveSessionId(null);
    setCurrentTab('participants');
  };

  const handleUpdateSession = (id: string, data: any) => {
    setSessions(prev => prev.map(s => s.id === id ? { ...s, ...data, updatedAt: new Date().toISOString() } : s));
  };

  const handleSaveNewSession = (newSession: RaffleSession) => {
    setSessions(prev => [newSession, ...prev]);
    setActiveSessionId(newSession.id);
  };

  const handleLogout = () => {
    clearAuthSession();
    setIsAuthenticated(false);
    setUserEmail(null);
  };

  // Full reset of localforage and state (clearing everything and starting clean)
  const handleResetAllData = async () => {
    try {
      await localforage.clear();
      setSessions([]);
      setActiveSessionId(null);
      setRawParticipants([]);
      setColumns([]);
      setPrizes([]);
      setWinners([]);
      setConfig({
        selectedColumns: [],
        sensitiveColumns: [],
        seed: Math.random().toString(36).substring(2, 10),
        winningAttempt: 1,
      });
      setCustomization({
        primaryColor: '#4f46e5',
        secondaryColor: '#818cf8',
        backgroundColor: '#f8fafc',
        textColor: '#0f172a',
        fontFamily: DEFAULT_FONT,
        logoUrl: null,
      });
      setCurrentTab('sessions');
      success('Todo el almacenamiento local ha sido borrado. La aplicación ha vuelto a su estado inicial.', 'Almacenamiento Reiniciado');
    } catch (e) {
      console.error(e);
      error('Hubo un problema al vaciar el almacenamiento.');
    }
  };

  const handleRequestSettings = () => {
    setIsSettingsModalOpen(true);
  };

  // If the device is in Secondary Display / Projector Mode (?pantalla=CODE)
  if (viewerRoomCode) {
    return (
      <DisplayScreenView
        roomCode={viewerRoomCode}
        defaultCustomization={customization}
        onExit={() => {
          const url = new URL(window.location.href);
          url.searchParams.delete('pantalla');
          window.history.replaceState({}, '', url.toString());
          setViewerRoomCode(null);
        }}
      />
    );
  }

  if (!isLoaded) {
    return (
      <div className="flex items-center justify-center h-screen bg-gray-50">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <LoginView
        onLoginSuccess={(email) => {
          setIsAuthenticated(true);
          setUserEmail(email);
        }}
        onEnterScreenMode={(code) => {
          const url = new URL(window.location.href);
          url.searchParams.set('pantalla', code);
          window.history.replaceState({}, '', url.toString());
          setViewerRoomCode(code);
        }}
        customization={customization}
      />
    );
  }

  return (
    <div 
      className="flex h-screen w-screen overflow-hidden transition-colors duration-300" 
      style={{ 
        backgroundColor: customization.backgroundColor, 
        color: customization.textColor, 
        fontFamily: customization.fontFamily 
      }}
    >
      {/* Collapsible / Expandable Sidebar */}
      <Sidebar 
        currentTab={currentTab} 
        setCurrentTab={setCurrentTab} 
        onRequestSettingsTab={handleRequestSettings}
        customization={customization}
        userEmail={userEmail}
        onLogout={handleLogout}
        isCollapsed={isSidebarCollapsed}
        setIsCollapsed={setIsSidebarCollapsed}
        isMobileOpen={isMobileOpen}
        setIsMobileOpen={setIsMobileOpen}
        stats={{
          participantsCount: rawParticipants.length,
          prizesCount: prizes.length,
          winnersCount: winners.length,
        }}
      />
      
      {/* Content Area with Top Header Flow Bar - expands to full remaining screen width */}
      <div className="flex-1 min-w-0 flex flex-col h-screen overflow-hidden transition-all duration-300">
        <TopHeader
          currentTab={currentTab}
          setCurrentTab={setCurrentTab}
          onRequestSettingsTab={handleRequestSettings}
          onToggleSidebar={() => {
            if (window.innerWidth < 1024) {
              setIsMobileOpen(prev => !prev);
            } else {
              setIsSidebarCollapsed(prev => !prev);
            }
          }}
          isSidebarCollapsed={isSidebarCollapsed}
          activeSession={activeSession}
          participantsCount={rawParticipants.length}
          prizesCount={prizes.length}
          winnersCount={winners.length}
          customization={customization}
          onOpenShareScreen={() => setIsShareScreenModalOpen(true)}
          viewerCount={viewerCount}
        />

        <main className="flex-1 w-full overflow-y-auto p-4 sm:p-6 lg:p-8">
          {currentTab === 'sessions' && (
            <SessionsView 
              sessions={sessions}
              setSessions={setSessions}
              currentData={{
                participants: rawParticipants,
                columns,
                prizes,
                winners,
                config
              }}
              onLoadSession={handleLoadSession}
              onNewSession={handleNewSession}
              onUpdateSession={handleUpdateSession}
              onSaveNewSession={handleSaveNewSession}
              activeSessionId={activeSessionId}
              customization={customization}
              onNextStep={() => setCurrentTab('participants')}
            />
          )}

          {currentTab === 'participants' && (
            <ParticipantsView 
              rawParticipants={rawParticipants} 
              setRawParticipants={setRawParticipants}
              columns={columns}
              setColumns={setColumns}
              config={config}
              setConfig={setConfig}
              customization={customization}
              onNextStep={() => setCurrentTab('prizes')}
            />
          )}

          {currentTab === 'prizes' && (
            <PrizesView 
              prizes={prizes} 
              setPrizes={setPrizes} 
              winners={winners}
              customization={customization} 
              onNextStep={() => setCurrentTab('raffle')}
            />
          )}

          {currentTab === 'raffle' && (
            <RaffleView 
              participants={participants}
              winners={winners}
              setWinners={setWinners}
              prizes={prizes}
              config={config}
              customization={customization}
              sessionName={activeSession?.name}
              setRawParticipants={setRawParticipants}
              onGoToHistory={() => setCurrentTab('history')}
              onLiveScreenUpdate={handleLiveScreenUpdate}
              onOpenShareScreen={() => setIsShareScreenModalOpen(true)}
              viewerCount={viewerCount}
            />
          )}

          {currentTab === 'history' && (
            <HistoryView 
              winners={winners}
              setWinners={setWinners}
              config={config}
              customization={customization}
              rawParticipants={rawParticipants}
              columns={columns}
              setRawParticipants={setRawParticipants}
            />
          )}

          {currentTab === 'settings' && (
            <SettingsView 
              columns={columns}
              config={config}
              setConfig={setConfig}
              customization={customization}
              setCustomization={setCustomization}
              userEmail={userEmail}
              onResetAllData={handleResetAllData}
            />
          )}
        </main>
      </div>

      {/* Share Screen / Projector Modal */}
      <ShareScreenModal
        isOpen={isShareScreenModalOpen}
        onClose={() => setIsShareScreenModalOpen(false)}
        roomCode={roomCode}
        onRegenerateCode={handleRegenerateRoomCode}
        viewerCount={viewerCount}
        isConnected={isScreenHostConnected}
        customization={customization}
      />

      {/* Password protection modal to access Settings */}
      <PasswordModal
        isOpen={isSettingsModalOpen}
        onClose={() => setIsSettingsModalOpen(false)}
        onSuccess={() => {
          setIsSettingsModalOpen(false);
          setCurrentTab('settings');
          success('Acceso autorizado a Configuración.');
        }}
        title="Acceso Restringido a Configuración"
        subtitle="Ingresa la contraseña de administrador para editar parámetros o reiniciar el sistema."
        customization={customization}
        userEmail={userEmail}
      />
    </div>
  );
}

export default function App() {
  const [customization, setCustomization] = useState<Customization>({
    primaryColor: '#4f46e5',
    secondaryColor: '#818cf8',
    backgroundColor: '#f8fafc',
    textColor: '#0f172a',
    fontFamily: DEFAULT_FONT,
    logoUrl: null,
  });

  return (
    <NotificationProvider customization={customization}>
      <MainAppContent customization={customization} setCustomization={setCustomization} />
    </NotificationProvider>
  );
}

