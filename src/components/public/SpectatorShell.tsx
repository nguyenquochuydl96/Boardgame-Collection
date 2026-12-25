import React, { Suspense, createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Outlet, useLocation, useMatch, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Dices, Eye, Moon, RefreshCw, Sun } from 'lucide-react';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { PoweredByBGG } from '../ui/PoweredByBGG';
import { PwaUpdateToast } from '../pwa/PwaUpdateToast';
import { cn } from '../ui/cn';
import { hasInternalHistory, useSmartBack } from '../../hooks/useSmartBack';
import {
  DEFAULT_PUBLIC_SLUG,
  type PublicSnapshotPayload,
  buildPublicSpectatorRoute,
  fetchPublicSnapshot,
  normalizePublicSlug,
} from '../../lib/publicSnapshot';

const WhatToPlayModal = React.lazy(() =>
  import('../game/WhatToPlayModal').then((m) => ({ default: m.WhatToPlayModal }))
);

interface CachedSnapshotEntry {
  slug: string;
  payload: PublicSnapshotPayload;
  updatedAt: string;
}

// In-memory cache only (zero localStorage / Zustand writes in spectator mode)
const snapshotMemoryCache = new Map<string, CachedSnapshotEntry>();

export interface SpectatorContextValue {
  slug: string;
  payload: PublicSnapshotPayload | null;
  updatedAt: string | null;
  loading: boolean;
  error: string | null;
  notFound: boolean;
  refresh: () => Promise<void>;
  openWhatToPlay: () => void;
}

const SpectatorContext = createContext<SpectatorContextValue | null>(null);

export function useSpectatorSnapshot(): SpectatorContextValue {
  const ctx = useContext(SpectatorContext);
  if (!ctx) {
    throw new Error('useSpectatorSnapshot must be used inside <SpectatorShell>');
  }
  return ctx;
}

