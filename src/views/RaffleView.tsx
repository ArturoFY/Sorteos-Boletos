import React, { useState, useEffect, useRef } from 'react';
import { Participant, RaffleConfig, Customization, WinnerRecord, Prize, LiveScreenState } from '../types';
import { motion } from 'motion/react';
import { 
  Trophy, 
  Play, 
  Loader2, 
  Maximize, 
  Users, 
  Frown, 
  Gift, 
  UserMinus, 
  ChevronRight,
  RotateCcw,
  Sparkles,
  ShieldCheck,
  Tv
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { sounds } from '../utils/sounds';
import { useNotification } from '../context/NotificationContext';
import { getParticipantName } from '../utils/participantHelpers';

interface RaffleViewProps {
  participants: Participant[];
  winners: WinnerRecord[];
  setWinners: React.Dispatch<React.SetStateAction<WinnerRecord[]>>;
  prizes: Prize[];
  config: RaffleConfig;
  customization: Customization;
  sessionName?: string;
  setRawParticipants?: React.Dispatch<React.SetStateAction<Participant[]>>;
  onGoToHistory?: () => void;
  onLiveScreenUpdate?: (state: Omit<LiveScreenState, 'roomCode'>) => void;
  onOpenShareScreen?: () => void;
  viewerCount?: number;
}

/**
 * Cryptographically secure, uniform random index generator.
 * Employs Web Crypto CSPRNG with rejection sampling to eliminate modulo bias completely.
 * Guarantees that every candidate in availablePool has exactly equal probability (1 / poolSize).
 */
function getCryptographicallyUnbiasedIndex(poolSize: number): number {
  if (poolSize <= 1) return 0;

  const maxUint32 = 0xFFFFFFFF;
  const limit = maxUint32 - (maxUint32 % poolSize);
  const buffer = new Uint32Array(1);

  let randValue: number;
  do {
    window.crypto.getRandomValues(buffer);
    randValue = buffer[0];
  } while (randValue >= limit);

  return randValue % poolSize;
}

/**
 * Generates an immutable, cryptographically unique audit seed for certificate & audit trail.
 */
function generateAuditSeed(baseSeed: string, attempt: number): string {
  const bytes = new Uint8Array(4);
  window.crypto.getRandomValues(bytes);
  const hex = Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  const cleanBase = baseSeed ? `${baseSeed}-` : '';
  return `${cleanBase}INT${attempt}-${hex}`;
}

export default function RaffleView({ 
  participants, 
  winners, 
  setWinners, 
  prizes, 
  config, 
  customization,
  sessionName,
  setRawParticipants,
  onGoToHistory,
  onLiveScreenUpdate,
  onOpenShareScreen,
  viewerCount = 0
}: RaffleViewProps) {
  const { success, warning } = useNotification();

  // Active pool of participants not yet awarded
  const availablePool = React.useMemo(() => {
    return participants.filter(p => !winners.some(w => {
      if (w.participant?._id && p?._id) {
        return w.participant._id === p._id;
      }
      return false;
    }));
  }, [participants, winners]);

  const [phase, setPhase] = useState<'idle' | 'countdown' | 'raffling' | 'al-agua' | 'winner' | 'manual-decision'>('idle');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [countdown, setCountdown] = useState(3);
  const [attemptCount, setAttemptCount] = useState(1);
  const [selectedPrizeId, setSelectedPrizeId] = useState<string>('');
  const [latestWinnerRecord, setLatestWinnerRecord] = useState<WinnerRecord | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  
  const intervalRef = useRef<number | null>(null);
  const countdownIntervalRef = useRef<number | null>(null);
  const speedRef = useRef(50);
  const durationRef = useRef(0);

  // Compute stock and remaining availability per prize
  const prizeStockList = React.useMemo(() => {
    const awardedCounts: Record<string, number> = {};
    winners.forEach(w => {
      if (w.prize?.id) {
        awardedCounts[w.prize.id] = (awardedCounts[w.prize.id] || 0) + 1;
      }
    });

    return prizes.map(p => {
      const total = Math.max(1, p.quantity ?? 1);
      const awarded = awardedCounts[p.id] || 0;
      const remaining = Math.max(0, total - awarded);
      return {
        ...p,
        total,
        awarded,
        remaining,
      };
    });
  }, [prizes, winners]);

  const selectedPrizeStock = React.useMemo(() => {
    return prizeStockList.find(p => p.id === selectedPrizeId) || null;
  }, [prizeStockList, selectedPrizeId]);

  const totalRemainingPrizes = React.useMemo(() => {
    return prizeStockList.reduce((acc, p) => acc + p.remaining, 0);
  }, [prizeStockList]);

  // Sync selectedPrizeId with existing prizes and auto-advance when current prize is depleted in idle phase
  useEffect(() => {
    if (prizeStockList.length === 0) return;

    const current = prizeStockList.find(p => p.id === selectedPrizeId);
    if (!current || (phase === 'idle' && current.remaining === 0)) {
      const firstAvailable = prizeStockList.find(p => p.remaining > 0);
      if (firstAvailable && firstAvailable.id !== selectedPrizeId) {
        setSelectedPrizeId(firstAvailable.id);
      } else if (!current) {
        setSelectedPrizeId(prizeStockList[0].id);
      }
    }
  }, [prizeStockList, selectedPrizeId, phase]);

  const toggleFullScreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(err => {
        console.log(`Error full-screen: ${err.message}`);
      });
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen();
      }
    }
  };

  const getDisplayData = (data: string | undefined | null, isSensitive: boolean, maskedData?: string) => {
    if (isSensitive && maskedData) return maskedData;
    if (data !== undefined && data !== null && String(data).trim() !== '') return String(data);
    return '';
  };

  // Participant currently candidate for rolling or al-agua
  const currentCandidate = (availablePool.length > 0 && availablePool[currentIndex])
    ? availablePool[currentIndex]
    : (availablePool[0] || participants[0] || null);

  // When phase is 'winner', the participant to show and interact with MUST come from latestWinnerRecord
  const activeParticipant = (phase === 'winner' && latestWinnerRecord?.participant)
    ? latestWinnerRecord.participant
    : currentCandidate;

  // Get relevant columns to display
  const displayColumns = React.useMemo(() => {
    const targetObj = (phase === 'winner' && latestWinnerRecord?.participant)
      ? latestWinnerRecord.participant
      : (activeParticipant || participants[0] || {});

    const targetKeys = Object.keys(targetObj).filter(k => !k.startsWith('_'));

    if (config.selectedColumns.length > 0) {
      const matched = config.selectedColumns.filter(c => targetKeys.includes(c));
      if (matched.length > 0) return matched;
    }

    if (targetKeys.length > 0) {
      return targetKeys.slice(0, 3);
    }

    return ['Nombre'];
  }, [config.selectedColumns, participants, activeParticipant, phase, latestWinnerRecord]);

  // Publish live state to connected display screens whenever relevant state changes
  useEffect(() => {
    if (!onLiveScreenUpdate) return;

    const buildParticipantPayload = (p: Participant | null) => {
      if (!p) return null;
      const fields = displayColumns.map((col, idx) => {
        const isSensitive = config.sensitiveColumns.includes(col);
        const rawVal = p[col];
        const maskedVal = p[`_masked_${col}`];
        const rendered = getDisplayData(rawVal, isSensitive, maskedVal);
        return {
          label: idx === 0 ? 'Participante' : col,
          value: idx === 0 ? (rendered || getParticipantName(p)) : (rendered || String(rawVal || '-')),
        };
      });
      return {
        id: p._id || String(currentIndex),
        primaryName: getParticipantName(p),
        fields,
      };
    };

    const activePayload = buildParticipantPayload(activeParticipant);
    const winnerFields = latestWinnerRecord?.participant
      ? buildParticipantPayload(latestWinnerRecord.participant)?.fields || []
      : [];

    onLiveScreenUpdate({
      sessionName: sessionName || 'Sorteo Oficial en Vivo',
      phase,
      countdown,
      attemptCount,
      winningAttempt: config.winningAttempt,
      selectedPrize: selectedPrizeStock
        ? {
            id: selectedPrizeStock.id,
            name: selectedPrizeStock.name,
            remaining: selectedPrizeStock.remaining,
            total: selectedPrizeStock.total,
            imageUrl: selectedPrizeStock.imageUrl ?? null,
          }
        : null,
      totalRemainingPrizes,
      availablePoolCount: availablePool.length,
      totalParticipantsCount: participants.length,
      activeParticipant: activePayload,
      latestWinner: latestWinnerRecord
        ? {
            participantName: getParticipantName(latestWinnerRecord.participant),
            prizeName: latestWinnerRecord.prize.name,
            prizeImageUrl:
              latestWinnerRecord.prize.imageUrl ??
              prizes.find((p) => p.id === latestWinnerRecord.prize.id)?.imageUrl ??
              null,
            date: latestWinnerRecord.date,
            seedUsed: latestWinnerRecord.seedUsed,
            attempt: latestWinnerRecord.attempt,
            fields: winnerFields,
          }
        : null,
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
      customization,
      updatedAt: Date.now(),
    });
  }, [
    phase,
    countdown,
    currentIndex,
    attemptCount,
    selectedPrizeStock,
    totalRemainingPrizes,
    availablePool.length,
    participants.length,
    activeParticipant,
    latestWinnerRecord,
    winners,
    customization,
    sessionName,
    displayColumns,
    config.sensitiveColumns,
    config.winningAttempt,
    onLiveScreenUpdate,
  ]);

  const startRaffle = () => {
    if (!selectedPrizeId || availablePool.length === 0) return;
    if (selectedPrizeStock && selectedPrizeStock.remaining <= 0) {
      warning('Este premio ya no tiene unidades disponibles. Selecciona otro premio con stock.');
      return;
    }

    if (countdownIntervalRef.current) {
      clearInterval(countdownIntervalRef.current);
    }

    setPhase('countdown');
    let count = 3;
    setCountdown(count);
    sounds.playCountdown();
    countdownIntervalRef.current = window.setInterval(() => {
      count--;
      if (count > 0) {
        setCountdown(count);
        sounds.playCountdown();
      } else {
        if (countdownIntervalRef.current) {
          clearInterval(countdownIntervalRef.current);
          countdownIntervalRef.current = null;
        }
        setPhase('raffling');
        runAnimation();
      }
    }, 1000);
  };

  const runAnimation = () => {
    if (availablePool.length === 0) return;

    const winnerIndex = getCryptographicallyUnbiasedIndex(availablePool.length);
    const currentSeed = generateAuditSeed(config.seed, attemptCount);
    
    speedRef.current = 45;
    durationRef.current = 0;
    
    const animate = () => {
      durationRef.current += speedRef.current;
      setCurrentIndex(Math.floor(Math.random() * availablePool.length));
      
      if (durationRef.current > 2500) {
        speedRef.current *= 1.08;
      }
      
      if (durationRef.current < 5500) {
        sounds.playTick();
        intervalRef.current = window.setTimeout(animate, speedRef.current);
      } else {
        setCurrentIndex(winnerIndex);
        
        if (config.winningAttempt === 0) {
          setPhase('manual-decision');
        } else if (attemptCount < config.winningAttempt) {
          setPhase('al-agua');
          sounds.playLoser();
        } else {
          declareWinner(winnerIndex, currentSeed);
        }
      }
    };
    
    animate();
  };

  const nextAttempt = () => {
    setAttemptCount(prev => prev + 1);
    startRaffle();
  };

  const declareWinner = (winnerIdx?: number, seed?: string) => {
    const effectiveSeed = seed || generateAuditSeed(config.seed, attemptCount);
    const targetIdx = winnerIdx !== undefined ? winnerIdx : currentIndex;
    const winnerParticipant = availablePool[targetIdx] || availablePool[0] || participants[0];

    if (!winnerParticipant) {
      console.error('No participant available to declare winner');
      return;
    }

    const prize = prizes.find(p => p.id === selectedPrizeId) || prizes[0] || { id: 'p1', name: 'Premio' };

    const record: WinnerRecord = {
      date: new Date().toISOString(),
      seedUsed: effectiveSeed,
      attempt: attemptCount,
      participant: winnerParticipant,
      prize: prize
    };

    setLatestWinnerRecord(record);
    setWinners(prev => [...prev, record]);
    setPhase('winner');
    sounds.playWinner();

    const end = Date.now() + 3500;
    const colors = [customization.primaryColor, customization.secondaryColor, '#ffffff'];

    (function frame() {
      confetti({ particleCount: 6, angle: 60, spread: 55, origin: { x: 0 }, colors: colors });
      confetti({ particleCount: 6, angle: 120, spread: 55, origin: { x: 1 }, colors: colors });
      if (Date.now() < end) {
        requestAnimationFrame(frame);
      }
    }());
  };

  const handleDismissWinner = () => {
    setPhase('idle');
    setAttemptCount(1);
    setLatestWinnerRecord(null);

    const nextAvailable = prizeStockList.find(p => p.remaining > 0);
    if (nextAvailable) {
      const current = prizeStockList.find(p => p.id === selectedPrizeId);
      if (!current || current.remaining <= 0) {
        setSelectedPrizeId(nextAvailable.id);
        setFeedback(`Premio completado. Siguiente premio seleccionado: ${nextAvailable.name}`);
        setTimeout(() => setFeedback(null), 4000);
      }
    }
  };

  const handleVoidRecentWinner = (deleteFromParticipants = false) => {
    if (!latestWinnerRecord) return;
    
    const participantId = latestWinnerRecord.participant?._id;

    setWinners(prev => prev.filter(w => w.participant?._id !== participantId));

    if (deleteFromParticipants && setRawParticipants && participantId) {
      setRawParticipants(prev => prev.filter(p => p._id !== participantId));
      setFeedback('Ganador anulado y participante descalificado del padrón.');
      success('Ganador anulado y participante descalificado del sorteo.');
    } else {
      setFeedback('Ganador quitado. El participante ha vuelto a la bolsa de disponibles.');
      success('Ganador quitado. El participante vuelve a estar disponible.');
    }

    setLatestWinnerRecord(null);
    setPhase('idle');
    setAttemptCount(1);
    setTimeout(() => setFeedback(null), 4000);
  };

  const handleRemoveExistingWinner = (winner: WinnerRecord, deleteFromParticipants = false) => {
    const participantId = winner.participant?._id;
    setWinners(prev => prev.filter(w => w.participant?._id !== participantId));

    if (deleteFromParticipants && setRawParticipants && participantId) {
      setRawParticipants(prev => prev.filter(p => p._id !== participantId));
      setFeedback(`Ganador retirado y descalificado: ${winner.prize.name}`);
      success(`Ganador descalificado: ${winner.prize.name}`);
    } else {
      setFeedback(`Ganador devuelto a la bolsa: ${winner.prize.name}`);
      success(`Ganador devuelto a la bolsa: ${winner.prize.name}`);
    }

    if (latestWinnerRecord?.participant?._id === participantId) {
      setLatestWinnerRecord(null);
    }
    setTimeout(() => setFeedback(null), 4000);
  };

  useEffect(() => {
    return () => {
      if (intervalRef.current) clearTimeout(intervalRef.current);
      if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);
    };
  }, []);

  if (participants.length === 0) {
    return (
      <div className="w-full flex flex-col items-center justify-center min-h-[60vh] text-center animate-in fade-in slide-in-from-bottom-4 duration-500">
        <div className="w-20 h-20 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 mb-6">
          <Users className="w-10 h-10" />
        </div>
        <h2 className="text-3xl font-bold text-gray-800 mb-2">Faltan Participantes</h2>
        <p className="text-gray-500 max-w-md mb-6">
          Ve a la pestaña de <strong>Participantes</strong> y sube tu archivo Excel o CSV para poder realizar el sorteo.
        </p>
      </div>
    );
  }

  if (prizes.length === 0) {
    return (
      <div className="w-full flex flex-col items-center justify-center min-h-[60vh] text-center animate-in fade-in slide-in-from-bottom-4 duration-500">
        <div className="w-20 h-20 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 mb-6">
          <Gift className="w-10 h-10" />
        </div>
        <h2 className="text-3xl font-bold text-gray-800 mb-2">Faltan Premios</h2>
        <p className="text-gray-500 max-w-md mb-6">
          Ve a la pestaña de <strong>Premios</strong> y añade los premios que se disputarán.
        </p>
      </div>
    );
  }

  if (availablePool.length === 0 && phase === 'idle') {
    return (
      <div className="w-full flex flex-col items-center justify-center min-h-[60vh] text-center animate-in fade-in slide-in-from-bottom-4 duration-500">
        <div className="w-24 h-24 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mb-6">
          <Trophy className="w-12 h-12" />
        </div>
        <h2 className="text-3xl font-bold text-gray-800 mb-2">¡Todos los participantes han sido sorteados!</h2>
        <p className="text-gray-500 max-w-md mb-6">
          Ya no quedan participantes disponibles en la bolsa. Puedes consultar las actas en el Historial o quitar ganadores para devolverlos a la bolsa.
        </p>
        {onGoToHistory && (
          <button
            onClick={onGoToHistory}
            className="px-6 py-3 rounded-xl font-bold text-white shadow-md hover:opacity-95 transition-all cursor-pointer"
            style={{ backgroundColor: customization.primaryColor }}
          >
            Ver Historial y Generar Actas
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="w-full flex flex-col items-center justify-center relative animate-in fade-in duration-500">
      {/* Toast Notification */}
      {feedback && (
        <div className="fixed top-20 right-6 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-xl text-xs font-medium flex items-center gap-2 animate-in slide-in-from-top-2">
          <Sparkles className="w-4 h-4 text-emerald-400" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Top Action Bar inside RaffleView */}
      <div className="w-full flex items-center justify-end gap-2 mb-4">
        {onOpenShareScreen && (
          <button
            onClick={onOpenShareScreen}
            className="px-4 py-2 rounded-xl bg-white border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/50 text-slate-700 font-bold text-xs flex items-center gap-2 shadow-2xs transition-all cursor-pointer"
            title="Proyectar o compartir sorteo a otra pantalla o dispositivo"
          >
            <Tv className="w-4 h-4 text-indigo-600" />
            <span>Proyectar en Otra Pantalla</span>
            {viewerCount > 0 && (
              <span
                className="px-2 py-0.5 rounded-full text-[10px] font-black text-white"
                style={{ backgroundColor: customization.primaryColor }}
              >
                {viewerCount} en vivo
              </span>
            )}
          </button>
        )}
        <button 
          onClick={toggleFullScreen}
          className="p-2.5 rounded-xl bg-white border border-slate-200 hover:bg-gray-100 transition-colors text-gray-600 hover:text-gray-900 shadow-2xs cursor-pointer"
          title="Pantalla Completa para Sorteo"
        >
          <Maximize className="w-4 h-4" />
        </button>
      </div>

      {/* IDLE PHASE */}
      {phase === 'idle' && (
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full grid grid-cols-1 xl:grid-cols-12 gap-6 items-start"
        >
          {/* Main Raffle Control Card */}
          <div className={`${winners.length > 0 ? 'xl:col-span-8' : 'xl:col-span-12'} bg-white rounded-3xl p-8 lg:p-10 shadow-sm border border-slate-100 text-center`}>
            <div 
              className="w-24 h-24 mx-auto mb-6 rounded-3xl flex items-center justify-center shadow-lg transition-transform hover:scale-105"
              style={{ 
                background: `linear-gradient(135deg, ${customization.primaryColor}, ${customization.secondaryColor})`, 
                color: '#ffffff' 
              }}
            >
              <Play className="w-12 h-12 ml-1 fill-white" />
            </div>

            <h2 className="text-4xl lg:text-5xl font-black mb-3 text-slate-900 tracking-tight">
              ¡Ruleta Lista!
            </h2>
            <p className="text-base text-slate-500 mb-4">
              <strong>{availablePool.length}</strong> participantes en bolsa · <strong>{winners.length}</strong> premiados · <strong>{totalRemainingPrizes}</strong> {totalRemainingPrizes === 1 ? 'premio disponible' : 'premios disponibles'}
            </p>

            {/* Impartiality / Fair Chance Badge */}
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold mb-6 shadow-xs">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Sorteo 100% Imparcial · Probabilidad equitativa ({availablePool.length > 0 ? (100 / availablePool.length).toFixed(2) + '%' : '100%'} por participante)</span>
            </div>

            {/* Prize selector with stock */}
            <div className="bg-slate-50/70 p-6 rounded-2xl border border-slate-200/80 mb-6 text-left">
              <div className="flex items-center justify-between mb-2">
                <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider">
                  Premio a Disputar
                </label>
                {selectedPrizeStock && (
                  <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                    selectedPrizeStock.remaining > 0
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-red-50 text-red-600 border border-red-200'
                  }`}>
                    {selectedPrizeStock.remaining > 0
                      ? `${selectedPrizeStock.remaining} de ${selectedPrizeStock.total} disponibles`
                      : `Agotado (${selectedPrizeStock.awarded}/${selectedPrizeStock.total})`}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-3">
                {selectedPrizeStock?.imageUrl && (
                  <img
                    src={selectedPrizeStock.imageUrl}
                    alt={selectedPrizeStock.name}
                    className="w-12 h-12 rounded-xl object-cover border border-slate-200 bg-white shrink-0 shadow-2xs"
                  />
                )}
                <div className="relative flex-1 min-w-0">
                  <Gift className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                  <select 
                    value={selectedPrizeId}
                    onChange={(e) => setSelectedPrizeId(e.target.value)}
                    className="w-full pl-12 pr-4 p-3.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-opacity-50 outline-none appearance-none bg-white text-sm sm:text-base font-semibold text-gray-800 cursor-pointer truncate"
                    style={{ '--tw-ring-color': customization.primaryColor } as React.CSSProperties}
                  >
                    {prizeStockList.map(p => (
                      <option key={p.id} value={p.id}>
                        {p.name} {p.remaining > 0 ? `(${p.remaining}/${p.total} disp.)` : '— AGOTADO'}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {totalRemainingPrizes === 0 && (
                <p className="mt-2.5 text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                  ¡Todos los premios configurados ya fueron entregados! Puedes ir al Historial o aumentar el stock en la pestaña Premios.
                </p>
              )}
            </div>
            
            {/* Start Button */}
            <button 
              onClick={startRaffle}
              disabled={!selectedPrizeId || (selectedPrizeStock !== null && selectedPrizeStock.remaining <= 0)}
              className="group relative w-full py-4 sm:py-4.5 rounded-2xl font-black text-white text-lg sm:text-xl shadow-lg transition-all hover:scale-[1.01] hover:shadow-xl overflow-hidden flex items-center justify-center gap-3 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              style={{ 
                background: `linear-gradient(135deg, ${customization.primaryColor}, ${customization.secondaryColor})` 
              }}
            >
              <Play className="w-6 h-6 fill-white" />
              <span>
                {selectedPrizeStock && selectedPrizeStock.remaining <= 0
                  ? 'Premio Agotado'
                  : 'Girar y Sortear'}
              </span>
            </button>
          </div>

          {/* Quick Recent Winners Side Panel */}
          {winners.length > 0 && (
            <div className="xl:col-span-4 bg-white rounded-3xl p-5 sm:p-6 border border-slate-100 shadow-sm text-left self-stretch flex flex-col min-w-0">
              <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100 gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500 truncate">
                  Ganadores Recientes ({winners.length})
                </span>
                {onGoToHistory && (
                  <button 
                    onClick={onGoToHistory}
                    className="text-xs font-semibold hover:underline cursor-pointer shrink-0"
                    style={{ color: customization.primaryColor }}
                  >
                    Ver todos
                  </button>
                )}
              </div>
              
              <div className="divide-y divide-slate-100 flex-1 overflow-y-auto max-h-[420px]">
                {winners.slice(-6).reverse().map((w, idx) => {
                  const nameVal = getParticipantName(w.participant);
                  return (
                    <div key={`${w.seedUsed}-${idx}`} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-slate-800 break-words text-sm leading-snug">{String(nameVal)}</p>
                        <p className="text-slate-400 break-words font-medium">{w.prize.name}</p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => handleRemoveExistingWinner(w, false)}
                          className="px-2 py-1 rounded-md text-slate-600 hover:text-amber-700 hover:bg-amber-50 text-[11px] font-medium transition-colors flex items-center gap-1 cursor-pointer"
                          title="Anular ganador y reintegrar a la bolsa"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Reintegrar</span>
                        </button>
                        <button
                          onClick={() => handleRemoveExistingWinner(w, true)}
                          className="px-2 py-1 rounded-md text-red-500 hover:text-red-700 hover:bg-red-50 text-[11px] font-medium transition-colors flex items-center gap-1 cursor-pointer"
                          title="Descalificar al participante"
                        >
                          <UserMinus className="w-3 h-3" />
                          <span>Descalificar</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </motion.div>
      )}

      {/* COUNTDOWN PHASE */}
      {phase === 'countdown' && (
        <motion.div 
          key={countdown}
          initial={{ opacity: 0, scale: 0.3 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 1.6 }}
          className="text-[clamp(6rem,24vw,10rem)] font-black tabular-nums my-12 sm:my-16 select-none"
          style={{ color: customization.primaryColor }}
        >
          {countdown}
        </motion.div>
      )}

      {/* RAFFLING, AL-AGUA, MANUAL-DECISION, WINNER PHASES */}
      {(phase === 'raffling' || phase === 'al-agua' || phase === 'winner' || phase === 'manual-decision') && activeParticipant && (
        <div className="w-full text-center py-4">
          <div className="mb-5 inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-white shadow-sm border border-gray-100 font-semibold text-xs sm:text-sm text-gray-700 max-w-full">
            {selectedPrizeStock?.imageUrl ? (
              <img
                src={selectedPrizeStock.imageUrl}
                alt={selectedPrizeStock.name}
                className="w-7 h-7 rounded-lg object-cover border border-slate-200 shrink-0"
              />
            ) : (
              <Gift className="w-4 h-4 shrink-0" style={{ color: customization.primaryColor }} />
            )}
            <span className="shrink-0">Premio:</span>
            <span className="text-gray-900 font-black break-words min-w-0">
              {prizes.find(p => p.id === selectedPrizeId)?.name}
            </span>
          </div>

          {phase === 'raffling' && (
            <Loader2 className="w-14 h-14 sm:w-16 sm:h-16 mx-auto mb-5 animate-spin opacity-60" style={{ color: customization.primaryColor }} />
          )}

          {phase === 'al-agua' && (
            <motion.div 
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              className="w-20 h-20 mx-auto mb-5 rounded-full bg-red-100 text-red-600 flex items-center justify-center shadow-lg"
            >
              <Frown className="w-10 h-10" />
            </motion.div>
          )}

          {phase === 'manual-decision' && (
            <motion.div 
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              className="w-20 h-20 mx-auto mb-5 rounded-full flex items-center justify-center shadow-lg text-white"
              style={{ backgroundColor: customization.primaryColor }}
            >
              <Users className="w-10 h-10" />
            </motion.div>
          )}

          {phase === 'winner' && (
            <motion.div 
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              className="mx-auto mb-5 flex items-center justify-center gap-3.5"
            >
              <div
                className="w-20 h-20 sm:w-24 sm:h-24 rounded-3xl flex items-center justify-center shadow-2xl text-white shrink-0"
                style={{ backgroundColor: customization.primaryColor }}
              >
                <Trophy className="w-10 h-10 sm:w-12 sm:h-12" />
              </div>
              {selectedPrizeStock?.imageUrl && (
                <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-3xl bg-white p-1.5 border border-slate-200 shadow-lg flex items-center justify-center overflow-hidden shrink-0">
                  <img
                    src={selectedPrizeStock.imageUrl}
                    alt={selectedPrizeStock.name}
                    className="max-w-full max-h-full object-contain rounded-2xl"
                  />
                </div>
              )}
            </motion.div>
          )}
          
          {/* Participant Card - Full Width */}
          <div className="w-full space-y-4 bg-white p-6 sm:p-10 lg:p-14 rounded-3xl shadow-xl border border-gray-100 relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-2.5" style={{ backgroundColor: customization.primaryColor }} />
            
            {displayColumns.map((col, idx) => {
              const isSensitive = config.sensitiveColumns.includes(col);
              const value = activeParticipant[col];
              const maskedValue = activeParticipant[`_masked_${col}`];
              const renderedText = getDisplayData(value, isSensitive, maskedValue);
              
              return (
                <motion.div 
                  key={`${col}-${activeParticipant._id || currentIndex}`}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.1 }}
                  className={`flex flex-col items-center w-full ${phase === 'al-agua' ? 'opacity-40 grayscale' : ''}`}
                >
                  <div className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">{idx === 0 ? 'Participante / Nombre' : col}</div>
                  <div className={`font-black break-words max-w-full leading-tight ${idx === 0 ? 'text-[clamp(1.75rem,5vw,3.75rem)] text-slate-900' : 'text-[clamp(1.125rem,3vw,1.875rem)] text-slate-600'}`}>
                    {idx === 0 
                      ? (renderedText || getParticipantName(activeParticipant))
                      : (renderedText || String(value || '-'))}
                  </div>
                </motion.div>
              );
            })}

            {displayColumns.length === 0 && (
              <div className="flex flex-col items-center w-full">
                <div className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">Participante</div>
                <div className="text-[clamp(1.75rem,5vw,3.75rem)] font-black text-slate-900 break-words max-w-full leading-tight">
                  {getParticipantName(activeParticipant)}
                </div>
              </div>
            )}
          </div>

          {/* Action Buttons for Al-Agua */}
          {phase === 'al-agua' && (
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-8"
            >
              <h3 className="text-3xl font-black text-red-500 mb-6 uppercase tracking-tight">¡Al Agua!</h3>
              <button 
                onClick={nextAttempt}
                className="px-8 py-4 rounded-2xl font-bold text-white text-lg shadow-lg transition-transform hover:scale-105 cursor-pointer"
                style={{ backgroundColor: customization.primaryColor }}
              >
                {config.winningAttempt === 0 
                  ? `Siguiente Intento (${attemptCount + 1})` 
                  : `Siguiente Intento (${attemptCount + 1}/${config.winningAttempt})`}
              </button>
            </motion.div>
          )}

          {/* Action Buttons for Manual Decision */}
          {phase === 'manual-decision' && (
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-4"
            >
              <button 
                onClick={() => {
                  setPhase('al-agua');
                  sounds.playLoser();
                }}
                className="px-6 py-3.5 rounded-xl font-bold text-red-600 bg-red-50 border border-red-200 text-base shadow-xs transition-transform hover:scale-105 flex items-center gap-2 w-full sm:w-auto justify-center cursor-pointer"
              >
                <Frown className="w-5 h-5" />
                ¡Al Agua!
              </button>
              <button 
                onClick={() => declareWinner()}
                className="px-8 py-3.5 rounded-xl font-bold text-white text-base shadow-lg transition-transform hover:scale-105 flex items-center gap-2 w-full sm:w-auto justify-center cursor-pointer"
                style={{ backgroundColor: customization.primaryColor }}
              >
                <Trophy className="w-5 h-5" />
                ¡Es el Ganador!
              </button>
            </motion.div>
          )}

          {/* WINNER RESULT SCREEN: Clear Actions to Continue OR Remove */}
          {phase === 'winner' && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-8 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  onClick={handleDismissWinner}
                  className="px-8 py-4 rounded-2xl font-black text-white text-lg shadow-xl transition-all hover:scale-105 flex items-center gap-2 cursor-pointer"
                  style={{ backgroundColor: customization.primaryColor }}
                >
                  <span>Continuar Siguiente Sorteo</span>
                  <ChevronRight className="w-5 h-5" />
                </button>

                <button
                  onClick={() => handleVoidRecentWinner(false)}
                  className="px-5 py-4 rounded-2xl font-semibold text-slate-700 bg-white border border-slate-200 shadow-sm hover:bg-slate-50 transition-all flex items-center gap-2 text-sm cursor-pointer"
                  title="Anula este resultado y devuelve al participante a la bolsa"
                >
                  <RotateCcw className="w-4 h-4 text-amber-600" />
                  <span>Anular Ganador (Reintegrar)</span>
                </button>

                <button
                  onClick={() => handleVoidRecentWinner(true)}
                  className="px-5 py-4 rounded-2xl font-semibold text-red-600 bg-red-50 border border-red-200 shadow-sm hover:bg-red-100 transition-all flex items-center gap-2 text-sm cursor-pointer"
                  title="Anula el resultado y elimina al participante del sorteo"
                >
                  <UserMinus className="w-4 h-4 text-red-600" />
                  <span>Descalificar Participante</span>
                </button>
              </div>
            </motion.div>
          )}
        </div>
      )}
    </div>
  );
}

