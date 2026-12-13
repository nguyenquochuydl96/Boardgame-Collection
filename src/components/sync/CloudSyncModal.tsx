import React, { useState } from 'react';
import {
  Cloud,
  CloudCheck,
  CloudOff,
  RefreshCw,
  Copy,
  Check,
  ExternalLink,
  ShieldCheck,
  Smartphone,
  Database,
  KeyRound,
  AlertTriangle,
  Radio,
  ArrowUpRight,
  Sparkles,
  Eye,
  Upload,
  Lock,
  LogIn,
  LogOut,
} from 'lucide-react';
import { Modal } from '../ui/Modal';
import { ConfirmModal } from '../ui/ConfirmModal';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { cn } from '../ui/cn';
import { useSyncStore, DEFAULT_PUBLIC_SLUG } from '../../store/useSyncStore';
import {
  pushVaultToCloud,
  pullVaultFromCloud,
  testSupabaseConnection,
  generateMobileSyncLink,
  getSupabaseClient,
  getVaultAuthSession,
  signInVaultOwner,
  signOutVaultOwner,
  subscribeVaultAuthState,
  VaultAuthSessionInfo,
  SQL_SETUP_SCRIPT,
} from '../../lib/supabaseSync';
import {
  buildPublicSnapshotPayload,
  buildPublicSpectatorUrl,
  measurePublicSnapshotSize,
  publishPublicSnapshot,
  type PublicSnapshotSizeInfo,
  validatePublicSlug,
} from '../../lib/publicSnapshot';
import { useGameStore } from '../../store/useGameStore';
import { useSessionStore } from '../../store/useSessionStore';
import { usePlayerStore } from '../../store/usePlayerStore';
import { useOnlineStatus, resolveEffectiveSyncStatus } from '../../hooks/useOnlineStatus';
import { getSyncStatusView } from './syncStatus';
import { ConflictBackupRecovery } from './ConflictBackupRecovery';

interface CloudSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  onReviewConflict?: () => void;
}

const LOCAL_STORAGE_ESTIMATED_LIMIT_BYTES = 5 * 1024 * 1024;
const LOCAL_STORAGE_WARN_RATIO = 0.7;

function measureLocalStorageBytes(): number {
  if (typeof window === 'undefined' || !window.localStorage) return 0;
  try {
    let totalChars = 0;
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key === null) continue;
      const value = window.localStorage.getItem(key) || '';
      totalChars += key.length + value.length;
    }
    return totalChars * 2;
  } catch {
    return 0;
  }
}

function formatStorageMb(bytes: number): string {
  const mb = Math.max(0, bytes) / (1024 * 1024);
  return `${mb.toFixed(2)} MB`;
}

function formatApproxKb(bytes: number): string {
  const kb = Math.max(1, Math.round(bytes / 1024));
  return `~${kb.toLocaleString()} KB`;
}

