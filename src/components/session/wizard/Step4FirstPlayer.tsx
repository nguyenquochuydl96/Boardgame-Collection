import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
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

interface SpotlightRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const SPARKLE_SPECS = [
  { top: '6%', left: '34%', sx: '-12px', sy: '-10px', delay: '0ms' },
  { top: '6%', left: '66%', sx: '12px', sy: '-10px', delay: '40ms' },
  { top: '20%', left: '24%', sx: '-16px', sy: '-4px', delay: '70ms' },
  { top: '20%', left: '76%', sx: '16px', sy: '-4px', delay: '90ms' },
  { top: '34%', left: '22%', sx: '-14px', sy: '6px', delay: '120ms' },
  { top: '34%', left: '78%', sx: '14px', sy: '6px', delay: '140ms' },
  { top: '48%', left: '32%', sx: '-10px', sy: '12px', delay: '160ms' },
  { top: '48%', left: '68%', sx: '10px', sy: '12px', delay: '180ms' },
] as const;

function getPrefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

const StageSpotlightOverlay: React.FC<StageSpotlightOverlayProps> = ({
  variant,
  burstKey = 0,
}) => (
  <>
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]"
    >
      {/* Top stage lamp emitter */}
      <span
        className={cn(
          'absolute top-0 left-1/2 -translate-x-1/2 h-1 blur-[2px] rounded-full',
          variant === 'winner'
            ? 'w-16 bg-amber-300 dark:bg-amber-200 opacity-95 shadow-[0_0_12px_#f59e0b]'
            : 'w-12 bg-amber-200/80 dark:bg-amber-100/80 opacity-75 shadow-[0_0_8px_rgba(251,191,36,0.6)]'
        )}
      />
      <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-[2px] bg-white/85 rounded-full" />

      {/* Lock-in top emitter flash burst */}
      {variant === 'winner' && burstKey > 0 && (
        <span key={`flash-${burstKey}`} className="stage-emitter-flash" />
      )}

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

    {/* Lock-in shockwave ring & crisp sparkle particles */}
    {variant === 'winner' && burstKey > 0 && (
      <>
        <span
          key={`shockwave-${burstKey}`}
          aria-hidden="true"
          className="stage-shockwave-ring"
        />
        <span
          key={`sparkles-${burstKey}`}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-visible"
        >
          {SPARKLE_SPECS.map((sp, i) => (
            <span
              key={i}
              className="stage-sparkle-dot"
              style={
                {
                  top: sp.top,
                  left: sp.left,
                  animationDelay: sp.delay,
                  '--sx': sp.sx,
                  '--sy': sp.sy,
                } as React.CSSProperties
              }
            />
          ))}
        </span>
      </>
    )}
  </>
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
    const [isSuspenseHold, setIsSuspenseHold] = useState(false);
    const [activeSpotlightIdx, setActiveSpotlightIdx] = useState<number | null>(null);
    const [winnerBurstKey, setWinnerBurstKey] = useState(0);
    const [spotlightRect, setSpotlightRect] = useState<SpotlightRect | null>(null);
    const [glideDurationMs, setGlideDurationMs] = useState(0);

    const timeoutsRef = useRef<number[]>([]);
    const gridRef = useRef<HTMLDivElement | null>(null);
    const cardRefs = useRef<Array<HTMLButtonElement | null>>([]);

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
      setIsSuspenseHold(false);
      setActiveSpotlightIdx(null);
      setGlideDurationMs(0);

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

    const winnerIdx = useMemo(
      () => activeSessionPlayers.findIndex((p) => p.id === firstPlayerId),
      [activeSessionPlayers, firstPlayerId]
    );

    const targetIdx = isSpinning
      ? activeSpotlightIdx
      : winnerIdx >= 0
      ? winnerIdx
      : null;

    const targetIdxRef = useRef<number | null>(targetIdx);
    targetIdxRef.current = targetIdx;

    const measureCard = useCallback((idx: number): SpotlightRect | null => {
      const el = cardRefs.current[idx];
      if (!el) return null;
      return {
        x: el.offsetLeft,
        y: el.offsetTop,
        width: el.offsetWidth,
        height: el.offsetHeight,
      };
    }, []);

    // Measure untransformed card box for GPU translate3d positioning
    useLayoutEffect(() => {
      if (targetIdx === null || activeSessionPlayers.length < 2) {
        setSpotlightRect(null);
        return;
      }
      const next = measureCard(targetIdx);
      if (next) {
        setSpotlightRect(next);
      }
    }, [targetIdx, playerIdsKey, activeSessionPlayers.length, measureCard]);

    // Snap gliding overlay cleanly ONLY when container size or viewport changes
    useEffect(() => {
      if (typeof window === 'undefined' || activeSessionPlayers.length < 2) return;

      const gridEl = gridRef.current;
      let lastWidth = gridEl?.clientWidth ?? 0;
      let lastHeight = gridEl?.clientHeight ?? 0;

      const snapToCurrentTarget = () => {
        const idx = targetIdxRef.current;
        if (idx === null) return;
        const next = measureCard(idx);
        if (next) {
          setGlideDurationMs(0);
          setSpotlightRect(next);
        }
      };

      window.addEventListener('resize', snapToCurrentTarget);
      let observer: ResizeObserver | null = null;
      if (typeof ResizeObserver === 'function' && gridEl) {
        observer = new ResizeObserver((entries) => {
          const entry = entries[0];
          const nextW = entry ? Math.round(entry.contentRect.width) : gridEl.clientWidth;
          const nextH = entry ? Math.round(entry.contentRect.height) : gridEl.clientHeight;
          if (nextW === lastWidth && nextH === lastHeight) return;
          lastWidth = nextW;
          lastHeight = nextH;
          snapToCurrentTarget();
        });
        observer.observe(gridEl);
      }

      return () => {
        window.removeEventListener('resize', snapToCurrentTarget);
        observer?.disconnect();
      };
    }, [playerIdsKey, activeSessionPlayers.length, measureCard]);

    const handleManualSelect = (playerId: string) => {
      if (isSpinning) return;
      const reduced = getPrefersReducedMotion();
      setGlideDurationMs(!reduced && spotlightRect !== null ? 260 : 0);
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

      const reduced = getPrefersReducedMotion();
      if (reduced || sequence.steps.length <= 1) {
        setGlideDurationMs(0);
        setIsSuspenseHold(false);
        setFirstPlayerId(winner.id);
        setFirstPlayerMethod('random_wheel');
        setWinnerBurstKey((k) => k + 1);
        return;
      }

      setIsSpinning(true);
      setIsSuspenseHold(false);
      setGlideDurationMs(
        spotlightRect !== null ? Math.round(sequence.steps[0].delayMs * 0.8) : 0
      );
      setActiveSpotlightIdx(sequence.steps[0].playerIndex);

      let elapsedMs = 0;
      const lastIndex = sequence.steps.length - 1;

      for (let i = 1; i <= lastIndex; i += 1) {
        const step = sequence.steps[i];
        elapsedMs += step.delayMs;
        const isFinalHop = i === lastIndex;

        if (!isFinalHop) {
          const hopGlideMs = Math.round(step.delayMs * 0.8);
          const hopPause = Boolean(step.isSuspensePause);
          const timerId = window.setTimeout(() => {
            setGlideDurationMs(hopGlideMs);
            setIsSuspenseHold(hopPause);
            setActiveSpotlightIdx(step.playerIndex);
          }, elapsedMs);
          timeoutsRef.current.push(timerId);
        } else {
          // 1) Final glide onto winner card while button stays "Picking..."
          const finalGlideId = window.setTimeout(() => {
            setIsSuspenseHold(false);
            setGlideDurationMs(sequence.lockInDelayMs);
            setActiveSpotlightIdx(step.playerIndex);
          }, elapsedMs);
          timeoutsRef.current.push(finalGlideId);

          // 2) Lock-in climax ONLY after final glide finishes
          const lockInId = window.setTimeout(() => {
            timeoutsRef.current = [];
            setActiveSpotlightIdx(null);
            setIsSpinning(false);
            setIsSuspenseHold(false);
            setFirstPlayerId(winner.id);
            setFirstPlayerMethod('random_wheel');
            setWinnerBurstKey((k) => k + 1);
          }, elapsedMs + sequence.lockInDelayMs);
          timeoutsRef.current.push(lockInId);
        }
      }
    };

    const playerCount = activeSessionPlayers.length;
    const useThreeColsDesktop = playerCount === 3 || playerCount >= 5;
    const reducedMotion = getPrefersReducedMotion();

    return (
      <Card className="p-4 sm:p-6 md:p-8 space-y-5 overflow-x-clip">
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
            <div className="relative w-full max-w-[220px] flex flex-col items-center justify-center text-center gap-2.5 px-4 py-4 rounded-2xl border-2 border-amber-500 dark:border-amber-400 bg-[#FFFDF7] dark:bg-[#261A13] spotlight-winner-card stage-winner-idle-glow shadow-[0_0_0_2px_rgba(245,158,11,0.28),0_12px_32px_-4px_rgba(251,146,60,0.42)] dark:shadow-[0_0_0_2px_rgba(251,191,36,0.35),0_14px_40px_-2px_rgba(251,146,60,0.62)]">
              <StageSpotlightOverlay variant="winner" burstKey={winnerBurstKey} />

              <div
                data-avatar-frame="true"
                className="relative z-10 flex items-center justify-center w-16 h-16 mx-auto shrink-0"
              >
                <span
                  aria-hidden="true"
                  data-avatar-ring="true"
                  className="pointer-events-none absolute inset-0 rounded-full border-2 border-amber-400 scale-105 shadow-[0_0_14px_rgba(251,146,60,0.65)] transition-[opacity,transform,border-color] duration-200"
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

              <span className="relative z-10 stage-badge-pop inline-flex items-center justify-center gap-1 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 text-[#18120E] text-[10px] font-black uppercase tracking-wider shadow-sm">
                <span aria-hidden="true">👑</span>
                <span>GOES FIRST</span>
              </span>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div
              ref={gridRef}
              className={cn(
                'relative grid grid-cols-2 gap-2.5 sm:gap-3 p-2',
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
                    ref={(el) => {
                      cardRefs.current[idx] = el;
                    }}
                    type="button"
                    disabled={isSpinning}
                    aria-pressed={isWinner}
                    data-player-id={player.id}
                    data-spotlight-state={isLit ? 'active' : isWinner ? 'winner' : 'idle'}
                    onClick={() => handleManualSelect(player.id)}
                    className={cn(
                      'relative flex flex-col items-center justify-center text-center gap-2 px-3 py-4 rounded-2xl border select-none min-w-0 transition-[opacity,transform]',
                      isSpinning ? 'duration-[120ms]' : 'duration-[250ms]',
                      isLastOdd &&
                        'col-span-2 justify-self-center w-[calc(50%-0.3125rem)] sm:col-span-1 sm:w-full',
                      isLit
                        ? 'z-10 scale-[1.03] border-transparent bg-[#FFFEFA] dark:bg-[#221A15]'
                        : isWinner
                        ? 'z-10 border-transparent spotlight-winner-pop bg-[#FFFDF7] dark:bg-[#261A13] cursor-pointer'
                        : isDimmedSpinning
                        ? 'border-[var(--line)]/60 bg-[var(--card-2)]/60 opacity-35 dark:opacity-25 saturate-[0.45] scale-[0.97] cursor-wait'
                        : isDimmedSettled
                        ? 'border-[var(--line)] bg-[var(--card-2)]/70 opacity-35 dark:opacity-25 saturate-[0.5] scale-[0.96] hover:opacity-85 hover:saturate-100 hover:scale-[0.99] hover:border-[var(--line-2)] active:opacity-95 cursor-pointer'
                        : 'border-[var(--line)] bg-[var(--card-2)] hover:border-amber-500/50 hover:bg-[var(--card-3)] cursor-pointer'
                    )}
                  >
                    <div
                      data-avatar-frame="true"
                      className="relative z-10 flex items-center justify-center w-16 h-16 mx-auto shrink-0"
                    >
                      <span
                        aria-hidden="true"
                        data-avatar-ring="true"
                        className={cn(
                          'pointer-events-none absolute inset-0 rounded-full border-2 transition-[opacity,transform,border-color]',
                          isSpinning ? 'duration-[120ms]' : 'duration-[220ms]',
                          isWinner
                            ? 'border-amber-400 scale-105 shadow-[0_0_16px_rgba(251,146,60,0.72)]'
                            : isLit
                            ? 'border-amber-300/85 scale-105 shadow-[0_0_10px_rgba(253,230,138,0.5)]'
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
                        <span
                          key={`badge-${player.id}-${winnerBurstKey}`}
                          className="stage-badge-pop inline-flex items-center justify-center gap-1 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 text-[#18120E] text-[10px] font-black uppercase tracking-wider shadow-sm"
                        >
                          <span aria-hidden="true">👑</span>
                          <span>GOES FIRST</span>
                        </span>
                      ) : isLit ? (
                        <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700/75 dark:text-amber-200/75">
                          Scanning
                        </span>
                      ) : !isSpinning ? (
                        <span className="text-[10px] font-medium text-[var(--muted)]">
                          {firstPlayerId ? 'Tap to switch' : 'Tap to pick'}
                        </span>
                      ) : (
                        <span className="text-[10px] opacity-0 select-none" aria-hidden="true">
                          Scanning
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}

              {/* Single GPU-gliding Stage Spotlight Overlay */}
              {spotlightRect !== null && targetIdx !== null && (
                <div
                  aria-hidden="true"
                  data-gliding-spotlight="true"
                  data-gliding-state={
                    isSpinning ? (isSuspenseHold ? 'suspense' : 'scanning') : 'winner-locked'
                  }
                  className="pointer-events-none absolute top-0 left-0 z-20 will-change-transform"
                  style={{
                    transform: `translate3d(${spotlightRect.x}px, ${spotlightRect.y}px, 0)`,
                    width: `${spotlightRect.width}px`,
                    height: `${spotlightRect.height}px`,
                    transitionProperty: 'transform, width, height',
                    transitionDuration: `${reducedMotion ? 0 : glideDurationMs}ms`,
                    transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                >
                  <div
                    className={cn(
                      'relative w-full h-full rounded-2xl transition-transform duration-150',
                      isSpinning
                        ? cn(
                            'border border-amber-300/80 dark:border-amber-200/75 scale-[1.03] shadow-[0_0_16px_rgba(253,230,138,0.28)] dark:shadow-[0_0_20px_rgba(253,230,138,0.34)]',
                            isSuspenseHold && 'stage-suspense-pulse'
                          )
                        : 'border-2 border-amber-500 dark:border-amber-400 spotlight-winner-pop stage-winner-idle-glow shadow-[0_0_0_2px_rgba(245,158,11,0.32),0_12px_34px_-4px_rgba(251,146,60,0.48)] dark:shadow-[0_0_0_2px_rgba(251,191,36,0.42),0_14px_42px_-2px_rgba(251,146,60,0.68)]'
                    )}
                  >
                    <StageSpotlightOverlay
                      variant={isSpinning ? 'active' : 'winner'}
                      burstKey={winnerBurstKey}
                    />
                  </div>
                </div>
              )}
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
