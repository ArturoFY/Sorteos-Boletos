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

  // Trigger audio and confetti effects on the display screen when state changes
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
      const winnerSeed = latestWinner?.seedUsed || 'winner';
      if (prevPhaseRef.current !== 'winner' || prevWinnerSeedRef.current !== winnerSeed) {
        prevWinnerSeedRef.current = winnerSeed;
        if (soundEnabled) sounds.playWinner();

        const end = Date.now() + 3500;
        const colors = [
          customization?.primaryColor || '#F26522',
          customization?.secondaryColor || '#FFC23D',
          '#ffffff',
        ];

        (function frame() {
          confetti({ particleCount: 7, angle: 60, spread: 60, origin: { x: 0 }, colors });
          confetti({ particleCount: 7, angle: 120, spread: 60, origin: { x: 1 }, colors });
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
  const recentWinners = liveState?.recentWinners || [];
  const activePrizeImage =
    liveState?.phase === 'winner'
      ? liveState?.latestWinner?.prizeImageUrl || liveState?.selectedPrize?.imageUrl
      : liveState?.selectedPrize?.imageUrl;

  return (
    <div
      className="min-h-screen w-full flex flex-col justify-between overflow-x-hidden select-none transition-colors duration-300 relative"
      style={{
        backgroundColor: activeCustomization.backgroundColor || '#FDF8F5',
        color: activeCustomization.textColor || '#2D241E',
        fontFamily: activeCustomization.fontFamily,
      }}
    >
      {/* Compact Broadcast Header (Maximizes vertical space for main raffle stage) */}
      <header className="w-full h-16 sm:h-[72px] bg-white border-b border-slate-200/80 px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-4 shadow-xs z-20 shrink-0">
        <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
          {activeCustomization.logoUrl ? (
            <img
              src={activeCustomization.logoUrl}
              alt="Logo"
              className="h-10 sm:h-11 w-auto max-w-[140px] object-contain rounded-xl bg-slate-50 p-1 border border-slate-100 shrink-0"
            />
          ) : (
            <div
              className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl flex items-center justify-center text-white shadow-sm shrink-0"
              style={{
                background: `linear-gradient(135deg, ${activeCustomization.primaryColor}, ${activeCustomization.secondaryColor})`,
              }}
            >
              <Trophy className="w-5 h-5" />
            </div>
          )}

          <div className="min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <h1 className="text-base sm:text-xl lg:text-2xl font-black text-slate-900 truncate">
                {liveState?.sessionName || 'Sorteo Oficial en Vivo'}
              </h1>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] sm:text-xs font-black uppercase tracking-wider bg-red-50 text-red-600 border border-red-200 shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-ping" />
                EN VIVO
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-slate-500 font-medium truncate">
              Sala <span className="font-mono font-bold text-slate-700">{roomCode}</span>
              <span className="hidden sm:inline">
                {' '}· {liveState ? 'Conectado en tiempo real' : 'Esperando señal...'}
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
            className="px-2.5 sm:px-3.5 py-2 rounded-xl border text-xs font-black flex items-center gap-1.5 transition-colors cursor-pointer"
            style={
              showWinnersDrawer || recentWinners.length > 0
                ? {
                    backgroundColor: activeCustomization.primaryColor,
                    borderColor: activeCustomization.primaryColor,
                    color: '#ffffff',
                  }
                : {
                    backgroundColor: '#ffffff',
                    borderColor: '#e2e8f0',
                    color: '#475569',
                  }
            }
            title="Ver cuadro desplegable de ganadores"
          >
            <Trophy className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Ganadores</span>
            <span className="px-1.5 py-0.5 rounded-full bg-black/15 text-[11px] font-black tabular-nums">
              {recentWinners.length}
            </span>
          </button>

          <div className="hidden lg:flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-slate-100 text-slate-600 text-xs font-bold">
            <Radio
              className={`w-3.5 h-3.5 ${
                isConnected || liveState ? 'text-emerald-600' : 'text-amber-500'
              }`}
            />
            <span>{liveState ? 'En línea' : 'Esperando'}</span>
          </div>

          <button
            type="button"
            onClick={() => setSoundEnabled((prev) => !prev)}
            className={`p-2 sm:px-3 sm:py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
              soundEnabled
                ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                : 'bg-slate-100 border-slate-200 text-slate-500'
            }`}
            title={soundEnabled ? 'Silenciar sonidos' : 'Activar sonidos'}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            <span className="hidden xl:inline">{soundEnabled ? 'Sonido' : 'Silencio'}</span>
          </button>

          <button
            type="button"
            onClick={toggleFullScreen}
            className="p-2 sm:px-3 sm:py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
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
            className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-red-50 hover:border-red-200 text-slate-600 hover:text-red-600 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            title="Salir del modo pantalla"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Broadcast Stage — FULL WIDTH (occupies ~90%+ of screen) */}
      <main className="flex-1 w-full flex flex-col items-center justify-center px-4 sm:px-8 lg:px-12 py-4 sm:py-6">
        {!liveState ? (
          /* Waiting for Host State */
          <div className="w-full max-w-2xl bg-white rounded-3xl p-8 sm:p-12 text-center shadow-xl border border-slate-100 animate-in fade-in">
            <div
              className="w-20 h-20 mx-auto mb-6 rounded-3xl flex items-center justify-center text-white shadow-lg"
              style={{
                background: `linear-gradient(135deg, ${activeCustomization.primaryColor}, ${activeCustomization.secondaryColor})`,
              }}
            >
              <Tv className="w-10 h-10" />
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 mb-2 break-words">
              Pantalla Vinculada Correctamente
            </h2>
            <p className="text-slate-500 text-sm sm:text-base mb-6 break-words">
              Conectado a la sala <strong className="font-mono text-slate-800">{roomCode}</strong>. El sorteo aparecerá aquí automáticamente cuando el organizador inicie.
            </p>
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-slate-100 text-slate-600 text-xs font-bold">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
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
                className="w-full bg-white rounded-[2rem] p-6 sm:p-10 lg:p-14 shadow-xl border border-slate-100"
              >
                {liveState.selectedPrize?.imageUrl ? (
                  <div className="mx-auto mb-5 w-36 h-36 sm:w-48 sm:h-48 lg:w-56 lg:h-56 rounded-3xl bg-slate-50 border border-slate-200/80 p-3 flex items-center justify-center shadow-md overflow-hidden">
                    <img
                      src={liveState.selectedPrize.imageUrl}
                      alt={liveState.selectedPrize.name}
                      className="max-w-full max-h-full object-contain rounded-2xl"
                    />
                  </div>
                ) : (
                  <div
                    className="w-20 h-20 sm:w-24 sm:h-24 mx-auto mb-5 rounded-3xl flex items-center justify-center text-white shadow-lg"
                    style={{
                      background: `linear-gradient(135deg, ${activeCustomization.primaryColor}, ${activeCustomization.secondaryColor})`,
                    }}
                  >
                    <Sparkles className="w-10 h-10 sm:w-12 sm:h-12" />
                  </div>
                )}

                <h2 className="text-[clamp(2rem,5vw,4rem)] font-black text-slate-900 tracking-tight leading-tight mb-4 break-words">
                  ¡Sorteo Preparado!
                </h2>

                {liveState.selectedPrize ? (
                  <div className="max-w-3xl mx-auto mt-4 p-5 sm:p-7 rounded-2xl bg-slate-50 border border-slate-200/80">
                    <div className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-1.5">
                      Próximo Premio a Sortear
                    </div>
                    <div className="flex items-center justify-center gap-3 text-[clamp(1.5rem,3.5vw,2.75rem)] font-black text-slate-900 leading-tight break-words">
                      <Gift
                        className="w-7 h-7 sm:w-9 sm:h-9 shrink-0"
                        style={{ color: activeCustomization.primaryColor }}
                      />
                      <span className="break-words min-w-0">{liveState.selectedPrize.name}</span>
                    </div>
                    <div className="mt-2 text-xs sm:text-sm font-bold text-emerald-700">
                      {liveState.selectedPrize.remaining} de {liveState.selectedPrize.total}{' '}
                      {liveState.selectedPrize.total === 1
                        ? 'unidad disponible'
                        : 'unidades disponibles'}
                    </div>
                  </div>
                ) : null}

                <div className="grid grid-cols-3 gap-3 sm:gap-5 max-w-2xl mx-auto mt-6 sm:mt-8">
                  <div className="p-3.5 sm:p-5 rounded-2xl bg-slate-50 border border-slate-100">
                    <div className="text-2xl sm:text-4xl font-black text-slate-900 tabular-nums">
                      {liveState.availablePoolCount}
                    </div>
                    <div className="text-[11px] sm:text-xs font-bold text-slate-400 uppercase mt-0.5">
                      Participantes
                    </div>
                  </div>
                  <div className="p-3.5 sm:p-5 rounded-2xl bg-slate-50 border border-slate-100">
                    <div className="text-2xl sm:text-4xl font-black text-slate-900 tabular-nums">
                      {liveState.totalRemainingPrizes}
                    </div>
                    <div className="text-[11px] sm:text-xs font-bold text-slate-400 uppercase mt-0.5">
                      Premios Disp.
                    </div>
                  </div>
                  <div className="p-3.5 sm:p-5 rounded-2xl bg-slate-50 border border-slate-100">
                    <div className="text-2xl sm:text-4xl font-black text-slate-900 tabular-nums">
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
                  <div className="mb-6 inline-flex items-center gap-2.5 px-5 py-2.5 rounded-full bg-white shadow-sm border border-slate-200 font-bold text-sm sm:text-base text-slate-700 max-w-full">
                    {liveState.selectedPrize.imageUrl ? (
                      <img
                        src={liveState.selectedPrize.imageUrl}
                        alt={liveState.selectedPrize.name}
                        className="w-8 h-8 rounded-lg object-cover shrink-0 border border-slate-100"
                      />
                    ) : (
                      <Gift
                        className="w-5 h-5 shrink-0"
                        style={{ color: activeCustomization.primaryColor }}
                      />
                    )}
                    <span className="shrink-0">Sorteando:</span>
                    <span className="text-slate-900 font-black break-words min-w-0">
                      {liveState.selectedPrize.name}
                    </span>
                  </div>
                )}
                <motion.div
                  key={liveState.countdown}
                  initial={{ opacity: 0, scale: 0.3 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="text-[clamp(8rem,26vw,15rem)] leading-none font-black tabular-nums select-none"
                  style={{ color: activeCustomization.primaryColor }}
                >
                  {liveState.countdown}
                </motion.div>
              </div>
            )}

            {/* RAFFLING / AL-AGUA / MANUAL-DECISION / WINNER PHASES */}
            {(liveState.phase === 'raffling' ||
              liveState.phase === 'al-agua' ||
              liveState.phase === 'manual-decision' ||
              liveState.phase === 'winner') && (
              <div className="w-full flex flex-col items-center">
                {/* Prize Pill */}
                <div className="mb-5 inline-flex items-center gap-2.5 px-5 sm:px-7 py-2.5 rounded-full bg-white shadow-md border border-slate-100 font-bold text-sm sm:text-lg text-slate-700 max-w-full">
                  {activePrizeImage ? (
                    <img
                      src={activePrizeImage}
                      alt="Premio"
                      className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg object-cover shrink-0 border border-slate-100"
                    />
                  ) : (
                    <Gift
                      className="w-5 h-5 shrink-0"
                      style={{ color: activeCustomization.primaryColor }}
                    />
                  )}
                  <span className="shrink-0">Premio:</span>
                  <span className="text-slate-900 font-black break-words min-w-0">
                    {liveState.phase === 'winner' && liveState.latestWinner
                      ? liveState.latestWinner.prizeName
                      : liveState.selectedPrize?.name || 'Premio'}
                  </span>
                </div>

                {/* Phase Visual Badge */}
                {liveState.phase === 'raffling' && (
                  <Loader2
                    className="w-14 h-14 sm:w-16 sm:h-16 mx-auto mb-5 animate-spin opacity-75"
                    style={{ color: activeCustomization.primaryColor }}
                  />
                )}

                {liveState.phase === 'al-agua' && (
                  <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    className="w-20 h-20 sm:w-24 sm:h-24 mx-auto mb-5 rounded-full bg-red-100 text-red-600 flex items-center justify-center shadow-xl"
                  >
                    <Frown className="w-10 h-10 sm:w-12 sm:h-12" />
                  </motion.div>
                )}

                {liveState.phase === 'manual-decision' && (
                  <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    className="w-20 h-20 sm:w-24 sm:h-24 mx-auto mb-5 rounded-full text-white flex items-center justify-center shadow-xl"
                    style={{ backgroundColor: activeCustomization.primaryColor }}
                  >
                    <Users className="w-10 h-10 sm:w-12 sm:h-12" />
                  </motion.div>
                )}

                {liveState.phase === 'winner' && (
                  <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    className="mx-auto mb-5 flex items-center justify-center gap-4"
                  >
                    <div
                      className="w-20 h-20 sm:w-24 sm:h-24 rounded-3xl text-white flex items-center justify-center shadow-2xl shrink-0"
                      style={{
                        background: `linear-gradient(135deg, ${activeCustomization.primaryColor}, ${activeCustomization.secondaryColor})`,
                      }}
                    >
                      <Trophy className="w-10 h-10 sm:w-12 sm:h-12" />
                    </div>
                    {activePrizeImage && (
                      <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-3xl bg-white p-1.5 border border-slate-200 shadow-xl flex items-center justify-center overflow-hidden shrink-0">
                        <img
                          src={activePrizeImage}
                          alt="Premio ganado"
                          className="max-w-full max-h-full object-contain rounded-2xl"
                        />
                      </div>
                    )}
                  </motion.div>
                )}

                {/* Main Full-Width Candidate / Winner Card */}
                <div className="w-full bg-white p-7 sm:p-12 lg:p-16 rounded-[2rem] shadow-2xl border border-slate-100 relative overflow-hidden">
                  <div
                    className="absolute top-0 left-0 w-full h-3"
                    style={{
                      background: `linear-gradient(90deg, ${activeCustomization.primaryColor}, ${activeCustomization.secondaryColor})`,
                    }}
                  />

                  {liveState.phase === 'winner' && (
                    <div
                      className="inline-block px-5 py-1.5 rounded-full text-xs sm:text-sm font-black uppercase tracking-widest text-white mb-5 shadow-sm"
                      style={{ backgroundColor: activeCustomization.primaryColor }}
                    >
                      ¡FELICIDADES AL GANADOR!
                    </div>
                  )}

                  {liveState.phase === 'al-agua' && (
                    <div className="inline-block px-5 py-1.5 rounded-full text-xs sm:text-sm font-black uppercase tracking-widest bg-red-100 text-red-600 mb-5">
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
                        <div className="text-[clamp(2.25rem,6.5vw,5.25rem)] font-black text-slate-900 leading-[1.1] break-words">
                          {liveState.phase === 'winner' && liveState.latestWinner
                            ? liveState.latestWinner.participantName
                            : liveState.activeParticipant?.primaryName || 'Participante'}
                        </div>
                      );
                    }

                    return (
                      <div className="space-y-5">
                        {fields.map((field, idx) => (
                          <motion.div
                            key={`${field.label}-${liveState.activeParticipant?.id || idx}`}
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.08 }}
                            className={`flex flex-col items-center w-full ${
                              liveState.phase === 'al-agua' ? 'opacity-40 grayscale' : ''
                            }`}
                          >
                            <div className="text-xs sm:text-sm font-bold text-slate-400 uppercase tracking-widest mb-1">
                              {idx === 0 ? 'Participante' : field.label}
                            </div>
                            <div
                              className={`font-black break-words max-w-full leading-[1.12] ${
                                idx === 0
                                  ? 'text-[clamp(2.25rem,6.5vw,5.25rem)] text-slate-900'
                                  : 'text-[clamp(1.35rem,3vw,2.5rem)] text-slate-600'
                              }`}
                            >
                              {field.value || '-'}
                            </div>
                          </motion.div>
                        ))}
                      </div>
                    );
                  })()}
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
              className="fixed inset-0 z-40 bg-slate-900/40"
            />
            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'tween', duration: 0.22 }}
              className="fixed top-0 right-0 bottom-0 z-50 w-full max-w-sm bg-white shadow-2xl border-l border-slate-200 flex flex-col"
            >
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0"
                    style={{ backgroundColor: activeCustomization.primaryColor }}
                  >
                    <Trophy className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-black text-slate-900 truncate">
                      Ganadores ({recentWinners.length})
                    </h3>
                    <p className="text-[11px] text-slate-500">Últimos premiados en vivo</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowWinnersDrawer(false)}
                  className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 transition-colors cursor-pointer shrink-0"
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
                      className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-3"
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
                            style={{ backgroundColor: activeCustomization.primaryColor }}
                          >
                            {recentWinners.length - idx}
                          </span>
                        )}
                        <div className="min-w-0">
                          <p className="font-black text-slate-900 text-sm break-words leading-snug">
                            {w.participantName}
                          </p>
                          <div className="flex items-center gap-1 text-xs font-bold text-indigo-600 mt-0.5">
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

      {/* Subtle Minimal Footer */}
      <footer className="w-full py-2 px-4 text-center text-[11px] text-slate-400 border-t border-slate-200/50 bg-white/70 shrink-0">
        Transmisión en Vivo · Sala <strong className="font-mono text-slate-600">{roomCode}</strong>
      </footer>
    </div>
  );
}
