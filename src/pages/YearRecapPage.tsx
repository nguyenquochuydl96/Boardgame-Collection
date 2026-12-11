import React, { useCallback, useMemo } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { PageTransition } from '../components/layout/PageTransition';
import { YearRecapView } from '../components/recap/YearRecapView';
import { useGameStore } from '../store/useGameStore';
import { useSessionStore } from '../store/useSessionStore';
import { usePlayerStore } from '../store/usePlayerStore';
import { useSyncStore } from '../store/useSyncStore';
import { buildStatsPlayersUrl } from '../lib/statsNavigation';

function parseYearParam(raw?: string): number | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!/^\d{4}$/.test(trimmed)) return undefined;
  const parsed = Number(trimmed);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}

function normalizeSlugForShare(raw?: string | null): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '');
}

export const YearRecapPage: React.FC = () => {
  const navigate = useNavigate();
  const { year: rawYear } = useParams<{ year?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();

  const games = useGameStore((s) => s.games);
  const sessions = useSessionStore((s) => s.sessions);
  const players = usePlayerStore((s) => s.players);
  const publicSlug = useSyncStore((s) => s.publicSlug);

  const parsedYear = useMemo(() => parseYearParam(rawYear), [rawYear]);
  const initialPlayerId = searchParams.get('player');
  const cleanPublicSlug = useMemo(() => normalizeSlugForShare(publicSlug), [publicSlug]);

  const handleBack = useCallback(() => {
    const historyIdx =
      typeof window !== 'undefined' &&
      window.history.state &&
      typeof window.history.state.idx === 'number'
        ? window.history.state.idx
        : 0;
    if (historyIdx > 0) {
      navigate(-1);
    } else {
      navigate('/stats');
    }
  }, [navigate]);

  const handleSelectYear = useCallback(
    (nextYear: number) => {
      const currentPlayer = searchParams.get('player');
      const query = currentPlayer ? `?player=${encodeURIComponent(currentPlayer)}` : '';
      navigate(`/recap/${nextYear}${query}`);
    },
    [navigate, searchParams]
  );

  const handleSelectPlayerChange = useCallback(
    (playerId: string | null) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (playerId) {
            next.set('player', playerId);
          } else {
            next.delete('player');
          }
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  const handleOpenH2H = useCallback(
    (h2hParam: string) => {
      const ids = h2hParam
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean);
      navigate(buildStatsPlayersUrl(ids));
    },
    [navigate]
  );

  const getShareUrl = useCallback(
    (targetYear: number, playerId: string | null) => {
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';
      const query = playerId ? `?player=${encodeURIComponent(playerId)}` : '';
      const hashRoute = cleanPublicSlug
        ? `#/view/${encodeURIComponent(cleanPublicSlug)}/recap/${targetYear}${query}`
        : `#/recap/${targetYear}${query}`;
      return origin ? `${origin}${pathname}${hashRoute}` : hashRoute;
    },
    [cleanPublicSlug]
  );

  return (
    <PageTransition>
      <YearRecapView
        sessions={sessions}
        games={games}
        players={players}
        year={parsedYear}
        initialPlayerId={initialPlayerId}
        mode="app"
        publicSlug={cleanPublicSlug || null}
        onBack={handleBack}
        onSelectYear={handleSelectYear}
        onSelectPlayerChange={handleSelectPlayerChange}
        onOpenH2H={handleOpenH2H}
        getShareUrl={getShareUrl}
      />
    </PageTransition>
  );
};

export default YearRecapPage;
