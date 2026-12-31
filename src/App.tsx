import React, { Suspense, lazy, useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { Participant, RaffleConfig, Customization, WinnerRecord, Prize, RaffleSession, LiveScreenState } from './types';
import { DEFAULT_TICKET_CONFIG, Ticket, TicketConfig } from './types/ticket';
import { getParticipantName } from './utils/participantHelpers';
import Sidebar from './components/Sidebar';
import TopHeader from './components/TopHeader';
import MobileBottomNav from './components/MobileBottomNav';
import PasswordModal from './components/PasswordModal';
import ShareScreenModal from './components/ShareScreenModal';
import {
  AuthUser,
  fetchAuthSession,
  getEffectivePermissions,
  logoutSession,
  OperatorPermissions,
} from './utils/auth';
import {
  createOrSaveSessionApi,
  deleteSessionApi,
  fetchAppState,
  resetAllDataApi,
  saveActiveSessionIdApi,
  saveCustomizationApi,
  syncSessionTicketsApi,
  updateSessionApi,
  updateWinnerStatusApi,
} from './utils/api';
import { getOrCreateRoomCode, regenerateRoomCode, ScreenSyncHost } from './utils/screenSync';
import { NotificationProvider, useNotification } from './context/NotificationContext';

const ParticipantsView = lazy(() => import('./views/ParticipantsView'));
const PrizesView = lazy(() => import('./views/PrizesView'));
const SettingsView = lazy(() => import('./views/SettingsView'));
const RaffleView = lazy(() => import('./views/RaffleView'));
const HistoryView = lazy(() => import('./views/HistoryView'));
const SessionsView = lazy(() => import('./views/SessionsView'));
const TicketsView = lazy(() => import('./views/TicketsView'));
const AdminSaasView = lazy(() => import('./views/AdminSaasView'));
const LandingView = lazy(() => import('./views/LandingView'));
const LoginView = lazy(() => import('./views/LoginView'));
const VerifyTicketView = lazy(() => import('./views/VerifyTicketView'));
const DisplayScreenView = lazy(() => import('./views/DisplayScreenView'));

function ticketToParticipant(ticket: Ticket, config: TicketConfig): Participant {
  const fullPhone = ticket.telefono
    ? `${ticket.countryCode ? ticket.countryCode + ' ' : ''}${ticket.telefono}`.trim()
    : '';
  return {
    _id: ticket.id,
    _ticketId: ticket.id,
    'N° Boleto': `${config.numberPrefix}${ticket.formattedNumber}`,
    Nombre: ticket.nombre,
    Teléfono: fullPhone,
    Estado: ticket.status === 'delivered' ? 'Enviado por WhatsApp' : 'Emitido',
    Fecha: new Date(ticket.createdAt).toLocaleString('es-PE'),
    ...(ticket.verificationCode ? { Código: ticket.verificationCode } : {}),
  };
}

function ViewFallback() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[260px] w-full gap-3 py-12" role="status" aria-live="polite">
      <div className="animate-spin rounded-full h-9 w-9 border-2 border-slate-200 border-t-[#F25019]" aria-hidden="true" />
      <p className="text-xs font-semibold text-slate-500">Cargando vista…</p>
    </div>
  );
}

const TAB_DOCUMENT_TITLES: Record<string, string> = {
  sessions: 'Mis Sorteos',
  tickets: 'Boletos',
  participants: 'Participantes',
  prizes: 'Premios',
  raffle: 'Sorteo en Vivo',
  history: 'Historial y Actas',
  'admin-saas': 'SaaS y Equipo',
  settings: 'Configuración',
};