export const CloudSyncModal: React.FC<CloudSyncModalProps> = ({ isOpen, onClose, onReviewConflict }) => {
  const {
    supabaseUrl,
    supabaseAnonKey,
    vaultId,
    publicSlug,
    lastPublicPublishedAt,
    isEnabled,
    autoSync,
    lastSyncedAt,
    syncStatus,
    syncConflict,
    hasCompletedInitialPull,
    syncBaseline,
    pendingChanges,
    errorMessage,
    setCredentials,
    setPublicSlug,
    setLastPublicPublishedAt,
    setAutoSync,
    disconnect,
  } = useSyncStore();

  const isOnline = useOnlineStatus();
  const conflictActive = syncStatus === 'conflict' || Boolean(syncConflict);
  const effectiveSyncStatus = resolveEffectiveSyncStatus(syncStatus, isOnline, conflictActive);
  const statusView = getSyncStatusView({ isEnabled, status: effectiveSyncStatus, lastSyncedAt, hasConflict: conflictActive, hasCompletedInitialPull, hasKnownBaseline: Boolean(syncBaseline), pendingChanges });

  const [activeTab, setActiveTab] = useState<'status' | 'connect' | 'guide'>(
    isEnabled ? 'status' : 'connect'
  );

  // Form state
  const [urlInput, setUrlInput] = useState(supabaseUrl);
  const [keyInput, setKeyInput] = useState(supabaseAnonKey);
  const [vaultInput, setVaultInput] = useState(vaultId || '');

  // Supabase Auth (Owner Sign-In) state
  const [authSession, setAuthSession] = useState<VaultAuthSessionInfo | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [isTesting, setIsTesting] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [copiedSql, setCopiedSql] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedPublicLink, setCopiedPublicLink] = useState(false);
  const [slugInput, setSlugInput] = useState(publicSlug || DEFAULT_PUBLIC_SLUG);
  const [isPublishingPublic, setIsPublishingPublic] = useState(false);
  const [isUpdatingApp, setIsUpdatingApp] = useState(false);
  const [isDisconnectConfirmOpen, setIsDisconnectConfirmOpen] = useState(false);
  const [localStorageBytes, setLocalStorageBytes] = useState(0);
  const [snapshotSizeInfo, setSnapshotSizeInfo] = useState<PublicSnapshotSizeInfo | null>(null);

  const refreshStorageStats = React.useCallback(async () => {
    setLocalStorageBytes(measureLocalStorageBytes());
    try {
      const payload = buildPublicSnapshotPayload({
        games: useGameStore.getState().games,
        players: usePlayerStore.getState().players,
        sessions: useSessionStore.getState().sessions,
      });
      const size = await measurePublicSnapshotSize(payload);
      setSnapshotSizeInfo(size);
    } catch {
      // Non-critical diagnostic display
    }
  }, []);

  const slugValidation = validatePublicSlug(slugInput, vaultId);
  const publicPreviewHash = buildPublicSpectatorUrl(slugValidation.normalized || slugInput || DEFAULT_PUBLIC_SLUG);

  const handleForceAppUpdate = async () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setActionSuccess(null);
      setActionError('You are offline. Connect to the internet before updating so your offline cache stays intact.');
      return;
    }
    setIsUpdatingApp(true);
    setActionError(null);
    try {
      if (typeof window !== 'undefined' && (window as any).forceAppUpdate) {
        const updated = await (window as any).forceAppUpdate();
        if (updated === false) {
          setIsUpdatingApp(false);
          setActionError('You are offline. Connect to the internet before updating so your offline cache stays intact.');
        }
      } else {
        window.location.reload();
      }
    } catch {
      setIsUpdatingApp(false);
      setActionError('Could not refresh the app right now. Check your connection and try again.');
    }
  };

  React.useEffect(() => {
    if (isOpen) {
      setUrlInput(supabaseUrl);
      setKeyInput(supabaseAnonKey);
      setVaultInput(vaultId || '');
      setSlugInput(publicSlug || DEFAULT_PUBLIC_SLUG);
      setActiveTab(isEnabled ? 'status' : 'connect');
      setActionSuccess(null);
      setActionError(null);
      setAuthError(null);
      void refreshStorageStats();
    }
  }, [isOpen, isEnabled, supabaseUrl, supabaseAnonKey, vaultId, publicSlug, refreshStorageStats]);

  React.useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setAuthChecked(false);
    void getVaultAuthSession({ supabaseUrl, supabaseAnonKey }).then((session) => {
      if (cancelled) return;
      setAuthSession(session);
      setAuthChecked(true);
    });
    const unsubscribe = subscribeVaultAuthState(
      (session) => {
        if (cancelled) return;
        setAuthSession(session);
        setAuthChecked(true);
      },
      { supabaseUrl, supabaseAnonKey }
    );
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [isOpen, supabaseUrl, supabaseAnonKey]);

  const handleOwnerSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setActionError(null);
    setActionSuccess(null);
    setIsAuthenticating(true);

    const authRes = await signInVaultOwner(emailInput, passwordInput, {
      supabaseUrl,
      supabaseAnonKey,
    });

    if (!authRes.success) {
      setIsAuthenticating(false);
      setAuthError(authRes.error);
      return;
    }

    setAuthSession(authRes.session);
    setAuthChecked(true);
    setPasswordInput('');
    setIsAuthenticating(false);
    setActionSuccess(`Signed in as ${authRes.session.email || 'Vault Owner'}.`);

    if (isEnabled && vaultId && !hasCompletedInitialPull) {
      setIsSyncing(true);
      const localGames = useGameStore.getState().games.length;
      const localSessions = useSessionStore.getState().sessions.length;
      const isLocalEmpty = localGames === 0 && localSessions === 0;
      const pullRes = await pullVaultFromCloud(isLocalEmpty ? 'replace' : 'merge');
      setIsSyncing(false);

      if (pullRes.success) {
        setActionSuccess(`Signed in as ${authRes.session.email || 'Vault Owner'} and synced vault.`);
      } else if (useSyncStore.getState().syncConflict && onReviewConflict) {
        onReviewConflict();
      } else if (pullRes.error) {
        setActionError(pullRes.error);
      }
    }
  };

  const handleOwnerSignOut = async () => {
    setAuthError(null);
    setActionError(null);
    setActionSuccess(null);
    setIsAuthenticating(true);
    const res = await signOutVaultOwner({ supabaseUrl, supabaseAnonKey });
    setIsAuthenticating(false);
    if (!res.success) {
      setAuthError(res.error || 'Could not sign out.');
      return;
    }
    setAuthSession(null);
    setActionSuccess('Signed out. Cloud sync and Realtime are paused; local data remains safe on this device.');
  };

  const handleTestAndSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim() || !keyInput.trim() || !vaultInput.trim()) {
      setActionError('Please fill in all three fields: Supabase URL, Anon Key, and Sync Room Code.');
      return;
    }

    setIsTesting(true);
    setActionError(null);
    setActionSuccess(null);

    const result = await testSupabaseConnection(urlInput.trim(), keyInput.trim());
    setIsTesting(false);

    if (!result.success) {
      setActionError(result.message);
      return;
    }

    setCredentials(urlInput.trim(), keyInput.trim(), vaultInput.trim());
    setActionSuccess('Successfully connected! Syncing collection with cloud...');

    // Pull from cloud first to download remote data and avoid pushing empty/default state
    setIsSyncing(true);
    const localGames = useGameStore.getState().games.length;
    const localSessions = useSessionStore.getState().sessions.length;
    const isLocalEmpty = localGames === 0 && localSessions === 0;

    const pullRes = await pullVaultFromCloud(isLocalEmpty ? 'replace' : 'merge');
    setIsSyncing(false);

    if (pullRes.success) {
      setActionSuccess('Connected. Review cloud sync status below.');
      setActiveTab('status');
    } else if (pullRes.authRequired) {
      setActionSuccess('Credentials saved! Sign in with your Owner account below to start syncing.');
      setActiveTab('status');
    } else {
      setActionSuccess(null);
      setActionError(pullRes.error || 'Failed to sync initial collection data.');
    }
  };

  const handleManualPush = async () => {
    setIsSyncing(true);
    setActionSuccess(null);
    setActionError(null);

    const res = await pushVaultToCloud();
    setIsSyncing(false);

    if (res.success) {
      setActionSuccess('Upload request completed. Check the sync status for any remaining changes.');
      void refreshStorageStats();
    } else {
      setActionError(res.error || 'Upload failed.');
    }
  };

  const handleManualPull = async () => {
    setIsSyncing(true);
    setActionSuccess(null);
    setActionError(null);

    const res = await pullVaultFromCloud('replace', { allowConflictOnPending: true });
    setIsSyncing(false);

    if (res.success) {
      setActionSuccess('Cloud review completed. Check the sync status for any remaining changes.');
      void refreshStorageStats();
    } else if (useSyncStore.getState().syncConflict && onReviewConflict) {
      onReviewConflict();
    } else {
      setActionError(res.error || 'Download failed.');
    }
  };

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(SQL_SETUP_SCRIPT);
      setCopiedSql(true);
      setTimeout(() => setCopiedSql(false), 2500);
    } catch {}
  };

  const handleCopyMobileLink = async () => {
    const link = generateMobileSyncLink();
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 3000);
    } catch {}
  };

  const handleSlugChange = (nextRaw: string) => {
    setSlugInput(nextRaw);
    const check = validatePublicSlug(nextRaw, vaultId);
    if (check.valid) {
      setPublicSlug(check.normalized);
    }
  };

  const handleCopyPublicLink = async () => {
    if (!slugValidation.valid) return;
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';
    const url = buildPublicSpectatorUrl(slugValidation.normalized, origin, pathname);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedPublicLink(true);
      setTimeout(() => setCopiedPublicLink(false), 2500);
    } catch {}
  };

  const handlePublishPublicNow = async () => {
    const check = validatePublicSlug(slugInput, vaultId);
    if (!check.valid) {
      setActionSuccess(null);
      setActionError(check.error || 'Invalid public slug.');
      return;
    }
    setPublicSlug(check.normalized);
    setIsPublishingPublic(true);
    setActionSuccess(null);
    setActionError(null);

    const res = await publishPublicSnapshot({
      supabaseUrl,
      supabaseAnonKey,
      vaultId,
      slug: check.normalized,
      games: useGameStore.getState().games,
      players: usePlayerStore.getState().players,
      sessions: useSessionStore.getState().sessions,
      client: getSupabaseClient() ?? undefined,
    });
    setIsPublishingPublic(false);

    if (res.success) {
      setLastPublicPublishedAt(res.updatedAt);
      if (res.sizeInfo) {
        setSnapshotSizeInfo(res.sizeInfo);
      }
      setLocalStorageBytes(measureLocalStorageBytes());
      setActionSuccess(`Published public spectator snapshot at ${buildPublicSpectatorUrl(res.slug)}.`);
    } else {
      setActionError(res.error || 'Failed to publish public snapshot.');
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Cloud Sync (Cross-Device)"
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-5">
        {/* Tab navigation */}
        <div className="flex gap-1 sm:gap-2 p-1 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
          {isEnabled && (
            <button
              type="button"
              onClick={() => setActiveTab('status')}
              className={cn(
                'flex-1 py-1.5 sm:py-2 px-1.5 sm:px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1 sm:gap-1.5 text-center',
                activeTab === 'status'
                  ? 'bg-[var(--accent)] text-[var(--accent-ink)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--ink)]'
              )}
            >
              <CloudCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span className="hidden sm:inline">Sync Dashboard</span>
              <span className="sm:hidden">Status</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveTab('connect')}
            className={cn(
              'flex-1 py-1.5 sm:py-2 px-1.5 sm:px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1 sm:gap-1.5 text-center',
              activeTab === 'connect'
                ? 'bg-[var(--accent)] text-[var(--accent-ink)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--ink)]'
            )}
          >
            <KeyRound className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span className="hidden sm:inline">{isEnabled ? 'Credentials' : 'Connect Cloud'}</span>
            <span className="sm:hidden">{isEnabled ? 'Keys' : 'Connect'}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('guide')}
            className={cn(
              'flex-1 py-1.5 sm:py-2 px-1.5 sm:px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1 sm:gap-1.5 text-center',
              activeTab === 'guide'
                ? 'bg-[var(--accent)] text-[var(--accent-ink)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--ink)]'
            )}
          >
            <Database className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span className="hidden sm:inline">Setup Guide (SQL)</span>
            <span className="sm:hidden">Guide</span>
          </button>
        </div>

        {/* Feedback Messages */}
        {actionSuccess && (
          <div className="p-3.5 rounded-xl bg-[var(--good-soft)] border border-[var(--good)]/30 text-[var(--good)] text-xs flex items-center gap-2.5">
            <Check className="w-4 h-4 shrink-0 text-[var(--good)]" />
            <span>{actionSuccess}</span>
          </div>
        )}

        {actionError && (
          <div className="p-3.5 rounded-xl bg-[var(--bad-soft)] border border-[var(--bad)]/30 text-[var(--bad)] text-xs flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 text-[var(--bad)] mt-0.5" />
            <span className="leading-relaxed">{actionError}</span>
          </div>
        )}

        {/* TAB 1: SYNC DASHBOARD & STATUS */}
        {activeTab === 'status' && isEnabled && (
          <div className="space-y-4">
            {/* Owner Sign-In (Supabase Auth) */}
            <div className="p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={cn(
                      'w-8 h-8 rounded-xl flex items-center justify-center shrink-0',
                      authSession
                        ? 'bg-[var(--good-soft)] text-[var(--good)]'
                        : 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                    )}
                  >
                    {authSession ? <ShieldCheck className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                  </div>
                  <div className="min-w-0">
                    <h5 className="font-bold text-xs text-[var(--ink)]">
                      Owner Account (Supabase Auth)
                    </h5>
                    <p className="text-[11px] text-[var(--text-secondary)] truncate">
                      {authSession
                        ? authSession.email || 'Authenticated Vault Owner'
                        : 'Sign in required to Pull, Push, or Publish Public Snapshot.'}
                    </p>
                  </div>
                </div>
                {authSession && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={handleOwnerSignOut}
                    disabled={isAuthenticating || isSyncing}
                    className="shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5 mr-1.5" />
                    Sign Out
                  </Button>
                )}
              </div>

              {authSession ? (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--good-soft)] border border-[var(--good)]/30 text-[11px] font-bold text-[var(--good)]">
                  <Check className="w-3 h-3" />
                  <span>Authenticated Owner · {authSession.email || authSession.userId}</span>
                </div>
              ) : (
                <form onSubmit={handleOwnerSignIn} className="space-y-2.5 pt-1">
                  {authError && (
                    <div className="p-2.5 rounded-xl bg-[var(--bad-soft)] border border-[var(--bad)]/30 text-[var(--bad)] text-xs flex items-start gap-2">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{authError}</span>
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <Input
                      type="email"
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder="owner@example.com"
                      autoComplete="email"
                      disabled={isAuthenticating}
                      aria-label="Owner Email"
                      required
                    />
                    <Input
                      type="password"
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      placeholder="Owner password"
                      autoComplete="current-password"
                      disabled={isAuthenticating}
                      aria-label="Owner Password"
                      required
                    />
                  </div>
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    disabled={isAuthenticating || !isOnline}
                    className="w-full justify-center font-bold"
                  >
                    {isAuthenticating ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                        Signing In...
                      </>
                    ) : (
                      <>
                        <LogIn className="w-3.5 h-3.5 mr-1.5" />
                        Sign In as Vault Owner
                      </>
                    )}
                  </Button>
                </form>
              )}
            </div>

            {/* Realtime Status Banner */}
            <div className="p-4 rounded-2xl bg-[var(--card-2)] border border-[var(--line)] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[var(--card)] text-[var(--ink)] flex items-center justify-center shadow-sm">
                    <Radio className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h4 className="font-display font-bold text-sm text-[var(--text-primary)]">Cloud Sync</h4>
                    <p className="text-[11px] text-[var(--text-secondary)]">Sync may wait for a connection or your review.</p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full border border-[var(--line)] text-[11px] font-bold" role="status">
                  {statusView.label}
                </span>
              </div>
              {errorMessage && <p role="alert" className="text-sm text-[var(--bad)] break-words">{errorMessage}</p>}
              {conflictActive && (
                <div className="p-3 rounded-xl bg-[var(--bad-soft)] border border-[var(--bad)]/30 space-y-2.5">
                  <p className="text-xs sm:text-sm text-[var(--bad)] font-medium">
                    A sync conflict needs your decision before automatic sync can continue.
                  </p>
                  {onReviewConflict && (
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      onClick={onReviewConflict}
                      className="w-full sm:w-auto justify-center"
                    >
                      <AlertTriangle className="w-3.5 h-3.5 mr-1.5" />
                      Review Conflict Now
                    </Button>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-2 border-t border-[var(--line)] text-xs">
                <div>
                  <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider block font-bold">
                    Sync Room Code
                  </span>
                  <span className="font-mono font-bold text-[var(--accent)] truncate block mt-0.5">
                    {vaultId}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider block font-bold">
                    Last Synced
                  </span>
                  <span className="font-mono text-[var(--text-primary)] truncate block mt-0.5">
                    {lastSyncedAt
                      ? new Date(lastSyncedAt).toLocaleTimeString()
                      : 'Never'}
                  </span>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider block font-bold">
                    Auto-Sync
                  </span>
                  <button
                    type="button"
                    aria-pressed={autoSync}
                    onClick={() => setAutoSync(!autoSync)}
                    className={cn(
                      'mt-0.5 inline-flex items-center gap-1.5 font-semibold cursor-pointer hover:underline',
                      autoSync ? 'text-[var(--good)]' : 'text-[var(--warn)]'
                    )}
                    title="Click to toggle Auto-Sync"
                  >
                    <span>{autoSync ? 'Enabled' : 'Manual'}</span>
                    <span className="text-[10px] font-normal text-[var(--muted)]">(toggle)</span>
                  </button>
                </div>
              </div>

              {/* Compact Local Storage & Public Snapshot Size Telemetry */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2.5 border-t border-[var(--line)] text-xs tabular-nums">
                {(() => {
                  const storageRatio = localStorageBytes / LOCAL_STORAGE_ESTIMATED_LIMIT_BYTES;
                  const isNearQuota = storageRatio >= LOCAL_STORAGE_WARN_RATIO;
                  return (
                    <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--card)] border border-[var(--line)]">
                      <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider font-bold">
                        Browser Storage
                      </span>
                      <span
                        className={cn(
                          'font-mono font-bold text-[11px]',
                          isNearQuota ? 'text-[var(--warn)]' : 'text-[var(--ink-2)]'
                        )}
                        title="Estimated UTF-16 localStorage usage vs ~5 MB browser quota"
                      >
                        {formatStorageMb(localStorageBytes)} / ~5 MB
                        {isNearQuota ? ' ⚠️' : ''}
                      </span>
                    </div>
                  );
                })()}

                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--card)] border border-[var(--line)]">
                  <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider font-bold">
                    Public Snapshot
                  </span>
                  <span className="font-mono font-bold text-[11px] text-[var(--ink-2)]">
                    {snapshotSizeInfo
                      ? snapshotSizeInfo.gzipBytes !== null
                        ? `${formatApproxKb(snapshotSizeInfo.jsonBytes)} (gzip ${formatApproxKb(snapshotSizeInfo.gzipBytes)})`
                        : formatApproxKb(snapshotSizeInfo.jsonBytes)
                      : 'Calculating...'}
                  </span>
                </div>
              </div>
            </div>

            {/* Manual Sync Actions */}
            <div className="p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h5 className="font-display font-bold text-xs uppercase tracking-wider text-[var(--text-secondary)]">
                  Manual Actions
                </h5>
                {authChecked && !authSession && (
                  <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-300">
                    Sign in required
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-2.5">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleManualPush}
                  disabled={!authSession || isSyncing || conflictActive || syncStatus === 'syncing'}
                  className="flex-1 min-w-[140px] justify-center"
                >
                  <RefreshCw className={cn('w-3.5 h-3.5 mr-1.5', isSyncing && 'animate-spin')} />
                  Push Local to Cloud
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleManualPull}
                  disabled={!authSession || isSyncing || conflictActive || syncStatus === 'syncing'}
                  className="flex-1 min-w-[140px] justify-center"
                >
                  <Cloud className="w-3.5 h-3.5 mr-1.5 text-cyan-400" />
                  Pull Cloud to Local
                </Button>
              </div>
            </div>

            {/* Public Share View (Read-Only) */}
            <div className="p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-3">
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
                    <Eye className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h5 className="font-bold text-xs text-[var(--ink)]">
                      Public Share View (Read-Only)
                    </h5>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      Auto-publishes lightweight stats (no notes, photos, or venues) after each Cloud Push.
                    </p>
                  </div>
                </div>
                {lastPublicPublishedAt && (
                  <span className="text-[10px] font-mono text-[var(--text-muted)] whitespace-nowrap shrink-0">
                    {new Date(lastPublicPublishedAt).toLocaleTimeString()}
                  </span>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold text-[var(--text-secondary)]">
                  Public Slug (Share Route)
                </label>
                <div className="flex items-center gap-2">
                  <Input
                    value={slugInput}
                    onChange={(e) => handleSlugChange(e.target.value)}
                    placeholder="bg-crew"
                    disabled={isPublishingPublic}
                    aria-label="Public Share Slug"
                    className="font-mono text-xs"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={handleCopyPublicLink}
                    disabled={!slugValidation.valid}
                    title="Copy Public Spectator Link"
                    className="shrink-0"
                  >
                    {copiedPublicLink ? (
                      <Check className="w-3.5 h-3.5 text-[var(--good)]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </Button>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
                  {slugValidation.valid ? (
                    <span className="font-mono text-[var(--accent)] truncate">
                      Preview: {publicPreviewHash}
                    </span>
                  ) : (
                    <span className="text-[var(--bad)] font-medium">
                      {slugValidation.error}
                    </span>
                  )}
                </div>
              </div>

              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handlePublishPublicNow}
                disabled={!authSession || isPublishingPublic || isSyncing || !isOnline || !slugValidation.valid}
                className="w-full justify-center font-bold"
              >
                <Upload className={cn('w-3.5 h-3.5 mr-1.5', isPublishingPublic && 'animate-pulse')} />
                {!authSession
                  ? 'Sign In Above to Publish Snapshot'
                  : isPublishingPublic
                  ? 'Publishing Snapshot...'
                  : 'Publish Public Snapshot Now'}
              </Button>
            </div>

            {/* 1-Click Mobile Setup Box */}
            <div className="p-4 rounded-2xl bg-gradient-to-r from-purple-500/10 via-[var(--bg-surface)] to-amber-500/10 border border-purple-500/30 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-purple-500/20 text-purple-400 flex items-center justify-center">
                  <Smartphone className="w-4 h-4" />
                </div>
                <div>
                  <h5 className="font-bold text-xs text-[var(--ink)]">
                    1-Click Connect on Phone (iPhone / Android)
                  </h5>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    No need to re-type long keys on your phone. Just send this link to your phone!
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleCopyMobileLink}
                  className="w-full justify-center bg-purple-500/15 border-purple-500/35 text-purple-700 dark:text-purple-200 hover:bg-purple-500/25 font-bold"
                >
                  {copiedLink ? (
                    <>
                      <Check className="w-4 h-4 mr-1.5 text-[var(--good)]" />
                      Copied! Send this link to open on your phone
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4 mr-1.5 text-purple-600 dark:text-purple-300" />
                      Copy 1-Click Sync Link for Mobile
                    </>
                  )}
                </Button>
              </div>
            </div>

            {/* Conflict Backup Recovery (IndexedDB snapshots saved before conflict overwrites) */}
            <ConflictBackupRecovery />

            {/* Disconnect Option */}
            <div className="pt-2 flex justify-between items-center text-xs text-[var(--text-muted)]">
              <span>Need to switch Supabase projects or disconnect?</span>
              <button
                type="button"
                onClick={() => setIsDisconnectConfirmOpen(true)}
                className="text-[var(--bad)] hover:opacity-80 underline font-semibold cursor-pointer"
              >
                Disconnect Sync
              </button>
            </div>
          </div>
        )}

        {/* TAB 2: CONNECT CREDENTIALS FORM */}
        {(activeTab === 'connect' || !isEnabled) && (
          <form onSubmit={handleTestAndSave} className="space-y-4">
            <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs leading-relaxed flex items-start gap-2.5">
              <Sparkles className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
              <span>
                Enter your Supabase project credentials and a <strong>Sync Room Code</strong>. Any device (PC or Phone) using this code will sync your entire collection and play sessions in real time.
              </span>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1">
                  Supabase Project URL
                </label>
                <Input
                  placeholder="https://your-project.supabase.co"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  disabled={isTesting || isSyncing}
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1">
                  Supabase Anon (Public) Key
                </label>
                <Input
                  type="password"
                  placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
                  value={keyInput}
                  onChange={(e) => setKeyInput(e.target.value)}
                  disabled={isTesting || isSyncing}
                  required
                />
                <p className="text-[10px] text-[var(--text-muted)] mt-1">
                  Found in your Supabase dashboard under: <strong>Project Settings ➔ API ➔ Project API keys ➔ anon (public)</strong>
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1">
                  Sync Room Code (Unique room identifier)
                </label>
                <Input
                  placeholder="e.g. my-boardgame-vault"
                  value={vaultInput}
                  onChange={(e) => setVaultInput(e.target.value)}
                  disabled={isTesting || isSyncing}
                  required
                />
                <p className="text-[10px] text-[var(--text-muted)] mt-1">
                  Choose any secret code for your collection (e.g. <code>my-boardgame-vault</code>). Enter the exact same code on your phone to connect!
                </p>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end gap-2.5">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setActiveTab('guide')}
              >
                Need Help? View SQL Setup
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={isTesting || isSyncing}
              >
                {isTesting ? (
                  <>
                    <RefreshCw className="w-4 h-4 mr-1.5 animate-spin" />
                    Testing Connection...
                  </>
                ) : isSyncing ? (
                  <>
                    <RefreshCw className="w-4 h-4 mr-1.5 animate-spin" />
                    Syncing Collection Data...
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4 mr-1.5" />
                    Connect &amp; Start Sync
                  </>
                )}
              </Button>
            </div>
          </form>
        )}

        {/* TAB 3: SETUP GUIDE & SQL SCRIPT */}
        {activeTab === 'guide' && (
          <div className="space-y-4 text-xs">
            <div className="space-y-2">
              <h4 className="font-display font-bold text-sm text-[var(--text-primary)]">
                How to set up Supabase Cloud Sync (Free Forever):
              </h4>
              <ol className="list-decimal list-inside space-y-1.5 text-[var(--text-secondary)] leading-relaxed">
                <li>
                  Create a free project at{' '}
                  <a
                    href="https://supabase.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[var(--accent-neon)] hover:underline inline-flex items-center gap-0.5 font-bold"
                  >
                    supabase.com <ExternalLink className="w-3 h-3" />
                  </a>
                  {' '}(takes 1 minute).
                </li>
                <li>
                  Go to <strong>SQL Editor</strong> in the left sidebar of your Supabase dashboard.
                </li>
                <li>
                  Click <strong>New query</strong>, paste the script below, and click <strong>RUN</strong>.
                </li>
                <li>
                  Go to <strong>Project Settings ➔ API</strong>, copy your <strong>Project URL</strong> and <strong>anon key</strong>, and paste them into the Connect tab!
                </li>
                <li>
                  Create your Owner account in Supabase under <strong>Authentication ➔ Users ➔ Add user</strong>, then enter your credentials and sign in from the Sync Dashboard!
                </li>
              </ol>
            </div>

            {/* SQL Script Box with Copy Button */}
            <div className="rounded-xl border border-[var(--line)] bg-[#1B1816] text-[#F4EFE6] overflow-hidden">
              <div className="flex items-center justify-between px-3 py-2 bg-white/[0.04] border-b border-white/10">
                <span className="font-mono text-[11px] text-[#A39B93] font-bold">
                  setup_collection_sync.sql
                </span>
                <button
                  type="button"
                  onClick={handleCopySql}
                  className="px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  {copiedSql ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[var(--good)]" />
                      <span>Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy SQL</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="p-3 text-[11px] font-mono text-[#F4EFE6] overflow-x-auto max-h-48 leading-relaxed">
                {SQL_SETUP_SCRIPT}
              </pre>
            </div>

            <div className="flex justify-end pt-2">
              <Button variant="primary" size="sm" onClick={() => setActiveTab('connect')}>
                Got it, take me to Connect
              </Button>
            </div>
          </div>
        )}

        {/* PWA Cache Purge & App Update (Accessible on iPhone / Mobile & Desktop) */}
        <div className="p-3.5 sm:p-4 rounded-2xl bg-[var(--accent-soft)] border border-[var(--accent)]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[var(--accent)]/15 text-[var(--accent)] flex items-center justify-center shrink-0">
              <RefreshCw className={cn('w-4 h-4', isUpdatingApp && 'animate-spin')} />
            </div>
            <div className="min-w-0">
              <h5 className="font-bold text-xs text-[var(--ink)]">
                Check for Updates / Refresh Cache
              </h5>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Fetch the latest build and clear cached Service Worker assets on iOS / Safari.
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleForceAppUpdate}
            disabled={isUpdatingApp}
            className="shrink-0 justify-center bg-[var(--accent)]/15 hover:bg-[var(--accent)]/25 text-[var(--accent)] border-[var(--accent)]/35 font-bold"
          >
            <RefreshCw className={cn('w-3.5 h-3.5 mr-1.5', isUpdatingApp && 'animate-spin')} />
            {isUpdatingApp ? 'Updating...' : 'Update Now'}
          </Button>
        </div>

        {/* Modal Bottom Status Bar */}
        <div className="pt-4 mt-2 border-t border-[var(--border-subtle)] flex items-center justify-between w-full">
          <div className="flex items-center gap-2">
            <span
              className={cn(
                'w-2.5 h-2.5 rounded-full',
                statusView.tone === 'bad' ? 'bg-[var(--bad)]'
                  : statusView.tone === 'warn' ? 'bg-[var(--warn)]'
                  : statusView.tone === 'good' ? 'bg-[var(--good)]'
                  : 'bg-[var(--muted)]'
              )}
            />
            <span className="text-xs text-[var(--text-secondary)] font-medium">
              {statusView.label}
            </span>
          </div>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>

      <ConfirmModal
        isOpen={isDisconnectConfirmOpen}
        onClose={() => setIsDisconnectConfirmOpen(false)}
        onConfirm={() => {
          setIsDisconnectConfirmOpen(false);
          void signOutVaultOwner({ supabaseUrl, supabaseAnonKey });
          disconnect();
          setActiveTab('connect');
        }}
        title="Disconnect Cloud Sync?"
        message="This device will stop syncing with Supabase Cloud. Your local collection and sessions will remain safe on this device."
        confirmLabel="Disconnect"
        cancelLabel="Stay Connected"
        variant="danger"
      />
    </Modal>
  );
};