function formatUpdatedTimestamp(iso: string | null): string {
  if (!iso) return 'Just now';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getCurrentDomTheme(): 'light' | 'dark' {
  if (typeof document === 'undefined') return 'light';
  const attr = document.documentElement.getAttribute('data-theme');
  if (attr === 'dark' || attr === 'light') return attr;
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
}

const SpectatorLoadingSkeleton: React.FC = () => (
  <div className="space-y-5 animate-pulse" aria-busy="true" aria-label="Loading public stats">
    <div className="h-24 rounded-2xl bg-[var(--card)] border border-[var(--line)]" />
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      {Array.from({ length: 4 }).map((_, i) => (
        <div
          key={i}
          className="h-20 rounded-2xl bg-[var(--card)] border border-[var(--line)]"
        />
      ))}
    </div>
    <div className="h-72 rounded-2xl bg-[var(--card)] border border-[var(--line)]" />
  </div>
);

export const SpectatorShell: React.FC = () => {
  const { slug: rawSlug } = useParams<{ slug: string }>();
  const slug = normalizePublicSlug(rawSlug || '') || DEFAULT_PUBLIC_SLUG;
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { goBack } = useSmartBack();
  const isPlayerRoute = Boolean(useMatch('/view/:slug/players/:playerId'));
  const recapYearMatch = useMatch('/view/:slug/recap/:year');
  const recapBaseMatch = useMatch('/view/:slug/recap');
  const isRecapRoute = Boolean(recapYearMatch) || Boolean(recapBaseMatch);
  const isRecapPassport = isRecapRoute && Boolean(searchParams.get('player'));
  const isSubRoute = isPlayerRoute || isRecapRoute;

  const handleSpectatorBack = useCallback(() => {
    if (isRecapPassport) {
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
      return;
    }
    goBack(buildPublicSpectatorRoute(slug));
  }, [goBack, isRecapPassport, location.state, navigate, setSearchParams, slug]);

  const spectatorBackLabel = isRecapPassport
    ? recapYearMatch?.params.year
      ? `${recapYearMatch.params.year} Recap`
      : 'Recap'
    : 'Group Board';

  const [entry, setEntry] = useState<CachedSnapshotEntry | null>(
    () => snapshotMemoryCache.get(slug) ?? null
  );
  const [loading, setLoading] = useState<boolean>(() => !snapshotMemoryCache.has(slug));
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [themeMode, setThemeMode] = useState<'light' | 'dark'>(() => getCurrentDomTheme());
  const [isWhatToPlayOpen, setIsWhatToPlayOpen] = useState(false);

  const loadSnapshot = useCallback(
    async (forceRefresh: boolean) => {
      const cached = snapshotMemoryCache.get(slug);
      if (!forceRefresh && cached) {
        setEntry(cached);
        setLoading(false);
        setError(null);
        setNotFound(false);
        return;
      }

      if (cached) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);
      setNotFound(false);

      const res = await fetchPublicSnapshot(slug);
      if (res.success) {
        const nextEntry: CachedSnapshotEntry = {
          slug: res.slug,
          payload: res.payload,
          updatedAt: res.updatedAt,
        };
        snapshotMemoryCache.set(slug, nextEntry);
        setEntry(nextEntry);
        setError(null);
        setNotFound(false);
      } else {
        if (!cached) {
          setEntry(null);
        }
        setNotFound(Boolean(res.notFound));
        setError(res.error);
      }
      setLoading(false);
      setRefreshing(false);
    },
    [slug]
  );

  useEffect(() => {
    void loadSnapshot(false);
  }, [loadSnapshot]);

  const handleToggleTheme = () => {
    const next = themeMode === 'light' ? 'dark' : 'light';
    setThemeMode(next);
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', next);
      if (next === 'dark') {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
    }
  };

  const openWhatToPlay = useCallback(() => {
    setIsWhatToPlayOpen(true);
  }, []);

  const contextValue: SpectatorContextValue = {
    slug,
    payload: entry?.payload ?? null,
    updatedAt: entry?.updatedAt ?? null,
    loading,
    error,
    notFound,
    refresh: () => loadSnapshot(true),
    openWhatToPlay,
  };

  return (
    <SpectatorContext.Provider value={contextValue}>
      <div className="min-h-screen bg-[var(--bg)] text-[var(--ink)] flex flex-col">
        {/* Minimal Mobile-First Read-Only Header */}
        <header className="sticky top-0 z-30 border-b border-[var(--line)] bg-[var(--bg)]/90 backdrop-blur-md">
          <div className="max-w-6xl mx-auto px-3.5 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 min-w-0">
              {isSubRoute ? (
                <button
                  type="button"
                  onClick={handleSpectatorBack}
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 py-1.5 rounded-xl bg-[var(--card)] hover:bg-[var(--card-2)] border border-[var(--line)] text-xs font-bold text-[var(--ink)] transition-colors shrink-0 cursor-pointer active:scale-95"
                >
                  <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                  <span>{spectatorBackLabel}</span>
                </button>
              ) : (
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] flex items-center justify-center shrink-0 shadow-xs">
                    <Dices className="w-4 h-4" />
                  </div>
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-display font-extrabold text-sm sm:text-base text-[var(--ink)] truncate">
                      BoardGame Vault
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--card-2)] border border-[var(--line)] text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--muted)] shrink-0">
                      <Eye className="w-2.5 h-2.5" />
                      Read-Only
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {entry?.updatedAt && (
                <span
                  className="hidden sm:inline-flex items-center text-[11px] font-mono text-[var(--muted)] px-2.5 py-1 rounded-lg bg-[var(--card)] border border-[var(--line)] tabular-nums"
                  title={`Snapshot updated: ${entry.updatedAt}`}
                >
                  Updated · {formatUpdatedTimestamp(entry.updatedAt)}
                </span>
              )}

              {entry?.payload && entry.payload.games.length > 0 && (
                <button
                  type="button"
                  onClick={openWhatToPlay}
                  aria-label="What to Play"
                  title="What to Play"
                  className="min-h-[40px] min-w-[40px] sm:px-3 rounded-xl bg-[var(--card)] hover:bg-[var(--card-2)] border border-[var(--line)] inline-flex items-center justify-center gap-1.5 text-xs font-bold text-[var(--ink)] transition-colors cursor-pointer active:scale-95 touch-manipulation"
                >
                  <Dices className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <span className="hidden sm:inline">What to Play</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => void loadSnapshot(true)}
                disabled={loading || refreshing}
                aria-label="Refresh public stats"
                title="Refresh public snapshot"
                className="w-9 h-9 rounded-xl bg-[var(--card)] hover:bg-[var(--card-2)] border border-[var(--line)] flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={cn('w-4 h-4', (loading || refreshing) && 'animate-spin')} />
              </button>

              <button
                type="button"
                onClick={handleToggleTheme}
                aria-label={themeMode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                title={themeMode === 'dark' ? 'Light mode' : 'Dark mode'}
                className="w-9 h-9 rounded-xl bg-[var(--card)] hover:bg-[var(--card-2)] border border-[var(--line)] flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] transition-colors cursor-pointer"
              >
                {themeMode === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </header>

        {/* Main Content Area */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-3.5 sm:px-6 lg:px-8 py-5 sm:py-7">
          {loading ? (
            <SpectatorLoadingSkeleton />
          ) : error && !entry ? (
            <Card className="p-8 sm:p-10 text-center space-y-4 max-w-lg mx-auto my-6 bg-[var(--card)] border border-[var(--line)]">
              <div className="w-14 h-14 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-300 mx-auto flex items-center justify-center text-2xl">
                {notFound ? '🔍' : '⚠️'}
              </div>
              <div className="space-y-1.5">
                <h1 className="font-display font-bold text-xl text-[var(--ink)]">
                  {notFound ? 'Snapshot Not Published Yet' : 'Could Not Load Public View'}
                </h1>
                <p className="text-xs sm:text-sm text-[var(--muted)] leading-relaxed">
                  {error}
                </p>
                <p className="text-[11px] font-mono text-[var(--muted)] pt-1">
                  Slug: <span className="text-[var(--ink)] font-semibold">{slug}</span>
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => void loadSnapshot(true)}
                >
                  <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
                  Try Again
                </Button>
              </div>
            </Card>
          ) : (
            <Outlet />
          )}
        </main>

        {/* Minimal Footer */}
        <footer className="max-w-6xl w-full mx-auto px-3.5 sm:px-6 lg:px-8 pb-6">
          <PoweredByBGG variant="footer" />
        </footer>

        <PwaUpdateToast />

        {/* Client-side Read-Only What to Play Modal (zero DB writes) */}
        {isWhatToPlayOpen && entry?.payload && (
          <Suspense fallback={null}>
            <WhatToPlayModal
              isOpen={isWhatToPlayOpen}
              onClose={() => setIsWhatToPlayOpen(false)}
              games={entry.payload.games}
              sessions={entry.payload.sessions}
              players={entry.payload.players}
              readOnly
              groupName={slug}
            />
          </Suspense>
        )}
      </div>
    </SpectatorContext.Provider>
  );
};

export default SpectatorShell;
