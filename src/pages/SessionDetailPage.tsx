import React, { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate, useLocation, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Clock,
  MapPin,
  Crown,
  Sparkles,
  Trash2,
  Edit3,
  Maximize2,
  Plus,
  UserCheck,
  Check,
  X,
  Trophy,
  RotateCcw,
  ImageOff,
  Share2,
  Scale,
} from 'lucide-react';
import { PageTransition } from '../components/layout/PageTransition';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { Input } from '../components/ui/Input';
import { PlayerAvatar } from '../components/player/PlayerAvatar';
import { GameCoverImage } from '../components/game/GameCoverImage';
import { useGameStore } from '../store/useGameStore';
import { useSessionStore } from '../store/useSessionStore';
import { usePlayerStore } from '../store/usePlayerStore';
import { useResolvedMedia } from '../hooks/useResolvedMedia';

const SessionShareModal = React.lazy(() =>
  import('../components/session/SessionShareModal').then((m) => ({ default: m.SessionShareModal }))
);

const SessionGalleryPhoto: React.FC<{
  photo: string;
  index: number;
  onClick: () => void;
}> = ({ photo, index, onClick }) => {
  const resolved = useResolvedMedia(photo);
  const [imgError, setImgError] = useState(false);

  return (
    <button
      type="button"
      onClick={onClick}
      className="group relative aspect-video rounded-2xl overflow-hidden border border-[var(--border-subtle)] cursor-pointer bg-[var(--card-2)]"
    >
      {resolved && !imgError ? (
        <img
          src={resolved}
          alt={`Session memory ${index + 1}`}
          loading="lazy"
          decoding="async"
          onError={() => setImgError(true)}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center p-3 text-xs text-[var(--muted)]">
          <ImageOff className="w-5 h-5 mb-1 opacity-50" />
          <span>Photo unavailable</span>
        </div>
      )}
      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
        <Maximize2 className="w-5 h-5 text-white" />
      </div>
    </button>
  );
};

const FullscreenPhotoModalContent: React.FC<{ photo: string }> = ({ photo }) => {
  const resolved = useResolvedMedia(photo);
  const [imgError, setImgError] = useState(false);

  if (!resolved || imgError) {
    return (
      <div className="h-64 flex flex-col items-center justify-center text-sm text-[var(--text-secondary)]">
        <ImageOff className="w-8 h-8 mb-2 opacity-50" />
        <span>Photo unavailable or removed from device</span>
      </div>
    );
  }
  return (
    <img
      src={resolved}
      alt="Fullscreen session memory"
      onError={() => setImgError(true)}
      className="w-full max-h-[75vh] object-contain rounded-xl mx-auto"
    />
  );
};
import {
  FIRST_PLAYER_METHOD_LABELS,
  formatDate,
  formatDuration,
  formatNumber,
  formatCount,
  isCoopSession as resolveIsCoopSession,
  isWinOnlySession,
} from '../lib/utils';
import { PlayerScore, Player, GameScoringMode } from '../types';
import { ScoringSheetMatrix } from '../components/session/ScoringSheetMatrix';
import { LocationSelector } from '../components/session/LocationSelector';
import { getScoringTemplateForGame, ScoringCategory } from '../lib/scoringPresets';
import { isSessionShareable } from '../lib/sessionShareEligibility';
import {
  getTiedLeadingPlayers,
  isPendingPointsResult,
  normalizeSessionResult,
  resolveSessionLowestScoreWins,
  resolveSessionTeamScore,
} from '../lib/sessionResults';
import { cn } from '../components/ui/cn';

interface EditablePlayerRow {
  playerId: string;
  playerName: string;
  score: string;
  isWinner: boolean;
  isFirstPlayer: boolean;
}

