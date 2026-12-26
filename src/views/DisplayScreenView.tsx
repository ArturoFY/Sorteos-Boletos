import React, { useEffect, useState, useRef } from 'react';
import { motion } from 'motion/react';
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
  ShieldCheck,
  Tv,
  LogOut,
  Sparkles,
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
          customization?.primaryColor || '#4f46e5',
          customization?.secondaryColor || '#818cf8',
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

  return (
    <div
      className="min-h-screen w-full flex flex-col justify-between overflow-x-hidden select-none transition-colors duration-300"
      style={{
        backgroundColor: activeCustomization.backgroundColor || '#f8fafc',
        color: activeCustomization.textColor || '#0f172a',
        fontFamily: activeCustomization.fontFamily,
      }}
    >
      {/* Top Broadcast Header */}
      <header className="w-full h-20 bg-white/95 backdrop-blur-md border-b border-slate-200 px-6 lg:px-10 flex items-center justify-between gap-4 shadow-xs z-20">
        <div className="flex items-center gap-4 min-w-0">
          {activeCustomization.logoUrl ? (
            <img
              src={activeCustomization.logoUrl}
              alt="Logo"
              className="h-12 w-auto object-contain rounded-xl bg-slate-50 p-1.5 border border-slate-100"
            />
          ) : (
            <div
              className="w-12 h-12 rounded-2xl flex items-center justify-center text-white shadow-md shrink-0"
              style={{
                background: `linear-gradient(135deg, ${activeCustomization.primaryColor}, ${activeCustomization.secondaryColor})`,
              }}
            >
              <Trophy className="w-6 h-6" />
            </div>
          )}

          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl lg:text-2xl font-black text-slate-900 truncate">
                {liveState?.sessionName || 'Sorteo Oficial en Vivo'}
              </h1>
              <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-xs font-black uppercase tracking-wider bg-red-50 text-red-600 border border-red-200">
                <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
                EN VIVO
              </span>
            </div>
            <p className="text-xs text-slate-500 font-medium">
              Pantalla de Proyección · Sala <span className="font-mono font-bold text-slate-700">{roomCode}</span>
            </p>
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold">
            <Radio className={`w-3.5 h-3.5 ${isConnected || liveState ? 'text-emerald-600' : 'text-amber-500'}`} />
            <span>{liveState ? 'Sincronizado' : 'Esperando señal...'}</span>
          </div>

          <button
            onClick={() => setSoundEnabled((prev) => !prev)}
            className={`p-2.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
              soundEnabled
                ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                : 'bg-slate-100 border-slate-200 text-slate-500'
            }`}
            title={soundEnabled ? 'Silenciar sonidos en esta pantalla' : 'Activar sonidos en esta pantalla'}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            <span className="hidden md:inline">{soundEnabled ? 'Sonido Activo' : 'Silenciado'}</span>
          </button>

          <button
            onClick={toggleFullScreen}
            className="p-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            title={isFullscreen ? 'Salir de pantalla completa' : 'Poner en pantalla completa'}
          >
            {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
            <span className="hidden md:inline">
              {isFullscreen ? 'Salir Pantalla Completa' : 'Pantalla Completa'}
            </span>
          </button>

          <button
            onClick={onExit}
            className="p-2.5 rounded-xl border border-slate-200 bg-white hover:bg-red-50 hover:border-red-200 text-slate-600 hover:text-red-600 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            title="Salir del modo pantalla"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden lg:inline">Salir</span>
          </button>
        </div>
      </header>

      {/* Main Broadcast Stage */}
      <main className="flex-1 w-full flex flex-col items-center justify-center px-6 py-8 lg:px-12">
        {!liveState ? (
          /* Waiting for Host State */
          <div className="w-full max-w-2xl bg-white rounded-3xl p-12 text-center shadow-xl border border-slate-100 animate-in fade-in">
            <div
              className="w-20 h-20 mx-auto mb-6 rounded-3xl flex items-center justify-center text-white shadow-lg"
              style={{
                background: `linear-gradient(135deg, ${activeCustomization.primaryColor}, ${activeCustomization.secondaryColor})`,
              }}
            >
              <Tv className="w-10 h-10" />
            </div>
            <h2 className="text-3xl font-black text-slate-900 mb-2">
              Pantalla Vinculada Correctamente
            </h2>
            <p className="text-slate-500 text-base mb-6">
              Conectado a la sala <strong className="font-mono text-slate-800">{roomCode}</strong>. La pantalla mostrará el sorteo automáticamente en cuanto el administrador esté activo.
            </p>
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-slate-100 text-slate-600 text-xs font-bold">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
              <span>Esperando transmisión en tiempo real...</span>
            </div>
          </div>
        ) : (
          <div className="w-full grid grid-cols-1 xl:grid-cols-12 gap-8 items-center">
            {/* Primary Stage Column */}
            <div
              className={`${
                liveState.recentWinners.length > 0 ? 'xl:col-span-8' : 'xl:col-span-12'
              } flex flex-col items-center justify-center text-center`}
            >
              {/* IDLE PHASE */}
              {liveState.phase === 'idle' && (
                <motion.div
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="w-full bg-white rounded-3xl p-8 lg:p-14 shadow-xl border border-slate-100"
                >
                  <div
                    className="w-24 h-24 mx-auto mb-6 rounded-3xl flex items-center justify-center text-white shadow-lg"
                    style={{
                      background: `linear-gradient(135deg, ${activeCustomization.primaryColor}, ${activeCustomization.secondaryColor})`,
                    }}
                  >
                    <Sparkles className="w-12 h-12" />
                  </div>

                  <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold mb-4">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    <span>
                      Sorteo 100% Imparcial ·{' '}
                      {liveState.availablePoolCount > 0
                        ? `${(100 / liveState.availablePoolCount).toFixed(2)}% de probabilidad por participante`
                        : 'Lista preparada'}
                    </span>
                  </div>

                  <h2 className="text-4xl sm:text-5xl lg:text-6xl font-black text-slate-900 tracking-tight mb-4">
                    ¡Sorteo Preparado!
                  </h2>

                  {liveState.selectedPrize ? (
                    <div className="max-w-2xl mx-auto mt-6 p-6 rounded-2xl bg-slate-50 border border-slate-200/80">
                      <div className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-1">
                        Próximo Premio a Sortear
                      </div>
                      <div className="flex items-center justify-center gap-3 text-2xl sm:text-3xl lg:text-4xl font-black text-slate-900">
                        <Gift
                          className="w-8 h-8 shrink-0"
                          style={{ color: activeCustomization.primaryColor }}
                        />
                        <span>{liveState.selectedPrize.name}</span>
                      </div>
                      <div className="mt-2 text-xs font-bold text-emerald-700">
                        {liveState.selectedPrize.remaining} de {liveState.selectedPrize.total}{' '}
                        {liveState.selectedPrize.total === 1 ? 'unidad disponible' : 'unidades disponibles'}
                      </div>
                    </div>
                  ) : null}

                  <div className="grid grid-cols-3 gap-4 max-w-2xl mx-auto mt-8">
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100">
                      <div className="text-3xl font-black text-slate-900 tabular-nums">
                        {liveState.availablePoolCount}
                      </div>
                      <div className="text-xs font-bold text-slate-400 uppercase mt-0.5">
                        En Bolsa
                      </div>
                    </div>
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100">
                      <div className="text-3xl font-black text-slate-900 tabular-nums">
                        {liveState.totalRemainingPrizes}
                      </div>
                      <div className="text-xs font-bold text-slate-400 uppercase mt-0.5">
                        Premios Disp.
                      </div>
                    </div>
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100">
                      <div className="text-3xl font-black text-slate-900 tabular-nums">
                        {liveState.recentWinners.length}
                      </div>
                      <div className="text-xs font-bold text-slate-400 uppercase mt-0.5">
                        Premiados
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* COUNTDOWN PHASE */}
              {liveState.phase === 'countdown' && (
                <div className="w-full py-12 flex flex-col items-center justify-center">
                  {liveState.selectedPrize && (
                    <div className="mb-6 inline-flex items-center gap-2 px-5 py-2 rounded-full bg-white shadow-sm border border-slate-200 font-bold text-sm text-slate-700">
                      <Gift className="w-4 h-4" style={{ color: activeCustomization.primaryColor }} />
                      <span>Sorteando:</span>
                      <span className="text-slate-900 font-black">{liveState.selectedPrize.name}</span>
                    </div>
                  )}
                  <motion.div
                    key={liveState.countdown}
                    initial={{ opacity: 0, scale: 0.3 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="text-[160px] sm:text-[200px] leading-none font-black tabular-nums select-none"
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
                <div className="w-full">
                  {/* Prize Pill */}
                  <div className="mb-6 inline-flex items-center gap-2.5 px-6 py-2.5 rounded-full bg-white shadow-md border border-slate-100 font-bold text-base text-slate-700">
                    <Gift className="w-5 h-5" style={{ color: activeCustomization.primaryColor }} />
                    <span>Premio en Juego:</span>
                    <span className="text-slate-900 font-black">
                      {liveState.phase === 'winner' && liveState.latestWinner
                        ? liveState.latestWinner.prizeName
                        : liveState.selectedPrize?.name || 'Premio'}
                    </span>
                  </div>

                  {/* Phase Icon */}
                  {liveState.phase === 'raffling' && (
                    <Loader2
                      className="w-16 h-16 mx-auto mb-6 animate-spin opacity-70"
                      style={{ color: activeCustomization.primaryColor }}
                    />
                  )}

                  {liveState.phase === 'al-agua' && (
                    <motion.div
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      className="w-24 h-24 mx-auto mb-6 rounded-full bg-red-100 text-red-600 flex items-center justify-center shadow-xl"
                    >
                      <Frown className="w-12 h-12" />
                    </motion.div>
                  )}

                  {liveState.phase === 'manual-decision' && (
                    <motion.div
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      className="w-24 h-24 mx-auto mb-6 rounded-full text-white flex items-center justify-center shadow-xl"
                      style={{ backgroundColor: activeCustomization.primaryColor }}
                    >
                      <Users className="w-12 h-12" />
                    </motion.div>
                  )}

                  {liveState.phase === 'winner' && (
                    <motion.div
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      className="w-28 h-28 mx-auto mb-6 rounded-3xl text-white flex items-center justify-center shadow-2xl"
                      style={{
                        background: `linear-gradient(135deg, ${activeCustomization.primaryColor}, ${activeCustomization.secondaryColor})`,
                      }}
                    >
                      <Trophy className="w-14 h-14" />
                    </motion.div>
                  )}

                  {/* Candidate / Winner Display Card */}
                  <div className="bg-white p-10 lg:p-14 rounded-3xl shadow-2xl border border-slate-100 relative overflow-hidden">
                    <div
                      className="absolute top-0 left-0 w-full h-3"
                      style={{
                        background: `linear-gradient(90deg, ${activeCustomization.primaryColor}, ${activeCustomization.secondaryColor})`,
                      }}
                    />

                    {liveState.phase === 'winner' && (
                      <div
                        className="inline-block px-4 py-1 rounded-full text-xs font-black uppercase tracking-widest text-white mb-4"
                        style={{ backgroundColor: activeCustomization.primaryColor }}
                      >
                        ¡FELICIDADES AL GANADOR!
                      </div>
                    )}

                    {liveState.phase === 'al-agua' && (
                      <div className="inline-block px-4 py-1 rounded-full text-xs font-black uppercase tracking-widest bg-red-100 text-red-600 mb-4">
                        ¡AL AGUA! (INTENTO {liveState.attemptCount})
                      </div>
                    )}

                    {(() => {
                      const fields =
                        liveState.phase === 'winner' && liveState.latestWinner?.fields?.length
                          ? liveState.latestWinner.fields
                          : liveState.activeParticipant?.fields || [];

                      if (fields.length === 0) {
                        return (
                          <div className="text-4xl sm:text-6xl lg:text-7xl font-black text-slate-900">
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
                              className={`flex flex-col items-center ${
                                liveState.phase === 'al-agua' ? 'opacity-40 grayscale' : ''
                              }`}
                            >
                              <div className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">
                                {idx === 0 ? 'Participante' : field.label}
                              </div>
                              <div
                                className={`font-black truncate max-w-full ${
                                  idx === 0
                                    ? 'text-4xl sm:text-6xl lg:text-7xl text-slate-900'
                                    : 'text-2xl sm:text-3xl lg:text-4xl text-slate-600'
                                }`}
                              >
                                {field.value || '-'}
                              </div>
                            </motion.div>
                          ))}
                        </div>
                      );
                    })()}

                    {liveState.phase === 'winner' && liveState.latestWinner && (
                      <div className="mt-8 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-center gap-4 text-xs text-slate-400 font-mono">
                        <span>Semilla de verificación: {liveState.latestWinner.seedUsed}</span>
                        <span>·</span>
                        <span>Intento #{liveState.latestWinner.attempt}</span>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Secondary Column: Live Recent Winners Board */}
            {liveState.recentWinners.length > 0 && (
              <div className="xl:col-span-4 bg-white rounded-3xl p-6 lg:p-8 shadow-xl border border-slate-100 self-stretch flex flex-col">
                <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <Trophy
                      className="w-5 h-5"
                      style={{ color: activeCustomization.primaryColor }}
                    />
                    <h3 className="text-lg font-black text-slate-800">
                      Cuadro de Ganadores ({liveState.recentWinners.length})
                    </h3>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto space-y-3 max-h-[60vh] pr-1">
                  {liveState.recentWinners.map((w, idx) => (
                    <div
                      key={`${w.seedUsed}-${idx}`}
                      className="p-4 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-6 h-6 rounded-full text-white text-xs font-black flex items-center justify-center shrink-0"
                            style={{ backgroundColor: activeCustomization.primaryColor }}
                          >
                            {liveState.recentWinners.length - idx}
                          </span>
                          <p className="font-black text-slate-900 text-base truncate">
                            {w.participantName}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-600 mt-1 pl-8">
                          <Gift className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{w.prizeName}</span>
                        </div>
                      </div>
                      <span className="text-[11px] font-mono text-slate-400 shrink-0">
                        {new Date(w.date).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Subtle Broadcast Footer */}
      <footer className="w-full py-3 px-6 text-center text-xs text-slate-400 border-t border-slate-200/60 bg-white/60">
        Transmisión Oficial en Tiempo Real · Código de Pantalla: <strong className="font-mono text-slate-600">{roomCode}</strong>
      </footer>
    </div>
  );
}
