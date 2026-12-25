import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Image as ImageIcon,
  Loader2,
  Music,
  PenLine,
  RefreshCw,
  Share2,
  Shuffle,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import {
  MAX_DAY_DIGEST_HEADLINE,
  MAX_DAY_DIGEST_NOTE,
  buildDayDigestData,
  formatCalendarDateLabel,
  groupSessionsByLocalDay,
  listEligibleDayDigestDays,
  normalizeDayDigestStyle,
  type DayDigestStyle,
} from '../../lib/dayDigestCard';
import { renderDayDigestCard } from '../../lib/dayDigestRenderer';
import { formatNumber } from '../../lib/utils';
import { useGameStore } from '../../store/useGameStore';
import { useLocationStore } from '../../store/useLocationStore';
import { usePlayerStore } from '../../store/usePlayerStore';
import { useSessionStore } from '../../store/useSessionStore';

export interface DayDigestShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  dateKey: string | null;
}

const STYLE_OPTIONS: ReadonlyArray<{ id: DayDigestStyle; label: string }> = [
  { id: 'newspaper', label: 'Newspaper' },
  { id: 'magazine', label: 'Magazine' },
];

export const DayDigestShareModal: React.FC<DayDigestShareModalProps> = ({
  isOpen,
  onClose,
  dateKey,
}) => {
  const sessions = useSessionStore((state) => state.sessions);
  const games = useGameStore((state) => state.games);
  const players = usePlayerStore((state) => state.players);
  const locations = useLocationStore((state) => state.locations);

  const gamesById = useMemo(() => new Map(games.map((g) => [g.id, g])), [games]);
  const eligibleDays = useMemo(
    () => listEligibleDayDigestDays(sessions, gamesById, locations),
    [sessions, gamesById, locations]
  );
  const groupedByDay = useMemo(
    () => groupSessionsByLocalDay(sessions, gamesById),
    [sessions, gamesById]
  );

  const dayHasPhotos = (targetDateKey: string | null): boolean => {
    if (!targetDateKey) return false;
    const list = groupedByDay.get(targetDateKey);
    if (!list) return false;
    return list.some(
      (s) => Array.isArray(s.photos) && s.photos.some((p) => typeof p === 'string' && p.trim().length > 0)
    );
  };

  const [activeDateKey, setActiveDateKey] = useState<string | null>(dateKey);
  const [style, setStyle] = useState<DayDigestStyle>('newspaper');
  const [showCustomize, setShowCustomize] = useState(false);
  const [customHeadline, setCustomHeadline] = useState('');
  const [debouncedHeadline, setDebouncedHeadline] = useState('');
  const [customClosingNote, setCustomClosingNote] = useState('');
  const [debouncedNote, setDebouncedNote] = useState('');
  const [storySeed, setStorySeed] = useState(0);
  const [trackSeed, setTrackSeed] = useState(0);
  const [showMusic, setShowMusic] = useState(true);
  const [visualMode, setVisualMode] = useState<'photo' | 'covers'>('photo');
  const [photoIndex, setPhotoIndex] = useState(0);

  const [isRendering, setIsRendering] = useState(false);
  const [cardBlob, setCardBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [renderNonce, setRenderNonce] = useState(0);
  const activeUrlRef = useRef<string | null>(null);

  const releasePreviewUrl = () => {
    if (activeUrlRef.current) {
      URL.revokeObjectURL(activeUrlRef.current);
      activeUrlRef.current = null;
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const isRequestedValid = Boolean(dateKey && eligibleDays.some((item) => item.dateKey === dateKey));
    const resolvedKey = isRequestedValid ? dateKey : eligibleDays[0]?.dateKey ?? dateKey ?? null;
    setActiveDateKey(resolvedKey);
    setShowCustomize(false);
    setCustomHeadline('');
    setDebouncedHeadline('');
    setCustomClosingNote('');
    setDebouncedNote('');
    setStorySeed(0);
    setTrackSeed(0);
    setShowMusic(true);
    setVisualMode(dayHasPhotos(resolvedKey) ? 'photo' : 'covers');
    setPhotoIndex(0);
    setCopied(false);
    setError(null);
    // Intentionally sync only when opening the modal or changing caller-provided dateKey
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, dateKey]);

  const handleSelectDate = (nextDateKey: string) => {
    if (!nextDateKey || nextDateKey === activeDateKey) return;
    const targetHasPhotos = dayHasPhotos(nextDateKey);
    setActiveDateKey(nextDateKey);
    setCustomHeadline('');
    setDebouncedHeadline('');
    setCustomClosingNote('');
    setDebouncedNote('');
    setPhotoIndex(0);
    setStorySeed(0);
    setTrackSeed(0);
    setVisualMode((prev) => (targetHasPhotos && prev === 'photo' ? 'photo' : 'covers'));
    setCopied(false);
    setError(null);
  };

  // 280ms debounce so typing custom headline / closing note never triggers full PNG re-renders on each keystroke
  useEffect(() => {
    if (customHeadline === debouncedHeadline && customClosingNote === debouncedNote) return;
    const timer = window.setTimeout(() => {
      setDebouncedHeadline(customHeadline);
      setDebouncedNote(customClosingNote);
    }, 280);
    return () => window.clearTimeout(timer);
  }, [customHeadline, customClosingNote, debouncedHeadline, debouncedNote]);

  useEffect(() => () => releasePreviewUrl(), []);

  const digestData = useMemo(() => {
    if (!isOpen || !activeDateKey) return null;
    return buildDayDigestData(activeDateKey, sessions, {
      games,
      gamesById,
      players,
      locations,
      style,
      storySeed,
      trackSeed,
      showMusic,
      customHeadline: debouncedHeadline,
      customClosingNote: debouncedNote,
      photoIndex,
      visualMode,
    });
  }, [
    isOpen,
    activeDateKey,
    sessions,
    games,
    gamesById,
    players,
    locations,
    style,
    storySeed,
    trackSeed,
    showMusic,
    debouncedHeadline,
    debouncedNote,
    photoIndex,
    visualMode,
  ]);

  useEffect(() => {
    if (!isOpen || !digestData) {
      releasePreviewUrl();
      setPreviewUrl(null);
      setCardBlob(null);
      setIsRendering(false);
      return;
    }

    let cancelled = false;
    const generate = async () => {
      setIsRendering(true);
      setCardBlob(null);
      setError(null);
      try {
        const blob = await renderDayDigestCard(digestData);
        if (cancelled) return;
        const nextUrl = URL.createObjectURL(blob);
        releasePreviewUrl();
        activeUrlRef.current = nextUrl;
        setCardBlob(blob);
        setPreviewUrl(nextUrl);
      } catch (caught) {
        if (!cancelled) {
          console.error('Failed to render Play-Day Digest:', caught);
          setError('Unable to render the Play-Day Digest image. Please try again.');
        }
      } finally {
        if (!cancelled) setIsRendering(false);
      }
    };

    void generate();
    return () => {
      cancelled = true;
    };
  }, [isOpen, digestData, renderNonce]);

  const safeDateSlug = (activeDateKey || 'play-day').replace(/[^0-9-]/g, '') || 'play-day';
  const fileName = `play-day-digest-${safeDateSlug}.png`;
  const modalTitle = activeDateKey
    ? `Play-Day Digest · ${formatCalendarDateLabel(activeDateKey)}`
    : 'Play-Day Digest';

  const canNativeShare = useMemo(() => {
    if (
      !cardBlob ||
      typeof navigator === 'undefined' ||
      typeof navigator.share !== 'function' ||
      typeof navigator.canShare !== 'function' ||
      typeof File === 'undefined'
    ) {
      return false;
    }
    try {
      return navigator.canShare({ files: [new File([cardBlob], fileName, { type: 'image/png' })] });
    } catch {
      return false;
    }
  }, [cardBlob, fileName]);

  const browserClipboard =
    typeof navigator === 'undefined'
      ? undefined
      : (navigator as Navigator & { clipboard?: Clipboard }).clipboard;
  const canCopyImage = Boolean(
    cardBlob && typeof browserClipboard?.write === 'function' && typeof ClipboardItem !== 'undefined'
  );

  const handleNativeShare = async () => {
    if (!cardBlob || !canNativeShare) return;
    try {
      await navigator.share({
        files: [new File([cardBlob], fileName, { type: 'image/png' })],
        title: `${modalTitle} — The Table Chronicle`,
      });
    } catch (caught) {
      if ((caught as DOMException).name !== 'AbortError') {
        console.error('Native day digest share failed:', caught);
      }
    }
  };

  const handleDownloadPng = () => {
    if (!cardBlob) return;
    const url = URL.createObjectURL(cardBlob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleCopyImage = async () => {
    if (!cardBlob || !canCopyImage || !navigator.clipboard) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': cardBlob })]);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch (caught) {
      console.error('Day digest clipboard write failed:', caught);
    }
  };

  const dayPhotoCount = digestData?.dayPhotos.length ?? 0;
  const currentVisualMode = digestData?.visualMode ?? 'covers';
  const currentPhotoNum = digestData ? digestData.selectedPhotoIndex + 1 : 1;
  const activeDayIndex = eligibleDays.findIndex((item) => item.dateKey === activeDateKey);
  const canGoOlder = activeDayIndex >= 0 && activeDayIndex < eligibleDays.length - 1;
  const canGoNewer = activeDayIndex > 0;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={modalTitle} maxWidthClass="max-w-xl">
      {!digestData ? (
        <div className="py-10 text-center space-y-3">
          {eligibleDays.length > 0 && (
            <div className="mx-auto flex max-w-sm items-center gap-1.5">
              <select
                aria-label="Select play day"
                value={activeDateKey ?? ''}
                onChange={(event) => handleSelectDate(event.target.value)}
                className="min-w-0 flex-1 min-h-10 rounded-xl border border-[var(--line)] bg-[var(--card-2)] px-2.5 text-xs sm:text-sm font-semibold text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              >
                <option value="" disabled>
                  Choose an eligible play day…
                </option>
                {eligibleDays.map((day) => (
                  <option key={day.dateKey} value={day.dateKey}>
                    {day.dateFormatted} · {formatNumber(day.totalGames)} plays
                    {day.primaryLocation ? ` · ${day.primaryLocation}` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}
          <p className="text-sm text-[var(--muted)]">
            At least 2 completed sessions on the same day are required to print a Play-Day Digest.
          </p>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      ) : (
        <div className="min-w-0 space-y-3 pt-1">
          {/* Play-Day History Picker (mobile-safe single row, zero horizontal overflow) */}
          {eligibleDays.length > 0 && (
            <div className="flex min-w-0 items-center gap-1.5">
              <button
                type="button"
                aria-label="Older play day"
                title="Older play day"
                disabled={!canGoOlder}
                onClick={() => canGoOlder && handleSelectDate(eligibleDays[activeDayIndex + 1].dateKey)}
                className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--accent)] ${
                  canGoOlder
                    ? 'cursor-pointer border-[var(--line)] bg-[var(--card-2)] text-[var(--ink)] hover:border-[var(--accent)]/40 hover:bg-[var(--card-3)]'
                    : 'cursor-not-allowed border-[var(--line)]/60 bg-[var(--card-2)]/40 text-[var(--muted)]/40'
                }`}
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <div className="relative min-w-0 flex-1">
                <Calendar className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--accent)]" />
                <select
                  aria-label="Select play day"
                  data-testid="day-digest-date-select"
                  value={activeDateKey ?? ''}
                  onChange={(event) => handleSelectDate(event.target.value)}
                  className="min-w-0 w-full min-h-10 truncate rounded-xl border border-[var(--line)] bg-[var(--card-2)] pl-8 pr-2.5 text-xs sm:text-sm font-semibold text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                >
                  {eligibleDays.map((day) => (
                    <option key={day.dateKey} value={day.dateKey}>
                      {day.dateFormatted} · {formatNumber(day.totalGames)} plays
                      {day.primaryLocation ? ` · ${day.primaryLocation}` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                aria-label="Newer play day"
                title="Newer play day"
                disabled={!canGoNewer}
                onClick={() => canGoNewer && handleSelectDate(eligibleDays[activeDayIndex - 1].dateKey)}
                className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--accent)] ${
                  canGoNewer
                    ? 'cursor-pointer border-[var(--line)] bg-[var(--card-2)] text-[var(--ink)] hover:border-[var(--accent)]/40 hover:bg-[var(--card-3)]'
                    : 'cursor-not-allowed border-[var(--line)]/60 bg-[var(--card-2)]/40 text-[var(--muted)]/40'
                }`}
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
          {/* Compact Collapsible Customization Drawer */}
          <div className="border-b border-[var(--border-subtle)] pb-2.5">
            <button
              type="button"
              aria-expanded={showCustomize}
              aria-controls="day-digest-customize-panel"
              onClick={() => setShowCustomize((open) => !open)}
              className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-lg px-1 text-xs font-semibold text-[var(--accent)] hover:underline focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            >
              <PenLine className="h-3.5 w-3.5" />
              {showCustomize ? 'Hide headline & closing note' : 'Customize headline & closing note'}
            </button>

            {showCustomize && (
              <div id="day-digest-customize-panel" className="mt-2 space-y-2">
                <div className="space-y-1">
                  <label htmlFor="day-digest-headline" className="text-xs font-semibold text-[var(--muted)]">
                    Custom Headline <span className="font-normal">(optional)</span>
                  </label>
                  <input
                    id="day-digest-headline"
                    value={customHeadline}
                    maxLength={MAX_DAY_DIGEST_HEADLINE}
                    onChange={(event) => setCustomHeadline(event.target.value)}
                    placeholder="Override the front-page headline..."
                    className="min-w-0 w-full rounded-xl border border-[var(--line)] bg-[var(--card-2)] px-3 py-2 text-sm text-[var(--ink)] placeholder:text-[var(--muted)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="day-digest-note" className="text-xs font-semibold text-[var(--muted)]">
                    Closing Note <span className="font-normal">(optional, printed at bottom)</span>
                  </label>
                  <textarea
                    id="day-digest-note"
                    value={customClosingNote}
                    maxLength={MAX_DAY_DIGEST_NOTE}
                    rows={2}
                    onChange={(event) => setCustomClosingNote(event.target.value)}
                    placeholder="e.g. Epic Saturday night — rematch next week!"
                    className="min-w-0 w-full resize-none rounded-xl border border-[var(--line)] bg-[var(--card-2)] px-3 py-2 text-sm text-[var(--ink)] placeholder:text-[var(--muted)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
                  />
                </div>
              </div>
            )}
          </div>

          {/* 1080x1350 Play-Day Digest Preview Stage */}
          <div
            data-testid="day-digest-preview-stage"
            data-date={digestData.dateKey}
            data-style={digestData.style}
            data-archetype={digestData.archetype}
            data-template-id={digestData.templateId}
            data-track-key={digestData.musicKey}
            data-visual-mode={digestData.visualMode}
            data-photo-index={String(digestData.selectedPhotoIndex)}
            data-lineup-count={String(digestData.lineup.length)}
            data-overflow-count={String(digestData.overflowCount)}
            data-show-music={digestData.showMusic ? 'true' : 'false'}
            className="relative flex min-h-[260px] max-h-[44vh] sm:max-h-[50vh] items-center justify-center overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-2 sm:p-3.5"
          >
            {isRendering && !previewUrl ? (
              <div className="flex flex-col items-center gap-3 py-10 text-[var(--muted)]">
                <Loader2 className="h-8 w-8 animate-spin text-[var(--accent)]" />
                <p className="text-sm font-medium">Typesetting the Play-Day Digest…</p>
              </div>
            ) : error ? (
              <div className="px-4 py-10 text-center text-sm text-[var(--bad)]">
                <p>{error}</p>
                <Button
                  variant="secondary"
                  size="sm"
                  className="mt-3"
                  onClick={() => setRenderNonce((v) => v + 1)}
                >
                  <RefreshCw className="mr-1.5 h-4 w-4" /> Retry
                </Button>
              </div>
            ) : previewUrl ? (
              <div className="relative flex max-h-[40vh] sm:max-h-[46vh] w-auto items-center justify-center">
                <img
                  src={previewUrl}
                  alt={`Play-Day Digest preview for ${digestData.dateFormatted}`}
                  className={`max-h-[40vh] sm:max-h-[46vh] max-w-full rounded-xl object-contain shadow-2xl transition-opacity duration-200 ${
                    isRendering ? 'opacity-40 blur-[1px]' : 'opacity-100'
                  }`}
                />
                {isRendering && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-xl bg-black/40 text-white">
                    <Loader2 className="h-7 w-7 animate-spin text-[var(--accent)]" />
                    <span className="text-xs font-semibold uppercase tracking-wide">Updating digest…</span>
                  </div>
                )}
              </div>
            ) : null}
          </div>

          {/* 2 Visual Styles + Compact Mobile Quick Controls */}
          <div className="space-y-2">
            <div
              role="group"
              aria-label="Play-Day Digest layout style"
              className="grid grid-cols-2 rounded-xl border border-[var(--line)] bg-[var(--card-2)] p-1"
            >
              {STYLE_OPTIONS.map((option) => {
                const isActive = normalizeDayDigestStyle(style) === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={isActive}
                    title={`Switch digest style to ${option.label}`}
                    onClick={() => setStyle(option.id)}
                    className={`inline-flex min-h-9 cursor-pointer items-center justify-center rounded-lg px-2 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--accent)] ${
                      isActive
                        ? 'bg-[var(--accent)] text-[var(--accent-ink)] shadow-sm'
                        : 'text-[var(--muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    <span className="truncate">{option.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => setStorySeed((s) => s + 1)}
                className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--accent)]/35 bg-[var(--accent-soft)] px-2 text-[11px] sm:text-xs font-bold text-[var(--accent)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--accent-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              >
                <Shuffle className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Shuffle Story</span>
              </button>

              <button
                type="button"
                disabled={!showMusic}
                onClick={() => setTrackSeed((s) => s + 1)}
                className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border px-2 text-[11px] sm:text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--accent)] ${
                  showMusic
                    ? 'cursor-pointer border-[var(--line)] bg-[var(--card-2)] text-[var(--ink)] hover:border-[var(--accent)]/40 hover:bg-[var(--card-3)]'
                    : 'cursor-not-allowed border-dashed border-[var(--line)] bg-[var(--card-2)]/50 text-[var(--muted)]/60'
                }`}
              >
                <Music className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                <span className="truncate">New Track</span>
              </button>

              <button
                type="button"
                aria-pressed={showMusic}
                onClick={() => setShowMusic((prev) => !prev)}
                className={`inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-2 text-[11px] sm:text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--accent)] ${
                  showMusic
                    ? 'border-[var(--line)] bg-[var(--card-2)] text-[var(--ink)] hover:border-[var(--accent)]/40'
                    : 'border-[var(--line)] bg-[var(--card-2)]/60 text-[var(--muted)]'
                }`}
              >
                {showMusic ? (
                  <Volume2 className="h-3.5 w-3.5 shrink-0 text-[var(--good)]" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" />
                )}
                <span className="truncate">{showMusic ? 'Music On' : 'Music Off'}</span>
              </button>
            </div>

            {dayPhotoCount > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="grid flex-1 min-w-[200px] grid-cols-2 rounded-xl border border-[var(--line)] bg-[var(--card-2)] p-1">
                  <button
                    type="button"
                    aria-pressed={currentVisualMode === 'photo'}
                    onClick={() => setVisualMode('photo')}
                    className={`inline-flex min-h-8 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--accent)] ${
                      currentVisualMode === 'photo'
                        ? 'bg-[var(--accent)] text-[var(--accent-ink)] shadow-sm'
                        : 'text-[var(--muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    <Camera className="h-3.5 w-3.5" /> Table Photo
                  </button>
                  <button
                    type="button"
                    aria-pressed={currentVisualMode === 'covers'}
                    onClick={() => setVisualMode('covers')}
                    className={`inline-flex min-h-8 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--accent)] ${
                      currentVisualMode === 'covers'
                        ? 'bg-[var(--accent)] text-[var(--accent-ink)] shadow-sm'
                        : 'text-[var(--muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    <ImageIcon className="h-3.5 w-3.5" /> Game Covers
                  </button>
                </div>

                {dayPhotoCount >= 2 && currentVisualMode === 'photo' && (
                  <button
                    type="button"
                    onClick={() => setPhotoIndex((i) => (i + 1) % dayPhotoCount)}
                    className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--card-2)] px-3 text-xs font-semibold text-[var(--ink)] transition-colors hover:border-[var(--accent)]/40 hover:bg-[var(--card-3)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] tabular-nums"
                  >
                    <Camera className="h-3.5 w-3.5 text-[var(--accent)]" />
                    <span>
                      Switch Photo ({formatNumber(currentPhotoNum)}/{formatNumber(dayPhotoCount)})
                    </span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Action Footer */}
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-subtle)] pt-2">
            {canNativeShare && (
              <Button
                variant="primary"
                size="sm"
                onClick={handleNativeShare}
                disabled={isRendering || !cardBlob}
                className="min-h-10 px-3.5 text-xs font-bold sm:text-sm"
              >
                <Share2 className="mr-1.5 h-4 w-4" /> Share
              </Button>
            )}
            <Button
              variant={canNativeShare ? 'secondary' : 'primary'}
              size="sm"
              onClick={handleDownloadPng}
              disabled={isRendering || !cardBlob}
              className="min-h-10 px-3.5 text-xs sm:text-sm"
            >
              <Download className="mr-1.5 h-4 w-4" /> Download PNG
            </Button>
            {canCopyImage && (
              <Button
                variant="secondary"
                size="sm"
                onClick={handleCopyImage}
                disabled={isRendering || !cardBlob}
                className="min-h-10 px-3.5 text-xs sm:text-sm"
              >
                {copied ? (
                  <Check className="mr-1.5 h-4 w-4 text-[var(--good)]" />
                ) : (
                  <Copy className="mr-1.5 h-4 w-4" />
                )}
                {copied ? 'Copied!' : 'Copy Image'}
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={onClose}
              className="min-h-10 px-3 text-xs text-[var(--text-muted)] sm:text-sm"
            >
              Close
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
};

export default DayDigestShareModal;
