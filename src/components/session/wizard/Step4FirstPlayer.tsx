import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Flag, RotateCcw, Sparkles } from 'lucide-react';
import { Card } from '../../ui/Card';
import { Button } from '../../ui/Button';
import { PlayerAvatar } from '../../player/PlayerAvatar';
import { cn } from '../../ui/cn';
import { FirstPlayerMethod, Player } from '../../../types';
import { buildSpotlightSequence } from '../../../lib/firstPlayerSpotlight';

interface Step4FirstPlayerProps {
  activeSessionPlayers: Player[];
  firstPlayerId?: string;
  setFirstPlayerId: (id: string) => void;
  setFirstPlayerMethod: (method: FirstPlayerMethod) => void;
  onBackToStep3: () => void;
}

interface StageSpotlightOverlayProps {
  variant: 'active' | 'winner';
  burstKey?: number;
}

const StageSpotlightOverlay: React.FC<StageSpotlightOverlayProps> = ({
  variant,
  burstKey = 0,
}) => (
  <span
    aria-hidden="true"
    className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]"
  >
    {/* Top stage lamp emitter */}
    <span className="absolute top-0 left-1/2 -translate-x-1/2 w-14 h-1 bg-amber-300 dark:bg-amber-200 blur-[2px] opacity-90 rounded-full shadow-[0_0_10px_#f59e0b]" />
    <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-[2px] bg-white/85 rounded-full" />

    {/* Volumetric cone beam pouring downward */}
    <span
      className={variant === 'winner' ? 'stage-spotlight-cone-winner' : 'stage-spotlight-cone'}
    />

    {/* Warm pool of light around the center avatar */}
    <span
      className={variant === 'winner' ? 'stage-spotlight-pool-winner' : 'stage-spotlight-pool'}
    />

    {/* Subtle floating stage dust motes */}
    <span
      className="stage-dust-mote w-[2px] h-[2px]"
      style={{ top: '22%', left: '36%', animationDelay: '0s' }}
    />
    <span
      className="stage-dust-mote w-[3px] h-[3px]"
      style={{ top: '34%', left: '62%', animationDelay: '0.65s' }}
    />
    <span
      className="stage-dust-mote w-[2px] h-[2px]"
      style={{ top: '52%', left: '30%', animationDelay: '1.15s' }}
    />
    <span
      className="stage-dust-mote w-[2px] h-[2px]"
      style={{ top: '48%', left: '68%', animationDelay: '1.7s' }}
    />

    {/* One-shot winner shimmer sweep */}
    {variant === 'winner' && (
      <span key={`shimmer-${burstKey}`} className="spotlight-winner-shimmer" />
    )}
  </span>
);

