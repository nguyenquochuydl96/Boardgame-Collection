import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  Download,
  FileText,
  Image as ImageIcon,
  Loader2,
  Lock,
  Music,
  PenLine,
  RefreshCw,
  Share2,
  Shuffle,
} from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { BoardGame, PlaySession } from '../../types';
import {
  MAX_CUSTOM_DISPATCH,
  type ShareCardFormat,
  buildSessionShareCardData,
  extractCalendarDate,
} from '../../lib/shareCard';
import { readSeenShareHistory, recordSeenShareHistory } from '../../lib/shareCardHistory';
import { renderSessionShareCard } from '../../lib/shareCardRenderer';
import { useLocationStore } from '../../store/useLocationStore';
import { usePlayerStore } from '../../store/usePlayerStore';
import { useSessionStore } from '../../store/useSessionStore';

export interface SessionShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  session: PlaySession;
  game?: BoardGame | null;
}

const FORMAT_OPTIONS: ReadonlyArray<{ id: ShareCardFormat; label: string; requiresPhoto?: boolean }> = [
  { id: 'broadsheet', label: 'Front Page' },
  { id: 'cover_extra', label: 'Photo', requiresPhoto: true },
  { id: 'gazette', label: 'Special' },
  { id: 'almanac', label: 'Almanac' },
];

