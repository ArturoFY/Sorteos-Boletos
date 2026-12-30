import React, { useEffect, useState, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Trophy,
  Gift,
  Users,
  Frown,
  Loader2,
  Maximize,
  Minimize,
  Volume2,
  VolumeX,
  Radio,
  Tv,
  LogOut,
  Sparkles,
  X,
  Crown,
  Sun,
  Moon,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { Customization, LiveScreenState } from '../types';
import { ScreenSyncViewer } from '../utils/screenSync';
import { sounds } from '../utils/sounds';

interface DisplayScreenViewProps {
  roomCode: string;
  defaultCustomization: Customization;
  onExit: () => void;
}

const TV_THEME_STORAGE_KEY = 'sorteoflow_tv_stage_theme';

export default function DisplayScreenView({
  roomCode,
  defaultCustomization,
  onExit,
}: DisplayScreenViewProps) {
  const [liveState, setLiveState] = useState<LiveScreenState | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showWinnersDrawer, setShowWinnersDrawer] = useState(false);
  const [stageTheme, setStageTheme] = useState<'day' | 'night'>(() => {
    try {
      return localStorage.getItem(TV_THEME_STORAGE_KEY) === 'night' ? 'night' : 'day';
    } catch {
      return 'day';
    }
  });

  const prevPhaseRef = useRef<string>('idle');
  const prevCountdownRef = useRef<number>(0);
  const prevCandidateIdRef = useRef<string>('');
  const prevWinnerSeedRef = useRef<string>('');

  const toggleStageTheme = () => {
    setStageTheme((prev) => {
      const next = prev === 'day' ? 'night' : 'day';
      try {
        localStorage.setItem(TV_THEME_STORAGE_KEY, next);
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  useEffect(() => {
    const viewer = new ScreenSyncViewer(roomCode, {
      onStateUpdate: (nextState) => {
        setLiveState(nextState);
      },
      onConnectionChange: (connected) => {
        setIsConnected(connected);
      },
    });

    return () => {
      viewer.destroy();
    };
  }, [roomCode]);

  // Trigger audio and festive fireworks/confetti effects when state changes
  useEffect(() => {
    if (!liveState) return;

    const { phase, countdown, activeParticipant, latestWinner, customization } = liveState;

    if (phase === 'countdown') {
      if (prevPhaseRef.current !== 'countdown' || prevCountdownRef.current !== countdown) {
        if (soundEnabled) sounds.playCountdown();
      }
    } else if (phase === 'raffling') {
      if (activeParticipant?.id && activeParticipant.id !== prevCandidateIdRef.current) {
        if (soundEnabled) sounds.playTick();
      }
    } else if (phase === 'al-agua' && prevPhaseRef.current !== 'al-agua') {
      if (soundEnabled) sounds.playLoser();
    } else if (phase === 'winner') {
      const winnerSeed = latestWinner?.seedUsed || latestWinner?.date || 'winner';
      if (prevPhaseRef.current !== 'winner' || prevWinnerSeedRef.current !== winnerSeed) {
        prevWinnerSeedRef.current = winnerSeed;
        if (soundEnabled) sounds.playWinner();

        const colors = [
          '#FFD700',
          '#FFA500',
          customization?.primaryColor || '#F26522',
          customization?.secondaryColor || '#FFC23D',
          '#FFFFFF',
          '#10B981',
        ];

        // Big opening firework burst from center-top
        confetti({
          particleCount: 110,
          spread: 110,
          startVelocity: 48,
          origin: { x: 0.5, y: 0.42 },
          colors,
        });

        // Staggered side fireworks
        setTimeout(() => {
          confetti({ particleCount: 70, spread: 80, origin: { x: 0.2, y: 0.55 }, colors });
          confetti({ particleCount: 70, spread: 80, origin: { x: 0.8, y: 0.55 }, colors });
        }, 420);

        setTimeout(() => {
          confetti({ particleCount: 90, spread: 120, origin: { x: 0.5, y: 0.35 }, colors });
        }, 950);

        // Continuous celebratory side cannons for 4.5 seconds
        const end = Date.now() + 4500;
        (function frame() {
          confetti({ particleCount: 6, angle: 60, spread: 65, origin: { x: 0, y: 0.72 }, colors });
          confetti({ particleCount: 6, angle: 120, spread: 65, origin: { x: 1, y: 0.72 }, colors });
          if (Date.now() < end) {
            requestAnimationFrame(frame);
          }
        })();
      }
    }

    prevPhaseRef.current = phase;
    prevCountdownRef.current = countdown;
    prevCandidateIdRef.current = activeParticipant?.id || '';
  }, [liveState, soundEnabled]);

  const toggleFullScreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else if (document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  };

  const activeCustomization = liveState?.customization || defaultCustomization;
  const primary = activeCustomization.primaryColor || '#F26522';
  const secondary = activeCustomization.secondaryColor || '#FFC23D';
  const brandBg = activeCustomization.backgroundColor || '#FFF9F4';
  const brandText = activeCustomization.textColor || '#2D241E';
  const recentWinners = liveState?.recentWinners || [];
  const activePrizeImage =
    liveState?.phase === 'winner'
      ? liveState?.latestWinner?.prizeImageUrl || liveState?.selectedPrize?.imageUrl
      : liveState?.selectedPrize?.imageUrl;

  const isWinnerPhase = liveState?.phase === 'winner';
  const isDay = stageTheme === 'day';

  const stageBackgroundStyle: React.CSSProperties = isDay
    ? {
        backgroundColor: brandBg,
        backgroundImage: isWinnerPhase
          ? `radial-gradient(circle at 50% 18%, rgba(255, 215, 0, 0.42) 0%, transparent 55%), radial-gradient(circle at 12% 85%, ${primary}38 0%, transparent 48%), radial-gradient(circle at 88% 85%, ${secondary}55 0%, transparent 48%), linear-gradient(160deg, #FFFFFF 0%, ${brandBg} 55%, ${primary}1A 100%)`
          : `radial-gradient(circle at 15% 18%, ${primary}30 0%, transparent 46%), radial-gradient(circle at 86% 20%, ${secondary}50 0%, transparent 48%), radial-gradient(circle at 50% 95%, ${primary}22 0%, transparent 55%), linear-gradient(160deg, #FFFFFF 0%, ${brandBg} 60%, ${secondary}24 100%)`,
        color: brandText,
        fontFamily: activeCustomization.fontFamily,
      }
    : {
        backgroundColor: '#0A0F1E',
        backgroundImage: isWinnerPhase
          ? `radial-gradient(circle at 50% 25%, rgba(255, 215, 0, 0.28) 0%, transparent 55%), radial-gradient(circle at 18% 85%, ${primary}44 0%, transparent 50%), radial-gradient(circle at 82% 85%, ${secondary}33 0%, transparent 50%), linear-gradient(180deg, #0E152B 0%, #070B17 100%)`
          : `radial-gradient(circle at 50% 15%, ${primary}38 0%, transparent 52%), radial-gradient(circle at 85% 90%, ${secondary}24 0%, transparent 48%), linear-gradient(180deg, #0D1426 0%, #070B16 100%)`,
        color: '#FFFFFF',
        fontFamily: activeCustomization.fontFamily,
      };

  return (
    <div
      className="min-h-screen w-full flex flex-col justify-between overflow-x-hidden select-none relative transition-colors duration-300"
      style={stageBackgroundStyle}
    >
      {/* Top Broadcast Show Header */}
      <header
        className={`w-full h-16 sm:h-[74px] px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-4 z-20 shrink-0 border-b ${
          isDay
            ? 'bg-white/95 border-slate-200/80 shadow-sm'
            : 'bg-slate-950/80 border-white/10'
        }`}
      >
        <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
          {activeCustomization.logoUrl ? (
            <div
              className={`h-11 sm:h-12 px-2.5 rounded-xl flex items-center justify-center shrink-0 ${
                isDay
                  ? 'bg-slate-50 border border-slate-200/80 shadow-2xs'
                  : 'bg-white shadow-md'
              }`}
            >
              <img
                src={activeCustomization.logoUrl}
                alt="Logo"
                className="h-8 sm:h-9 w-auto max-w-[130px] object-contain"
              />
            </div>
          ) : (
            <div
              className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl flex items-center justify-center text-white shadow-lg shrink-0"
              style={{
                background: `linear-gradient(135deg, ${primary}, ${secondary})`,
              }}
            >
              <Trophy className="w-5 h-5" />
            </div>
          )}

          <div className="min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <h1
                className={`text-base sm:text-xl lg:text-2xl font-black tracking-tight truncate ${
                  isDay ? 'text-slate-900' : 'text-white'
                }`}
              >
                {liveState?.sessionName || 'Gran Sorteo en Vivo'}
              </h1>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] sm:text-xs font-black uppercase tracking-wider shrink-0 border ${
                  isDay
                    ? 'bg-red-50 text-red-600 border-red-200'
                    : 'bg-red-500/20 text-red-300 border-red-400/40'
                }`}
              >
                <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
                EN VIVO
              </span>
            </div>
            <p
              className={`text-[11px] sm:text-xs font-medium truncate ${
                isDay ? 'text-slate-500' : 'text-slate-400'
              }`}
            >
              Sala{' '}
              <span className={`font-mono font-bold ${isDay ? 'text-slate-800' : 'text-slate-200'}`}>
                {roomCode}
              </span>
              <span className="hidden sm:inline">
                {' '}· {liveState ? 'Transmisión sincronizada' : 'Esperando señal...'}
              </span>
            </p>
          </div>
        </div>

        {/* Right Compact Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Collapsible Winners Drawer Toggle */}
          <button
            type="button"
            onClick={() => setShowWinnersDrawer((prev) => !prev)}
            className="px-3 sm:px-4 py-2 rounded-xl border text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer shadow-md"
            style={{
              background:
                showWinnersDrawer || recentWinners.length > 0
                  ? `linear-gradient(135deg, ${primary}, ${secondary})`
                  : isDay
                  ? '#ffffff'
                  : 'rgba(255,255,255,0.08)',
              borderColor:
                showWinnersDrawer || recentWinners.length > 0
                  ? 'rgba(255,255,255,0.28)'
                  : isDay
                  ? '#e2e8f0'
                  : 'rgba(255,255,255,0.14)',
              color:
                showWinnersDrawer || recentWinners.length > 0
                  ? '#ffffff'
                  : isDay
                  ? '#334155'
                  : '#ffffff',
            }}
            title="Ver cuadro desplegable de ganadores"
          >
            <Trophy className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Ganadores</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[11px] font-black tabular-nums ${
                showWinnersDrawer || recentWinners.length > 0
                  ? 'bg-black/20 text-white'
                  : isDay
                  ? 'bg-slate-100 text-slate-700'
                  : 'bg-black/25 text-white'
              }`}
            >
              {recentWinners.length}
            </span>
          </button>

          {/* Day / Night Stage Switch */}
          <button
            type="button"
            onClick={toggleStageTheme}
            className={`p-2 sm:px-3 sm:py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
              isDay
                ? 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'
                : 'bg-indigo-500/20 border-indigo-400/35 text-indigo-200 hover:bg-indigo-500/30'
            }`}
            title={isDay ? 'Cambiar a escenario nocturno' : 'Cambiar a escenario diurno de marca'}
          >
            {isDay ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4 text-amber-300" />}
            <span className="hidden xl:inline">{isDay ? 'Noche' : 'Día'}</span>
          </button>

          <div
            className={`hidden lg:flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-bold border ${
              isDay
                ? 'bg-slate-100 border-slate-200 text-slate-700'
                : 'bg-white/8 border-white/10 text-slate-300'
            }`}
          >
            <Radio
              className={`w-3.5 h-3.5 ${
                isConnected || liveState
                  ? isDay
                    ? 'text-emerald-600'
                    : 'text-emerald-400'
                  : 'text-amber-500'
              }`}
            />
            <span>{liveState ? 'En línea' : 'Esperando'}</span>
          </div>

          <button
            type="button"
            onClick={() => setSoundEnabled((prev) => !prev)}
            className={`p-2 sm:px-3 sm:py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
              isDay
                ? soundEnabled
                  ? 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'
                  : 'bg-slate-100 border-slate-200 text-slate-400'
                : soundEnabled
                ? 'bg-white/12 border-white/20 text-white'
                : 'bg-white/5 border-white/10 text-slate-400'
            }`}
            title={soundEnabled ? 'Silenciar sonidos' : 'Activar sonidos'}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            <span className="hidden xl:inline">{soundEnabled ? 'Sonido' : 'Silencio'}</span>
          </button>

          <button
            type="button"
            onClick={toggleFullScreen}
            className={`p-2 sm:px-3 sm:py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
              isDay
                ? 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                : 'border-white/15 bg-white/8 hover:bg-white/15 text-white'
            }`}
            title={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
          >
            {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
            <span className="hidden xl:inline">{isFullscreen ? 'Salir' : 'Completa'}</span>
          </button>

          <button
            type="button"
            onClick={onExit}
            className={`p-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
              isDay
                ? 'border-slate-200 bg-white hover:bg-red-50 hover:border-red-200 text-slate-600 hover:text-red-600'
                : 'border-white/15 bg-white/8 hover:bg-red-500/25 hover:border-red-400/40 text-slate-300 hover:text-red-200'
            }`}
            title="Salir del modo pantalla"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Broadcast Stage — FULL WIDTH TV SHOW STAGE */}
      <main className="flex-1 w-full flex flex-col items-center justify-center px-4 sm:px-8 lg:px-12 py-4 sm:py-6 relative z-10">
        {!liveState ? (
          /* Waiting for Host State */
          <div
            className={`w-full max-w-2xl rounded-[2rem] p-8 sm:p-12 text-center shadow-2xl border ${
              isDay
                ? 'bg-white/95 border-slate-200/80'
                : 'bg-slate-900/80 border-white/15'
            }`}
          >
            <div
              className="w-20 h-20 mx-auto mb-6 rounded-3xl flex items-center justify-center text-white shadow-lg"
              style={{
                background: `linear-gradient(135deg, ${primary}, ${secondary})`,
              }}
            >
              <Tv className="w-10 h-10" />
            </div>
            <h2
              className={`text-2xl sm:text-4xl font-black mb-2 break-words ${
                isDay ? 'text-slate-900' : 'text-white'
              }`}
            >
              Pantalla Lista para el Show
            </h2>
            <p
              className={`text-sm sm:text-base mb-6 break-words ${
                isDay ? 'text-slate-600' : 'text-slate-300'
              }`}
            >
              Conectado a la sala{' '}
              <strong
                className="font-mono"
                style={{ color: isDay ? primary : '#FCD34D' }}
              >
                {roomCode}
              </strong>
              . El sorteo aparecerá aquí automáticamente al iniciar.
            </p>
            <div
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold border ${
                isDay
                  ? 'bg-slate-100 text-slate-700 border-slate-200'
                  : 'bg-white/10 text-slate-200 border-white/15'
              }`}
            >
              <Loader2 className="w-4 h-4 animate-spin" style={{ color: primary }} />
              <span>Esperando transmisión en vivo...</span>
            </div>
          </div>
        ) : (
          <div className="w-full max-w-6xl mx-auto flex flex-col items-center justify-center text-center">
            {/* IDLE PHASE */}
            {liveState.phase === 'idle' && (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                className={`w-full rounded-[2rem] p-6 sm:p-10 lg:p-12 shadow-2xl border relative overflow-hidden ${
                  isDay
                    ? 'bg-white/95 border-white shadow-[0_24px_65px_-12px_rgba(45,36,30,0.16)]'
                    : 'bg-slate-900/75 border-white/15'
                }`}
              >
                <div
                  className="absolute top-0 left-0 w-full h-3"
                  style={{ background: `linear-gradient(90deg, ${primary}, #FFD700, ${secondary})` }}
                />

                {liveState.selectedPrize?.imageUrl ? (
                  <div
                    className="mx-auto mb-5 w-40 h-40 sm:w-52 sm:h-52 lg:w-60 lg:h-60 rounded-3xl bg-white p-3 flex items-center justify-center overflow-hidden"
                    style={{
                      border: `3px solid ${primary}`,
                      boxShadow: `0 16px 40px -8px ${primary}44`,
                    }}
                  >
                    <img
                      src={liveState.selectedPrize.imageUrl}
                      alt={liveState.selectedPrize.name}
                      className="max-w-full max-h-full object-contain rounded-2xl"
                    />
                  </div>
                ) : (
                  <div
                    className="w-20 h-20 sm:w-24 sm:h-24 mx-auto mb-5 rounded-3xl flex items-center justify-center text-white shadow-xl"
                    style={{
                      background: `linear-gradient(135deg, ${primary}, ${secondary})`,
                    }}
                  >
                    <Sparkles className="w-10 h-10 sm:w-12 sm:h-12" />
                  </div>
                )}

                <div
                  className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-extrabold uppercase tracking-widest mb-3 border"
                  style={
                    isDay
                      ? {
                          backgroundColor: `${primary}16`,
                          borderColor: `${primary}40`,
                          color: primary,
                        }
                      : {
                          backgroundColor: 'rgba(255,255,255,0.1)',
                          borderColor: 'rgba(255,255,255,0.15)',
                          color: '#FCD34D',
                        }
                  }
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Próximo Sorteo en Vivo</span>
                </div>

                <h2
                  className={`text-[clamp(2rem,5vw,3.75rem)] font-black tracking-tight leading-tight mb-4 break-words ${
                    isDay ? 'text-slate-900' : 'text-white'
                  }`}
                >
                  ¡Prepárate para Ganar!
                </h2>

                {liveState.selectedPrize ? (
                  <div
                    className="max-w-3xl mx-auto mt-3 p-5 sm:p-6 rounded-2xl border"
                    style={
                      isDay
                        ? {
                            background: `linear-gradient(135deg, ${primary}12 0%, ${secondary}22 100%)`,
                            borderColor: `${primary}35`,
                          }
                        : {
                            backgroundColor: 'rgba(255,255,255,0.08)',
                            borderColor: 'rgba(255,255,255,0.15)',
                          }
                    }
                  >
                    <div
                      className="text-xs font-bold uppercase tracking-widest mb-1"
                      style={{ color: isDay ? primary : '#FCD34D' }}
                    >
                      Premio en Juego
                    </div>
                    <div
                      className={`flex items-center justify-center gap-3 text-[clamp(1.5rem,3.5vw,2.75rem)] font-black leading-tight break-words ${
                        isDay ? 'text-slate-900' : 'text-white'
                      }`}
                    >
                      <Gift
                        className="w-7 h-7 sm:w-9 sm:h-9 shrink-0"
                        style={{ color: isDay ? primary : '#FCD34D' }}
                      />
                      <span className="break-words min-w-0">{liveState.selectedPrize.name}</span>
                    </div>
                    <div
                      className={`mt-2 text-xs sm:text-sm font-bold ${
                        isDay ? 'text-emerald-700' : 'text-emerald-300'
                      }`}
                    >
                      {liveState.selectedPrize.remaining} de {liveState.selectedPrize.total}{' '}
                      {liveState.selectedPrize.total === 1
                        ? 'unidad disponible'
                        : 'unidades disponibles'}
                    </div>
                  </div>
                ) : null}

                <div className="grid grid-cols-3 gap-3 sm:gap-5 max-w-2xl mx-auto mt-6">
                  <div
                    className={`p-3.5 sm:p-5 rounded-2xl border ${
                      isDay ? 'bg-slate-50 border-slate-200/80' : 'bg-white/6 border-white/10'
                    }`}
                  >
                    <div
                      className={`text-2xl sm:text-4xl font-black tabular-nums ${
                        isDay ? 'text-slate-900' : 'text-white'
                      }`}
                    >
                      {liveState.availablePoolCount}
                    </div>
                    <div
                      className={`text-[11px] sm:text-xs font-bold uppercase mt-0.5 ${
                        isDay ? 'text-slate-500' : 'text-slate-400'
                      }`}
                    >
                      Participantes
                    </div>
                  </div>
                  <div
                    className={`p-3.5 sm:p-5 rounded-2xl border ${
                      isDay ? 'bg-slate-50 border-slate-200/80' : 'bg-white/6 border-white/10'
                    }`}
                  >
                    <div
                      className="text-2xl sm:text-4xl font-black tabular-nums"
                      style={{ color: isDay ? primary : '#FCD34D' }}
                    >
                      {liveState.totalRemainingPrizes}
                    </div>
                    <div
                      className={`text-[11px] sm:text-xs font-bold uppercase mt-0.5 ${
                        isDay ? 'text-slate-500' : 'text-slate-400'
                      }`}
                    >
                      Premios Disp.
                    </div>
                  </div>
                  <div
                    className={`p-3.5 sm:p-5 rounded-2xl border ${
                      isDay ? 'bg-slate-50 border-slate-200/80' : 'bg-white/6 border-white/10'
                    }`}
                  >
                    <div
                      className={`text-2xl sm:text-4xl font-black tabular-nums ${
                        isDay ? 'text-emerald-600' : 'text-emerald-300'
                      }`}
                    >
                      {recentWinners.length}
                    </div>
                    <div
                      className={`text-[11px] sm:text-xs font-bold uppercase mt-0.5 ${
                        isDay ? 'text-slate-500' : 'text-slate-400'
                      }`}
                    >
                      Ganadores
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {/* COUNTDOWN PHASE */}
            {liveState.phase === 'countdown' && (
              <div className="w-full py-8 flex flex-col items-center justify-center">
                {liveState.selectedPrize && (
                  <div
                    className={`mb-8 inline-flex items-center gap-3 px-6 py-2.5 rounded-full border font-bold text-sm sm:text-lg max-w-full shadow-lg ${
                      isDay
                        ? 'bg-white border-slate-200 text-slate-800'
                        : 'bg-white/10 border-white/20 text-white'
                    }`}
                  >
                    {liveState.selectedPrize.imageUrl ? (
                      <img
                        src={liveState.selectedPrize.imageUrl}
                        alt={liveState.selectedPrize.name}
                        className="w-9 h-9 rounded-lg object-cover shrink-0 bg-white p-0.5 border border-slate-200"
                      />
                    ) : (
                      <Gift
                        className="w-5 h-5 shrink-0"
                        style={{ color: isDay ? primary : '#FCD34D' }}
                      />
                    )}
                    <span className={`shrink-0 ${isDay ? 'text-slate-500' : 'text-slate-300'}`}>
                      Sorteando:
                    </span>
                    <span
                      className="font-black break-words min-w-0"
                      style={{ color: isDay ? primary : '#FCD34D' }}
                    >
                      {liveState.selectedPrize.name}
                    </span>
                  </div>
                )}
                <motion.div
                  key={liveState.countdown}
                  initial={{ opacity: 0, scale: 0.35 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ type: 'spring', stiffness: 260, damping: 18 }}
                  className="w-56 h-56 sm:w-72 sm:h-72 rounded-full flex items-center justify-center"
                  style={
                    isDay
                      ? {
                          background: `linear-gradient(135deg, ${primary}, ${secondary})`,
                          border: '6px solid #FFFFFF',
                          boxShadow: `0 24px 70px ${primary}66`,
                        }
                      : {
                          background: `radial-gradient(circle, ${primary}88 0%, rgba(15,23,42,0.85) 75%)`,
                          border: '4px solid rgba(252,211,77,0.6)',
                          boxShadow: '0 0 90px rgba(255,215,0,0.35)',
                        }
                  }
                >
                  <span className="text-[clamp(6.5rem,18vw,11rem)] leading-none font-black tabular-nums text-white drop-shadow-[0_6px_20px_rgba(0,0,0,0.35)]">
                    {liveState.countdown}
                  </span>
                </motion.div>
              </div>
            )}

            {/* RAFFLING / AL-AGUA / MANUAL-DECISION / WINNER PHASES */}
            {(liveState.phase === 'raffling' ||
              liveState.phase === 'al-agua' ||
              liveState.phase === 'manual-decision' ||
              liveState.phase === 'winner') && (
              <div className="w-full flex flex-col items-center">
                {/* Prize Showcase Pill */}
                <div
                  className={`mb-5 inline-flex items-center gap-3 px-5 sm:px-7 py-2.5 rounded-full border shadow-lg font-bold text-sm sm:text-lg max-w-full ${
                    isDay
                      ? 'bg-white border-slate-200 text-slate-800'
                      : 'bg-white/10 border-white/20 text-white'
                  }`}
                >
                  {activePrizeImage ? (
                    <img
                      src={activePrizeImage}
                      alt="Premio"
                      className="w-9 h-9 rounded-lg object-cover shrink-0 bg-white p-0.5 border border-slate-200"
                    />
                  ) : (
                    <Gift
                      className="w-5 h-5 shrink-0"
                      style={{ color: isDay ? primary : '#FCD34D' }}
                    />
                  )}
                  <span className={`shrink-0 ${isDay ? 'text-slate-500' : 'text-slate-300'}`}>
                    Premio:
                  </span>
                  <span
                    className="font-black break-words min-w-0"
                    style={{ color: isDay ? primary : '#FCD34D' }}
                  >
                    {liveState.phase === 'winner' && liveState.latestWinner
                      ? liveState.latestWinner.prizeName
                      : liveState.selectedPrize?.name || 'Premio'}
                  </span>
                </div>

                {/* Phase Visual Emblem */}
                {liveState.phase === 'raffling' && (
                  <div
                    className="mb-5 inline-flex items-center gap-2.5 px-5 py-2 rounded-full border text-xs sm:text-sm font-black uppercase tracking-widest shadow-sm"
                    style={
                      isDay
                        ? {
                            backgroundColor: '#FFFFFF',
                            borderColor: `${primary}55`,
                            color: primary,
                          }
                        : {
                            backgroundColor: 'rgba(255,255,255,0.1)',
                            borderColor: 'rgba(252,211,77,0.4)',
                            color: '#FDE68A',
                          }
                    }
                  >
                    <Loader2
                      className="w-4 h-4 animate-spin"
                      style={{ color: isDay ? primary : '#FCD34D' }}
                    />
                    <span>Girando Ruleta en Vivo...</span>
                  </div>
                )}

                {liveState.phase === 'al-agua' && (
                  <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    className={`w-20 h-20 sm:w-24 sm:h-24 mx-auto mb-5 rounded-full border-2 flex items-center justify-center shadow-xl ${
                      isDay
                        ? 'bg-red-100 border-red-300 text-red-600'
                        : 'bg-red-500/20 border-red-400 text-red-300'
                    }`}
                  >
                    <Frown className="w-10 h-10 sm:w-12 sm:h-12" />
                  </motion.div>
                )}

                {liveState.phase === 'manual-decision' && (
                  <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    className="w-20 h-20 sm:w-24 sm:h-24 mx-auto mb-5 rounded-full text-white flex items-center justify-center shadow-xl border-2 border-white/30"
                    style={{ backgroundColor: primary }}
                  >
                    <Users className="w-10 h-10 sm:w-12 sm:h-12" />
                  </motion.div>
                )}

                {liveState.phase === 'winner' && (
                  <motion.div
                    initial={{ scale: 0.4, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: 'spring', stiffness: 220, damping: 14 }}
                    className="mx-auto mb-6 flex items-center justify-center gap-5 relative"
                  >
                    {/* Radiant Golden Trophy Pedestal */}
                    <div className="relative">
                      <div
                        className="absolute -inset-3 rounded-full blur-xl animate-pulse"
                        style={{
                          backgroundColor: isDay ? `${primary}55` : 'rgba(251, 191, 36, 0.35)',
                        }}
                      />
                      <div className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-3xl bg-gradient-to-br from-amber-300 via-yellow-400 to-amber-500 text-slate-950 flex items-center justify-center shadow-[0_14px_45px_rgba(245,158,11,0.5)] border-4 border-white">
                        <Crown className="w-6 h-6 text-amber-900 absolute -top-3.5 fill-amber-300 drop-shadow" />
                        <Trophy className="w-12 h-12 sm:w-14 sm:h-14" />
                      </div>
                    </div>

                    {activePrizeImage && (
                      <div
                        className="w-24 h-24 sm:w-28 sm:h-28 rounded-3xl bg-white p-2 flex items-center justify-center overflow-hidden shrink-0"
                        style={{
                          border: `3px solid ${primary}`,
                          boxShadow: `0 14px 40px ${primary}44`,
                        }}
                      >
                        <img
                          src={activePrizeImage}
                          alt="Premio ganado"
                          className="max-w-full max-h-full object-contain rounded-2xl"
                        />
                      </div>
                    )}
                  </motion.div>
                )}

                {/* Main Full-Width Broadcast Card */}
                <div
                  className="w-full p-7 sm:p-12 lg:p-16 rounded-[2.25rem] relative overflow-hidden transition-all"
                  style={
                    isDay
                      ? isWinnerPhase
                        ? {
                            backgroundColor: '#FFFFFF',
                            border: `3px solid ${primary}`,
                            boxShadow: `0 28px 80px -12px ${primary}45, 0 0 0 6px #FFD70040`,
                          }
                        : {
                            backgroundColor: 'rgba(255,255,255,0.96)',
                            border: `2px solid ${primary}28`,
                            boxShadow: '0 24px 60px -12px rgba(45, 36, 30, 0.14)',
                          }
                      : isWinnerPhase
                      ? {
                          background: 'linear-gradient(180deg, rgba(15,23,42,0.96) 0%, rgba(2,6,23,0.96) 100%)',
                          border: '2px solid rgba(252,211,77,0.8)',
                          boxShadow: '0 0 80px rgba(255,215,0,0.32)',
                        }
                      : {
                          backgroundColor: 'rgba(15,23,42,0.85)',
                          border: '1px solid rgba(255,255,255,0.15)',
                          boxShadow: '0 24px 60px rgba(0,0,0,0.55)',
                        }
                  }
                >
                  <div
                    className="absolute top-0 left-0 w-full h-3.5"
                    style={{
                      background: isWinnerPhase
                        ? `linear-gradient(90deg, ${primary}, #FFD700, ${secondary}, #FFD700, ${primary})`
                        : `linear-gradient(90deg, ${primary}, ${secondary})`,
                    }}
                  />

                  {liveState.phase === 'winner' && (
                    <motion.div
                      initial={{ scale: 0.8, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      className="inline-flex items-center gap-2 px-6 py-2 rounded-full text-xs sm:text-base font-black uppercase tracking-[0.2em] mb-6 shadow-lg"
                      style={
                        isDay
                          ? {
                              background: `linear-gradient(135deg, ${primary}, #F59E0B)`,
                              color: '#FFFFFF',
                              boxShadow: `0 10px 30px ${primary}55`,
                            }
                          : {
                              background: 'linear-gradient(90deg, #FCD34D, #FACC15, #FCD34D)',
                              color: '#0F172A',
                              boxShadow: '0 0 30px rgba(255,215,0,0.5)',
                            }
                      }
                    >
                      <Sparkles className="w-4 h-4 sm:w-5 sm:h-5" />
                      <span>★ ¡FELICIDADES AL GANADOR! ★</span>
                      <Sparkles className="w-4 h-4 sm:w-5 sm:h-5" />
                    </motion.div>
                  )}

                  {liveState.phase === 'al-agua' && (
                    <div
                      className={`inline-block px-5 py-1.5 rounded-full text-xs sm:text-sm font-black uppercase tracking-widest mb-5 border ${
                        isDay
                          ? 'bg-red-100 border-red-200 text-red-600'
                          : 'bg-red-500/20 border-red-400/40 text-red-300'
                      }`}
                    >
                      ¡AL AGUA!
                    </div>
                  )}

                  {(() => {
                    const fields =
                      liveState.phase === 'winner' && liveState.latestWinner?.fields?.length
                        ? liveState.latestWinner.fields
                        : liveState.activeParticipant?.fields || [];

                    if (fields.length === 0) {
                      return (
                        <div
                          className={`text-[clamp(2.4rem,6.8vw,5.5rem)] font-black leading-[1.08] break-words ${
                            isDay ? 'text-slate-900' : 'text-white'
                          }`}
                        >
                          {liveState.phase === 'winner' && liveState.latestWinner
                            ? liveState.latestWinner.participantName
                            : liveState.activeParticipant?.primaryName || 'Participante'}
                        </div>
                      );
                    }

                    return (
                      <div className="space-y-5">
                        {fields.map((field, idx) => (
                          <div
                            key={`${field.label}-${idx}`}
                            className={`flex flex-col items-center w-full ${
                              liveState.phase === 'al-agua' ? 'opacity-40 grayscale' : ''
                            }`}
                          >
                            <div
                              className="text-xs sm:text-sm font-bold uppercase tracking-[0.2em] mb-1"
                              style={{
                                color: isDay
                                  ? idx === 0
                                    ? primary
                                    : '#7C6E65'
                                  : 'rgba(252,211,77,0.85)',
                              }}
                            >
                              {idx === 0 ? 'Participante' : field.label}
                            </div>
                            <div
                              className={`font-black break-words max-w-full leading-[1.1] ${
                                idx === 0
                                  ? isDay
                                    ? 'text-[clamp(2.4rem,7vw,5.75rem)] text-slate-900'
                                    : 'text-[clamp(2.4rem,7vw,5.75rem)] text-white drop-shadow-[0_6px_28px_rgba(255,215,0,0.35)]'
                                  : isDay
                                  ? 'text-[clamp(1.35rem,3vw,2.4rem)] text-slate-600'
                                  : 'text-[clamp(1.35rem,3vw,2.4rem)] text-slate-200'
                              }`}
                            >
                              {field.value || '-'}
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  })()}

                  {isWinnerPhase && (
                    <div
                      className="mx-auto mt-7 h-2 w-44 rounded-full"
                      style={{
                        background: `linear-gradient(90deg, transparent, ${primary}, #FFD700, ${primary}, transparent)`,
                      }}
                    />
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Collapsible Winners Slide-Over Drawer (Only shown when opened) */}
      <AnimatePresence>
        {showWinnersDrawer && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowWinnersDrawer(false)}
              className="fixed inset-0 z-40 bg-black/50"
            />
            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'tween', duration: 0.22 }}
              className={`fixed top-0 right-0 bottom-0 z-50 w-full max-w-sm shadow-2xl border-l flex flex-col ${
                isDay
                  ? 'bg-white text-slate-900 border-slate-200'
                  : 'bg-slate-950 text-white border-white/15'
              }`}
            >
              <div
                className={`px-5 py-4 border-b flex items-center justify-between gap-3 ${
                  isDay ? 'border-slate-100' : 'border-white/10'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0"
                    style={{ backgroundColor: primary }}
                  >
                    <Trophy className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3
                      className={`text-base font-black truncate ${
                        isDay ? 'text-slate-900' : 'text-white'
                      }`}
                    >
                      Ganadores ({recentWinners.length})
                    </h3>
                    <p className={`text-[11px] ${isDay ? 'text-slate-500' : 'text-slate-400'}`}>
                      Últimos premiados en vivo
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowWinnersDrawer(false)}
                  className={`p-2 rounded-xl transition-colors cursor-pointer shrink-0 ${
                    isDay
                      ? 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                      : 'bg-white/10 hover:bg-white/20 text-slate-200'
                  }`}
                  aria-label="Cerrar panel de ganadores"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                {recentWinners.length === 0 ? (
                  <div className="py-12 text-center text-slate-400 text-sm font-medium">
                    Aún no hay ganadores registrados en esta sesión.
                  </div>
                ) : (
                  recentWinners.map((w, idx) => (
                    <div
                      key={`${w.seedUsed}-${idx}`}
                      className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 ${
                        isDay
                          ? 'bg-slate-50 border-slate-100'
                          : 'bg-white/6 border-white/10'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {w.prizeImageUrl ? (
                          <img
                            src={w.prizeImageUrl}
                            alt={w.prizeName}
                            className="w-10 h-10 rounded-xl object-cover border border-slate-200 bg-white shrink-0"
                          />
                        ) : (
                          <span
                            className="w-8 h-8 rounded-full text-white text-xs font-black flex items-center justify-center shrink-0"
                            style={{ backgroundColor: primary }}
                          >
                            {recentWinners.length - idx}
                          </span>
                        )}
                        <div className="min-w-0">
                          <p
                            className={`font-black text-sm break-words leading-snug ${
                              isDay ? 'text-slate-900' : 'text-white'
                            }`}
                          >
                            {w.participantName}
                          </p>
                          <div
                            className="flex items-center gap-1 text-xs font-bold mt-0.5"
                            style={{ color: isDay ? primary : '#FCD34D' }}
                          >
                            <Gift className="w-3.5 h-3.5 shrink-0" />
                            <span className="break-words">{w.prizeName}</span>
                          </div>
                        </div>
                      </div>
                      <span className="text-[11px] font-mono text-slate-400 shrink-0">
                        {new Date(w.date).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Minimal Broadcast Footer */}
      <footer
        className={`w-full py-2 px-4 text-center text-[11px] border-t shrink-0 z-10 ${
          isDay
            ? 'text-slate-500 border-slate-200/70 bg-white/80'
            : 'text-slate-400 border-white/10 bg-slate-950/60'
        }`}
      >
        Transmisión en Vivo · Sala{' '}
        <strong className={`font-mono ${isDay ? 'text-slate-800' : 'text-slate-200'}`}>
          {roomCode}
        </strong>
      </footer>
    </div>
  );
}