const DEFAULT_FONT = "'Plus Jakarta Sans', 'Baloo 2', 'Nunito', system-ui, sans-serif";
const DEFAULT_CUSTOMIZATION: Customization = {
  primaryColor: '#F26522',
  secondaryColor: '#FFD6B8',
  backgroundColor: '#FDF8F5',
  textColor: '#2D241E',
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
  const userPermissions = useMemo(() => getEffectivePermissions(authUser), [authUser]);
  const canMutateSession =
    userRole !== 'operator' ||
    userPermissions.actions.edit ||
    userPermissions.actions.delete ||
    userPermissions.actions.runRaffle;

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
  const [winnerSessions, setWinnerSessions] = useState<RaffleSession[]>([]);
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
  const mainContentRef = useRef<HTMLElement | null>(null);

  const handleSelectTab = useCallback((nextTab: string) => {
    setIsMobileOpen(false);
    React.startTransition(() => {
      setCurrentTab((prev) => (prev === nextTab ? prev : nextTab));
    });
    mainContentRef.current?.scrollTo({ top: 0 });
  }, []);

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

        if (state.winnerSessions) {
          setWinnerSessions(state.winnerSessions);
        } else {
          setWinnerSessions(state.sessions || []);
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
          setWinnerSessions([saved]);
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

  // 3. Auto-sync active session changes to SQLite (admins or operators with write/raffle permissions)
  useEffect(() => {
    if (!isAuthenticated || !isDataLoaded || !activeSessionId || !canMutateSession) return;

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
        .then((savedSession) => {
          // If operators emitted tickets while admin was editing, seamlessly pull them in
          if (
            savedSession &&
            (savedSession.participants.length > rawParticipants.length ||
              savedSession.tickets.length !== tickets.length)
          ) {
            skipNextSessionSyncRef.current = true;
            setRawParticipants(savedSession.participants);
            setColumns(savedSession.columns);
            setTickets(savedSession.tickets);
          }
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

  // 3b. Auto-reconcile tickets <-> participants when admin opens Tickets, Participants, or Raffle
  const lastTabSyncAtRef = useRef<number>(0);
  useEffect(() => {
    if (!isAuthenticated || !isDataLoaded || !activeSessionId || userRole === 'operator') return;
    if (currentTab !== 'participants' && currentTab !== 'raffle' && currentTab !== 'tickets') return;

    const now = Date.now();
    if (now - lastTabSyncAtRef.current < 3000) return;
    lastTabSyncAtRef.current = now;

    let cancelled = false;
    syncSessionTicketsApi(activeSessionId)
      .then(({ session }) => {
        if (cancelled || !session) return;
        const serverTicketsLen = session.tickets?.length ?? 0;
        const serverParticipantsLen = session.participants?.length ?? 0;
        if (
          serverTicketsLen !== tickets.length ||
          serverParticipantsLen !== rawParticipants.length
        ) {
          skipNextSessionSyncRef.current = true;
          setTickets(session.tickets || []);
          setRawParticipants(session.participants || []);
          if (session.columns && session.columns.length > 0) {
            setColumns(session.columns);
          }
          if (session.ticketConfig) {
            setTicketConfig((prev) => ({
              ...prev,
              nextNumber: session.ticketConfig?.nextNumber ?? prev.nextNumber,
            }));
          }
        }
      })
      .catch(() => {
        // Ignore silent background sync errors
      });

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, isDataLoaded, activeSessionId, userRole, currentTab]);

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

  // 4b. Sync dynamic CSS variables to :root in real time (including auto-contrast --color-on-primary)
  useEffect(() => {
    const root = document.documentElement;
    const primary = customization.primaryColor || '#F26522';
    root.style.setProperty('--color-primary', primary);
    root.style.setProperty('--color-secondary', customization.secondaryColor || '#FFD6B8');
    root.style.setProperty('--bg-main', customization.backgroundColor || '#FDF8F5');
    root.style.setProperty('--text-main', customization.textColor || '#2D241E');
    root.style.setProperty(
      '--font-display',
      customization.fontFamily || "'Plus Jakarta Sans', 'Baloo 2', 'Nunito', system-ui, sans-serif"
    );

    // Compute accessible contrast color on top of --color-primary (prevents white-on-yellow invisible icons)
    let onPrimary = '#FFFFFF';
    const hexMatch = primary.trim().match(/^#?([0-9a-f]{6}|[0-9a-f]{3})$/i);
    if (hexMatch) {
      let hex = hexMatch[1];
      if (hex.length === 3) {
        hex = hex.split('').map((c) => c + c).join('');
      }
      const r = parseInt(hex.slice(0, 2), 16) / 255;
      const g = parseInt(hex.slice(2, 4), 16) / 255;
      const b = parseInt(hex.slice(4, 6), 16) / 255;
      const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      if (luminance > 0.58) {
        onPrimary = '#2D241E';
      }
    }
    root.style.setProperty('--color-on-primary', onPrimary);
  }, [customization]);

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

  const effectiveCustomization = useMemo<Customization>(() => {
    const sessionLogo = config.sessionLogoUrl || activeSession?.config?.sessionLogoUrl;
    if (!sessionLogo) return customization;
    return { ...customization, logoUrl: sessionLogo };
  }, [customization, config.sessionLogoUrl, activeSession?.config?.sessionLogoUrl]);

  // Initialize ScreenSyncHost for admins and operators with raffle access
  useEffect(() => {
    const canHostScreen =
      userRole !== 'operator' ||
      userPermissions.tabs.raffle ||
      userPermissions.actions.runRaffle;
    if (!isAuthenticated || viewerRoomCode || !canHostScreen) return;

    const host = new ScreenSyncHost(roomCode, {
      onViewerCountChange: (count) => setViewerCount(count),
      onConnectionChange: (connected) => setIsScreenHostConnected(connected),
    });
    screenHostRef.current = host;

    return () => {
      host.destroy();
      screenHostRef.current = null;
    };
  }, [isAuthenticated, viewerRoomCode, userRole, userPermissions, roomCode]);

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
            imageUrl: firstAvailablePrize.imageUrl ?? null,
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
          prizeImageUrl:
            w.prize.imageUrl ?? prizes.find((p) => p.id === w.prize.id)?.imageUrl ?? null,
          date: w.date,
          seedUsed: w.seedUsed,
        })),
      customization: effectiveCustomization,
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
    effectiveCustomization,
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

  const handleNewSession = async (options?: {
    name?: string;
    description?: string;
    logoUrl?: string | null;
    allowOperatorEmission?: boolean;
  }) => {
    const baseConfig = createDefaultRaffleConfig();
    const newSession: RaffleSession = {
      id: `session-${Date.now()}`,
      name: options?.name?.trim() || `Sorteo ${new Date().toLocaleDateString('es-PE')}`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      participants: [],
      columns: ['N° Boleto', 'Nombre', 'Teléfono', 'Estado', 'Fecha', 'Código'],
      prizes: [],
      winners: [],
      config: {
        ...baseConfig,
        allowOperatorEmission: options?.allowOperatorEmission !== false,
        sessionLogoUrl: options?.logoUrl ?? null,
        sessionDescription: options?.description || '',
      },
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
      setCurrentTab(options?.allowOperatorEmission === false ? 'participants' : 'tickets');
    } catch (err) {
      console.error('Error creating new session:', err);
      error('No se pudo crear la nueva sesión en el servidor.');
    }
  };

  const handleUpdateSession = async (id: string, data: any) => {
    try {
      const updated = await updateSessionApi(id, data);
      setSessions((prev) => prev.map((s) => (s.id === id ? updated : s)));
      if (id === activeSessionId && updated.config) {
        skipNextSessionSyncRef.current = true;
        setConfig(updated.config);
      }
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

  const handleUpdateWinnerStatus = useCallback(
    async (
      sessionId: string,
      winnerIndex: number,
      patch: { whatsappSent?: boolean; claimed?: boolean }
    ) => {
      try {
        const { winners: updatedWinners } = await updateWinnerStatusApi(
          sessionId,
          winnerIndex,
          patch
        );
        if (sessionId === activeSessionId) {
          skipNextSessionSyncRef.current = true;
          setWinners(updatedWinners);
        }
        setSessions((prev) =>
          prev.map((s) => (s.id === sessionId ? { ...s, winners: updatedWinners } : s))
        );
        setWinnerSessions((prev) =>
          prev.map((s) => (s.id === sessionId ? { ...s, winners: updatedWinners } : s))
        );
      } catch (err: any) {
        error(err?.message || 'No se pudo actualizar el estado del ganador.');
      }
    },
    [activeSessionId, error]
  );

  const handleUpdateClaimDeadline = useCallback(
    async (sessionId: string, deadline: string) => {
      const target =
        sessions.find((s) => s.id === sessionId) ||
        winnerSessions.find((s) => s.id === sessionId);
      const baseConfig =
        sessionId === activeSessionId
          ? config
          : target?.config || createDefaultRaffleConfig();
      const nextConfig: RaffleConfig = {
        ...baseConfig,
        prizeClaimDeadline: deadline.trim() || undefined,
      };

      if (sessionId === activeSessionId) {
        setConfig(nextConfig);
      }
      setSessions((prev) =>
        prev.map((s) => (s.id === sessionId ? { ...s, config: nextConfig } : s))
      );
      setWinnerSessions((prev) =>
        prev.map((s) => (s.id === sessionId ? { ...s, config: nextConfig } : s))
      );

      try {
        await updateSessionApi(sessionId, { config: nextConfig });
      } catch (err: any) {
        error(err?.message || 'No se pudo guardar la fecha límite de recojo.');
      }
    },
    [sessions, winnerSessions, activeSessionId, config, error]
  );

  const handleRequestSettings = () => {
    if (userRole === 'operator') return;
    setIsSettingsModalOpen(true);
  };

  const verifyCode = getVerifyCodeFromPath(pathname);
  const effectiveTab = useMemo(() => {
    if (userRole !== 'operator') return currentTab;
    const allowedOrder: Array<keyof OperatorPermissions['tabs']> = [
      'tickets',
      'participants',
      'history',
      'prizes',
      'raffle',
      'sessions',
    ];
    if (
      allowedOrder.includes(currentTab as keyof OperatorPermissions['tabs']) &&
      userPermissions.tabs[currentTab as keyof OperatorPermissions['tabs']]
    ) {
      return currentTab;
    }
    return allowedOrder.find((t) => userPermissions.tabs[t]) || 'tickets';
  }, [userRole, currentTab, userPermissions]);

  // Dynamic WCAG 2.4.2 SPA document title
  useEffect(() => {
    if (viewerRoomCode) {
      document.title = `Proyección en Vivo (${viewerRoomCode}) | SorteoFlow`;
    } else if (verifyCode) {
      document.title = `Verificar Boleto ${verifyCode} | SorteoFlow`;
    } else if (!isAuthenticated) {
      document.title =
        pathname === '/login'
          ? 'Iniciar Sesión | SorteoFlow'
          : 'SorteoFlow — Boletos Digitales y Sorteos en Vivo';
    } else {
      const tabTitle = TAB_DOCUMENT_TITLES[effectiveTab] || 'Panel';
      document.title = `${tabTitle} — ${tenantName} | SorteoFlow`;
    }
  }, [viewerRoomCode, verifyCode, isAuthenticated, pathname, effectiveTab, tenantName]);

  // --- PUBLIC ROUTES ---
  // 1. Secondary Display / Projector Mode (?pantalla=CODE)
  if (viewerRoomCode) {
    return (
      <Suspense fallback={<ViewFallback />}>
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
      </Suspense>
    );
  }

  // 2. Public QR Ticket Verification (/verificar/:code)
  if (verifyCode) {
    return (
      <Suspense fallback={<ViewFallback />}>
        <VerifyTicketView
          code={verifyCode}
          onBackHome={() => navigatePath('/')}
        />
      </Suspense>
    );
  }

  if (!isAuthChecked || (isAuthenticated && !isDataLoaded)) {
    return (
      <div className="flex flex-col items-center justify-center h-dvh w-full bg-[#FFF9F4] gap-3" role="status" aria-live="polite">
        <div className="animate-spin rounded-full h-10 w-10 border-2 border-orange-200 border-t-[#F25019]" aria-hidden="true" />
        <p className="text-xs font-semibold text-slate-600">Conectando con la base de datos…</p>
      </div>
    );
  }

  // 3. Unauthenticated routes: Public Landing (/) vs Login (/login)
  if (!isAuthenticated) {
    if (pathname === '/login') {
      return (
        <Suspense fallback={<ViewFallback />}>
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
        </Suspense>
      );
    }

    return (
      <Suspense fallback={<ViewFallback />}>
        <LandingView
          onGoToLogin={(mode = 'admin') => {
            setLoginInitialMode(mode);
            navigatePath('/login');
          }}
          onVerifyCode={(code) => navigatePath(`/verificar/${encodeURIComponent(code)}`)}
        />
      </Suspense>
    );
  }

  // --- AUTHENTICATED WORKSPACE (100% dynamic viewport width & height) ---
  return (
    <div
      className="flex h-dvh w-full overflow-hidden transition-colors duration-300"
      style={{
        backgroundColor: customization.backgroundColor,
        color: customization.textColor,
        fontFamily: customization.fontFamily,
      }}
    >
      <a href="#main-content" className="skip-link">
        Saltar al contenido principal
      </a>

      <Sidebar
        currentTab={effectiveTab}
        setCurrentTab={handleSelectTab}
        onRequestSettingsTab={handleRequestSettings}
        customization={customization}
        userEmail={userEmail}
        userRole={userRole}
        userPermissions={userPermissions}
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

      <div className="flex-1 min-w-0 flex flex-col h-dvh overflow-hidden">
        <TopHeader
          currentTab={effectiveTab}
          setCurrentTab={handleSelectTab}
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

        <main
          ref={mainContentRef}
          id="main-content"
          tabIndex={-1}
          className="flex-1 w-full min-w-0 overflow-y-auto overflow-x-hidden px-3 py-4 sm:px-5 sm:py-5 lg:px-7 lg:py-6 pb-24 lg:pb-6 outline-none"
        >
          <Suspense fallback={<ViewFallback />}>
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
                canEdit={userPermissions.actions.edit}
                canDelete={userPermissions.actions.delete}
              />
            )}

            {effectiveTab === 'tickets' && (
              <TicketsView
                sessionId={activeSessionId}
                userRole={userRole}
                ticketRangeStart={authUser?.ticketRangeStart}
                ticketRangeEnd={authUser?.ticketRangeEnd}
                tickets={tickets}
                setTickets={setTickets}
                ticketConfig={ticketConfig}
                setTicketConfig={setTicketConfig}
                prizes={prizes}
                customization={effectiveCustomization}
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
                customization={effectiveCustomization}
                onNextStep={() => setCurrentTab('prizes')}
                canEdit={userPermissions.actions.edit}
                canDelete={userPermissions.actions.delete}
              />
            )}

            {effectiveTab === 'prizes' && (
              <PrizesView
                prizes={prizes}
                setPrizes={setPrizes}
                winners={winners}
                customization={effectiveCustomization}
                onNextStep={() => setCurrentTab('raffle')}
                canEdit={userPermissions.actions.edit}
                canDelete={userPermissions.actions.delete}
              />
            )}

            {effectiveTab === 'raffle' && (
              <RaffleView
                participants={participants}
                winners={winners}
                setWinners={setWinners}
                prizes={prizes}
                config={config}
                customization={effectiveCustomization}
                sessionName={activeSession?.name}
                setRawParticipants={setRawParticipants}
                onGoToHistory={() => setCurrentTab('history')}
                onLiveScreenUpdate={handleLiveScreenUpdate}
                onOpenShareScreen={() => setIsShareScreenModalOpen(true)}
                viewerCount={viewerCount}
                canRunRaffle={userPermissions.actions.runRaffle}
                canShare={userPermissions.actions.share}
              />
            )}

            {effectiveTab === 'history' && (
              <HistoryView
                winners={winners}
                setWinners={setWinners}
                config={config}
                customization={effectiveCustomization}
                rawParticipants={rawParticipants}
                columns={columns}
                setRawParticipants={setRawParticipants}
                tenantName={tenantName}
                sessionName={activeSession?.name}
                prizes={prizes}
                canShare={userPermissions.actions.share}
                canExport={userPermissions.actions.export}
                canDelete={userPermissions.actions.delete}
                canEditDeadline={userRole !== 'operator'}
                canUpdateStatus={
                  userRole !== 'operator' ||
                  userPermissions.actions.share ||
                  userPermissions.actions.edit
                }
                winnerSessions={userRole === 'operator' ? winnerSessions : sessions}
                activeSessionId={activeSessionId}
                onUpdateWinnerStatus={handleUpdateWinnerStatus}
                onUpdateClaimDeadline={handleUpdateClaimDeadline}
              />
            )}

            {effectiveTab === 'admin-saas' && authUser && (
              <AdminSaasView
                currentUser={authUser}
                customization={customization}
                sessions={sessions}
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
          </Suspense>
        </main>
      </div>

      <MobileBottomNav
        currentTab={effectiveTab}
        setCurrentTab={handleSelectTab}
        customization={customization}
        userRole={userRole}
        userPermissions={userPermissions}
        stats={{
          ticketsCount: tickets.length,
          participantsCount: rawParticipants.length,
          prizesCount: prizes.length,
        }}
      />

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
