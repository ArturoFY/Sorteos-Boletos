import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { Participant, RaffleConfig, Customization, WinnerRecord, Prize, RaffleSession, LiveScreenState } from './types';
import { DEFAULT_TICKET_CONFIG, Ticket, TicketConfig } from './types/ticket';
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
import TicketsView, { ticketToParticipant } from './views/TicketsView';
import AdminSaasView from './views/AdminSaasView';
import LandingView from './views/LandingView';
import LoginView from './views/LoginView';
import VerifyTicketView from './views/VerifyTicketView';
import DisplayScreenView from './views/DisplayScreenView';
import { AuthUser, fetchAuthSession, logoutSession } from './utils/auth';
import {
  createOrSaveSessionApi,
  deleteSessionApi,
  fetchAppState,
  resetAllDataApi,
  saveActiveSessionIdApi,
  saveCustomizationApi,
  updateSessionApi,
} from './utils/api';
import { getOrCreateRoomCode, regenerateRoomCode, ScreenSyncHost } from './utils/screenSync';
import { NotificationProvider, useNotification } from './context/NotificationContext';

const DEFAULT_FONT = "'Baloo 2', 'Baloo', cursive, sans-serif";
const DEFAULT_CUSTOMIZATION: Customization = {
  primaryColor: '#4f46e5',
  secondaryColor: '#818cf8',
  backgroundColor: '#f8fafc',
  textColor: '#0f172a',
  fontFamily: DEFAULT_FONT,
  logoUrl: null,
};

function createDefaultRaffleConfig(): RaffleConfig {
  return {
    selectedColumns: ['N° Boleto', 'Teléfono'],
    sensitiveColumns: ['Teléfono'],
    seed: Math.random().toString(36).substring(2, 10),
    winningAttempt: 1,
  };
}

function getVerifyCodeFromPath(pathname: string): string | null {
  const match = pathname.match(/^\/verificar\/([^/]+)\/?$/i);
  return match ? decodeURIComponent(match[1]) : null;
}

interface MainAppContentProps {
  customization: Customization;
  setCustomization: React.Dispatch<React.SetStateAction<Customization>>;
}