export const SessionShareModal: React.FC<SessionShareModalProps> = ({
  isOpen,
  onClose,
  session,
  game,
}) => {
  const [headline, setHeadline] = useState('');
  const [debouncedHeadline, setDebouncedHeadline] = useState('');
  const [showCustomNote, setShowCustomNote] = useState(false);
  const [customNote, setCustomNote] = useState('');
  const [debouncedNote, setDebouncedNote] = useState('');
  const [shuffleSeed, setShuffleSeed] = useState(0);
  const [storySeed, setStorySeed] = useState(0);
  const [musicSeed, setMusicSeed] = useState(0);
  const [lockedFormat, setLockedFormat] = useState<ShareCardFormat | undefined>(undefined);
  const [lockedMusicKey, setLockedMusicKey] = useState<string | undefined>(undefined);
  const [lockedFromLossArticle, setLockedFromLossArticle] = useState<boolean | undefined>(undefined);
  const [baseMusicKey, setBaseMusicKey] = useState<string | undefined>(undefined);
  const [activeCardMeta, setActiveCardMeta] = useState<{
    format: ShareCardFormat;
    editionId?: string;
    musicKey?: string;
    isLossLockedMusic?: boolean;
    historicalDrama?: string;
  } | null>(null);
  const [photoSource, setPhotoSource] = useState<'box' | 'table'>('box');
  const [isRendering, setIsRendering] = useState(false);
  const [cardBlob, setCardBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [renderNonce, setRenderNonce] = useState(0);
  const activeUrlRef = useRef<string | null>(null);

  const allSessions = useSessionStore((state) => state.sessions);
  const players = usePlayerStore((state) => state.players);
  const locations = useLocationStore((state) => state.locations);
  const hasPhotos = Array.isArray(session.photos) && session.photos.length > 0;
  // Read once per opening so Shuffle and typing never change the pool mid-session.
  const history = useMemo(() => (isOpen ? readSeenShareHistory() : { seenEditionIds: [], seenMusicKeys: [] }), [isOpen, session.id]);

  const releasePreviewUrl = () => {
    if (activeUrlRef.current) {
      URL.revokeObjectURL(activeUrlRef.current);
      activeUrlRef.current = null;
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setHeadline('');
    setDebouncedHeadline('');
    setShowCustomNote(false);
    setCustomNote('');
    setDebouncedNote('');
    setShuffleSeed(0);
    setStorySeed(0);
    setMusicSeed(0);
    setLockedFormat(undefined);
    setLockedMusicKey(undefined);
    setLockedFromLossArticle(undefined);
    setBaseMusicKey(undefined);
    setActiveCardMeta(null);
    setPhotoSource('box');
    setCopied(false);
    setError(null);
  }, [isOpen, session.id]);

  // Debounce headline & custom note input (~280ms) so typing never triggers full PNG re-renders on every keystroke
  useEffect(() => {
    if (headline === debouncedHeadline && customNote === debouncedNote) return;
    const timer = window.setTimeout(() => {
      setDebouncedHeadline(headline);
      setDebouncedNote(customNote);
    }, 280);
    return () => window.clearTimeout(timer);
  }, [headline, customNote, debouncedHeadline, debouncedNote]);

  useEffect(() => () => releasePreviewUrl(), []);

  useEffect(() => {
    if (!isOpen) {
      releasePreviewUrl();
      setPreviewUrl(null);
      setCardBlob(null);
      return;
    }

    let cancelled = false;
    const generate = async () => {
      setIsRendering(true);
      setCardBlob(null);
      setError(null);
      try {
        const useTablePhoto = photoSource === 'table' && hasPhotos;
        const effectiveFormat = lockedFormat === 'cover_extra' && !hasPhotos ? undefined : lockedFormat;
        const data = buildSessionShareCardData(session, {
          game,
          allSessions,
          players,
          locations,
          useTablePhoto,
          format: effectiveFormat,
          allowPhotoFormat: hasPhotos,
          shuffleSeed,
          storySeed,
          musicSeed,
          lockedMusicKey,
          lockedFromLossArticle,
          baseMusicKey,
          customHeadline: debouncedHeadline,
          customDispatch: debouncedNote,
          seenEditionIds: history.seenEditionIds,
          seenMusicKeys: history.seenMusicKeys,
        });
        if (!cancelled) {
          setActiveCardMeta({
            format: data.format || 'broadsheet',
            editionId: data.editionId,
            musicKey: data.musicKey,
            isLossLockedMusic: data.isLossLockedMusic,
            historicalDrama: data.historicalDrama,
          });
        }
        if (data.resultStatus === 'resolved') recordSeenShareHistory(data.editionId, data.musicKey);
        const blob = await renderSessionShareCard(data, { useTablePhoto });
        if (cancelled) return;
        const nextUrl = URL.createObjectURL(blob);
        releasePreviewUrl();
        activeUrlRef.current = nextUrl;
        setCardBlob(blob);
        setPreviewUrl(nextUrl);
      } catch (caught) {
        if (!cancelled) {
          console.error('Failed to render Session Share Card:', caught);
          setError('Unable to render the share image. Please try again.');
        }
      } finally {
        if (!cancelled) setIsRendering(false);
      }
    };

    void generate();
    return () => {
      cancelled = true;
    };
  }, [
    allSessions,
    baseMusicKey,
    debouncedHeadline,
    debouncedNote,
    game,
    hasPhotos,
    history,
    isOpen,
    locations,
    lockedFormat,
    lockedFromLossArticle,
    lockedMusicKey,
    musicSeed,
    photoSource,
    players,
    renderNonce,
    session,
    shuffleSeed,
    storySeed,
  ]);

  const handleSelectFormat = (nextFormat: ShareCardFormat) => {
    if (nextFormat === 'cover_extra' && !hasPhotos) return;
    setLockedFormat(nextFormat);
    if (nextFormat === 'cover_extra' && hasPhotos) {
      setPhotoSource('table');
    }
  };

  const handleShuffleAll = () => {
    const next = shuffleSeed + 1;
    setShuffleSeed(next);
    setStorySeed(next);
    setMusicSeed(0);
    setLockedFormat(undefined);
    setLockedMusicKey(undefined);
    setLockedFromLossArticle(undefined);
    setBaseMusicKey(undefined);
  };

  const handleNewStory = () => {
    const currentFmt = lockedFormat ?? activeCardMeta?.format;
    if (currentFmt) setLockedFormat(currentFmt);
    setLockedMusicKey(activeCardMeta?.musicKey);
    setLockedFromLossArticle(activeCardMeta?.isLossLockedMusic);
    setMusicSeed(0);
    setBaseMusicKey(undefined);
    setStorySeed((seed) => seed + 1);
  };

  const handleNewTrack = () => {
    const currentFmt = lockedFormat ?? activeCardMeta?.format;
    if (currentFmt) setLockedFormat(currentFmt);
    if (musicSeed === 0 && activeCardMeta?.musicKey) {
      setBaseMusicKey(activeCardMeta.musicKey);
    }
    setLockedMusicKey(undefined);
    setLockedFromLossArticle(undefined);
    setMusicSeed((seed) => seed + 1);
  };

  const currentDisplayFormat: ShareCardFormat = lockedFormat ?? activeCardMeta?.format ?? 'broadsheet';

  const fileNameSlug = (game?.name || session.gameName || 'session')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const cleanDate = extractCalendarDate(session.datePlayed) || 'play';
  const fileName = `the-table-chronicle-${fileNameSlug || 'session'}-${cleanDate}.png`;

  const canNativeShare = Boolean(
    cardBlob &&
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [new File([cardBlob], fileName, { type: 'image/png' })] })
  );
  const browserClipboard = typeof navigator === 'undefined'
    ? undefined
    : (navigator as Navigator & { clipboard?: Clipboard }).clipboard;
  const canCopyImage = Boolean(
    cardBlob && typeof browserClipboard?.write === 'function' && typeof ClipboardItem !== 'undefined'
  );

  const shareImage = async () => {
    if (!cardBlob || !canNativeShare) return;
    try {
      await navigator.share({
        files: [new File([cardBlob], fileName, { type: 'image/png' })],
        title: `${game?.name || session.gameName} — The Table Chronicle`,
      });
    } catch (caught) {
      if ((caught as DOMException).name !== 'AbortError') console.error('Native image share failed:', caught);
    }
  };

  const savePng = () => {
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

  const copyImage = async () => {
    if (!cardBlob || !canCopyImage || !navigator.clipboard) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': cardBlob })]);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch (caught) {
      console.error('Image clipboard write failed:', caught);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Share The Table Chronicle" maxWidthClass="max-w-xl">
      <div className="min-w-0 space-y-3.5 pt-1">
        <div className="space-y-2.5 border-b border-[var(--border-subtle)] pb-3">
          <div className="space-y-1.5">
            <label htmlFor="share-card-headline" className="text-xs font-semibold text-[var(--muted)]">
              Headline <span className="font-normal">(optional)</span>
            </label>
            <input
              id="share-card-headline"
              value={headline}
              maxLength={120}
              onChange={(event) => setHeadline(event.target.value)}
              placeholder="Write your own front-page headline..."
              className="min-w-0 w-full rounded-xl border border-[var(--line)] bg-[var(--card-2)] px-3 py-2 text-sm text-[var(--ink)] placeholder:text-[var(--muted)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
            />
            <button
              type="button"
              aria-expanded={showCustomNote}
              aria-controls="share-card-dispatch"
              onClick={() => setShowCustomNote((open) => !open)}
              className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-lg px-1 text-xs font-semibold text-[var(--accent)] hover:underline focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            >
              <PenLine className="h-3.5 w-3.5" /> {showCustomNote ? 'Hide custom note' : 'Add custom note'}
            </button>
            {showCustomNote && (
              <textarea
                id="share-card-dispatch"
                value={customNote}
                maxLength={MAX_CUSTOM_DISPATCH}
                rows={2}
                onChange={(event) => setCustomNote(event.target.value)}
                placeholder="Write your own line for the DISPATCH section..."
                aria-label="Custom dispatch note"
                className="min-w-0 w-full resize-none rounded-xl border border-[var(--line)] bg-[var(--card-2)] px-3 py-2 text-sm text-[var(--ink)] placeholder:text-[var(--muted)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
              />
            )}
          </div>

          {hasPhotos && (
            <fieldset className="min-w-0 space-y-1">
              <legend className="text-xs font-semibold text-[var(--muted)]">Front-page image</legend>
              <div className="grid grid-cols-2 rounded-xl border border-[var(--line)] bg-[var(--card-2)] p-1">
                <button
                  type="button"
                  aria-pressed={photoSource === 'box'}
                  onClick={() => setPhotoSource('box')}
                  className={`inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--accent)] ${
                    photoSource === 'box'
                      ? 'bg-[var(--accent)] text-[var(--accent-ink)] shadow-sm'
                      : 'text-[var(--muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  <ImageIcon className="h-3.5 w-3.5" /> Game cover
                </button>
                <button
                  type="button"
                  aria-pressed={photoSource === 'table'}
                  onClick={() => setPhotoSource('table')}
                  className={`inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--accent)] ${
                    photoSource === 'table'
                      ? 'bg-[var(--accent)] text-[var(--accent-ink)] shadow-sm'
                      : 'text-[var(--muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  <Camera className="h-3.5 w-3.5" /> Table photo
                </button>
              </div>
            </fieldset>
          )}
        </div>

        <div
          data-testid="share-card-preview-stage"
          data-format={activeCardMeta?.format || ''}
          data-edition-id={activeCardMeta?.editionId || ''}
          data-music-key={activeCardMeta?.musicKey || ''}
          data-drama={activeCardMeta?.historicalDrama || ''}
          className="relative flex min-h-[250px] max-h-[42vh] sm:max-h-[48vh] items-center justify-center overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-2 sm:p-3.5"
        >
          {isRendering && !previewUrl ? (
            <div className="flex flex-col items-center gap-3 py-10 text-[var(--muted)]">
              <Loader2 className="h-8 w-8 animate-spin text-[var(--accent)]" />
              <p className="text-sm font-medium">Preparing the front-page preview…</p>
            </div>
          ) : error ? (
            <div className="px-4 py-10 text-center text-sm text-[var(--bad)]">
              <p>{error}</p>
              <Button
                variant="secondary"
                size="sm"
                className="mt-3"
                onClick={() => setRenderNonce((value) => value + 1)}
              >
                <RefreshCw className="mr-1.5 h-4 w-4" /> Retry
              </Button>
            </div>
          ) : previewUrl ? (
            <div className="relative flex max-h-[38vh] sm:max-h-[44vh] w-auto items-center justify-center">
              <img
                src={previewUrl}
                alt={`The Table Chronicle front-page preview for ${game?.name || session.gameName}`}
                className={`max-h-[38vh] sm:max-h-[44vh] max-w-full rounded-xl object-contain shadow-2xl transition-opacity duration-200 ${
                  isRendering ? 'opacity-40 blur-[1px]' : 'opacity-100'
                }`}
              />
              {isRendering && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-xl bg-black/40 text-white">
                  <Loader2 className="h-7 w-7 animate-spin text-[var(--accent)]" />
                  <span className="text-xs font-semibold uppercase tracking-wide">Updating preview…</span>
                </div>
              )}
            </div>
          ) : null}
        </div>

        {/* Direct Edition Format Picker + Independent Story/Track Controls */}
        <div className="space-y-2.5">
          <div className="space-y-1">
            <div
              role="group"
              aria-label="Chronicle layout format"
              className="grid grid-cols-4 gap-1.5"
            >
              {FORMAT_OPTIONS.map((option) => {
                const isLocked = Boolean(option.requiresPhoto && !hasPhotos);
                const isActive = !isLocked && currentDisplayFormat === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    disabled={isLocked}
                    aria-pressed={isActive}
                    title={
                      isLocked
                        ? 'Add a table photo to unlock Photo Edition'
                        : `Switch layout to ${option.label}`
                    }
                    onClick={() => handleSelectFormat(option.id)}
                    className={`inline-flex min-h-10 items-center justify-center gap-1 rounded-xl border px-1.5 text-[11px] sm:text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--accent)] ${
                      isLocked
                        ? 'cursor-not-allowed border-dashed border-[var(--line)] bg-[var(--card-2)]/60 text-[var(--muted)]/70'
                        : isActive
                        ? 'cursor-pointer border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)] shadow-sm'
                        : 'cursor-pointer border-[var(--line)] bg-[var(--card-2)] text-[var(--muted)] hover:border-[var(--accent)]/40 hover:text-[var(--ink)]'
                    }`}
                  >
                    {isLocked && <Lock className="h-3 w-3 shrink-0" />}
                    <span className="truncate">{option.label}</span>
                  </button>
                );
              })}
            </div>
            {!hasPhotos && (
              <p className="text-[11px] text-[var(--muted)] flex items-center gap-1 px-0.5">
                <Lock className="h-3 w-3 shrink-0 opacity-75" />
                Add a table photo to unlock Photo Edition.
              </p>
            )}
          </div>

          <div className="grid grid-cols-[1.2fr_1fr_1fr] gap-1.5">
            <button
              type="button"
              onClick={handleShuffleAll}
              className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--accent)]/35 bg-[var(--accent-soft)] px-2.5 text-[11px] sm:text-xs font-bold text-[var(--accent)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--accent-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            >
              <Shuffle className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Shuffle All</span>
            </button>
            <button
              type="button"
              onClick={handleNewStory}
              className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--card-2)] px-2 text-[11px] sm:text-xs font-semibold text-[var(--ink)] transition-colors hover:border-[var(--accent)]/40 hover:bg-[var(--card-3)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            >
              <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
              <span className="truncate">New Story</span>
            </button>
            <button
              type="button"
              onClick={handleNewTrack}
              className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--card-2)] px-2 text-[11px] sm:text-xs font-semibold text-[var(--ink)] transition-colors hover:border-[var(--accent)]/40 hover:bg-[var(--card-3)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            >
              <Music className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
              <span className="truncate">New Track</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-subtle)] pt-2">
          {canNativeShare && (
            <Button
              variant="primary"
              size="sm"
              onClick={shareImage}
              disabled={isRendering || !cardBlob}
              className="min-h-10 px-3.5 text-xs font-bold sm:text-sm"
            >
              <Share2 className="mr-1.5 h-4 w-4" /> Share Image
            </Button>
          )}
          <Button
            variant="secondary"
            size="sm"
            onClick={savePng}
            disabled={isRendering || !cardBlob}
            className="min-h-10 px-3.5 text-xs sm:text-sm"
          >
            <Download className="mr-1.5 h-4 w-4" /> Save PNG
          </Button>
          {canCopyImage && (
            <Button
              variant="secondary"
              size="sm"
              onClick={copyImage}
              disabled={isRendering || !cardBlob}
              className="min-h-10 px-3.5 text-xs sm:text-sm"
            >
              {copied ? <Check className="mr-1.5 h-4 w-4 text-[var(--good)]" /> : <Copy className="mr-1.5 h-4 w-4" />}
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
    </Modal>
  );
};
