import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Crown, Flag, RotateCcw, Sparkles } from 'lucide-react';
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
            <div className="relative w-full max-w-[220px] flex flex-col items-center justify-center text-center gap-2.5 px-4 py-4 rounded-2xl border-2 border-[var(--accent)] bg-[var(--card)] dark:bg-[#332018] spotlight-winner-card shadow-[0_0_0_3px_rgba(229,115,79,0.28),0_12px_32px_-4px_rgba(229,115,79,0.48)] dark:shadow-[0_0_0_3px_rgba(229,115,79,0.4),0_14px_38px_-2px_rgba(229,115,79,0.65)]">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-[inherit] spotlight-winner-radial"
              />
              <span
                key={`shimmer-solo-${activeSessionPlayers[0].id}-${winnerBurstKey}`}
                aria-hidden="true"
                className="spotlight-winner-shimmer"
              />
              <div className="relative z-10 rounded-full ring-[3px] ring-[var(--accent)] ring-offset-2 ring-offset-[var(--card)] shadow-[0_0_16px_rgba(229,115,79,0.6)]">
                <PlayerAvatar player={activeSessionPlayers[0]} size="md" />
              </div>
              <span className="relative z-10 font-display font-bold text-sm text-[var(--ink)] truncate w-full">
                {activeSessionPlayers[0].name}
              </span>
              <span className="relative z-10 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--accent)] text-[var(--accent-ink)] text-[10px] font-black uppercase tracking-wider shadow-sm">
                <Crown className="w-3 h-3 fill-current" />
                GOES FIRST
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
                      'relative flex flex-col items-center justify-center text-center gap-2 px-3 py-3.5 rounded-2xl select-none min-w-0',
                      isSpinning ? 'transition-none' : 'transition-all duration-200',
                      isLastOdd &&
                        'col-span-2 justify-self-center w-[calc(50%-0.3125rem)] sm:col-span-1 sm:w-full',
                      isLit
                        ? 'border-2 border-[var(--accent)] scale-[1.03] z-10 bg-[var(--card)] dark:bg-[#2F2019] shadow-[0_0_0_2px_rgba(229,115,79,0.35),0_0_28px_2px_rgba(229,115,79,0.52)] dark:shadow-[0_0_0_2px_rgba(229,115,79,0.45),0_0_32px_4px_rgba(229,115,79,0.68)]'
                        : isWinner
                        ? 'border-2 border-[var(--accent)] z-10 spotlight-winner-card bg-[var(--card)] dark:bg-[#332018] shadow-[0_0_0_3px_rgba(229,115,79,0.28),0_12px_32px_-4px_rgba(229,115,79,0.48)] dark:shadow-[0_0_0_3px_rgba(229,115,79,0.4),0_14px_38px_-2px_rgba(229,115,79,0.65)] cursor-pointer'
                        : isDimmedSpinning
                        ? 'border border-[var(--line)]/60 bg-[var(--card-2)]/60 opacity-45 scale-[0.98] cursor-wait'
                        : isDimmedSettled
                        ? 'border border-[var(--line)] bg-[var(--card-2)]/70 opacity-35 saturate-[0.55] scale-[0.96] hover:opacity-80 hover:saturate-100 hover:scale-[0.99] hover:border-[var(--line-2)] active:opacity-90 cursor-pointer'
                        : 'border border-[var(--line)] bg-[var(--card-2)] hover:border-[var(--accent)]/60 hover:bg-[var(--card-3)] cursor-pointer'
                    )}
                  >
                    {isLit && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 rounded-[inherit] spotlight-active-radial"
                      />
                    )}
                    {isWinner && (
                      <>
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 rounded-[inherit] spotlight-winner-radial"
                        />
                        <span
                          key={`shimmer-${player.id}-${winnerBurstKey}`}
                          aria-hidden="true"
                          className="spotlight-winner-shimmer"
                        />
                      </>
                    )}

                    <div
                      className={cn(
                        'relative z-10 rounded-full transition-all duration-150',
                        isLit &&
                          'ring-[3px] ring-[var(--accent)] ring-offset-2 ring-offset-[var(--card)] shadow-[0_0_14px_rgba(229,115,79,0.65)]',
                        isWinner &&
                          'ring-[3px] ring-[var(--accent)] ring-offset-2 ring-offset-[var(--card)] shadow-[0_0_16px_rgba(229,115,79,0.6)]'
                      )}
                    >
                      <PlayerAvatar player={player} size="md" />
                    </div>

                    <span className="relative z-10 font-display font-bold text-sm text-[var(--ink)] truncate w-full">
                      {player.name}
                    </span>

                    <div className="relative z-10 min-h-[20px] flex items-center justify-center">
                      {isWinner ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--accent)] text-[var(--accent-ink)] text-[10px] font-black uppercase tracking-wider shadow-sm">
                          <Crown className="w-3 h-3 fill-current" />
                          GOES FIRST
                        </span>
                      ) : isLit ? (
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--accent)]">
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
