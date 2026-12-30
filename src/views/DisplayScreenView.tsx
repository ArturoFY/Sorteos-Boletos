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

  const prevPhaseRef = useRef<string>('idle');
  const prevCountdownRef = useRef<number>(0);
  const prevCandidateIdRef = useRef<string>('');
  const prevWinnerSeedRef = useRef<string>('');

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
          '#34D399',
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
  const recentWinners = liveState?.recentWinners || [];
  const activePrizeImage =
    liveState?.phase === 'winner'
      ? liveState?.latestWinner?.prizeImageUrl || liveState?.selectedPrize?.imageUrl
      : liveState?.selectedPrize?.imageUrl;

  const isWinnerPhase = liveState?.phase === 'winner';

  return (
    <div
      className="min-h-screen w-full flex flex-col justify-between overflow-x-hidden select-none relative text-white"
      style={{
        backgroundColor: '#0A0F1E',
        backgroundImage: isWinnerPhase
          ? `radial-gradient(circle at 50% 25%, rgba(255, 215, 0, 0.28) 0%, transparent 55%), radial-gradient(circle at 18% 85%, ${primary}44 0%, transparent 50%), radial-gradient(circle at 82% 85%, ${secondary}33 0%, transparent 50%), linear-gradient(180deg, #0E152B 0%, #070B17 100%)`
          : `radial-gradient(circle at 50% 15%, ${primary}38 0%, transparent 52%), radial-gradient(circle at 85% 90%, ${secondary}24 0%, transparent 48%), linear-gradient(180deg, #0D1426 0%, #070B16 100%)`,
        fontFamily: activeCustomization.fontFamily,
      }}
    >
      {/* Top Broadcast Show Header */}
      <header className="w-full h-16 sm:h-[74px] bg-slate-950/80 border-b border-white/10 px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-4 z-20 shrink-0">
        <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
          {activeCustomization.logoUrl ? (
            <div className="h-11 sm:h-12 px-2.5 rounded-xl bg-white flex items-center justify-center shadow-md shrink-0">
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
              <h1 className="text-base sm:text-xl lg:text-2xl font-black text-white tracking-tight truncate">
                {liveState?.sessionName || 'Gran Sorteo en Vivo'}
              </h1>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] sm:text-xs font-black uppercase tracking-wider bg-red-500/20 text-red-300 border border-red-400/40 shrink-0">
                <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
                EN VIVO
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-slate-400 font-medium truncate">
              Sala <span className="font-mono font-bold text-slate-200">{roomCode}</span>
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
                  : 'rgba(255,255,255,0.08)',
              borderColor:
                showWinnersDrawer || recentWinners.length > 0
                  ? 'rgba(255,255,255,0.25)'
                  : 'rgba(255,255,255,0.14)',
              color: '#ffffff',
            }}
            title="Ver cuadro desplegable de ganadores"
          >
            <Trophy className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Ganadores</span>
            <span className="px-1.5 py-0.5 rounded-full bg-black/25 text-[11px] font-black tabular-nums">
              {recentWinners.length}
            </span>
          </button>

          <div className="hidden lg:flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-white/8 border border-white/10 text-slate-300 text-xs font-bold">
            <Radio
              className={`w-3.5 h-3.5 ${
                isConnected || liveState ? 'text-emerald-400' : 'text-amber-400'
              }`}
            />
            <span>{liveState ? 'En línea' : 'Esperando'}</span>
          </div>

          <button
            type="button"
            onClick={() => setSoundEnabled((prev) => !prev)}
            className={`p-2 sm:px-3 sm:py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
              soundEnabled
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
            className="p-2 sm:px-3 sm:py-2 rounded-xl border border-white/15 bg-white/8 hover:bg-white/15 text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            title={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
          >
            {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
            <span className="hidden xl:inline">
              {isFullscreen ? 'Salir' : 'Completa'}
            </span>
          </button>

          <button
            type="button"
            onClick={onExit}
            className="p-2 rounded-xl border border-white/15 bg-white/8 hover:bg-red-500/25 hover:border-red-400/40 text-slate-300 hover:text-red-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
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
          <div className="w-full max-w-2xl bg-slate-900/80 rounded-[2rem] p-8 sm:p-12 text-center shadow-2xl border border-white/15">
            <div
              className="w-20 h-20 mx-auto mb-6 rounded-3xl flex items-center justify-center text-white shadow-lg"
              style={{
                background: `linear-gradient(135deg, ${primary}, ${secondary})`,
              }}
            >
              <Tv className="w-10 h-10" />
            </div>
            <h2 className="text-2xl sm:text-4xl font-black text-white mb-2 break-words">
              Pantalla Lista para el Show
            </h2>
            <p className="text-slate-300 text-sm sm:text-base mb-6 break-words">
              Conectado a la sala <strong className="font-mono text-amber-300">{roomCode}</strong>. El sorteo aparecerá aquí automáticamente al iniciar.
            </p>
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/10 text-slate-200 text-xs font-bold border border-white/15">
              <Loader2 className="w-4 h-4 animate-spin text-amber-300" />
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
                className="w-full rounded-[2rem] p-6 sm:p-10 lg:p-12 shadow-2xl border border-white/15 bg-slate-900/75 relative overflow-hidden"
              >
                <div
                  className="absolute top-0 left-0 w-full h-2"
                  style={{ background: `linear-gradient(90deg, ${primary}, #FFD700, ${secondary})` }}
                />

                {liveState.selectedPrize?.imageUrl ? (
                  <div className="mx-auto mb-5 w-40 h-40 sm:w-52 sm:h-52 lg:w-60 lg:h-60 rounded-3xl bg-white p-3 border-2 border-amber-300/60 flex items-center justify-center shadow-[0_0_45px_rgba(255,215,0,0.22)] overflow-hidden">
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

                <div className="inline-flex items-center gap-2 px-4 py-1 rounded-full bg-white/10 border border-white/15 text-amber-300 text-xs font-extrabold uppercase tracking-widest mb-3">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Próximo Sorteo en Vivo</span>
                </div>

                <h2 className="text-[clamp(2rem,5vw,3.75rem)] font-black text-white tracking-tight leading-tight mb-4 break-words">
                  ¡Prepárate para Ganar!
                </h2>

                {liveState.selectedPrize ? (
                  <div className="max-w-3xl mx-auto mt-3 p-5 sm:p-6 rounded-2xl bg-white/8 border border-white/15">
                    <div className="text-xs font-bold uppercase tracking-widest text-amber-300/90 mb-1">
                      Premio en Juego
                    </div>
                    <div className="flex items-center justify-center gap-3 text-[clamp(1.5rem,3.5vw,2.75rem)] font-black text-white leading-tight break-words">
                      <Gift className="w-7 h-7 sm:w-9 sm:h-9 shrink-0 text-amber-300" />
                      <span className="break-words min-w-0">{liveState.selectedPrize.name}</span>
                    </div>
                    <div className="mt-2 text-xs sm:text-sm font-bold text-emerald-300">
                      {liveState.selectedPrize.remaining} de {liveState.selectedPrize.total}{' '}
                      {liveState.selectedPrize.total === 1
                        ? 'unidad disponible'
                        : 'unidades disponibles'}
                    </div>
                  </div>
                ) : null}

                <div className="grid grid-cols-3 gap-3 sm:gap-5 max-w-2xl mx-auto mt-6">
                  <div className="p-3.5 sm:p-5 rounded-2xl bg-white/6 border border-white/10">
                    <div className="text-2xl sm:text-4xl font-black text-white tabular-nums">
                      {liveState.availablePoolCount}
                    </div>
                    <div className="text-[11px] sm:text-xs font-bold text-slate-400 uppercase mt-0.5">
                      Participantes
                    </div>
                  </div>
                  <div className="p-3.5 sm:p-5 rounded-2xl bg-white/6 border border-white/10">
                    <div className="text-2xl sm:text-4xl font-black text-amber-300 tabular-nums">
                      {liveState.totalRemainingPrizes}
                    </div>
                    <div className="text-[11px] sm:text-xs font-bold text-slate-400 uppercase mt-0.5">
                      Premios Disp.
                    </div>
                  </div>
                  <div className="p-3.5 sm:p-5 rounded-2xl bg-white/6 border border-white/10">
                    <div className="text-2xl sm:text-4xl font-black text-emerald-300 tabular-nums">
                      {recentWinners.length}
                    </div>
                    <div className="text-[11px] sm:text-xs font-bold text-slate-400 uppercase mt-0.5">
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
                  <div className="mb-8 inline-flex items-center gap-3 px-6 py-2.5 rounded-full bg-white/10 border border-white/20 font-bold text-sm sm:text-lg text-white max-w-full shadow-lg">
                    {liveState.selectedPrize.imageUrl ? (
                      <img
                        src={liveState.selectedPrize.imageUrl}
                        alt={liveState.selectedPrize.name}
                        className="w-9 h-9 rounded-lg object-cover shrink-0 bg-white p-0.5"
                      />
                    ) : (
                      <Gift className="w-5 h-5 shrink-0 text-amber-300" />
                    )}
                    <span className="text-slate-300 shrink-0">Sorteando:</span>
                    <span className="text-amber-300 font-black break-words min-w-0">
                      {liveState.selectedPrize.name}
                    </span>
                  </div>
                )}
                <motion.div
                  key={liveState.countdown}
                  initial={{ opacity: 0, scale: 0.35 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ type: 'spring', stiffness: 260, damping: 18 }}
                  className="w-56 h-56 sm:w-72 sm:h-72 rounded-full flex items-center justify-center border-4 border-amber-300/60 shadow-[0_0_90px_rgba(255,215,0,0.35)]"
                  style={{
                    background: `radial-gradient(circle, ${primary}88 0%, rgba(15,23,42,0.85) 75%)`,
                  }}
                >
                  <span className="text-[clamp(6.5rem,18vw,11rem)] leading-none font-black tabular-nums text-white drop-shadow-[0_6px_25px_rgba(0,0,0,0.6)]">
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
                <div className="mb-5 inline-flex items-center gap-3 px-5 sm:px-7 py-2.5 rounded-full bg-white/10 border border-white/20 shadow-xl font-bold text-sm sm:text-lg text-white max-w-full">
                  {activePrizeImage ? (
                    <img
                      src={activePrizeImage}
                      alt="Premio"
                      className="w-9 h-9 rounded-lg object-cover shrink-0 bg-white p-0.5"
                    />
                  ) : (
                    <Gift className="w-5 h-5 shrink-0 text-amber-300" />
                  )}
                  <span className="text-slate-300 shrink-0">Premio:</span>
                  <span className="text-amber-300 font-black break-words min-w-0">
                    {liveState.phase === 'winner' && liveState.latestWinner
                      ? liveState.latestWinner.prizeName
                      : liveState.selectedPrize?.name || 'Premio'}
                  </span>
                </div>

                {/* Phase Visual Emblem */}
                {liveState.phase === 'raffling' && (
                  <div className="mb-5 inline-flex items-center gap-2.5 px-5 py-2 rounded-full bg-white/10 border border-amber-300/40 text-amber-200 text-xs sm:text-sm font-black uppercase tracking-widest">
                    <Loader2 className="w-4 h-4 animate-spin text-amber-300" />
                    <span>Girando Ruleta en Vivo...</span>
                  </div>
                )}

                {liveState.phase === 'al-agua' && (
                  <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    className="w-20 h-20 sm:w-24 sm:h-24 mx-auto mb-5 rounded-full bg-red-500/20 border-2 border-red-400 text-red-300 flex items-center justify-center shadow-xl"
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
                      <div className="absolute -inset-3 rounded-full bg-amber-400/35 blur-xl animate-pulse" />
                      <div className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-3xl bg-gradient-to-br from-amber-300 via-yellow-400 to-amber-600 text-slate-950 flex items-center justify-center shadow-[0_0_50px_rgba(255,215,0,0.6)] border-2 border-yellow-200">
                        <Crown className="w-6 h-6 text-amber-900 absolute -top-3.5 fill-amber-300 drop-shadow" />
                        <Trophy className="w-12 h-12 sm:w-14 sm:h-14" />
                      </div>
                    </div>

                    {activePrizeImage && (
                      <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-3xl bg-white p-2 border-2 border-amber-300 shadow-[0_0_40px_rgba(255,215,0,0.4)] flex items-center justify-center overflow-hidden shrink-0">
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
                  className={`w-full p-7 sm:p-12 lg:p-16 rounded-[2.25rem] relative overflow-hidden transition-all ${
                    isWinnerPhase
                      ? 'bg-gradient-to-b from-slate-900/95 via-slate-900/90 to-slate-950/95 border-2 border-amber-300/80 shadow-[0_0_80px_rgba(255,215,0,0.32)]'
                      : 'bg-slate-900/85 border border-white/15 shadow-2xl'
                  }`}
                >
                  <div
                    className="absolute top-0 left-0 w-full h-3"
                    style={{
                      background: isWinnerPhase
                        ? `linear-gradient(90deg, #FFD700, ${primary}, #FFE066, ${secondary}, #FFD700)`
                        : `linear-gradient(90deg, ${primary}, ${secondary})`,
                    }}
                  />

                  {liveState.phase === 'winner' && (
                    <motion.div
                      initial={{ scale: 0.8, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      className="inline-flex items-center gap-2 px-6 py-2 rounded-full text-xs sm:text-base font-black uppercase tracking-[0.2em] bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-300 text-slate-950 mb-6 shadow-[0_0_30px_rgba(255,215,0,0.5)]"
                    >
                      <Sparkles className="w-4 h-4 sm:w-5 sm:h-5" />
                      <span>★ ¡FELICIDADES AL GANADOR! ★</span>
                      <Sparkles className="w-4 h-4 sm:w-5 sm:h-5" />
                    </motion.div>
                  )}

                  {liveState.phase === 'al-agua' && (
                    <div className="inline-block px-5 py-1.5 rounded-full text-xs sm:text-sm font-black uppercase tracking-widest bg-red-500/20 border border-red-400/40 text-red-300 mb-5">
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
                        <div className="text-[clamp(2.4rem,6.8vw,5.5rem)] font-black text-white leading-[1.08] break-words drop-shadow-[0_4px_20px_rgba(0,0,0,0.5)]">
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
                            <div className="text-xs sm:text-sm font-bold text-amber-300/80 uppercase tracking-[0.2em] mb-1">
                              {idx === 0 ? 'Participante' : field.label}
                            </div>
                            <div
                              className={`font-black break-words max-w-full leading-[1.1] ${
                                idx === 0
                                  ? isWinnerPhase
                                    ? 'text-[clamp(2.4rem,7vw,5.75rem)] text-white drop-shadow-[0_6px_28px_rgba(255,215,0,0.35)]'
                                    : 'text-[clamp(2.25rem,6.5vw,5.25rem)] text-white'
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
                      className="mx-auto mt-7 h-1.5 w-40 rounded-full"
                      style={{ background: `linear-gradient(90deg, transparent, #FFD700, ${primary}, #FFD700, transparent)` }}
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
              className="fixed inset-0 z-40 bg-black/60"
            />
            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'tween', duration: 0.22 }}
              className="fixed top-0 right-0 bottom-0 z-50 w-full max-w-sm bg-slate-950 text-white shadow-2xl border-l border-white/15 flex flex-col"
            >
              <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0"
                    style={{ backgroundColor: primary }}
                  >
                    <Trophy className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-black text-white truncate">
                      Ganadores ({recentWinners.length})
                    </h3>
                    <p className="text-[11px] text-slate-400">Últimos premiados en vivo</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowWinnersDrawer(false)}
                  className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 transition-colors cursor-pointer shrink-0"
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
                      className="p-3.5 rounded-2xl bg-white/6 border border-white/10 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {w.prizeImageUrl ? (
                          <img
                            src={w.prizeImageUrl}
                            alt={w.prizeName}
                            className="w-10 h-10 rounded-xl object-cover border border-white/20 bg-white shrink-0"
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
                          <p className="font-black text-white text-sm break-words leading-snug">
                            {w.participantName}
                          </p>
                          <div className="flex items-center gap-1 text-xs font-bold text-amber-300 mt-0.5">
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
      <footer className="w-full py-2 px-4 text-center text-[11px] text-slate-400 border-t border-white/10 bg-slate-950/60 shrink-0 z-10">
        Transmisión en Vivo · Sala <strong className="font-mono text-slate-200">{roomCode}</strong>
      </footer>
    </div>
  );
}
