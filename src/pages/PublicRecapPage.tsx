import React, { useCallback, useMemo } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { PageTransition } from '../components/layout/PageTransition';
import { YearRecapView } from '../components/recap/YearRecapView';
import { useSpectatorSnapshot } from '../components/public/SpectatorShell';
import { hasInternalHistory, useSmartBack } from '../hooks/useSmartBack';

function parseYearParam(raw?: string): number | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!/^\d{4}$/.test(trimmed)) return undefined;
  const parsed = Number(trimmed);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}

export const PublicRecapPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { goBack } = useSmartBack();
  const { year: rawYear } = useParams<{ year?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { slug, payload } = useSpectatorSnapshot();

  const parsedYear = useMemo(() => parseYearParam(rawYear), [rawYear]);
  const initialPlayerId = searchParams.get('player');

  const encodedSlug = useMemo(() => encodeURIComponent(slug), [slug]);

  const handleBack = useCallback(() => {
    goBack(`/view/${encodedSlug}`);
  }, [goBack, encodedSlug]);

  const handleBackFromPassport = useCallback(() => {
    const fromGroup = Boolean(
      (location.state as { fromRecapGroup?: boolean } | null)?.fromRecapGroup
    );
    if (fromGroup && hasInternalHistory()) {
      navigate(-1);
      return;
    }
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('player');
        return next;
      },
      { replace: true }
    );
  }, [location.state, navigate, setSearchParams]);

  const handleSelectYear = useCallback(
    (nextYear: number) => {
      const currentPlayer = searchParams.get('player');
      const query = currentPlayer ? `?player=${encodeURIComponent(currentPlayer)}` : '';
      navigate(`/view/${encodedSlug}/recap/${nextYear}${query}`, { replace: true });
    },
    [navigate, encodedSlug, searchParams]
  );

  const handleSelectPlayerChange = useCallback(
    (playerId: string | null, options?: { pushHistory?: boolean }) => {
      const shouldPush = Boolean(playerId && options?.pushHistory);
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
        shouldPush
          ? { replace: false, state: { fromRecapGroup: true } }
          : { replace: true, state: playerId ? location.state : null }
      );
    },
    [location.state, setSearchParams]
  );

  const handleOpenH2H = useCallback(
    (h2hParam: string) => {
      const ids = h2hParam
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean)
        .map((id) => encodeURIComponent(id));
      const h2hQuery = ids.length > 0 ? `?h2h=${ids.join(',')}` : '';
      navigate(`/view/${encodedSlug}${h2hQuery}`);
    },
    [navigate, encodedSlug]
  );

  const getShareUrl = useCallback(
    (targetYear: number, playerId: string | null) => {
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';
      const query = playerId ? `?player=${encodeURIComponent(playerId)}` : '';
      const hashRoute = `#/view/${encodedSlug}/recap/${targetYear}${query}`;
      return origin ? `${origin}${pathname}${hashRoute}` : hashRoute;
    },
    [encodedSlug]
  );

  if (!payload) return null;

  return (
    <PageTransition>
      <YearRecapView
        sessions={payload.sessions}
        games={payload.games}
        players={payload.players}
        year={parsedYear}
        initialPlayerId={initialPlayerId}
        mode="spectator"
        publicSlug={slug}
        onBack={handleBack}
        onBackFromPassport={handleBackFromPassport}
        onSelectYear={handleSelectYear}
        onSelectPlayerChange={handleSelectPlayerChange}
        onOpenH2H={handleOpenH2H}
        getShareUrl={getShareUrl}
      />
    </PageTransition>
  );
};

export default PublicRecapPage;
