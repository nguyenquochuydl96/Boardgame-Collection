import React, { useEffect, useState } from 'react';

export interface StopwatchState {
  sessionStartTime: number;
  isTimerRunning: boolean;
  pausedDurationMs: number;
  pauseStartTime?: number;
}

export const formatTimer = (secs: number): string => {
  const safeSecs = Math.max(0, Math.floor(secs));
  const m = Math.floor(safeSecs / 60);
  const s = safeSecs % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

export function computeElapsedSeconds(state: StopwatchState, now = Date.now()): number {
  const reference = !state.isTimerRunning && state.pauseStartTime !== undefined ? state.pauseStartTime : now;
  return Math.max(0, Math.floor((reference - state.sessionStartTime - state.pausedDurationMs) / 1000));
}

export function pauseStopwatchState(state: StopwatchState, now = Date.now()): StopwatchState {
  if (!state.isTimerRunning) return state;
  return {
    ...state,
    isTimerRunning: false,
    pauseStartTime: now,
  };
}

export function resumeStopwatchState(state: StopwatchState, now = Date.now()): StopwatchState {
  if (state.isTimerRunning) return state;
  const addedPause = state.pauseStartTime !== undefined ? Math.max(0, now - state.pauseStartTime) : 0;
  return {
    ...state,
    isTimerRunning: true,
    pausedDurationMs: state.pausedDurationMs + addedPause,
    pauseStartTime: undefined,
  };
}

export function resetStopwatchState(state: StopwatchState, now = Date.now()): StopwatchState {
  return {
    sessionStartTime: now,
    isTimerRunning: state.isTimerRunning,
    pausedDurationMs: 0,
    pauseStartTime: state.isTimerRunning ? undefined : now,
  };
}

// Decoupled 1Hz live timer widget: Runs internal interval to eliminate parent wizard re-renders
export const SessionLiveTimer: React.FC<{
  sessionStartTime: number;
  isTimerRunning: boolean;
  pausedDurationMs: number;
  pauseStartTime?: number;
  className?: string;
}> = React.memo(
  ({
    sessionStartTime,
    isTimerRunning,
    pausedDurationMs,
    pauseStartTime,
    className,
  }) => {
    const [secs, setSecs] = useState(() =>
      computeElapsedSeconds({ sessionStartTime, isTimerRunning, pausedDurationMs, pauseStartTime })
    );

    useEffect(() => {
      const update = () => {
        setSecs(
          computeElapsedSeconds({ sessionStartTime, isTimerRunning, pausedDurationMs, pauseStartTime })
        );
      };
      update();
      if (!isTimerRunning) return;
      const interval = window.setInterval(update, 1000);
      return () => window.clearInterval(interval);
    }, [isTimerRunning, sessionStartTime, pausedDurationMs, pauseStartTime]);

    return <span className={className}>{formatTimer(secs)}</span>;
  }
);