function toDatetimeLocal(isoString?: string): string {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const SessionDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const routerLocation = useLocation();
  const justSavedFromNav = Boolean(
    (routerLocation.state as { justSaved?: boolean } | null)?.justSaved
  );

  const session = useSessionStore((s) => s.sessions.find((x) => x.id === id));
  const updateSession = useSessionStore((s) => s.updateSession);
  const deleteSession = useSessionStore((s) => s.deleteSession);
  const savedPlayers = usePlayerStore((s) => s.players);
  const games = useGameStore((s) => s.games);

  const game = React.useMemo(
    () => (session?.gameId ? games.find((g) => g.id === session.gameId) : undefined),
    [games, session?.gameId]
  );
  const gameExists = Boolean(session?.gameId && games.some((g) => g.id === session.gameId));

  const [showPostSaveBar, setShowPostSaveBar] = useState<boolean>(justSavedFromNav);
  const [fullscreenPhoto, setFullscreenPhoto] = useState<string | null>(null);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);

  // Show Post-Save Action Bar once when arriving directly from a fresh session save
  useEffect(() => {
    if (justSavedFromNav) {
      setShowPostSaveBar(true);
      navigate(routerLocation.pathname, { replace: true, state: {} });
    }
  }, [justSavedFromNav, navigate, routerLocation.pathname]);

  // Edit Modal State
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editDatetime, setEditDatetime] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editDuration, setEditDuration] = useState('60');
  const [editTeamScore, setEditTeamScore] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editPlayers, setEditPlayers] = useState<EditablePlayerRow[]>([]);
  const [addPlayerSelectId, setAddPlayerSelectId] = useState('');
  const [editBreakdowns, setEditBreakdowns] = useState<Record<string, Record<string, number>>>({});
  const [editSheetCategories, setEditSheetCategories] = useState<ScoringCategory[]>([]);
  const [editScoreMode, setEditScoreMode] = useState<'quick' | 'detailed'>('quick');
  const [editLowScoreWins, setEditLowScoreWins] = useState(false);
  const [editScoringMode, setEditScoringMode] = useState<GameScoringMode>('points');
  const [editTieBreakerWinnerId, setEditTieBreakerWinnerId] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const editScoreInputRefs = useRef<Array<HTMLInputElement | null>>([]);

  const displayGameName = game?.name || session?.gameName || '';
  const displayGameCover = game
    ? {
        ...game,
        name: displayGameName,
        thumbnail: game.thumbnail || session?.gameThumbnail,
      }
    : {
        name: session?.gameName || 'Board Game',
        thumbnail: session?.gameThumbnail,
      };

  const scoringTemplate = React.useMemo(
    () => getScoringTemplateForGame(displayGameName || session?.gameName),
    [displayGameName, session?.gameName]
  );
  const isCoopSession = resolveIsCoopSession(session, game);
  const isWinOnly = isWinOnlySession(session, game);

  const hasBreakdown = React.useMemo(() => {
    return (
      session?.players.some(
        (p) => p.scoreBreakdown && Object.keys(p.scoreBreakdown).length > 0
      ) ?? false
    );
  }, [session?.players]);

  const breakdownCategories = React.useMemo(() => {
    if (!session || !hasBreakdown) return [];
    const catMap = new Map<string, ScoringCategory>();

    // A recorded sheet is immutable: display its categories before live templates.
    (session.scoringSheetSnapshot?.categories || scoringTemplate.categories)
      .forEach((c) => catMap.set(c.id, c));

    // Add any extra custom category found in players' scoreBreakdowns
    session.players.forEach((p) => {
      if (p.scoreBreakdown) {
        Object.keys(p.scoreBreakdown).forEach((k) => {
          if (!catMap.has(k)) {
            catMap.set(k, {
              id: k,
              name: k.replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase()),
              icon: '✨',
              multiplier: 1,
            });
          }
        });
      }
    });

    return Array.from(catMap.values()).filter((cat) => {
      return (
        session.players.some(
          (p) =>
            typeof p.scoreBreakdown?.[cat.id] === 'number' &&
            p.scoreBreakdown?.[cat.id] !== 0
        ) || (session.scoringSheetSnapshot?.categories || scoringTemplate.categories)
          .some((templateCategory) => templateCategory.id === cat.id)
      );
    });
  }, [session, hasBreakdown, scoringTemplate]);

  const playersById = React.useMemo(
    () => Object.fromEntries(savedPlayers.map((p) => [p.id, p])),
    [savedPlayers]
  );

  const editPlayersIdsKey = React.useMemo(
    () => editPlayers.map((p) => `${p.playerId}:${p.playerName}`).join('|'),
    [editPlayers]
  );

  const matrixPlayers = React.useMemo(
    () =>
      editPlayers.map((ep) => {
        const sp = playersById[ep.playerId];
        return (
          sp || {
            id: ep.playerId,
            name: ep.playerName,
            avatar: '🎲',
            color: '#f97316',
            createdAt: '2026-01-01T00:00:00.000Z',
          }
        );
      }),
    [editPlayersIdsKey, playersById]
  );

  const editParsedScorePlayers = React.useMemo(
    () =>
      editPlayers.map((p) => {
        const trimmed = p.score.trim();
        const num = trimmed === '' || trimmed === '-' ? undefined : Number(trimmed);
        const finiteNum = num !== undefined && Number.isFinite(num) ? num : undefined;
        return { playerId: p.playerId, playerName: p.playerName, score: finiteNum, isWinner: false };
      }),
    [editPlayers]
  );

  const editTiedLeaders = React.useMemo(
    () =>
      editScoringMode === 'points'
        ? getTiedLeadingPlayers(editParsedScorePlayers, editLowScoreWins)
        : null,
    [editScoringMode, editParsedScorePlayers, editLowScoreWins]
  );

  // Automatically clear tie-breaker selection if edited scores break the leading tie
  useEffect(() => {
    if (
      editTieBreakerWinnerId &&
      (!editTiedLeaders ||
        !editTiedLeaders.tiedPlayers.some((tp) => tp.playerId === editTieBreakerWinnerId))
    ) {
      setEditTieBreakerWinnerId(null);
    }
  }, [editTieBreakerWinnerId, editTiedLeaders]);

  const editPointsWinnerIds = React.useMemo(() => {
    if (editScoringMode !== 'points') return null;
    const normalized = normalizeSessionResult({
      mode: 'points',
      players: editParsedScorePlayers,
      winnerIds: editTieBreakerWinnerId ? [editTieBreakerWinnerId] : [],
      lowestScoreWins: editLowScoreWins,
    });
    return new Set(normalized.winnerIds);
  }, [editScoringMode, editParsedScorePlayers, editTieBreakerWinnerId, editLowScoreWins]);

  const handleScoresUpdate = React.useCallback(
    (
      totals: Record<string, number>,
      breakdowns: Record<string, Record<string, number>>,
      categories: ScoringCategory[]
    ) => {
      setEditBreakdowns(breakdowns);
      setEditSheetCategories(categories);
      setEditPlayers((prev) => {
        let hasChanges = false;
        const next = prev.map((p) => {
          const newScore = totals[p.playerId] !== undefined ? String(totals[p.playerId]) : p.score;
          if (newScore !== p.score) {
            hasChanges = true;
            return { ...p, score: newScore };
          }
          return p;
        });
        return hasChanges ? next : prev;
      });
    },
    []
  );

  if (!session) {
    return (
      <PageTransition>
        <Card className="p-8 text-center space-y-4 max-w-md mx-auto">
          <h1 className="font-display font-bold text-2xl text-[var(--text-primary)]">
            Session Not Found
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            This session may have been deleted or does not exist.
          </p>
          <Link
            to="/sessions"
            className="inline-flex items-center justify-center whitespace-nowrap shrink-0 transition-transform duration-150 ease-out cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] select-none hover:scale-[1.015] active:scale-[0.96] bg-[var(--accent)] text-[var(--accent-ink)] shadow-md shadow-[var(--accent)]/20 hover:brightness-105 active:brightness-95 font-bold min-h-[42px] px-4 py-2 text-sm rounded-xl gap-2"
          >
            Back to Sessions
          </Link>
        </Card>
      </PageTransition>
    );
  }

  const firstPlayer = session.players?.find(
    (p) => p.playerId === session.firstPlayerId
  );

  const sessionLowScoreWins = resolveSessionLowestScoreWins(session, game);
  const resolvedTeamScore = isCoopSession ? resolveSessionTeamScore(session) : undefined;
  const isResultPending = isPendingPointsResult(session);
  const canShare = isSessionShareable(session, game);

  const canonicalWinnerIds = Array.isArray(session.winnerIds)
    ? new Set(session.winnerIds)
    : undefined;
  const isCanonicalWinner = (playerId: string, legacyWinner: boolean) =>
    canonicalWinnerIds ? canonicalWinnerIds.has(playerId) : legacyWinner;

  const sortedResults = [...(session.players || [])].sort((a, b) => {
    const rankA = typeof a.rank === 'number' && a.rank > 0 ? a.rank : undefined;
    const rankB = typeof b.rank === 'number' && b.rank > 0 ? b.rank : undefined;
    if (rankA !== undefined && rankB !== undefined && rankA !== rankB) {
      return rankA - rankB;
    }
    const winA = isCanonicalWinner(a.playerId, Boolean(a.isWinner || session.winnerId === a.playerId));
    const winB = isCanonicalWinner(b.playerId, Boolean(b.isWinner || session.winnerId === b.playerId));
    if (winA && !winB) return -1;
    if (!winA && winB) return 1;
    if (typeof a.score === 'number' && typeof b.score === 'number' && a.score !== b.score) {
      return sessionLowScoreWins ? a.score - b.score : b.score - a.score;
    }
    return (rankA ?? 99) - (rankB ?? 99);
  });

  // Open Edit Modal with full state initialized
  const handleOpenEdit = () => {
    setEditError(null);
    setEditDatetime(toDatetimeLocal(session.datePlayed));
    setEditLocation(session.location || '');
    setEditDuration(session.durationMinutes === undefined ? '' : String(session.durationMinutes));
    setEditTeamScore(resolvedTeamScore === undefined ? '' : String(resolvedTeamScore));
    setEditNotes(session.notes || '');

    const canonicalWinnerIds = Array.isArray(session.winnerIds)
      ? new Set(session.winnerIds)
      : undefined;
    const rows: EditablePlayerRow[] = (session.players || []).map((p) => ({
      playerId: p.playerId,
      playerName: playersById[p.playerId]?.name || p.playerName,
      score: typeof p.score === 'number' ? String(p.score) : '',
      isWinner: canonicalWinnerIds
        ? canonicalWinnerIds.has(p.playerId)
        : Boolean(p.isWinner || session.winnerId === p.playerId),
      isFirstPlayer: session.firstPlayerId === p.playerId,
    }));

    setEditPlayers(rows);
    setAddPlayerSelectId('');

    const initialBreakdowns: Record<string, Record<string, number>> = {};
    (session.players || []).forEach((p) => {
      if (p.scoreBreakdown) {
        initialBreakdowns[p.playerId] = { ...p.scoreBreakdown };
      }
    });
    setEditBreakdowns(initialBreakdowns);
    setEditSheetCategories(
      session.scoringSheetSnapshot?.categories ||
      (hasBreakdown ? breakdownCategories : [])
    );
    setEditScoreMode(hasBreakdown ? 'detailed' : 'quick');

    setEditLowScoreWins(sessionLowScoreWins);

    const initialMode: GameScoringMode =
      session.scoringMode ||
      (resolveIsCoopSession(session, game) ? 'coop' : isWinOnlySession(session, game) ? 'win_only' : 'points');
    setEditScoringMode(initialMode);

    // Pre-populate tie-breaker winner if the saved session broke a leading score tie
    if (initialMode === 'points') {
      const scoredRows: PlayerScore[] = rows.map((r) => {
        const num = r.score.trim() === '' ? undefined : Number(r.score.trim());
        return {
          playerId: r.playerId,
          playerName: r.playerName,
          score: num !== undefined && Number.isFinite(num) ? num : undefined,
          isWinner: r.isWinner,
        };
      });
      const initialTie = getTiedLeadingPlayers(scoredRows, sessionLowScoreWins);
      const currentWinners = rows.filter((r) => r.isWinner).map((r) => r.playerId);
      if (
        initialTie &&
        currentWinners.length === 1 &&
        initialTie.tiedPlayers.some((tp) => tp.playerId === currentWinners[0])
      ) {
        setEditTieBreakerWinnerId(currentWinners[0]);
      } else {
        setEditTieBreakerWinnerId(null);
      }
    } else {
      setEditTieBreakerWinnerId(null);
    }

    setIsEditOpen(true);
  };

  // Toggle winner for a player (or team win/loss for co-op sessions)
  const handleToggleWinner = (playerId: string) => {
    setEditPlayers((prev) => {
      if (editScoringMode === 'coop') {
        const nextWin = !prev.some((p) => p.isWinner);
        return prev.map((p) => ({ ...p, isWinner: nextWin }));
      }
      return prev.map((p) =>
        p.playerId === playerId ? { ...p, isWinner: !p.isWinner } : p
      );
    });
  };

  // Set exclusive first player
  const handleSetFirstPlayer = (playerId: string) => {
    setEditPlayers((prev) =>
      prev.map((p) => ({
        ...p,
        isFirstPlayer: p.playerId === playerId ? !p.isFirstPlayer : false,
      }))
    );
  };

  // Change a player's score
  const handleScoreChange = (playerId: string, scoreVal: string) => {
    if (scoreVal !== '' && scoreVal !== '-' && !/^-?\d*$/.test(scoreVal)) {
      return;
    }
    setEditPlayers((prev) =>
      prev.map((p) => (p.playerId === playerId ? { ...p, score: scoreVal } : p))
    );
  };

  // Toggle positive/negative sign for a player's score
  const handleToggleScoreSign = (playerId: string) => {
    setEditPlayers((prev) =>
      prev.map((p) => {
        if (p.playerId !== playerId) return p;
        const current = p.score.trim();
        if (current === '' || current === '0') {
          return { ...p, score: '-' };
        }
        if (current.startsWith('-')) {
          return { ...p, score: current.slice(1) };
        }
        return { ...p, score: '-' + current };
      })
    );
  };

  // Remove player from session
  const handleRemovePlayer = (playerId: string) => {
    setEditPlayers((prev) => prev.filter((p) => p.playerId !== playerId));
  };

  // Add new player to session
  const handleAddPlayer = () => {
    if (!addPlayerSelectId) return;
    const playerToAdd = savedPlayers.find((p) => p.id === addPlayerSelectId);
    if (!playerToAdd) return;

    if (editPlayers.some((p) => p.playerId === playerToAdd.id)) return;

    setEditPlayers((prev) => [
      ...prev,
      {
        playerId: playerToAdd.id,
        playerName: playerToAdd.name,
        score: '',
        isWinner: false,
        isFirstPlayer: false,
      },
    ]);
    setAddPlayerSelectId('');
  };

  // Save through the same normalizer used by the creation wizard.
  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    setEditError(null);
    const rawPlayers: PlayerScore[] = editPlayers.map((p) => {
      const trimmedScore = p.score.trim();
      const parsedScore = trimmedScore === '' || trimmedScore === '-' ? undefined : Number(trimmedScore);
      const numericScore = parsedScore !== undefined && Number.isFinite(parsedScore) ? parsedScore : undefined;
      const breakdown = editBreakdowns[p.playerId];
      return {
        playerId: p.playerId,
        playerName: playersById[p.playerId]?.name || p.playerName,
        score: editScoringMode === 'points' ? numericScore : undefined,
        isWinner: p.isWinner,
        scoreBreakdown: editScoringMode === 'points' && breakdown && Object.values(breakdown).some((value) => value !== 0)
          ? breakdown : undefined,
      };
    });
    const normalized = normalizeSessionResult({
      mode: editScoringMode,
      players: rawPlayers,
      winnerIds:
        editScoringMode === 'points'
          ? editTieBreakerWinnerId
            ? [editTieBreakerWinnerId]
            : []
          : editPlayers.filter((p) => p.isWinner).map((p) => p.playerId),
      lowestScoreWins: editLowScoreWins,
      coopOutcome: editPlayers.some((p) => p.isWinner) ? 'won' : 'lost',
    });
    if (normalized.errors.length > 0) {
      setEditError(normalized.errors[0]);
      return;
    }
    const durationText = editDuration.trim();
    const durationMinutes = durationText === '' ? undefined : Number(durationText);
    if (durationMinutes !== undefined && (!Number.isFinite(durationMinutes) || durationMinutes < 0)) {
      setEditError('Duration must be a non-negative number of minutes or left blank.');
      return;
    }
    const teamScoreText = editTeamScore.trim();
    const teamScore = teamScoreText === '' ? undefined : Number(teamScoreText);
    if (teamScore !== undefined && (!Number.isFinite(teamScore))) {
      setEditError('Team score must be a finite number or left blank.');
      return;
    }
    const activeFirstPlayer = editPlayers.find((p) => p.isFirstPlayer);
    const categories = editSheetCategories.length > 0 ? editSheetCategories : breakdownCategories;
    const hasResolvedOutcome =
      editScoringMode === 'coop' ||
      (editScoringMode === 'win_only' && normalized.winnerIds.length > 0) ||
      (editScoringMode === 'points' &&
        (normalized.winnerIds.length > 0 ||
          normalized.players.some((p) => typeof p.score === 'number' && Number.isFinite(p.score))));
    const nextStatus =
      (session.status === 'draft' || session.status === 'in_progress') && hasResolvedOutcome
        ? 'completed'
        : session.status;

    updateSession(session.id, {
      status: nextStatus,
      datePlayed: editDatetime ? new Date(editDatetime).toISOString() : session.datePlayed,
      location: editLocation.trim() || undefined,
      durationMinutes,
      notes: editNotes.trim() || undefined,
      players: normalized.players,
      winnerIds: normalized.winnerIds,
      winnerId: normalized.winnerId,
      lowestScoreWins: normalized.lowestScoreWins,
      teamScore: editScoringMode === 'coop' ? teamScore : undefined,
      scoringSheetSnapshot: editScoreMode === 'detailed' && categories.length > 0 ? {
        templateName: session.scoringSheetSnapshot?.templateName || scoringTemplate.displayName,
        formulaVersion: 1,
        categories: categories.map(({ id, name, description, icon, multiplier }) => ({ id, name, description, icon, multiplier })),
      } : undefined,
      firstPlayerId: editScoringMode === 'coop' ? undefined : activeFirstPlayer?.playerId,
      isCoop: editScoringMode === 'coop',
      scoringMode: editScoringMode,
      coopOutcome: normalized.coopOutcome,
    });
    setIsEditOpen(false);
  };

  const handleConfirmDelete = () => {
    if (!session) return;
    const sessionId = session.id;
    setIsDeleteConfirmOpen(false);
    deleteSession(sessionId);
    navigate('/sessions', { replace: true });
  };

  const handleRematch = () => {
    if (!session || !gameExists) return;
    navigate('/sessions/new', {
      state: { rematchSession: session },
    });
  };

  const availablePlayersToAdd = savedPlayers.filter(
    (p) => !editPlayers.some((ep) => ep.playerId === p.id)
  );

  return (
    <PageTransition>
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Navigation Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <Link
            to="/sessions"
            className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Sessions
          </Link>

          <div className="flex items-center gap-2 flex-wrap">
            <Button
              variant="primary"
              size="sm"
              onClick={handleRematch}
              disabled={!gameExists}
              className="bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] shadow-md shadow-[var(--accent-glow)] font-bold text-xs sm:text-sm min-h-[40px] px-3 disabled:opacity-50 disabled:cursor-not-allowed"
              title={gameExists ? "Jump straight to scoring a rematch with same game, players, and venue" : "Game is no longer in your collection"}
            >
              <RotateCcw className="w-3.5 h-3.5 sm:w-4 sm:h-4 mr-1 sm:mr-1.5" />
              Rematch
            </Button>
            {canShare && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setIsShareModalOpen(true)}
                className="text-xs sm:text-sm min-h-[40px] px-3 border border-[var(--border-subtle)] font-medium"
                title="Generate shareable session card image"
              >
                <Share2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 mr-1 sm:mr-1.5 text-[var(--accent)]" />
                Share Card
              </Button>
            )}
            <Button variant="secondary" size="sm" onClick={handleOpenEdit} className="text-xs sm:text-sm min-h-[40px] px-2.5 sm:px-3">
              <Edit3 className="w-3.5 h-3.5 sm:w-4 sm:h-4 mr-1 sm:mr-1.5 text-[var(--accent-neon)]" />
              Edit
            </Button>
            <Button variant="danger" size="sm" onClick={() => setIsDeleteConfirmOpen(true)} className="text-xs sm:text-sm min-h-[40px] px-2.5 sm:px-3">
              <Trash2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 mr-1 sm:mr-1.5" />
              Delete
            </Button>
          </div>
        </div>

        {/* Post-Save Quick Action Bar (shown immediately after logging a fresh session) */}
        {showPostSaveBar && (canShare || gameExists) && (
          <div className="rounded-2xl p-4 sm:p-5 bg-[var(--card)] border-2 border-[var(--accent)]/40 shadow-lg space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-xl bg-[var(--good-soft)] text-[var(--good)] flex items-center justify-center shrink-0">
                  <Check className="w-4 h-4 stroke-[3]" />
                </span>
                <div className="min-w-0">
                  <p className="font-display font-extrabold text-sm sm:text-base text-[var(--ink)]">
                    Session Saved!
                  </p>
                  <p className="text-xs text-[var(--muted)] truncate">
                    {displayGameName} logged — print the chronicle or jump straight into a rematch.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPostSaveBar(false)}
                aria-label="Dismiss saved session actions"
                className="p-1.5 rounded-lg text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--card-2)] transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {canShare && (
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => setIsShareModalOpen(true)}
                  className="w-full min-h-[44px] font-bold text-xs sm:text-sm"
                >
                  <Share2 className="w-4 h-4 mr-1.5" />
                  The Table Chronicle
                </Button>
              )}
              {gameExists && (
                <Button
                  variant={canShare ? 'secondary' : 'primary'}
                  size="md"
                  onClick={handleRematch}
                  className="w-full min-h-[44px] font-bold text-xs sm:text-sm"
                >
                  <RotateCcw className="w-4 h-4 mr-1.5 text-[var(--accent)]" />
                  Rematch
                </Button>
              )}
            </div>
          </div>
        )}

        {/* Hero Banner */}
        <div className="rounded-3xl overflow-hidden bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center gap-6 shadow-2xl">
          <Link to={`/collection/${session.gameId}`} className="shrink-0">
            <GameCoverImage
              game={displayGameCover}
              className="w-24 h-32 rounded-2xl border border-[var(--border-subtle)] hover:scale-105 transition-transform shadow-md"
              fallbackIconSize="text-3xl"
            />
          </Link>

          <div className="space-y-3 flex-1 min-w-0">
            <div className="flex items-center gap-3 flex-wrap">
              <Link
                to={`/collection/${session.gameId}`}
                className="font-display font-extrabold text-2xl sm:text-3xl text-[var(--text-primary)] hover:text-[var(--accent-neon)] transition-colors block truncate"
              >
                {displayGameName}
              </Link>
              <span className={cn(
                'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold',
                isResultPending
                  ? 'bg-[var(--warn-soft)] text-[var(--warn)] border border-[var(--warn)]/30'
                  : 'bg-[var(--good-soft)] text-[var(--good)]'
              )}>
                <Check className="w-3.5 h-3.5 stroke-[3]" />
                {isResultPending ? 'Result Pending' : 'Completed'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm text-[var(--text-secondary)] tabular-nums">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-[var(--accent-neon)]" />
                {formatDate(session.datePlayed)}
              </span>
              {typeof session.durationMinutes === 'number' && (
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-[var(--accent-secondary)]" />
                  {formatDuration(session.durationMinutes)}
                </span>
              )}
              {session.location && (
                <span className="inline-flex items-center gap-1.5 truncate max-w-[240px]">
                  <MapPin className="w-4 h-4 text-rose-400 shrink-0" />
                  <span className="truncate">{session.location}</span>
                </span>
              )}
            </div>

            {firstPlayer && (
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
                <Sparkles className="w-3.5 h-3.5 text-[var(--accent-secondary)]" />
                <span>
                  First player:{' '}
                  <strong className="text-[var(--text-primary)] font-bold">
                    {playersById[firstPlayer.playerId]?.name || firstPlayer.playerName}
                  </strong>{' '}
                  ({FIRST_PLAYER_METHOD_LABELS[session.firstPlayerMethod] ||
                    session.firstPlayerMethod})
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Player Results Table */}
        <Card className="p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-display font-bold text-xl text-[var(--text-primary)]">
                Leaderboard &amp; Rankings
              </h2>
              {isCoopSession && typeof resolvedTeamScore === 'number' && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--good-soft)] border border-[var(--good)]/30 text-[var(--good)] text-xs font-bold tabular-nums">
                  Team Score: {formatNumber(resolvedTeamScore)}
                </span>
              )}
            </div>
            <Button variant="ghost" size="sm" onClick={handleOpenEdit}>
              <Edit3 className="w-3.5 h-3.5 mr-1" />
              Edit Scores &amp; Winner
            </Button>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-[var(--border-subtle)]">
            <table className="w-full text-left text-sm">
              <thead className="bg-[var(--bg-elevated)] text-xs text-[var(--text-secondary)]">
                <tr>
                  <th className="py-3.5 px-4 font-semibold">Rank</th>
                  <th className="py-3.5 px-4 font-semibold">Player</th>
                  <th className="py-3.5 px-4 font-semibold text-right">Score</th>
                  <th className="py-3.5 px-4 font-semibold text-right">Outcome</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] bg-[var(--bg-surface)] tabular-nums">
                {sortedResults.map((entry) => {
                  const savedPlayer = playersById[entry.playerId];
                  const isWin = isCanonicalWinner(
                    entry.playerId,
                    Boolean(entry.isWinner || session.winnerId === entry.playerId)
                  );

                  return (
                    <tr
                      key={entry.playerId}
                      className={isWin ? (isCoopSession ? 'bg-[var(--good-soft)]' : 'bg-amber-500/[0.08]') : ''}
                    >
                      <td className="py-3.5 px-4 font-mono font-bold text-[var(--text-secondary)]">
                        {isCoopSession ? '🤝' : entry.rank ? `#${entry.rank}` : '—'}
                      </td>
                      <td className="py-3.5 px-4">
                        <Link
                          to={`/players/${entry.playerId}`}
                          className="inline-flex items-center gap-2.5 font-display font-bold text-[var(--text-primary)] hover:text-[var(--accent-neon)] transition-colors"
                        >
                          <PlayerAvatar
                            player={savedPlayer}
                            name={savedPlayer?.name || entry.playerName}
                            size="sm"
                          />
                          <span>{savedPlayer?.name || entry.playerName}</span>
                        </Link>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-base text-[var(--text-primary)]">
                        {!isWinOnly && typeof entry.score === 'number' ? formatNumber(entry.score) : '—'}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        {isWin ? (
                          isCoopSession ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--good-soft)] text-[var(--good)] text-xs font-bold">
                              <span>🤝</span>
                              Team Win
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#E5734F]/20 border border-[#E5734F]/40 text-[#E5734F] text-xs font-bold">
                              <Crown className="w-3.5 h-3.5 fill-[#E5734F] text-[#E5734F]" />
                              Winner
                            </span>
                          )
                        ) : isCoopSession ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--bad-soft)] text-[var(--bad)] text-xs font-bold">
                            <span>💀</span>
                            Team Defeat
                          </span>
                        ) : (
                          <span className="text-xs text-[var(--text-secondary)]">Played</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>

        {/* Scoring Breakdown Details */}
        {hasBreakdown && breakdownCategories.length > 0 && (
          <Card className="p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-xl shadow-inner">
                  📊
                </div>
                <div>
                  <h2 className="font-display font-bold text-xl text-[var(--text-primary)]">
                    Scoring Breakdown Details
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {session.scoringSheetSnapshot?.templateName || scoringTemplate.displayName} · Detailed category score analysis
                  </p>
                </div>
              </div>
              <span className="text-xs font-mono px-3 py-1 rounded-xl bg-[var(--bg-elevated)] text-[var(--accent-neon)] border border-[var(--border-subtle)] w-fit">
                {formatNumber(breakdownCategories.length)} Categories
              </span>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[var(--bg-elevated)] border-b border-[var(--border-subtle)]">
                    <th className="py-3 px-4 font-bold text-[var(--text-secondary)] min-w-[200px]">
                      Scoring Category
                    </th>
                    {session.players.map((p) => {
                      const savedPlayer = playersById[p.playerId];
                      const isLeader = isCoopSession ? false : isCanonicalWinner(
                        p.playerId,
                        Boolean(p.isWinner || session.winnerId === p.playerId)
                      );
                      return (
                        <th
                          key={p.playerId}
                          className={cn(
                            'py-3 px-3 text-center min-w-[110px] transition-colors',
                            isLeader && 'bg-amber-500/10'
                          )}
                        >
                          <div className="flex flex-col items-center gap-1">
                            <PlayerAvatar player={savedPlayer} name={savedPlayer?.name || p.playerName} size="sm" />
                            <span className="font-bold text-[var(--text-primary)] truncate max-w-[90px]">
                              {savedPlayer?.name || p.playerName}
                            </span>
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] tabular-nums">
                  {breakdownCategories.map((cat) => {
                    const scoresInCat = session.players.map((p) => p.scoreBreakdown?.[cat.id] ?? 0);
                    const maxScoreInCat = Math.max(...scoresInCat);
                    const isPenalty = (cat.multiplier ?? 1) < 0;

                    return (
                      <tr key={cat.id} className="hover:bg-white/[0.02] transition-colors">
                        <td className="py-2.5 px-4 font-medium text-[var(--text-primary)]">
                          <div className="flex items-center gap-2">
                            <span className="text-base leading-none">{cat.icon || '🎲'}</span>
                            <span>{cat.name}</span>
                            {isPenalty && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--bad-soft)] text-[var(--bad)] font-bold shrink-0">
                                - penalty
                              </span>
                            )}
                          </div>
                        </td>
                        {session.players.map((p) => {
                          const val = p.scoreBreakdown?.[cat.id];
                          const numVal = typeof val === 'number' ? val : 0;
                          const isTop = maxScoreInCat > 0 && numVal === maxScoreInCat;

                          return (
                            <td
                              key={p.playerId}
                              className={cn(
                                'py-2.5 px-3 text-center font-mono font-bold text-xs',
                                isTop ? 'text-amber-700 dark:text-amber-400 font-extrabold' : 'text-[var(--text-secondary)]',
                                isPenalty && numVal > 0 && 'text-[var(--bad)]'
                              )}
                            >
                              <div className="flex items-center justify-center gap-1">
                                <span>{formatNumber(numVal)}</span>
                                {isTop && !isPenalty && (
                                  <span className="text-xs" title="Highest in category">
                                    🥇
                                  </span>
                                )}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-[var(--bg-elevated)] border-t-2 border-[var(--border-glow)] font-bold">
                    <td className="py-3 px-4 font-extrabold text-[var(--text-primary)]">
                      <div>TOTAL SCORE</div>
                      {isCoopSession && typeof resolvedTeamScore === 'number' && (
                        <div className="text-[10px] font-semibold text-[var(--good)] mt-0.5">
                          Team: {formatNumber(resolvedTeamScore)}
                        </div>
                      )}
                    </td>
                    {session.players.map((p) => {
                      const isLeader = isCoopSession ? false : isCanonicalWinner(
                        p.playerId,
                        Boolean(p.isWinner || session.winnerId === p.playerId)
                      );
                      return (
                        <td
                          key={p.playerId}
                          className={cn(
                            'py-3 px-3 text-center font-mono text-sm font-extrabold',
                            isLeader ? 'bg-[#E5734F]/20 text-[#E5734F]' : 'text-[var(--text-primary)]'
                          )}
                        >
                          <div className="flex items-center justify-center gap-1">
                            {isLeader && <Crown className="w-3.5 h-3.5 fill-[#E5734F] text-[#E5734F]" />}
                            <span>{typeof p.score === 'number' ? formatNumber(p.score) : '—'}</span>
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                </tfoot>
              </table>
            </div>
          </Card>
        )}

        {/* Notes & Memories */}
        {session.notes && (
          <Card className="p-6 space-y-2">
            <h2 className="font-display font-bold text-lg text-[var(--text-primary)]">
              Session Notes
            </h2>
            <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed whitespace-pre-wrap">
              {session.notes}
            </p>
          </Card>
        )}

        {/* Photos Gallery */}
        {session.photos && session.photos.length > 0 && (
          <Card className="p-6 space-y-4">
            <h2 className="font-display font-bold text-lg text-[var(--text-primary)]">
              Game Night Photos ({session.photos.length})
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              {session.photos.map((photo, index) => (
                <SessionGalleryPhoto
                  key={index}
                  photo={photo}
                  index={index}
                  onClick={() => setFullscreenPhoto(photo)}
                />
              ))}
            </div>
          </Card>
        )}

        {/* Quick Rematch Callout */}
        {!showPostSaveBar && (
          <Card className="p-6 bg-gradient-to-r from-[var(--bg-surface)] via-[var(--bg-elevated)] to-[var(--bg-surface)] border-[var(--border-glow)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-xl">🎲</span>
                <h3 className="font-display font-bold text-base text-[var(--text-primary)]">
                  Ready for another round with the crew?
                </h3>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                Instantly launch a rematch with <strong>{displayGameName}</strong>, <strong>{formatCount(session.players.length, 'player')}</strong> at <strong>{session.location || 'current venue'}</strong>!
              </p>
            </div>
            <Button
              variant="primary"
              size="md"
              onClick={handleRematch}
              disabled={!gameExists}
              className="shrink-0 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] shadow-lg shadow-[var(--accent-glow)] font-bold min-h-[40px] px-4 disabled:opacity-50 disabled:cursor-not-allowed"
              title={gameExists ? "Launch rematch with same game, players, and location" : "Game is no longer in your collection"}
            >
              <RotateCcw className="w-4 h-4 mr-2" />
              Rematch
            </Button>
          </Card>
        )}

        {/* Fullscreen Photo Modal */}
        <Modal
          isOpen={Boolean(fullscreenPhoto)}
          onClose={() => setFullscreenPhoto(null)}
          title="Session Photo"
          maxWidthClass="max-w-4xl"
        >
          {fullscreenPhoto && <FullscreenPhotoModalContent photo={fullscreenPhoto} />}
        </Modal>

        {/* FULL EDIT SESSION MODAL */}
        <Modal
          isOpen={isEditOpen}
          onClose={() => setIsEditOpen(false)}
          title="Edit Session Details"
          maxWidthClass="max-w-2xl"
        >
          <form onSubmit={handleSaveEdit} className="space-y-5 text-sm">
            {editError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-[var(--bad-soft)] border border-[var(--bad)]/30 text-[var(--bad)] text-xs font-medium flex items-center justify-between gap-3"
              >
                <span>⚠️ {editError}</span>
                <button
                  type="button"
                  onClick={() => setEditError(null)}
                  className="text-[var(--bad)] hover:opacity-80 font-bold px-1.5 py-0.5 rounded cursor-pointer"
                  aria-label="Dismiss error"
                >
                  ✕
                </button>
              </div>
            )}

            {/* 1. Date & Time, Duration, Location */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  Date &amp; Time
                </label>
                <input
                  type="datetime-local"
                  value={editDatetime}
                  onChange={(e) => setEditDatetime(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  Duration (Minutes)
                </label>
                <input
                  type="number"
                  min="0"
                  value={editDuration}
                  onChange={(e) => setEditDuration(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                  placeholder="Optional"
                />
              </div>

              <div className="sm:col-span-2">
                <LocationSelector
                  selectedLocation={editLocation}
                  onSelectLocation={setEditLocation}
                  label="Venue Location"
                  placeholder="Select from list or type location..."
                />
              </div>
            </div>

            {/* 2. Scoring Style Selector */}
            <div className="space-y-1.5 pt-3 border-t border-[var(--border-subtle)]">
              <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                Scoring Style
              </label>
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={() => setEditScoringMode('points')}
                  className={cn(
                    'py-1.5 px-2 rounded-lg text-xs font-bold transition-all text-center cursor-pointer',
                    editScoringMode === 'points'
                      ? 'bg-[var(--accent)] text-[var(--accent-ink)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  )}
                >
                  🎯 Points
                </button>
                <button
                  type="button"
                  onClick={() => setEditScoringMode('win_only')}
                  className={cn(
                    'py-1.5 px-2 rounded-lg text-xs font-bold transition-all text-center cursor-pointer',
                    editScoringMode === 'win_only'
                      ? 'bg-[var(--accent)] text-[var(--accent-ink)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  )}
                >
                  🏆 Win / Loss
                </button>
                <button
                  type="button"
                  onClick={() => setEditScoringMode('coop')}
                  className={cn(
                    'py-1.5 px-2 rounded-lg text-xs font-bold transition-all text-center cursor-pointer',
                    editScoringMode === 'coop'
                      ? 'bg-[var(--accent)] text-[var(--accent-ink)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  )}
                >
                  🤝 Co-op
                </button>
              </div>
            </div>

            {editScoringMode === 'coop' && (
              <div className="pt-3 border-t border-[var(--border-subtle)]">
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  Team Score (optional)
                </label>
                <input
                  type="number"
                  value={editTeamScore}
                  onChange={(e) => setEditTeamScore(e.target.value)}
                  placeholder="Optional"
                  className="w-full min-h-[44px] rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                />
              </div>
            )}

            {/* 3. Players & Scores Section */}
            <div className="space-y-3 pt-3 border-t border-[var(--border-subtle)]">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-[var(--text-primary)] text-sm">
                    {editScoringMode === 'win_only'
                      ? 'Players & Winners'
                      : editScoringMode === 'coop'
                      ? 'Players & Team Result'
                      : 'Players, Scores & Winners'}
                  </h3>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    {editScoringMode === 'win_only'
                      ? 'Mark winner(s) directly — no points recorded'
                      : editScoringMode === 'coop'
                      ? 'Set team victory or defeat status'
                      : 'Choose quick total entry or category breakdown'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  {editScoringMode === 'points' && (
                    <button
                      type="button"
                      onClick={() => setEditLowScoreWins((prev) => !prev)}
                      className={cn(
                        'px-2.5 sm:px-3 py-1 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center gap-1.5',
                        editLowScoreWins
                          ? 'bg-[var(--bad-soft)] text-[var(--bad)] border-[var(--bad)]/40'
                          : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      )}
                      title="Toggle lowest score wins (e.g. Golf, 6 Nimmt, Scout)"
                    >
                      <span>{editLowScoreWins ? '⛳ Lowest Score Wins' : '🏆 Highest Score Wins'}</span>
                    </button>
                  )}
                  {editScoringMode === 'points' && (
                    <button
                      type="button"
                      onClick={() => setEditScoreMode(editScoreMode === 'detailed' ? 'quick' : 'detailed')}
                      className="px-2.5 sm:px-3 py-1 rounded-xl text-xs font-bold bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--accent-neon)] hover:brightness-110 transition-all cursor-pointer flex items-center gap-1.5"
                    >
                      <span>{editScoreMode === 'detailed' ? '⚡ Quick Entry' : '📊 Score Sheet'}</span>
                    </button>
                  )}
                  {editScoringMode === 'coop' ? (
                    <button
                      type="button"
                      onClick={() => handleToggleWinner(editPlayers[0]?.playerId || '')}
                      className={cn(
                        'px-2.5 py-1 rounded-xl text-xs font-bold border transition-all cursor-pointer',
                        editPlayers.some((p) => p.isWinner)
                          ? 'bg-[var(--good-soft)] text-[var(--good)] border-[var(--good)]/40'
                          : 'bg-[var(--bad-soft)] text-[var(--bad)] border-[var(--bad)]/40'
                      )}
                    >
                      {editPlayers.some((p) => p.isWinner) ? '🤝 Team Victory' : '💀 Team Defeat'}
                    </button>
                  ) : null}
                </div>
              </div>

              {editScoringMode === 'points' && editScoreMode === 'detailed' ? (
                <div className="space-y-3 p-3 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                  <div className="text-xs font-bold text-[var(--accent-neon)]">
                    📊 {session.scoringSheetSnapshot?.templateName || scoringTemplate.displayName}
                  </div>
                  <ScoringSheetMatrix
                    players={matrixPlayers}
                    initialCategories={editSheetCategories.length > 0 ? editSheetCategories : scoringTemplate.categories}
                    initialBreakdowns={editBreakdowns}
                    lowScoreWins={editLowScoreWins}
                    isCoop={false}
                    computeTotal={
                      !session.scoringSheetSnapshot ||
                      !session.scoringSheetSnapshot.templateName ||
                      session.scoringSheetSnapshot.templateName === scoringTemplate.displayName
                        ? scoringTemplate.computeTotal
                        : undefined
                    }
                    onScoresUpdate={handleScoresUpdate}
                  />
                </div>
              ) : null}

              {/* Player Rows */}
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {editPlayers.map((p, index) => {
                  const saved = playersById[p.playerId];
                  const rowIsWinner = editPointsWinnerIds ? editPointsWinnerIds.has(p.playerId) : p.isWinner;
                  const isLastPlayer = index === editPlayers.length - 1;
                  return (
                    <div
                      key={p.playerId}
                      className={cn(
                        'flex items-center justify-between gap-3 p-2.5 rounded-xl border transition-colors',
                        rowIsWinner
                          ? 'bg-amber-500/10 border-amber-500/30'
                          : 'bg-[var(--bg-surface)] border-[var(--border-subtle)]'
                      )}
                    >
                      {/* Avatar & Name */}
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <PlayerAvatar player={saved} name={p.playerName} size="sm" />
                        <span className="font-bold text-xs text-[var(--text-primary)] truncate">
                          {p.playerName}
                        </span>
                      </div>

                      {/* Controls */}
                      <div className="flex items-center gap-2 shrink-0">
                        {/* First player toggle (only for competitive sessions) */}
                        {editScoringMode !== 'coop' && (
                          <button
                            type="button"
                            onClick={() => handleSetFirstPlayer(p.playerId)}
                            title="Assign first player"
                            className={cn(
                              'px-2 py-1 rounded-lg text-[10px] font-bold border transition-colors cursor-pointer',
                              p.isFirstPlayer
                                ? 'bg-[var(--accent)] text-[var(--accent-ink)] border-[var(--accent)]'
                                : 'bg-[var(--card-2)] text-[var(--muted)] border-[var(--line)] hover:text-[var(--ink)]'
                            )}
                          >
                            First
                          </button>
                        )}

                        {/* Winner Crown button */}
                        <button
                          type="button"
                          disabled={editScoringMode === 'points'}
                          onClick={() => handleToggleWinner(p.playerId)}
                          title={
                            editScoringMode === 'points'
                              ? 'Winners are automatically calculated from scores'
                              : rowIsWinner
                              ? 'Remove winner status'
                              : 'Set as winner'
                          }
                          className={cn(
                            'p-1.5 rounded-lg border transition-colors flex items-center gap-1 text-xs font-bold',
                            editScoringMode === 'points' ? 'cursor-default' : 'cursor-pointer',
                            rowIsWinner
                              ? 'bg-amber-500 text-[#161311] border-amber-400 shadow-md'
                              : editScoringMode === 'points'
                              ? 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]/50 border-[var(--border-subtle)]'
                              : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-amber-400'
                          )}
                        >
                          <Crown className="w-3.5 h-3.5 fill-current" />
                          <span className="text-[10px] hidden sm:inline">
                            {rowIsWinner ? (editScoringMode === 'coop' ? 'Victory' : 'Winner') : editScoringMode === 'coop' ? 'Defeat' : '—'}
                          </span>
                        </button>

                        {/* Score Input with Tactile ± Toggle (hidden for win_only) */}
                        {editScoringMode !== 'win_only' && (
                          <div className="inline-flex items-center rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] focus-within:border-[var(--accent-primary)] overflow-hidden">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                handleToggleScoreSign(p.playerId);
                              }}
                              title="Toggle positive/negative sign (±)"
                              aria-label={`Toggle negative score for ${p.playerName}`}
                              className={cn(
                                'px-2 py-1 text-xs font-mono font-extrabold border-r transition-colors cursor-pointer select-none min-h-[34px] sm:min-h-[36px] flex items-center justify-center',
                                p.score.startsWith('-')
                                  ? 'bg-[var(--bad-soft)] text-[var(--bad)] border-[var(--bad)]/30'
                                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] border-[var(--border-subtle)]'
                              )}
                            >
                              ±
                            </button>
                            <input
                              ref={(el) => {
                                editScoreInputRefs.current[index] = el;
                              }}
                              type="text"
                              inputMode="numeric"
                              enterKeyHint={isLastPlayer ? 'done' : 'next'}
                              placeholder="Score"
                              value={p.score}
                              onFocus={(e) => e.target.select()}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  if (isLastPlayer) {
                                    editScoreInputRefs.current[index]?.blur();
                                  } else {
                                    const nextInput = editScoreInputRefs.current[index + 1];
                                    if (nextInput) {
                                      nextInput.focus();
                                      nextInput.select();
                                    }
                                  }
                                }
                              }}
                              onChange={(e) => handleScoreChange(p.playerId, e.target.value)}
                              className={cn(
                                'w-16 sm:w-20 min-h-[34px] sm:min-h-[36px] bg-transparent px-2 py-1 text-right font-mono font-bold text-xs focus:outline-none',
                                p.score.startsWith('-') ? 'text-[var(--bad)]' : 'text-[var(--text-primary)]'
                              )}
                            />
                          </div>
                        )}

                        {/* Remove Player Button */}
                        <button
                          type="button"
                          onClick={() => handleRemovePlayer(p.playerId)}
                          className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                          title="Remove from session"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* 1-Tap Tie-Breaker Selector inside Edit Modal when >= 2 players tie for leading score */}
              {editScoringMode === 'points' && editTiedLeaders && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/35 space-y-2">
                  <div className="flex items-start gap-2">
                    <Scale className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[var(--ink)]">
                        Leading Score Tie ({formatNumber(editTiedLeaders.bestScore)} pts)
                      </p>
                      <p className="text-[11px] text-[var(--muted)]">
                        Keep shared win or select 1 tie-breaker winner while preserving equal scores.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEditTieBreakerWinnerId(null)}
                      aria-pressed={editTieBreakerWinnerId === null}
                      className={cn(
                        'min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-bold border transition-all cursor-pointer inline-flex items-center gap-1',
                        editTieBreakerWinnerId === null
                          ? 'bg-amber-500 text-[#161311] border-amber-400'
                          : 'bg-[var(--card)] text-[var(--muted)] border-[var(--line)] hover:text-[var(--ink)]'
                      )}
                    >
                      <span>🤝</span>
                      <span>Shared Win</span>
                    </button>
                    {editTiedLeaders.tiedPlayers.map((tp) => {
                      const isSelected = editTieBreakerWinnerId === tp.playerId;
                      return (
                        <button
                          key={tp.playerId}
                          type="button"
                          onClick={() => setEditTieBreakerWinnerId(tp.playerId)}
                          aria-pressed={isSelected}
                          className={cn(
                            'min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-bold border transition-all cursor-pointer inline-flex items-center gap-1',
                            isSelected
                              ? 'bg-amber-500 text-[#161311] border-amber-400'
                              : 'bg-[var(--card)] text-[var(--ink)] border-[var(--line)] hover:border-amber-500/50'
                          )}
                        >
                          <span className="truncate max-w-[110px]">{tp.playerName}</span>
                          {isSelected && <Crown className="w-3 h-3 fill-[#161311] text-[#161311] shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Add player row */}
              {availablePlayersToAdd.length > 0 && (
                <div className="flex items-center gap-2 pt-1">
                  <select
                    aria-label="Add player to session"
                    value={addPlayerSelectId}
                    onChange={(e) => setAddPlayerSelectId(e.target.value)}
                    className="flex-1 min-h-[38px] px-3 py-1.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] cursor-pointer"
                  >
                    <option value="">+ Add another friend to session...</option>
                    {availablePlayersToAdd.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleAddPlayer}
                    disabled={!addPlayerSelectId}
                  >
                    <Plus className="w-3.5 h-3.5 mr-1" />
                    Add
                  </Button>
                </div>
              )}
            </div>

            {/* 3. Notes */}
            <div className="space-y-1.5 pt-2 border-t border-[var(--border-subtle)]">
              <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                Session notes
              </label>
              <textarea
                rows={3}
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                placeholder="Strategies, fun memories, epic combos..."
                className="w-full rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-3 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
              />
            </div>

            {/* Actions */}
            <div className="flex justify-end gap-2 pt-3 border-t border-[var(--border-subtle)]">
              <Button variant="ghost" size="sm" onClick={() => setIsEditOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                <Check className="w-4 h-4 mr-1.5" />
                Save Changes
              </Button>
            </div>
          </form>
        </Modal>

        <ConfirmModal
          isOpen={isDeleteConfirmOpen}
          onClose={() => setIsDeleteConfirmOpen(false)}
          onConfirm={handleConfirmDelete}
          title="Delete Play Session?"
          message={`Remove this ${session.gameName} play session from your history? This action cannot be undone.`}
          confirmLabel="Delete Session"
          cancelLabel="Keep Session"
          variant="danger"
        />

        {canShare && isShareModalOpen && (
          <React.Suspense fallback={null}>
            <SessionShareModal
              isOpen={isShareModalOpen}
              onClose={() => setIsShareModalOpen(false)}
              session={session}
              game={game}
            />
          </React.Suspense>
        )}
      </div>
    </PageTransition>
  );
};

export default SessionDetailPage;
