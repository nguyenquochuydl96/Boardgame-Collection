import React, { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import { useNavigate, useLocation, useSearchParams, Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Play,
  Pause,
  RotateCcw,
} from 'lucide-react';
import { PageTransition } from '../components/layout/PageTransition';
import { Button } from '../components/ui/Button';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { cn } from '../components/ui/cn';
import { useGameStore } from '../store/useGameStore';
import { usePlayerStore } from '../store/usePlayerStore';
import { useSessionStore } from '../store/useSessionStore';
import { useLocationStore } from '../store/useLocationStore';
import { useSyncStore } from '../store/useSyncStore';
import {
  FirstPlayerMethod,
  GameScoringMode,
  PlaySession,
  Player,
  PlayerScore,
  SessionDraft,
} from '../types';
import {
  generateId,
  compressImage,
  getLocalDateString,
  buildLocalDateTimeISO,
  formatCount,
  buildRematchDraftFromSession,
  resolveGameScoringMode,
  resolveLowestScoreWins,
  sortPlayersByPlayCount,
} from '../lib/utils';
import {
  DRAFT_STORAGE_KEY,
  parseSessionDraft,
  removeDraftIfUnchanged,
  saveSessionAndCleanDraft,
  shouldStartFreshSessionTimer,
  writeDraftIfSafe,
} from '../lib/draftSafety';
import { getScoringTemplateForGame, ScoringCategory } from '../lib/scoringPresets';
import { normalizeSessionResult } from '../lib/sessionResults';
import {
  detectAchievementChanges,
  filterUnseenAchievementEvents,
  markAchievementEventsSeen,
  seedSeenAchievementsIfNeeded,
} from '../lib/achievements';
import { getCachedAchievementsSnapshot } from '../lib/achievementsCache';
import { enqueueAchievementToast } from '../lib/achievementNotifications';
import { pushVaultToCloud } from '../lib/supabaseSync';
import { saveMediaImage } from '../lib/mediaStorage';
import { useSmartBack } from '../hooks/useSmartBack';
import { GameCoverImage } from '../components/game/GameCoverImage';

import {
  SessionLiveTimer,
  computeElapsedSeconds,
  formatTimer,
  pauseStopwatchState,
  resetStopwatchState,
  resumeStopwatchState,
} from '../components/session/wizard/SessionLiveTimer';
import { Step1PickGame } from '../components/session/wizard/Step1PickGame';
import { Step2Setup } from '../components/session/wizard/Step2Setup';
import { Step3Players } from '../components/session/wizard/Step3Players';
import { Step4FirstPlayer } from '../components/session/wizard/Step4FirstPlayer';
import { Step5Scoring } from '../components/session/wizard/Step5Scoring';
import { Step6Memories } from '../components/session/wizard/Step6Memories';

const WIZARD_STEPS = [
  { step: 1, title: 'Game' },
  { step: 2, title: 'Setup' },
  { step: 3, title: 'Players' },
  { step: 4, title: 'First Player' },
  { step: 5, title: 'Scores' },
  { step: 6, title: 'Memories' },
];

const ONE_OFF_COLORS = ['#f97316', '#22d3ee', '#a855f7', '#10b981', '#ec4899'];

export const NewSessionPage: React.FC = () => {
  const navigate = useNavigate();
  const { goBack, canGoBack } = useSmartBack();
  const routerLocation = useLocation();
  const [searchParams] = useSearchParams();
  const locationState = routerLocation.state as { rematchSession?: PlaySession } | null | undefined;
  const rematchSessionId = searchParams.get('rematchSessionId') || (searchParams.get('mode') === 'rematch' ? searchParams.get('sessionId') : null);
  const isRematchMode = searchParams.get('mode') === 'rematch' || Boolean(locationState?.rematchSession);

  const preselectedGameId = searchParams.get('gameId');
  const initialStepParam = Number(searchParams.get('step'));
  const preselectedFirstPlayerId = searchParams.get('firstPlayerId');
  const preselectedPlayerIds = searchParams.get('playerIds')?.split(',').filter(Boolean);
  const preselectedLocation = searchParams.get('location');

  const games = useGameStore((s) => s.games);
  const savedPlayers = usePlayerStore((s) => s.players);
  const addPlayerToStore = usePlayerStore((s) => s.addPlayer);
  const registerGuestPlayer = usePlayerStore((s) => s.registerGuestPlayer);
  const addSession = useSessionStore((s) => s.addSession);
  const sessions = useSessionStore((s) => s.sessions);
  const defaultLocation = useLocationStore(
    (s) => s.locations.find((l) => l.isDefault)?.name || s.locations[0]?.name || ''
  );

  const rematchSource =
    locationState?.rematchSession ||
    (rematchSessionId ? sessions.find((s) => s.id === rematchSessionId) : undefined);

  const [pendingRematchSession, setPendingRematchSession] = useState<PlaySession | null>(null);
  const [isConfirmOverwriteOpen, setIsConfirmOverwriteOpen] = useState(false);
  const [rematchBanner, setRematchBanner] = useState<{ isCoop: boolean; message: string } | null>(null);
  const rematchProcessedRef = useRef(false);

  const [currentStep, setCurrentStep] = useState<number>(
    initialStepParam >= 1 && initialStepParam <= 6 ? initialStepParam : 1
  );

  // Step 1: Pick Game
  const [selectedGameId, setSelectedGameId] = useState<string>(preselectedGameId || '');

  // Step 2: Setup
  const [datePlayed, setDatePlayed] = useState<string>(getLocalDateString());
  const [location, setLocation] = useState<string>(() => {
    if (preselectedLocation) return decodeURIComponent(preselectedLocation);
    return defaultLocation;
  });

  useEffect(() => {
    if (!location && defaultLocation) {
      setLocation(defaultLocation);
    }
  }, [defaultLocation, location]);

  const [durationMinutes, setDurationMinutes] = useState<string>('');
  const hasManualDurationRef = useRef<boolean>(false);

  const startsPastStepOne = Boolean(preselectedGameId && initialStepParam >= 2 && initialStepParam <= 6);
  // Auto-Timer & Session Draft state
  const [sessionStartTime, setSessionStartTime] = useState<number>(() => Date.now());
  // A fresh wizard is setup time until moving past Step 1; Picker handoffs & restored/rematch drafts retain play timing.
  const [isTimerRunning, setIsTimerRunning] = useState<boolean>(startsPastStepOne);
  const [pausedDurationMs, setPausedDurationMs] = useState<number>(0);
  const [pauseStartTime, setPauseStartTime] = useState<number | undefined>(() =>
    startsPastStepOne ? undefined : Date.now()
  );
  const hasStartedSessionTimerRef = useRef<boolean>(startsPastStepOne);
  // Capture the persisted draft synchronously: lifecycle events can fire before effects run.
  const [initialDraft] = useState(() => {
    try {
      const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
      return { raw, draft: parseSessionDraft(raw, Date.now()), unavailable: false };
    } catch {
      return { raw: null, draft: null, unavailable: true };
    }
  });
  const pendingDraftRawRef = useRef<string | null>(initialDraft.raw);
  const expectedDraftRawRef = useRef<string | null>(null);
  const decisionPendingRef = useRef(initialDraft.raw !== null || initialDraft.unavailable);
  const restoringRef = useRef(false);
  const [restoring, setRestoring] = useState(false);
  const [existingDraft, setExistingDraft] = useState<SessionDraft | null>(
    rematchSource ? null : initialDraft.draft
  );
  const [unreadableDraft, setUnreadableDraft] = useState(
    initialDraft.raw !== null && !initialDraft.draft && !rematchSource
  );
  const [quotaError, setQuotaError] = useState<string | null>(
    initialDraft.unavailable ? 'Local storage is unavailable. Draft changes are not being saved.' : null
  );

  // Step 3: Players
  const [selectedPlayerIds, setSelectedPlayerIds] = useState<string[]>(() => {
    if (preselectedPlayerIds && preselectedPlayerIds.length > 0) {
      return preselectedPlayerIds;
    }
    return [];
  });
  const [oneOffPlayers, setOneOffPlayers] = useState<Player[]>([]);
  const [newGuestName, setNewGuestName] = useState('');
  const [saveGuestToVault, setSaveGuestToVault] = useState(true);

  // Step 4: First Player
  const [firstPlayerId, setFirstPlayerId] = useState<string | undefined>(() => {
    if (isRematchMode) return undefined;
    if (
      preselectedFirstPlayerId &&
      preselectedPlayerIds &&
      preselectedPlayerIds.includes(preselectedFirstPlayerId)
    ) {
      return preselectedFirstPlayerId;
    }
    return undefined;
  });
  const [firstPlayerMethod, setFirstPlayerMethod] = useState<FirstPlayerMethod>('random_wheel');
  const [firstPlayerAnimStyle, setFirstPlayerAnimStyle] = useState<'card_shuffle' | 'manual'>('card_shuffle');

  // Step 5: Scores
  const [activeScoringMode, setActiveScoringMode] = useState<GameScoringMode>('points');
  const [logTeamScore, setLogTeamScore] = useState<boolean>(false);
  const [teamScore, setTeamScore] = useState<number | undefined>(undefined);
  const [lowScoreWins, setLowScoreWins] = useState(false);
  const [scoringMode, setScoringMode] = useState<'detailed' | 'quick'>('quick');
  const [breakdownsByPlayerId, setBreakdownsByPlayerId] = useState<Record<string, Record<string, number>>>({});
  const [scoringSheetCategories, setScoringSheetCategories] = useState<ScoringCategory[]>([]);
  const [scoresByPlayerId, setScoresByPlayerId] = useState<Record<string, number | undefined>>({});
  const [manualWinnerIds, setManualWinnerIds] = useState<string[]>([]);
  const [coopOutcome, setCoopOutcome] = useState<'won' | 'lost'>('won');

  // Step 6: Memories
  const [photos, setPhotos] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const isSubmittedRef = useRef(false);

  const showStorageConflict = () => {
    decisionPendingRef.current = true;
    try {
      const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
      pendingDraftRawRef.current = raw;
      if (raw === null) {
        expectedDraftRawRef.current = null;
        decisionPendingRef.current = false;
        setExistingDraft(null);
        setUnreadableDraft(false);
        setQuotaError('The previous draft was removed elsewhere. You may continue.');
        return;
      }
      const parsed = parseSessionDraft(raw, Date.now());
      setExistingDraft(parsed);
      setUnreadableDraft(raw !== null && !parsed);
      setQuotaError('The saved draft changed elsewhere. Resume or discard it before continuing.');
    } catch {
      setQuotaError('Local storage is unavailable. Draft changes are not being saved.');
    }
  };

  const applyRematch = (sourceSession: PlaySession, expected: string | null) => {
    const result = buildRematchDraftFromSession(sourceSession, {
      games,
      players: savedPlayers,
      locations: useLocationStore.getState().locations,
    });

    const { draft, targetStep } = result;
    try {
      const write = writeDraftIfSafe(localStorage, draft, expected, false);
      if (write.status !== 'saved') {
        showStorageConflict();
        return;
      }
      expectedDraftRawRef.current = write.raw;
      pendingDraftRawRef.current = null;
      decisionPendingRef.current = true;
      restoringRef.current = true;
      setRestoring(true);
      setUnreadableDraft(false);
      setQuotaError(null);
      window.dispatchEvent(new CustomEvent('boardgame_draft_updated'));
    } catch {
      setQuotaError('Could not save the rematch locally. The existing draft was kept.');
      return;
    }

    hydratedRulesGameIdRef.current = draft.gameId;
    setSelectedGameId(draft.gameId);
    setActiveScoringMode(result.scoringMode);
    setLogTeamScore(Boolean(draft.logTeamScore));
    setTeamScore(draft.teamScore);
    setDatePlayed(draft.datePlayed);
    setLocation(draft.location);
    setDurationMinutes(draft.durationMinutes);
    setSessionStartTime(draft.sessionStartTime);
    setIsTimerRunning(draft.isTimerRunning);
    setPausedDurationMs(draft.pausedDurationMs);
    setPauseStartTime(draft.pauseStartTime);
    hasStartedSessionTimerRef.current = true;
    setSelectedPlayerIds(draft.selectedPlayerIds || []);
    setOneOffPlayers(draft.oneOffPlayers || []);
    if (draft.oneOffPlayers && draft.oneOffPlayers.length > 0) {
      draft.oneOffPlayers.forEach((g) => registerGuestPlayer(g));
    }
    setFirstPlayerId(draft.firstPlayerId);
    setFirstPlayerMethod(draft.firstPlayerMethod);
    setFirstPlayerAnimStyle(
      draft.firstPlayerAnimStyle === 'wheel' ? 'card_shuffle' : (draft.firstPlayerAnimStyle || 'card_shuffle')
    );
    setScoresByPlayerId(draft.scoresByPlayerId || {});
    setBreakdownsByPlayerId(draft.breakdownsByPlayerId || {});
    setManualWinnerIds(draft.manualWinnerIds || []);
    setCoopOutcome(draft.coopOutcome === 'lost' ? 'lost' : 'won');
    hasManualDurationRef.current = Boolean(draft.hasManualDuration);
    setLowScoreWins(draft.lowScoreWins ?? false);
    setScoringMode(draft.scoringMode || 'quick');
    setPhotos(draft.photos || []);
    setNotes(draft.notes || '');
    setCurrentStep(targetStep);
    setExistingDraft(null);

    setRematchBanner({
      isCoop: result.isCoop,
      message: result.isCoop
        ? 'Co-op rematch ready · Ready to record outcome'
        : 'Rematch ready · Pick who goes first',
    });

    navigate('/sessions/new', { replace: true });
  };

  // Rematch never replaces even an old or legacy draft without an explicit decision.
  useEffect(() => {
    if (rematchProcessedRef.current || !rematchSource) return;
    rematchProcessedRef.current = true;
    if (decisionPendingRef.current) {
      setPendingRematchSession(rematchSource);
      setIsConfirmOverwriteOpen(true);
      return;
    }
    applyRematch(rematchSource, null);
  }, [rematchSource]);

  const handleConfirmDiscardActiveDraft = () => {
    if (pendingRematchSession) {
      applyRematch(pendingRematchSession, pendingDraftRawRef.current);
    }
    setIsConfirmOverwriteOpen(false);
    setPendingRematchSession(null);
  };

  const handleCancelRematch = () => {
    setIsConfirmOverwriteOpen(false);
    setPendingRematchSession(null);
    setExistingDraft(parseSessionDraft(pendingDraftRawRef.current, Date.now()));
    setUnreadableDraft(pendingDraftRawRef.current !== null && !parseSessionDraft(pendingDraftRawRef.current, Date.now()));
    navigate('/sessions/new', { replace: true });
  };

  const handleRestoreDraft = () => {
    if (!existingDraft) return;
    try {
      if (localStorage.getItem(DRAFT_STORAGE_KEY) !== pendingDraftRawRef.current) {
        showStorageConflict();
        return;
      }
    } catch {
      setQuotaError('Local storage is unavailable. Draft changes are not being saved.');
      return;
    }
    expectedDraftRawRef.current = pendingDraftRawRef.current;
    pendingDraftRawRef.current = null;
    // Keep lifecycle flushes blocked until the restored React state has committed.
    restoringRef.current = true;
    setRestoring(true);
    hydratedRulesGameIdRef.current = existingDraft.gameId;
    setSelectedGameId(existingDraft.gameId);
    setDatePlayed(existingDraft.datePlayed);
    setLocation(existingDraft.location);
    setDurationMinutes(existingDraft.durationMinutes);
    setSessionStartTime(existingDraft.sessionStartTime);
    setIsTimerRunning(existingDraft.isTimerRunning);
    setPausedDurationMs(existingDraft.pausedDurationMs);
    setPauseStartTime(existingDraft.pauseStartTime);
    hasStartedSessionTimerRef.current = true;
    setSelectedPlayerIds(existingDraft.selectedPlayerIds);
    setOneOffPlayers(existingDraft.oneOffPlayers);
    if (existingDraft.oneOffPlayers?.length > 0) {
      existingDraft.oneOffPlayers.forEach((g) => registerGuestPlayer(g));
    }
    setFirstPlayerId(existingDraft.firstPlayerId);
    setFirstPlayerMethod(existingDraft.firstPlayerMethod);
    setFirstPlayerAnimStyle(existingDraft.firstPlayerAnimStyle === 'wheel' ? 'card_shuffle' : (existingDraft.firstPlayerAnimStyle || 'card_shuffle'));
    setScoresByPlayerId(existingDraft.scoresByPlayerId);
    setBreakdownsByPlayerId(existingDraft.breakdownsByPlayerId);
    setManualWinnerIds(existingDraft.manualWinnerIds);
    if (existingDraft.coopOutcome === 'won' || existingDraft.coopOutcome === 'lost') {
      setCoopOutcome(existingDraft.coopOutcome);
    }
    if (existingDraft.gameScoringMode) {
      setActiveScoringMode(existingDraft.gameScoringMode);
    }
    setLogTeamScore(Boolean(existingDraft.logTeamScore));
    setTeamScore(existingDraft.teamScore);
    hasManualDurationRef.current = Boolean(existingDraft.hasManualDuration);
    setLowScoreWins(existingDraft.lowScoreWins);
    setScoringMode(existingDraft.scoringMode);
    setPhotos(existingDraft.photos);
    setNotes(existingDraft.notes);
    setCurrentStep(existingDraft.currentStep);
    setExistingDraft(null);
  };

  // The explicit Resume link also uses the same guarded restore path.
  const autoResumeHandledRef = useRef(false);
  useEffect(() => {
    if (autoResumeHandledRef.current || isRematchMode || rematchSource || !existingDraft) return;
    if (searchParams.get('resume') === '1' || searchParams.get('resume') === 'true') {
      autoResumeHandledRef.current = true;
      handleRestoreDraft();
    }
  }, [existingDraft, isRematchMode, rematchSource, searchParams]);

  // This effect runs only after restored state has been committed, before autosave.
  useEffect(() => {
    if (restoring && restoringRef.current) {
      restoringRef.current = false;
      decisionPendingRef.current = false;
      setRestoring(false);
    }
  }, [restoring]);

  const handleDiscardDraft = () => {
    try {
      if (!removeDraftIfUnchanged(localStorage, pendingDraftRawRef.current)) {
        showStorageConflict();
        return;
      }
      pendingDraftRawRef.current = null;
      expectedDraftRawRef.current = null;
      decisionPendingRef.current = false;
      setExistingDraft(null);
      setUnreadableDraft(false);
      setQuotaError(null);
      window.dispatchEvent(new CustomEvent('boardgame_draft_updated'));
    } catch {
      setQuotaError('Could not discard the saved draft locally.');
    }
  };

  // Synchronous flush function: writes draft immediately to localStorage without debounce delay
  const flushDraftNow = (overrides?: Partial<SessionDraft>) => {
    if (isSaving || isSubmittedRef.current) return false;
    const targetGameId = overrides?.gameId ?? selectedGameId;
    if (!targetGameId) return false;

    const timerRunning = overrides?.isTimerRunning !== undefined ? overrides.isTimerRunning : isTimerRunning;
    const startMs = overrides?.sessionStartTime ?? sessionStartTime;
    const pauseMs = overrides?.pausedDurationMs ?? pausedDurationMs;
    const pauseStart = overrides?.pauseStartTime !== undefined ? overrides.pauseStartTime : pauseStartTime;

    const currentElapsedSecs = computeElapsedSeconds({
      sessionStartTime: startMs,
      isTimerRunning: timerRunning,
      pausedDurationMs: pauseMs,
      pauseStartTime: pauseStart,
    });

    const draft: SessionDraft = {
      gameId: targetGameId,
      datePlayed: overrides?.datePlayed ?? datePlayed,
      location: overrides?.location ?? location,
      durationMinutes: overrides?.durationMinutes ?? durationMinutes,
      elapsedSeconds: currentElapsedSecs,
      sessionStartTime: startMs,
      isTimerRunning: timerRunning,
      pausedDurationMs: pauseMs,
      pauseStartTime: pauseStart,
      selectedPlayerIds: overrides?.selectedPlayerIds ?? selectedPlayerIds,
      oneOffPlayers: overrides?.oneOffPlayers ?? oneOffPlayers,
      firstPlayerId: overrides?.firstPlayerId ?? firstPlayerId,
      firstPlayerMethod: overrides?.firstPlayerMethod ?? firstPlayerMethod,
      firstPlayerAnimStyle: overrides?.firstPlayerAnimStyle ?? firstPlayerAnimStyle,
      scoresByPlayerId: overrides?.scoresByPlayerId ?? scoresByPlayerId,
      breakdownsByPlayerId: overrides?.breakdownsByPlayerId ?? breakdownsByPlayerId,
      manualWinnerIds: overrides?.manualWinnerIds ?? manualWinnerIds,
      coopOutcome: overrides?.coopOutcome ?? coopOutcome,
      hasManualDuration: overrides?.hasManualDuration ?? hasManualDurationRef.current,
      lowScoreWins: overrides?.lowScoreWins ?? lowScoreWins,
      scoringMode: overrides?.scoringMode ?? scoringMode,
      gameScoringMode: overrides?.gameScoringMode ?? activeScoringMode,
      logTeamScore: overrides?.logTeamScore ?? logTeamScore,
      teamScore: overrides?.teamScore ?? teamScore,
      photos: overrides?.photos ?? photos,
      notes: overrides?.notes ?? notes,
      currentStep: overrides?.currentStep ?? currentStep,
      lastUpdated: new Date().toISOString(),
    };

    try {
      const result = writeDraftIfSafe(localStorage, draft, expectedDraftRawRef.current, decisionPendingRef.current);
      if (result.status === 'blocked') return false;
      if (result.status === 'conflict') {
        showStorageConflict();
        return false;
      }
      expectedDraftRawRef.current = result.raw;
      setQuotaError(null);
      window.dispatchEvent(new CustomEvent('boardgame_draft_updated'));
      return true;
    } catch (err: unknown) {
      if (
        err instanceof DOMException &&
        (err.name === 'QuotaExceededError' || err.code === 22 || err.code === 1014)
      ) {
        setQuotaError('Storage quota exceeded: Draft cannot be saved locally.');
      } else {
        setQuotaError('Local storage is unavailable. Draft changes are not being saved.');
      }
      return false;
    }
  };

  // Sync duration on step changes or when leaving Step 1 (unless user manually set duration)
  useEffect(() => {
    if (currentStep >= 2 && !hasManualDurationRef.current) {
      const activeMs = (pauseStartTime || Date.now()) - sessionStartTime - pausedDurationMs;
      const totalSecs = Math.max(0, Math.floor(activeMs / 1000));
      const mins = Math.max(1, Math.round(totalSecs / 60));
      setDurationMinutes(String(mins));
    }
  }, [currentStep, pauseStartTime, sessionStartTime, pausedDurationMs]);

  const navigateToStep = (nextStep: number) => {
    if (
      shouldStartFreshSessionTimer({
        selectedGameId,
        fromStep: currentStep,
        toStep: nextStep,
        isTimerRunning,
        hasStartedSessionTimer: hasStartedSessionTimerRef.current,
      })
    ) {
      const now = Date.now();
      hasStartedSessionTimerRef.current = true;
      setSessionStartTime(now);
      setPausedDurationMs(0);
      setPauseStartTime(undefined);
      setIsTimerRunning(true);
    }
    setCurrentStep(nextStep);
  };

  const handleToggleTimer = () => {
    hasStartedSessionTimerRef.current = true;
    const now = Date.now();
    const current = { sessionStartTime, isTimerRunning, pausedDurationMs, pauseStartTime };
    const next = isTimerRunning ? pauseStopwatchState(current, now) : resumeStopwatchState(current, now);
    setIsTimerRunning(next.isTimerRunning);
    setPausedDurationMs(next.pausedDurationMs);
    setPauseStartTime(next.pauseStartTime);
    // Synchronously flush timer state to localStorage on explicit Pause/Resume
    flushDraftNow({
      isTimerRunning: next.isTimerRunning,
      pauseStartTime: next.pauseStartTime,
      pausedDurationMs: next.pausedDurationMs,
    });
  };

  const handleResetTimer = () => {
    const now = Date.now();
    const next = resetStopwatchState({ sessionStartTime, isTimerRunning, pausedDurationMs, pauseStartTime }, now);
    hasStartedSessionTimerRef.current = true;
    hasManualDurationRef.current = false;
    setSessionStartTime(next.sessionStartTime);
    setPausedDurationMs(next.pausedDurationMs);
    setPauseStartTime(next.pauseStartTime);
    setDurationMinutes('1');
    flushDraftNow({
      sessionStartTime: next.sessionStartTime,
      pausedDurationMs: next.pausedDurationMs,
      pauseStartTime: next.pauseStartTime,
      durationMinutes: '1',
      hasManualDuration: false,
      elapsedSeconds: 0,
    });
  };

  const handleManualDurationChange = (val: string) => {
    hasManualDurationRef.current = true;
    setDurationMinutes(val);
  };

  const handleSelectGameId = (id: string) => {
    setSelectedGameId(id);
    const targetGame = games.find((g) => g.id === id);
    const resolvedMode = resolveGameScoringMode(targetGame, sessions);
    setActiveScoringMode(resolvedMode);
    setScoringMode('quick');
    setLowScoreWins(resolveLowestScoreWins(targetGame));
    setCoopOutcome('won');
    setManualWinnerIds([]);
    setScoresByPlayerId({});
    setBreakdownsByPlayerId({});
    setScoringSheetCategories([]);
    setLogTeamScore(false);
    setTeamScore(undefined);
  };

  const flushDraftRef = useRef(flushDraftNow);
  flushDraftRef.current = flushDraftNow;
  const hasMeaningfulProgressRef = useRef(false);
  hasMeaningfulProgressRef.current = Boolean(
    selectedGameId &&
      !existingDraft &&
      !unreadableDraft &&
      !restoring &&
      !decisionPendingRef.current &&
      (currentStep > 1 ||
        selectedPlayerIds.length > 0 ||
        (notes && notes.trim().length > 0) ||
        photos.length > 0)
  );

  // Bind visibilitychange/pagehide/beforeunload/unmount ONCE so listeners never churn on keystrokes
  useEffect(() => {
    const handleVisibilityOrPageHide = () => {
      if (document.visibilityState === 'hidden' && hasMeaningfulProgressRef.current) {
        flushDraftRef.current();
      }
    };

    const handlePageHide = () => {
      if (hasMeaningfulProgressRef.current) {
        flushDraftRef.current();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityOrPageHide);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('beforeunload', handlePageHide);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityOrPageHide);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('beforeunload', handlePageHide);
      if (hasMeaningfulProgressRef.current) {
        flushDraftRef.current();
      }
    };
  }, []);

  // Debounced auto-save draft effect to LocalStorage for typing/scoring changes
  useEffect(() => {
    if (isSaving || isSubmittedRef.current) return;
    if (!selectedGameId || existingDraft || unreadableDraft || restoring || decisionPendingRef.current) return;

    const hasMeaningfulProgress =
      currentStep > 1 ||
      selectedPlayerIds.length > 0 ||
      (notes && notes.trim().length > 0) ||
      photos.length > 0;

    if (!hasMeaningfulProgress) return;

    const timer = window.setTimeout(() => {
      flushDraftNow();
    }, 400);

    return () => {
      window.clearTimeout(timer);
    };
  }, [
    selectedGameId,
    datePlayed,
    location,
    durationMinutes,
    sessionStartTime,
    isTimerRunning,
    pausedDurationMs,
    pauseStartTime,
    selectedPlayerIds,
    oneOffPlayers,
    firstPlayerId,
    firstPlayerMethod,
    firstPlayerAnimStyle,
    scoresByPlayerId,
    breakdownsByPlayerId,
    manualWinnerIds,
    coopOutcome,
    lowScoreWins,
    scoringMode,
    activeScoringMode,
    logTeamScore,
    teamScore,
    photos,
    notes,
    currentStep,
    isSaving,
    existingDraft,
    unreadableDraft,
    restoring,
  ]);

  const selectedGame = useMemo(
    () => (selectedGameId ? games.find((g) => g.id === selectedGameId) : undefined),
    [games, selectedGameId]
  );

  const hydratedRulesGameIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!selectedGame || isRematchMode || existingDraft || unreadableDraft) return;
    if (hydratedRulesGameIdRef.current === selectedGame.id) return;
    hydratedRulesGameIdRef.current = selectedGame.id;
    setActiveScoringMode(resolveGameScoringMode(selectedGame, sessions));
    setLowScoreWins(resolveLowestScoreWins(selectedGame));
  }, [selectedGame, isRematchMode, existingDraft, unreadableDraft, sessions]);

  const scoringTemplate = useMemo(
    () => getScoringTemplateForGame(selectedGame?.name),
    [selectedGame?.name]
  );

  const allAvailablePlayers = useMemo(
    () => sortPlayersByPlayCount([...savedPlayers, ...oneOffPlayers], sessions),
    [savedPlayers, oneOffPlayers, sessions]
  );

  const isCoopActive = activeScoringMode === 'coop';

  useEffect(() => {
    if (currentStep === 4 && isCoopActive) {
      setCurrentStep(5);
    }
  }, [currentStep, isCoopActive]);

  const latestSession = useMemo(() => {
    if (!sessions || sessions.length === 0) return null;
    return [...sessions].sort((a, b) => {
      const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      if (timeB !== timeA) return timeB - timeA;
      return (b.datePlayed || '').localeCompare(a.datePlayed || '');
    })[0];
  }, [sessions]);

  const lastSessionPlayers = useMemo(() => {
    if (!latestSession || !latestSession.players) return [];
    return latestSession.players;
  }, [latestSession]);

  const handleCopyPreviousSessionPlayers = () => {
    if (!latestSession || !latestSession.players || latestSession.players.length === 0) return;
    const newGuestList: Player[] = [];
    const ids: string[] = [];

    latestSession.players.forEach((p, idx) => {
      ids.push(p.playerId);
      const exists = allAvailablePlayers.some((ap) => ap.id === p.playerId);
      if (!exists) {
        const guestPlayer: Player = {
          id: p.playerId,
          name: p.playerName,
          avatar: '🎲',
          color: ONE_OFF_COLORS[idx % ONE_OFF_COLORS.length],
          createdAt: new Date().toISOString(),
          isGuest: true,
        };
        newGuestList.push(guestPlayer);
        registerGuestPlayer(guestPlayer);
      }
    });

    if (newGuestList.length > 0) {
      setOneOffPlayers((prev) => [...prev, ...newGuestList]);
    }
    setSelectedPlayerIds(ids);
  };

  const activeSessionPlayers = useMemo(
    () =>
      selectedPlayerIds
        .map((id) => allAvailablePlayers.find((p) => p.id === id))
        .filter((p): p is Player => Boolean(p)),
    [selectedPlayerIds, allAvailablePlayers]
  );

  // Keep firstPlayerId strictly within the active player roster (prevent ghost first player)
  useEffect(() => {
    if (restoring || restoringRef.current) return;
    if (firstPlayerId && !selectedPlayerIds.includes(firstPlayerId)) {
      setFirstPlayerId(undefined);
    }
  }, [selectedPlayerIds, firstPlayerId, restoring]);

  // One canonical resolver keeps wizard output consistent with edit/import paths.
  const computedPlayerScores: PlayerScore[] = useMemo(() => {
    const rawPlayers = activeSessionPlayers.map((player) => {
      const breakdown = breakdownsByPlayerId[player.id];
      const hasBreakdown = breakdown && Object.values(breakdown).some((value) => value !== 0);
      return {
        playerId: player.id,
        playerName: player.name,
        score: activeScoringMode === 'points' ? scoresByPlayerId[player.id] : undefined,
        isWinner: manualWinnerIds.includes(player.id),
        scoreBreakdown: activeScoringMode === 'points' && hasBreakdown ? breakdown : undefined,
      };
    });
    return normalizeSessionResult({
      mode: activeScoringMode,
      players: rawPlayers,
      winnerIds: manualWinnerIds,
      lowestScoreWins: lowScoreWins,
      coopOutcome,
    }).players;
  }, [activeScoringMode, activeSessionPlayers, coopOutcome, manualWinnerIds, scoresByPlayerId, lowScoreWins, breakdownsByPlayerId]);

  const handleTogglePlayer = (playerId: string) => {
    setSelectedPlayerIds((prev) =>
      prev.includes(playerId)
        ? prev.filter((id) => id !== playerId)
        : [...prev, playerId]
    );
  };

  const handleAddGuestPlayer = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newGuestName.trim();
    if (!trimmed) return;

    const color =
      ONE_OFF_COLORS[
        (savedPlayers.length + oneOffPlayers.length) % ONE_OFF_COLORS.length
      ];

    if (saveGuestToVault) {
      const created = addPlayerToStore({
        name: trimmed,
        avatar: '🎲',
        avatarIsDefault: true,
        color,
      });
      setSelectedPlayerIds((prev) => [...prev, created.id]);
    } else {
      const guest: Player = {
        id: `guest-${generateId()}`,
        name: trimmed,
        avatar: '🎲',
        color,
        createdAt: new Date().toISOString(),
        isGuest: true,
      };
      registerGuestPlayer(guest);
      setOneOffPlayers((prev) => [...prev, guest]);
      setSelectedPlayerIds((prev) => [...prev, guest.id]);
    }
    setNewGuestName('');
  };

  const handleScoreChange = useCallback(
    (playerId: string, score: number | undefined) => {
      if (activeScoringMode === 'points') {
        setManualWinnerIds([]);
      }
      setScoresByPlayerId((prev) => {
        if (prev[playerId] === score) return prev;
        return {
          ...prev,
          [playerId]: score,
        };
      });
    },
    [activeScoringMode]
  );

  const handleToggleManualWinner = useCallback(
    (playerId: string) => {
      if (activeScoringMode === 'coop') {
        setCoopOutcome((prev) => (prev === 'won' ? 'lost' : 'won'));
        return;
      }

      setManualWinnerIds((prev) =>
        prev.includes(playerId)
          ? prev.filter((id) => id !== playerId)
          : [...prev, playerId]
      );
    },
    [activeScoringMode]
  );

  const handleSetGameScoringMode = useCallback((mode: GameScoringMode) => {
    setActiveScoringMode(mode);
    if (mode === 'coop') {
      setManualWinnerIds([]);
    } else if (mode === 'win_only') {
      setScoresByPlayerId({});
      setBreakdownsByPlayerId({});
      setScoringSheetCategories([]);
    }
  }, []);

  const handleSetLowScoreWins = useCallback(
    (val: boolean) => {
      setLowScoreWins(val);
      if (activeScoringMode === 'points') {
        setManualWinnerIds([]);
      }
    },
    [activeScoringMode]
  );

  const handleScoresUpdate = useCallback(
    (
      totals: Record<string, number>,
      breakdowns: Record<string, Record<string, number>>,
      categories: ScoringCategory[]
    ) => {
      setScoresByPlayerId(totals);
      setBreakdownsByPlayerId(breakdowns);
      setScoringSheetCategories(categories);
      if (activeScoringMode !== 'coop') {
        setManualWinnerIds([]);
      }
    },
    [activeScoringMode]
  );

  const handleSelectTieBreakerWinner = useCallback((playerId: string | null) => {
    setManualWinnerIds(playerId ? [playerId] : []);
  }, []);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const fileList = Array.from(files);
    for (const file of fileList) {
      try {
        const compressed = await compressImage(file, 1024, 1024, 0.7);
        if (compressed) {
          const idbRef = await saveMediaImage(compressed);
          setPhotos((prev) => [...prev, idbRef]);
        }
      } catch (err) {
        console.error('Failed to compress or save session photo:', err);
        setQuotaError('Could not save photo to IndexedDB storage. Check available device storage or browser permissions before trying again.');
      }
    }
    e.target.value = '';
  };

  const handleSaveSession = () => {
    if (!selectedGame || activeSessionPlayers.length === 0 || isSaving || isSubmittedRef.current) return;

    if (decisionPendingRef.current || restoringRef.current) {
      setQuotaError('Resume or discard the pending draft before saving this session.');
      return;
    }
    try {
      if (localStorage.getItem(DRAFT_STORAGE_KEY) !== expectedDraftRawRef.current) {
        showStorageConflict();
        return;
      }
    } catch {
      setQuotaError('Local storage is unavailable. The session was not saved.');
      return;
    }

    setQuotaError(null);
    const normalizedResult = normalizeSessionResult({
      mode: activeScoringMode,
      players: computedPlayerScores,
      winnerIds: manualWinnerIds,
      lowestScoreWins: lowScoreWins,
      coopOutcome,
    });
    if (normalizedResult.errors.length > 0) {
      setQuotaError(normalizedResult.errors[0]);
      return;
    }

    let durationText = durationMinutes.trim();
    if (!hasManualDurationRef.current && hasStartedSessionTimerRef.current) {
      const activeMs = (pauseStartTime || Date.now()) - sessionStartTime - pausedDurationMs;
      const totalSecs = Math.max(0, Math.floor(activeMs / 1000));
      durationText = String(Math.max(1, Math.round(totalSecs / 60)));
    }
    const parsedDuration = durationText === '' ? undefined : Number(durationText);
    if (parsedDuration !== undefined && (!Number.isFinite(parsedDuration) || parsedDuration < 0)) {
      setQuotaError('Duration must be a non-negative number of minutes or left blank.');
      return;
    }

    // Persist the latest wizard contents before attempting to save the session.
    if (!flushDraftNow()) return;
    isSubmittedRef.current = true;
    setIsSaving(true);

    oneOffPlayers.forEach((g) => {
      registerGuestPlayer(g);
    });

    const isCoop = activeScoringMode === 'coop';
    const recordedTeamScore = isCoop && logTeamScore && typeof teamScore === 'number' && Number.isFinite(teamScore)
      ? teamScore
      : undefined;
    const sheetCategories = scoringSheetCategories.length > 0
      ? scoringSheetCategories
      : scoringMode === 'detailed' ? getScoringTemplateForGame(selectedGame.name).categories : [];
    const scoringSheetSnapshot = scoringMode === 'detailed' && sheetCategories.length > 0
      ? {
          templateName: getScoringTemplateForGame(selectedGame.name).displayName,
          formulaVersion: 1 as const,
          categories: sheetCategories.map(({ id, name, description, icon, multiplier }) => ({ id, name, description, icon, multiplier })),
        }
      : undefined;

    const cleanDate = (datePlayed || '').split('T')[0] || getLocalDateString();
    const computedIsoDate = buildLocalDateTimeISO(cleanDate, new Date());

    try {
      const prevSessions = useSessionStore.getState().sessions;
      const validFirstPlayerId =
        firstPlayerId && activeSessionPlayers.some((p) => p.id === firstPlayerId)
          ? firstPlayerId
          : activeSessionPlayers[0]?.id;
      const { session: created, durable, draftRemoved } = saveSessionAndCleanDraft(localStorage, expectedDraftRawRef.current, () => addSession({
      status: 'completed',
      gameId: selectedGame.id,
      gameName: selectedGame.name,
      gameThumbnail: selectedGame.thumbnail || selectedGame.image || '',
      datePlayed: computedIsoDate,
      location: location.trim() || undefined,
      durationMinutes: parsedDuration,
      players: normalizedResult.players,
      winnerIds: normalizedResult.winnerIds,
      winnerId: normalizedResult.winnerId,
      lowestScoreWins: normalizedResult.lowestScoreWins,
      teamScore: recordedTeamScore,
      scoringSheetSnapshot,
      isCoop: isCoop,
      scoringMode: activeScoringMode,
      coopOutcome: normalizedResult.coopOutcome,
      firstPlayerMethod: isCoop ? 'manual' : firstPlayerMethod,
      firstPlayerId: isCoop ? undefined : validFirstPlayerId,
      photos: photos.length > 0 ? photos : undefined,
      notes: notes.trim() || undefined,
      }));

      if (!durable) {
        isSubmittedRef.current = false;
        setIsSaving(false);
        setQuotaError('The session could not be verified in local storage. The draft was kept; check storage before trying again.');
        return;
      }
      if (draftRemoved) window.dispatchEvent(new CustomEvent('boardgame_draft_updated'));

      // Detect newly unlocked personal badges & crown takeovers for this saved session (non-spam)
      try {
        const latestPlayers = usePlayerStore.getState().players;
        const allGames = useGameStore.getState().games;
        const nextSessions = useSessionStore.getState().sessions;
        const beforeSnapshot = getCachedAchievementsSnapshot(
          prevSessions,
          allGames,
          latestPlayers
        );
        seedSeenAchievementsIfNeeded(beforeSnapshot);
        const afterSnapshot = getCachedAchievementsSnapshot(
          nextSessions,
          allGames,
          latestPlayers
        );
        const focusPlayerIds = created.players.map((p) => p.playerId);
        const changes = detectAchievementChanges(
          beforeSnapshot,
          afterSnapshot,
          focusPlayerIds
        );
        const unseen = filterUnseenAchievementEvents(changes);
        if (
          unseen.newlyUnlockedBadges.length > 0 ||
          unseen.crownTakeovers.length > 0
        ) {
          markAchievementEventsSeen(unseen);
          enqueueAchievementToast(unseen, latestPlayers, created.players);
        }
      } catch (err) {
        console.warn('Achievement notification check skipped:', err);
      }

      try {
        const syncState = useSyncStore.getState();
        if (
          syncState.isEnabled &&
          syncState.autoSync &&
          syncState.hasCompletedInitialPull &&
          !syncState.syncConflict &&
          syncState.syncStatus !== 'syncing'
        ) {
          void pushVaultToCloud();
        }
      } catch (err) {
        console.warn('Immediate sync push after session save skipped or failed:', err);
      }
      navigate(`/sessions/${created.id}`, {
        replace: true,
        state: { justSaved: true },
      });
    } catch {
      isSubmittedRef.current = false;
      setIsSaving(false);
      setQuotaError('Could not save the session locally. The draft was kept.');
    }
  };

  return (
    <PageTransition>
      <div className="max-w-4xl mx-auto space-y-6 overflow-x-clip min-w-0 w-full">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => goBack('/sessions')}
            className="inline-flex items-center gap-2 min-h-[36px] text-sm font-semibold text-[var(--muted)] hover:text-[var(--ink)] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>{canGoBack ? 'Back' : 'Back to Sessions'}</span>
          </button>
          <span className="text-xs font-mono text-[var(--accent)] font-bold tabular-nums">
            Step {currentStep} of 6
          </span>
        </div>

        {/* Mobile: one clear current-step pill; desktop: direct six-step navigation. */}
        <div className="sm:hidden flex items-center gap-2 p-2 rounded-xl bg-[var(--card)] border border-[var(--line)]">
          <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-[var(--accent)] text-[var(--accent-ink)] font-mono text-xs font-bold">{String(currentStep).padStart(2, '0')}</span>
          <span className="font-display font-bold text-sm text-[var(--ink)]">{WIZARD_STEPS[currentStep - 1]?.title}</span>
          <span className="ml-auto text-[11px] font-semibold text-[var(--muted)]">{isCoopActive && currentStep === 5 ? 'Co-op scoring' : 'Session setup'}</span>
        </div>
        <div className="hidden sm:grid sm:grid-cols-6 gap-2">
          {WIZARD_STEPS.map((s) => {
            const isCoopSkipped = isCoopActive && s.step === 4;
            const isActive = currentStep === s.step;
            const isDone = currentStep > s.step && !isCoopSkipped;
            const isLocked =
              isCoopSkipped ||
              (s.step >= 2 && !selectedGame) ||
              (s.step >= 4 && activeSessionPlayers.length === 0);
            return (
              <button
                key={s.step}
                type="button"
                disabled={isLocked}
                onClick={() => {
                  if (!isLocked) navigateToStep(s.step);
                }}
                className={cn(
                  'min-w-[72px] sm:min-w-0 flex-1 p-1.5 sm:p-2.5 rounded-xl border text-left transition-all shrink-0 select-none',
                  isLocked
                    ? 'opacity-40 cursor-not-allowed bg-[var(--card)]/50 border-[var(--line)] text-[var(--muted)]'
                    : 'cursor-pointer',
                  isActive
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)] font-bold shadow-xs border-[var(--accent)]'
                    : isDone
                    ? 'bg-[var(--good-soft)] border-[var(--good)]/30 text-[var(--good)]'
                    : 'bg-[var(--card)] border-[var(--line)] text-[var(--muted)] hover:text-[var(--ink)]'
                )}
                title={isCoopSkipped ? 'Skipped for Co-op games' : undefined}
              >
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span>0{s.step}</span>
                  {isCoopSkipped ? (
                    <span className="text-[9px] uppercase tracking-wider text-[var(--muted)] font-sans">N/A</span>
                  ) : isDone ? (
                    <Check className="w-3.5 h-3.5 text-[var(--good)]" />
                  ) : null}
                </div>
                <p className="font-display font-bold text-xs truncate mt-0.5">
                  {s.title}
                </p>
              </button>
            );
          })}
        </div>

        {/* Active Draft Detected Banner */}
        <AnimatePresence>
          {existingDraft && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="p-4 rounded-2xl bg-amber-500/15 border-2 border-amber-400 shadow-xl flex flex-col sm:flex-row items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="text-3xl shrink-0">📋</span>
                <div className="min-w-0">
                  <h4 className="font-bold text-sm text-[var(--text-primary)]">
                    Unfinished game session found!
                  </h4>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Started at {new Date(existingDraft.sessionStartTime).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })} ({formatTimer(existingDraft.elapsedSeconds)} elapsed) · Currently at Step {existingDraft.currentStep}/6
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto justify-end">
                <Button variant="ghost" size="sm" onClick={handleDiscardDraft}>
                  Discard
                </Button>
                <Button variant="primary" size="sm" onClick={handleRestoreDraft} className="bg-amber-500 text-[#161311] font-bold shadow-md">
                  ▶️ Resume Session
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {unreadableDraft && (
          <div className="p-4 rounded-2xl bg-amber-500/15 border-2 border-amber-400 flex items-center justify-between gap-4">
            <p className="text-sm">A saved draft could not be read. It will be kept until you explicitly discard it.</p>
            <Button variant="ghost" size="sm" onClick={handleDiscardDraft}>Discard unreadable draft</Button>
          </div>
        )}

        {/* Quota Exceeded Warning Banner */}
        {quotaError && (
          <div className="p-3 bg-[var(--bad-soft)] border border-[var(--bad)]/30 rounded-xl text-[var(--bad)] text-xs flex items-center justify-between gap-3 shadow-md">
            <span>⚠️ {quotaError}</span>
            <button
              type="button"
              onClick={() => setQuotaError(null)}
              className="text-[var(--bad)] hover:opacity-80 text-sm font-bold px-1.5 py-0.5 rounded cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {/* Session Companion Bar (shown once game is selected or past Step 1) */}
        {(currentStep > 1 || Boolean(selectedGame)) && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 p-2.5 sm:p-3.5 rounded-2xl bg-[var(--card)] border border-[var(--line)] shadow-xs min-w-0 max-w-full">
          <div className="flex items-center gap-2.5 min-w-0">
            {selectedGame ? (
              <GameCoverImage
                game={selectedGame}
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl border border-[var(--line)] shrink-0"
                fallbackIconSize="text-base"
              />
            ) : (
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[var(--card-2)] flex items-center justify-center text-base sm:text-lg shrink-0">
                🎲
              </div>
            )}
            <div className="min-w-0">
              <span className="text-[10px] uppercase font-bold text-[var(--accent)] tracking-wider block truncate">
                {selectedGame ? selectedGame.name : 'Setting up game session'}
              </span>
              <span className="text-xs text-[var(--muted)] truncate block">
                {location ? `${location} · ` : ''}{formatCount(activeSessionPlayers.length, 'player')}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 max-w-full">
            {/* Live Stopwatch with Pulsing Indicator */}
            <div className="flex items-center gap-1.5 px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-xl bg-[var(--card-2)] border border-[var(--line)]">
              <span
                className={cn(
                  'w-2 h-2 rounded-full',
                  isTimerRunning ? 'bg-[var(--good)] animate-pulse' : 'bg-amber-400'
                )}
              />
              <Clock className="w-3.5 h-3.5 text-[var(--muted)]" />
              <SessionLiveTimer
                sessionStartTime={sessionStartTime}
                isTimerRunning={isTimerRunning}
                pausedDurationMs={pausedDurationMs}
                pauseStartTime={pauseStartTime}
                className="font-mono font-extrabold text-xs sm:text-sm text-[var(--ink)] tabular-nums"
              />
            </div>

            {/* Pause / Resume Button */}
            <Button
              variant={isTimerRunning ? 'secondary' : 'primary'}
              size="sm"
              onClick={handleToggleTimer}
              className="text-xs font-bold"
            >
              {isTimerRunning ? (
                <>
                  <Pause className="w-3.5 h-3.5 mr-1" />
                  Pause
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 mr-1 fill-current" />
                  Resume
                </>
              )}
            </Button>
          </div>
        </div>
        )}

        {/* Rematch Status Banner */}
        <AnimatePresence>
          {rematchBanner && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="p-3 sm:p-3.5 rounded-2xl bg-[var(--card)] border border-[var(--accent)]/40 shadow-xs flex items-center justify-between gap-3 text-xs sm:text-sm"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="p-1.5 rounded-lg bg-[var(--accent)]/15 text-[var(--accent)] shrink-0">
                  <RotateCcw className="w-4 h-4" />
                </span>
                <span className="text-[var(--ink)] font-medium truncate">
                  {rematchBanner.message}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                <button
                  type="button"
                  onClick={() => navigateToStep(3)}
                  className="text-[var(--accent)] hover:bg-[var(--accent-soft)] text-xs font-bold px-2 py-1 rounded-lg transition-colors cursor-pointer"
                >
                  Players
                </button>
                {!rematchBanner.isCoop && (
                  <button
                    type="button"
                    onClick={() => navigateToStep(4)}
                    className="text-[var(--accent)] hover:bg-[var(--accent-soft)] text-xs font-bold px-2 py-1 rounded-lg transition-colors cursor-pointer"
                  >
                    1st Player
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setRematchBanner(null)}
                  className="text-[var(--muted)] hover:text-[var(--ink)] text-xs font-bold px-2 py-1 rounded-lg hover:bg-[var(--card-2)] transition-colors cursor-pointer shrink-0"
                  title="Dismiss banner"
                >
                  Dismiss
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Animated Wizard Step Content */}
        <AnimatePresence mode="wait">
          <motion.div
            key={currentStep}
            initial={{ opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -16 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
          >
            {/* STEP 1: PICK GAME */}
            {currentStep === 1 && (
              <Step1PickGame
                selectedGame={selectedGame}
                selectedGameId={selectedGameId}
                onSelectGameId={handleSelectGameId}
                games={games}
              />
            )}

            {/* STEP 2: SETUP */}
            {currentStep === 2 && (
              <Step2Setup
                datePlayed={datePlayed}
                setDatePlayed={setDatePlayed}
                location={location}
                setLocation={setLocation}
                durationMinutes={durationMinutes}
                setDurationMinutes={handleManualDurationChange}
                sessionStartTime={sessionStartTime}
                isTimerRunning={isTimerRunning}
                pausedDurationMs={pausedDurationMs}
                pauseStartTime={pauseStartTime}
                onToggleTimer={handleToggleTimer}
                onResetTimer={handleResetTimer}
              />
            )}

            {/* STEP 3: PLAYERS */}
            {currentStep === 3 && (
              <Step3Players
                activeSessionPlayers={activeSessionPlayers}
                latestSession={latestSession}
                lastSessionPlayers={lastSessionPlayers}
                onCopyPreviousSessionPlayers={handleCopyPreviousSessionPlayers}
                allAvailablePlayers={allAvailablePlayers}
                selectedPlayerIds={selectedPlayerIds}
                onTogglePlayer={handleTogglePlayer}
                onClearSelection={() => setSelectedPlayerIds([])}
                newGuestName={newGuestName}
                setNewGuestName={setNewGuestName}
                saveGuestToVault={saveGuestToVault}
                setSaveGuestToVault={setSaveGuestToVault}
                onAddGuestPlayer={handleAddGuestPlayer}
              />
            )}

            {/* STEP 4: WHO GOES FIRST? */}
            {currentStep === 4 && (
              <Step4FirstPlayer
                activeSessionPlayers={activeSessionPlayers}
                firstPlayerId={firstPlayerId}
                setFirstPlayerId={setFirstPlayerId}
                setFirstPlayerMethod={setFirstPlayerMethod}
                onBackToStep3={() => setCurrentStep(3)}
              />
            )}

            {/* STEP 5: SCORE ENTRY */}
            {currentStep === 5 && (
              <Step5Scoring
                gameScoringMode={activeScoringMode}
                onSetGameScoringMode={handleSetGameScoringMode}
                lowScoreWins={lowScoreWins}
                setLowScoreWins={handleSetLowScoreWins}
                scoringMode={scoringMode}
                setScoringMode={setScoringMode}
                scoringTemplate={scoringTemplate}
                coopOutcome={coopOutcome}
                onSetCoopOutcome={setCoopOutcome}
                logTeamScore={logTeamScore}
                setLogTeamScore={setLogTeamScore}
                teamScore={teamScore}
                setTeamScore={setTeamScore}
                activeSessionPlayers={activeSessionPlayers}
                breakdownsByPlayerId={breakdownsByPlayerId}
                onScoresUpdate={handleScoresUpdate}
                computedPlayerScores={computedPlayerScores}
                allAvailablePlayers={allAvailablePlayers}
                onScoreChange={handleScoreChange}
                manualWinnerIds={manualWinnerIds}
                onToggleManualWinner={handleToggleManualWinner}
                onSelectTieBreakerWinner={handleSelectTieBreakerWinner}
              />
            )}

            {/* STEP 6: MEMORIES & SUMMARY */}
            {currentStep === 6 && (
              <Step6Memories
                photos={photos}
                onPhotoUpload={handlePhotoUpload}
                onRemovePhoto={(idx) => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                notes={notes}
                setNotes={setNotes}
                selectedGame={selectedGame}
                datePlayed={datePlayed}
                durationMinutes={durationMinutes}
                location={location}
                firstPlayerId={firstPlayerId}
                allAvailablePlayers={allAvailablePlayers}
                activeSessionPlayers={activeSessionPlayers}
                computedPlayerScores={computedPlayerScores}
                scoringMode={activeScoringMode}
              />
            )}
          </motion.div>
        </AnimatePresence>

        {/* Bottom Wizard Navigation Controls */}
        <div className="flex items-center justify-between gap-2 pt-2 min-w-0 max-w-full">
          <Button
            variant="secondary"
            disabled={currentStep === 1}
            onClick={() =>
              navigateToStep(isCoopActive && currentStep === 5 ? 3 : Math.max(1, currentStep - 1))
            }
          >
            <ArrowLeft className="w-4 h-4" />
            Previous Step
          </Button>

          {currentStep < 6 ? (
            <Button
              variant="primary"
              disabled={
                (currentStep === 1 && !selectedGame) ||
                (currentStep === 3 && activeSessionPlayers.length === 0)
              }
              onClick={() =>
                navigateToStep(isCoopActive && currentStep === 3 ? 5 : Math.min(6, currentStep + 1))
              }
            >
              Next Step
              <ArrowRight className="w-4 h-4" />
            </Button>
          ) : (
            <Button
              variant="primary"
              size="lg"
              isLoading={isSaving}
              onClick={handleSaveSession}
            >
              <Check className="w-5 h-5" />
              Save Play Session
            </Button>
          )}
        </div>

        {/* Active Draft Overwrite Confirmation Modal for Rematch */}
        <ConfirmModal
          isOpen={isConfirmOverwriteOpen}
          title="Discard Active Draft?"
          message="You have an unfinished game session in progress. Starting a rematch will discard the active draft. Do you want to proceed?"
          confirmLabel="Discard & Rematch"
          cancelLabel="Keep Active Draft"
          variant="warning"
          onConfirm={handleConfirmDiscardActiveDraft}
          onCancel={handleCancelRematch}
        />
      </div>
    </PageTransition>
  );
};

export default NewSessionPage;