export const Step4FirstPlayer: React.FC<Step4FirstPlayerProps> = React.memo(
  ({
    activeSessionPlayers,
    firstPlayerId,
    setFirstPlayerId,
    setFirstPlayerMethod,
    onBackToStep3,
  }) => {
    const [isSpinning, setIsSpinning] = useState(false);
    const [activeSpotlightIdx, setActiveSpotlightIdx] = useState<number | null>(null);
    const [winnerBurstKey, setWinnerBurstKey] = useState(0);
    const timeoutsRef = useRef<number[]>([]);

    const clearSpotlightTimers = useCallback(() => {
      if (timeoutsRef.current.length > 0) {
        timeoutsRef.current.forEach((id) => window.clearTimeout(id));
        timeoutsRef.current = [];
      }
    }, []);

    const playerIdsKey = useMemo(
      () => activeSessionPlayers.map((p) => p.id).join('|'),
      [activeSessionPlayers]
    );

    // Cancel any running spotlight timers on roster change or unmount
    useEffect(() => {
      clearSpotlightTimers();
      setIsSpinning(false);
      setActiveSpotlightIdx(null);

      return () => {
        clearSpotlightTimers();
      };
    }, [playerIdsKey, clearSpotlightTimers]);

    // Auto-assign solo player cleanly without extra click
    useEffect(() => {
      if (activeSessionPlayers.length === 1) {
        const solo = activeSessionPlayers[0];
        if (solo && firstPlayerId !== solo.id) {
          setFirstPlayerId(solo.id);
          setFirstPlayerMethod('manual');
        }
      }
    }, [activeSessionPlayers, firstPlayerId, setFirstPlayerId, setFirstPlayerMethod]);

    const handleManualSelect = (playerId: string) => {
      if (isSpinning) return;
      setFirstPlayerId(playerId);
      setFirstPlayerMethod('manual');
      setWinnerBurstKey((k) => k + 1);
    };

    const handlePickRandom = () => {
      if (isSpinning || activeSessionPlayers.length < 2) return;
      clearSpotlightTimers();

      const existingIdx = activeSessionPlayers.findIndex((p) => p.id === firstPlayerId);
      const sequence = buildSpotlightSequence(activeSessionPlayers.length, {
        previousIndex: existingIdx >= 0 ? existingIdx : undefined,
      });

      const winner = activeSessionPlayers[sequence.winnerIndex];
      if (!winner) return;

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (prefersReducedMotion || sequence.steps.length <= 1) {
        setFirstPlayerId(winner.id);
        setFirstPlayerMethod('random_wheel');
        setWinnerBurstKey((k) => k + 1);
        return;
      }

      setIsSpinning(true);
      setActiveSpotlightIdx(sequence.steps[0].playerIndex);

      let elapsedMs = 0;
      for (let i = 1; i < sequence.steps.length; i += 1) {
        const step = sequence.steps[i];
        elapsedMs += step.delayMs;
        const isFinal = i === sequence.steps.length - 1;

        const timerId = window.setTimeout(() => {
          if (isFinal) {
            timeoutsRef.current = [];
            setActiveSpotlightIdx(null);
            setIsSpinning(false);
            setFirstPlayerId(winner.id);
            setFirstPlayerMethod('random_wheel');
            setWinnerBurstKey((k) => k + 1);
          } else {
            setActiveSpotlightIdx(step.playerIndex);
          }
        }, elapsedMs);

        timeoutsRef.current.push(timerId);
      }
    };

    const playerCount = activeSessionPlayers.length;
    const useThreeColsDesktop = playerCount === 3 || playerCount >= 5;

    return (
      <Card className="p-4 sm:p-6 md:p-8 space-y-5">
        <div className="space-y-1">
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight text-[var(--ink)] flex items-center gap-2.5">
            <Flag className="w-6 h-6 text-[var(--accent)] shrink-0" />
            Step 4 — Who Goes First?
          </h1>
          <p className="text-xs sm:text-sm text-[var(--muted)]">
            {playerCount <= 1
              ? 'Confirm starting player before entering scores.'
              : `Tap any player to choose manually, or spin the spotlight for ${playerCount} players.`}
          </p>
        </div>

        {playerCount === 0 ? (
          <div className="p-6 rounded-2xl bg-[var(--card-2)] border border-[var(--line)] text-center space-y-3">
            <h3 className="font-display font-bold text-base text-[var(--ink)]">
              No players at the table yet
            </h3>
            <p className="text-xs text-[var(--muted)] max-w-sm mx-auto">
              Return to Step 3 and select at least 1 player for this session.
            </p>
            <Button variant="secondary" size="sm" onClick={onBackToStep3}>
              <ArrowLeft className="w-4 h-4 mr-1" /> Back to Step 3
            </Button>
          </div>
        ) : playerCount === 1 ? (
          <div className="flex justify-center py-2">
            <div className="relative w-full max-w-[220px] flex flex-col items-center justify-center text-center gap-2.5 px-4 py-4 rounded-2xl border-2 border-amber-500 dark:border-amber-400 bg-[#FFFDF7] dark:bg-[#261A13] spotlight-winner-card shadow-[0_0_0_2px_rgba(245,158,11,0.28),0_12px_32px_-4px_rgba(251,146,60,0.42)] dark:shadow-[0_0_0_2px_rgba(251,191,36,0.35),0_14px_40px_-2px_rgba(251,146,60,0.62)]">
              <StageSpotlightOverlay variant="winner" burstKey={winnerBurstKey} />

              <div
                data-avatar-frame="true"
                className="relative z-10 flex items-center justify-center w-16 h-16 mx-auto shrink-0"
              >
                <span
                  aria-hidden="true"
                  data-avatar-ring="true"
                  className="pointer-events-none absolute inset-0 rounded-full border-2 border-amber-400 scale-105 shadow-[0_0_14px_rgba(251,146,60,0.65)] transition-all duration-300"
                />
                <PlayerAvatar
                  player={activeSessionPlayers[0]}
                  size="lg"
                  className="!flex w-14 h-14 rounded-full object-cover border border-white/10 z-10"
                />
              </div>

              <span className="relative z-10 font-display font-bold text-sm text-[var(--ink)] truncate w-full">
                {activeSessionPlayers[0].name}
              </span>

              <span className="relative z-10 inline-flex items-center justify-center gap-1 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 text-[#18120E] text-[10px] font-black uppercase tracking-wider shadow-sm">
                <span aria-hidden="true">👑</span>
                <span>GOES FIRST</span>
              </span>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div
              className={cn(
                'grid grid-cols-2 gap-2.5 sm:gap-3 p-1.5',
                useThreeColsDesktop ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
              )}
            >
              {activeSessionPlayers.map((player, idx) => {
                const isLit = isSpinning && activeSpotlightIdx === idx;
                const isWinner = !isSpinning && firstPlayerId === player.id;
                const isDimmedSpinning = isSpinning && activeSpotlightIdx !== idx;
                const isDimmedSettled =
                  !isSpinning && Boolean(firstPlayerId) && firstPlayerId !== player.id;
                const isLastOdd = playerCount % 2 === 1 && idx === playerCount - 1;

                return (
                  <button
                    key={player.id}
                    type="button"
                    disabled={isSpinning}
                    aria-pressed={isWinner}
                    data-player-id={player.id}
                    data-spotlight-state={isLit ? 'active' : isWinner ? 'winner' : 'idle'}
                    onClick={() => handleManualSelect(player.id)}
                    className={cn(
                      'relative flex flex-col items-center justify-center text-center gap-2 px-3 py-4 rounded-2xl select-none min-w-0',
                      isSpinning ? 'transition-none' : 'transition-all duration-200',
                      isLastOdd &&
                        'col-span-2 justify-self-center w-[calc(50%-0.3125rem)] sm:col-span-1 sm:w-full',
                      isLit
                        ? 'border-2 border-amber-500/80 dark:border-amber-400/90 scale-[1.03] z-10 bg-[#FFFDF8] dark:bg-[#231914] shadow-[0_0_20px_rgba(251,146,60,0.35)] dark:shadow-[0_0_26px_rgba(251,146,60,0.48)]'
                        : isWinner
                        ? 'border-2 border-amber-500 dark:border-amber-400 z-10 spotlight-winner-card bg-[#FFFDF7] dark:bg-[#261A13] shadow-[0_0_0_2px_rgba(245,158,11,0.28),0_12px_32px_-4px_rgba(251,146,60,0.42)] dark:shadow-[0_0_0_2px_rgba(251,191,36,0.35),0_14px_40px_-2px_rgba(251,146,60,0.62)] cursor-pointer'
                        : isDimmedSpinning
                        ? 'border border-[var(--line)]/60 bg-[var(--card-2)]/60 opacity-35 dark:opacity-25 saturate-[0.45] scale-[0.97] cursor-wait'
                        : isDimmedSettled
                        ? 'border border-[var(--line)] bg-[var(--card-2)]/70 opacity-35 dark:opacity-25 saturate-[0.5] scale-[0.96] hover:opacity-85 hover:saturate-100 hover:scale-[0.99] hover:border-[var(--line-2)] active:opacity-95 cursor-pointer'
                        : 'border border-[var(--line)] bg-[var(--card-2)] hover:border-amber-500/50 hover:bg-[var(--card-3)] cursor-pointer'
                    )}
                  >
                    {isLit && <StageSpotlightOverlay variant="active" />}
                    {isWinner && (
                      <StageSpotlightOverlay
                        variant="winner"
                        burstKey={winnerBurstKey}
                      />
                    )}

                    <div
                      data-avatar-frame="true"
                      className="relative z-10 flex items-center justify-center w-16 h-16 mx-auto shrink-0"
                    >
                      <span
                        aria-hidden="true"
                        data-avatar-ring="true"
                        className={cn(
                          'pointer-events-none absolute inset-0 rounded-full border-2 transition-all duration-300',
                          isLit || isWinner
                            ? 'border-amber-400 scale-105 shadow-[0_0_14px_rgba(251,146,60,0.65)]'
                            : 'border-transparent'
                        )}
                      />
                      <PlayerAvatar
                        player={player}
                        size="lg"
                        className="!flex w-14 h-14 rounded-full object-cover border border-white/10 z-10"
                      />
                    </div>

                    <span className="relative z-10 font-display font-bold text-sm text-[var(--ink)] truncate w-full">
                      {player.name}
                    </span>

                    <div className="relative z-10 min-h-[22px] flex items-center justify-center">
                      {isWinner ? (
                        <span className="inline-flex items-center justify-center gap-1 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 text-[#18120E] text-[10px] font-black uppercase tracking-wider shadow-sm">
                          <span aria-hidden="true">👑</span>
                          <span>GOES FIRST</span>
                        </span>
                      ) : isLit ? (
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-300">
                          Spotlight
                        </span>
                      ) : !isSpinning ? (
                        <span className="text-[10px] font-medium text-[var(--muted)]">
                          {firstPlayerId ? 'Tap to switch' : 'Tap to pick'}
                        </span>
                      ) : (
                        <span className="text-[10px] opacity-0 select-none" aria-hidden="true">
                          Spotlight
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="pt-1 flex justify-center">
              <Button
                type="button"
                variant="primary"
                size="lg"
                disabled={isSpinning}
                onClick={handlePickRandom}
                className="w-full sm:w-auto sm:min-w-[220px] font-extrabold shadow-md"
              >
                {isSpinning ? (
                  <>
                    <Sparkles className="w-4 h-4 animate-pulse" />
                    Picking...
                  </>
                ) : firstPlayerId ? (
                  <>
                    <RotateCcw className="w-4 h-4" />
                    Re-roll
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Pick Random
                  </>
                )}
              </Button>
            </div>
          </div>
        )}
      </Card>
    );
  }
);

export default Step4FirstPlayer;