function MainAppContent({ customization, setCustomization }: MainAppContentProps) {
  const { success, error } = useNotification();
  const [pathname, setPathname] = useState<string>(() => window.location.pathname);
  const [loginInitialMode, setLoginInitialMode] = useState<'admin' | 'screen'>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('mode') === 'screen' ? 'screen' : 'admin';
  });

  const [isAuthChecked, setIsAuthChecked] = useState(false);
  const [isDataLoaded, setIsDataLoaded] = useState(false);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const isAuthenticated = Boolean(authUser);
  const userEmail = authUser?.email || null;
  const userRole = authUser?.role || 'admin';
  const tenantName = authUser?.tenantName || 'Vida C Plus';

  const [currentTab, setCurrentTab] = useState('sessions');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('isSidebarCollapsed') === 'true';
    } catch {
      return false;
    }
  });
  const [isMobileOpen, setIsMobileOpen] = useState<boolean>(false);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);

  // Screen viewer mode (?pantalla=CODE)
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
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [ticketConfig, setTicketConfig] = useState<TicketConfig>(DEFAULT_TICKET_CONFIG);
  const [config, setConfig] = useState<RaffleConfig>(createDefaultRaffleConfig);

  const syncTimerRef = useRef<number | null>(null);
  const customizationTimerRef = useRef<number | null>(null);
  const skipNextSessionSyncRef = useRef<boolean>(false);

  const navigatePath = useCallback((nextPath: string) => {
    window.history.pushState({}, '', nextPath);
    setPathname(window.location.pathname);
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setPathname(window.location.pathname);
      const params = new URLSearchParams(window.location.search);
      const code = params.get('pantalla');
      setViewerRoomCode(code ? code.trim().toUpperCase() : null);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const applySessionToState = useCallback((session: RaffleSession) => {
    skipNextSessionSyncRef.current = true;
    setRawParticipants(session.participants || []);
    setColumns(session.columns || []);
    setPrizes(session.prizes || []);
    setWinners(session.winners || []);
    setConfig(session.config || createDefaultRaffleConfig());
    setTickets(session.tickets || []);
    setTicketConfig({
      ...DEFAULT_TICKET_CONFIG,
      ...(session.ticketConfig || {}),
    });
    setActiveSessionId(session.id);
  }, []);

  // 1. Check server-side authentication on startup
  useEffect(() => {
    let active = true;
    fetchAuthSession().then((session) => {
      if (!active) return;
      if (session.authenticated && session.user) {
        setAuthUser(session.user);
        if (session.user.role === 'operator') {
          setCurrentTab('tickets');
        }
      }
      setIsAuthChecked(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // 2. Load tenant-scoped state from SQLite API once authenticated
  useEffect(() => {
    if (!isAuthenticated || viewerRoomCode) return;

    let active = true;
    setIsDataLoaded(false);

    fetchAppState()
      .then(async (state) => {
        if (!active) return;

        if (state.user) {
          setAuthUser(state.user);
          if (state.user.role === 'operator') {
            setCurrentTab('tickets');
          }
        }

        if (state.customization) {
          const loadedCust = { ...DEFAULT_CUSTOMIZATION, ...state.customization };
          if (!loadedCust.fontFamily || loadedCust.fontFamily === 'Inter') {
            loadedCust.fontFamily = DEFAULT_FONT;
          }
          setCustomization(loadedCust);
        } else {
          setCustomization(DEFAULT_CUSTOMIZATION);
        }

        if (state.sessions && state.sessions.length > 0) {
          setSessions(state.sessions);
          const target =
            state.sessions.find((s) => s.id === state.activeSessionId) || state.sessions[0];
          if (target) {
            applySessionToState(target);
          }
        } else if (userRole !== 'operator') {
          const initialSession: RaffleSession = {
            id: `session-${Date.now()}`,
            name: `Sorteo ${tenantName}`,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            participants: [],
            columns: ['N° Boleto', 'Nombre', 'Teléfono', 'Estado', 'Fecha', 'Código'],
            prizes: [],
            winners: [],
            config: createDefaultRaffleConfig(),
            tickets: [],
            ticketConfig: {
              ...DEFAULT_TICKET_CONFIG,
              companyName: tenantName.toUpperCase(),
            },
          };
          const saved = await createOrSaveSessionApi(initialSession);
          await saveActiveSessionIdApi(saved.id);
          if (!active) return;
          setSessions([saved]);
          applySessionToState(saved);
        } else {
          setSessions([]);
          setActiveSessionId(null);
        }
      })
      .catch((err) => {
        console.error('Error loading state from server:', err);
        error('No se pudo cargar los datos desde el servidor.');
      })
      .finally(() => {
        if (active) setIsDataLoaded(true);
      });

    return () => {
      active = false;
    };
  }, [isAuthenticated, viewerRoomCode, reloadNonce, applySessionToState, setCustomization, error]);

  // Persist sidebar preference locally
  useEffect(() => {
    try {
      localStorage.setItem('isSidebarCollapsed', String(isSidebarCollapsed));
    } catch {
      // Ignore
    }
  }, [isSidebarCollapsed]);

  // 3. Auto-sync active session changes to SQLite (admin/superadmin only; tickets sync atomically via ticket API)
  useEffect(() => {
    if (!isAuthenticated || !isDataLoaded || !activeSessionId || userRole === 'operator') return;

    if (skipNextSessionSyncRef.current) {
      skipNextSessionSyncRef.current = false;
      return;
    }

    const updatedAt = new Date().toISOString();
    setSessions((prev) =>
      prev.map((s) =>
        s.id === activeSessionId
          ? {
              ...s,
              participants: rawParticipants,
              columns,
              prizes,
              winners,
              config,
              tickets,
              ticketConfig,
              updatedAt,
            }
          : s
      )
    );

    if (syncTimerRef.current) {
      window.clearTimeout(syncTimerRef.current);
    }

    setIsSyncing(true);
    syncTimerRef.current = window.setTimeout(() => {
      updateSessionApi(activeSessionId, {
        participants: rawParticipants,
        columns,
        prizes,
        winners,
        config,
        ticketConfig,
      })
        .catch((err) => {
          console.error('Error syncing session to SQLite:', err);
        })
        .finally(() => {
          setIsSyncing(false);
        });
    }, 450);

    return () => {
      if (syncTimerRef.current) {
        window.clearTimeout(syncTimerRef.current);
      }
    };
  }, [
    isAuthenticated,
    isDataLoaded,
    activeSessionId,
    userRole,
    rawParticipants,
    columns,
    prizes,
    winners,
    config,
    ticketConfig,
  ]);

  // 4. Auto-sync customization to SQLite (admin/superadmin only)
  useEffect(() => {
    if (!isAuthenticated || !isDataLoaded || userRole === 'operator') return;

    if (customizationTimerRef.current) {
      window.clearTimeout(customizationTimerRef.current);
    }

    customizationTimerRef.current = window.setTimeout(() => {
      saveCustomizationApi(customization).catch((err) => {
        console.error('Error saving customization:', err);
      });
    }, 500);

    return () => {
      if (customizationTimerRef.current) {
        window.clearTimeout(customizationTimerRef.current);
      }
    };
  }, [isAuthenticated, isDataLoaded, userRole, customization]);

  // Participant masking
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
        config.sensitiveColumns.forEach((col) => {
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
    return sessions.find((s) => s.id === activeSessionId);
  }, [sessions, activeSessionId]);

  // Initialize ScreenSyncHost for admins
  useEffect(() => {
    if (!isAuthenticated || viewerRoomCode || userRole === 'operator') return;

    const host = new ScreenSyncHost(roomCode, {
      onViewerCountChange: (count) => setViewerCount(count),
      onConnectionChange: (connected) => setIsScreenHostConnected(connected),
    });
    screenHostRef.current = host;

    return () => {
      host.destroy();
      screenHostRef.current = null;
    };
  }, [isAuthenticated, viewerRoomCode, userRole, roomCode]);

  // Publish baseline idle state
  useEffect(() => {
    if (!isAuthenticated || viewerRoomCode || !screenHostRef.current || currentTab === 'raffle') return;

    const awardedCounts: Record<string, number> = {};
    winners.forEach((w) => {
      if (w.prize?.id) {
        awardedCounts[w.prize.id] = (awardedCounts[w.prize.id] || 0) + 1;
      }
    });

    const prizeStockList = prizes.map((p) => {
      const total = Math.max(1, p.quantity ?? 1);
      const awarded = awardedCounts[p.id] || 0;
      const remaining = Math.max(0, total - awarded);
      return { ...p, total, awarded, remaining };
    });

    const firstAvailablePrize = prizeStockList.find((p) => p.remaining > 0) || prizeStockList[0] || null;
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
        .map((w) => ({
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

  // --- Ticket <-> Participant Local State Mirror (DB already updated atomically) ---
  const handleSyncTicketsToParticipants = useCallback(
    (newTickets: Ticket[], configSnapshot: TicketConfig) => {
      const converted = newTickets.map((t) => ticketToParticipant(t, configSnapshot));
      skipNextSessionSyncRef.current = true;
      setRawParticipants((prev) => {
        const existingIds = new Set(prev.map((p) => p._ticketId || p._id));
        const toAdd = converted.filter((p) => !existingIds.has(p._ticketId || p._id));
        return [...toAdd, ...prev];
      });
      setColumns((prev) => {
        const required = ['N° Boleto', 'Nombre', 'Teléfono', 'Estado', 'Fecha', 'Código'];
        const next = [...prev];
        required.forEach((col) => {
          if (!next.includes(col)) next.push(col);
        });
        return next;
      });
    },
    []
  );

  const handleUpdateTicketParticipantStatus = useCallback(
    (ticketId: string, status: 'delivered' | 'issued') => {
      skipNextSessionSyncRef.current = true;
      setRawParticipants((prev) =>
        prev.map((p) =>
          p._ticketId === ticketId || p._id === ticketId
            ? { ...p, Estado: status === 'delivered' ? 'Enviado por WhatsApp' : 'Emitido' }
            : p
        )
      );
    },
    []
  );

  const handleDeleteTicketParticipant = useCallback((ticketId: string) => {
    skipNextSessionSyncRef.current = true;
    setRawParticipants((prev) =>
      prev.filter((p) => p._ticketId !== ticketId && p._id !== ticketId)
    );
  }, []);

  const handleClearTicketParticipants = useCallback(() => {
    skipNextSessionSyncRef.current = true;
    setRawParticipants((prev) => prev.filter((p) => !p._ticketId));
  }, []);

  // --- Session CRUD ---
  const handleLoadSession = async (session: RaffleSession) => {
    applySessionToState(session);
    await saveActiveSessionIdApi(session.id).catch(() => {});
    setCurrentTab('tickets');
  };

  const handleNewSession = async () => {
    const newSession: RaffleSession = {
      id: `session-${Date.now()}`,
      name: `Sorteo ${new Date().toLocaleDateString('es-PE')}`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      participants: [],
      columns: ['N° Boleto', 'Nombre', 'Teléfono', 'Estado', 'Fecha', 'Código'],
      prizes: [],
      winners: [],
      config: createDefaultRaffleConfig(),
      tickets: [],
      ticketConfig: {
        ...DEFAULT_TICKET_CONFIG,
        companyName: tenantName.toUpperCase(),
      },
    };

    try {
      const saved = await createOrSaveSessionApi(newSession);
      await saveActiveSessionIdApi(saved.id);
      setSessions((prev) => [saved, ...prev]);
      applySessionToState(saved);
      setCurrentTab('tickets');
    } catch (err) {
      console.error('Error creating new session:', err);
      error('No se pudo crear la nueva sesión en el servidor.');
    }
  };

  const handleUpdateSession = async (id: string, data: any) => {
    try {
      const updated = await updateSessionApi(id, data);
      setSessions((prev) => prev.map((s) => (s.id === id ? updated : s)));
    } catch (err) {
      console.error('Error updating session:', err);
      error('No se pudo actualizar la sesión en el servidor.');
    }
  };

  const handleSaveNewSession = async (newSession: RaffleSession) => {
    try {
      const saved = await createOrSaveSessionApi(newSession);
      await saveActiveSessionIdApi(saved.id);
      setSessions((prev) => [saved, ...prev]);
      applySessionToState(saved);
    } catch (err) {
      console.error('Error saving new session:', err);
      error('No se pudo guardar la sesión en el servidor.');
    }
  };

  const handleDeleteSession = async (id: string) => {
    try {
      await deleteSessionApi(id);
      setSessions((prev) => {
        const remaining = prev.filter((s) => s.id !== id);
        if (activeSessionId === id) {
          if (remaining.length > 0) {
            applySessionToState(remaining[0]);
            saveActiveSessionIdApi(remaining[0].id).catch(() => {});
          } else {
            setActiveSessionId(null);
            setRawParticipants([]);
            setColumns([]);
            setPrizes([]);
            setWinners([]);
            setTickets([]);
            setTicketConfig(DEFAULT_TICKET_CONFIG);
          }
        }
        return remaining;
      });
    } catch (err) {
      console.error('Error deleting session:', err);
      error('No se pudo eliminar la sesión en el servidor.');
    }
  };

  const handleLogout = async () => {
    await logoutSession();
    setAuthUser(null);
    setIsDataLoaded(false);
    navigatePath('/login');
  };

  const handleResetAllData = async () => {
    try {
      await resetAllDataApi();
      const freshSession: RaffleSession = {
        id: `session-${Date.now()}`,
        name: `Sorteo ${tenantName}`,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        participants: [],
        columns: ['N° Boleto', 'Nombre', 'Teléfono', 'Estado', 'Fecha', 'Código'],
        prizes: [],
        winners: [],
        config: createDefaultRaffleConfig(),
        tickets: [],
        ticketConfig: {
          ...DEFAULT_TICKET_CONFIG,
          companyName: tenantName.toUpperCase(),
        },
      };
      const saved = await createOrSaveSessionApi(freshSession);
      await saveActiveSessionIdApi(saved.id);
      setSessions([saved]);
      applySessionToState(saved);
      setCustomization(DEFAULT_CUSTOMIZATION);
      setCurrentTab('sessions');
      success('Todos los datos de esta empresa han sido reiniciados.', 'Base de Datos Reiniciada');
    } catch (e) {
      console.error(e);
      error('Hubo un problema al reiniciar los datos del servidor.');
    }
  };

  const handleRequestSettings = () => {
    if (userRole === 'operator') return;
    setIsSettingsModalOpen(true);
  };

  // --- PUBLIC ROUTES ---
  // 1. Secondary Display / Projector Mode (?pantalla=CODE)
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

  // 2. Public QR Ticket Verification (/verificar/:code)
  const verifyCode = getVerifyCodeFromPath(pathname);
  if (verifyCode) {
    return (
      <VerifyTicketView
        code={verifyCode}
        onBackHome={() => navigatePath('/')}
      />
    );
  }

  if (!isAuthChecked || (isAuthenticated && !isDataLoaded)) {
    return (
      <div className="flex flex-col items-center justify-center h-screen bg-[#FFF9F4] gap-3">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#F25019]"></div>
        <p className="text-xs font-medium text-slate-500">Conectando con la base de datos...</p>
      </div>
    );
  }

  // 3. Unauthenticated routes: Public Landing (/) vs Login (/login)
  if (!isAuthenticated) {
    if (pathname === '/login') {
      return (
        <LoginView
          initialMode={loginInitialMode}
          onLoginSuccess={(user) => {
            setAuthUser(user);
            if (user.role === 'operator') {
              setCurrentTab('tickets');
            }
            navigatePath('/');
          }}
          onEnterScreenMode={(code) => {
            const url = new URL(window.location.href);
            url.pathname = '/';
            url.searchParams.set('pantalla', code);
            window.history.replaceState({}, '', url.toString());
            setPathname('/');
            setViewerRoomCode(code);
          }}
          onBackToLanding={() => navigatePath('/')}
        />
      );
    }

    return (
      <LandingView
        onGoToLogin={(mode = 'admin') => {
          setLoginInitialMode(mode);
          navigatePath('/login');
        }}
        onVerifyCode={(code) => navigatePath(`/verificar/${encodeURIComponent(code)}`)}
      />
    );
  }

  // --- AUTHENTICATED WORKSPACE ---
  const effectiveTab = userRole === 'operator' ? 'tickets' : currentTab;

  return (
    <div
      className="flex h-screen w-screen overflow-hidden transition-colors duration-300"
      style={{
        backgroundColor: customization.backgroundColor,
        color: customization.textColor,
        fontFamily: customization.fontFamily,
      }}
    >
      <Sidebar
        currentTab={effectiveTab}
        setCurrentTab={setCurrentTab}
        onRequestSettingsTab={handleRequestSettings}
        customization={customization}
        userEmail={userEmail}
        userRole={userRole}
        tenantName={tenantName}
        onLogout={handleLogout}
        isCollapsed={isSidebarCollapsed}
        setIsCollapsed={setIsSidebarCollapsed}
        isMobileOpen={isMobileOpen}
        setIsMobileOpen={setIsMobileOpen}
        stats={{
          ticketsCount: tickets.length,
          participantsCount: rawParticipants.length,
          prizesCount: prizes.length,
          winnersCount: winners.length,
        }}
      />

      <div className="flex-1 min-w-0 flex flex-col h-screen overflow-hidden transition-all duration-300">
        <TopHeader
          currentTab={effectiveTab}
          setCurrentTab={setCurrentTab}
          onRequestSettingsTab={handleRequestSettings}
          onToggleSidebar={() => {
            if (window.innerWidth < 1024) {
              setIsMobileOpen((prev) => !prev);
            } else {
              setIsSidebarCollapsed((prev) => !prev);
            }
          }}
          isSidebarCollapsed={isSidebarCollapsed}
          activeSession={activeSession}
          ticketsCount={tickets.length}
          participantsCount={rawParticipants.length}
          prizesCount={prizes.length}
          winnersCount={winners.length}
          customization={customization}
          onOpenShareScreen={() => setIsShareScreenModalOpen(true)}
          viewerCount={viewerCount}
          isSyncing={isSyncing}
          userRole={userRole}
        />

        <main className="flex-1 w-full overflow-y-auto p-4 sm:p-6 lg:p-8">
          {effectiveTab === 'sessions' && (
            <SessionsView
              sessions={sessions}
              setSessions={setSessions}
              currentData={{
                participants: rawParticipants,
                columns,
                prizes,
                winners,
                config,
                tickets,
                ticketConfig,
              }}
              onLoadSession={handleLoadSession}
              onNewSession={handleNewSession}
              onUpdateSession={handleUpdateSession}
              onSaveNewSession={handleSaveNewSession}
              onDeleteSession={handleDeleteSession}
              activeSessionId={activeSessionId}
              customization={customization}
              onNextStep={() => setCurrentTab('tickets')}
            />
          )}

          {effectiveTab === 'tickets' && (
            <TicketsView
              sessionId={activeSessionId}
              userRole={userRole}
              tickets={tickets}
              setTickets={setTickets}
              ticketConfig={ticketConfig}
              setTicketConfig={setTicketConfig}
              prizes={prizes}
              customization={customization}
              onSyncTicketsToParticipants={handleSyncTicketsToParticipants}
              onUpdateTicketParticipantStatus={handleUpdateTicketParticipantStatus}
              onDeleteTicketParticipant={handleDeleteTicketParticipant}
              onClearTicketParticipants={handleClearTicketParticipants}
              onNextStep={() => setCurrentTab('participants')}
            />
          )}

          {effectiveTab === 'participants' && (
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

          {effectiveTab === 'prizes' && (
            <PrizesView
              prizes={prizes}
              setPrizes={setPrizes}
              winners={winners}
              customization={customization}
              onNextStep={() => setCurrentTab('raffle')}
            />
          )}

          {effectiveTab === 'raffle' && (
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

          {effectiveTab === 'history' && (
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

          {effectiveTab === 'admin-saas' && authUser && (
            <AdminSaasView
              currentUser={authUser}
              customization={customization}
              onTenantSwitched={() => {
                setReloadNonce((n) => n + 1);
                setCurrentTab('sessions');
              }}
            />
          )}

          {effectiveTab === 'settings' && (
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

      <ShareScreenModal
        isOpen={isShareScreenModalOpen}
        onClose={() => setIsShareScreenModalOpen(false)}
        roomCode={roomCode}
        onRegenerateCode={handleRegenerateRoomCode}
        viewerCount={viewerCount}
        isConnected={isScreenHostConnected}
        customization={customization}
      />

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
  const [customization, setCustomization] = useState<Customization>(DEFAULT_CUSTOMIZATION);

  return (
    <NotificationProvider customization={customization}>
      <MainAppContent customization={customization} setCustomization={setCustomization} />
    </NotificationProvider>
  );
}
