/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, Suspense } from 'react';
import { HashRouter, Routes, Route, useNavigate, Navigate } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { ErrorBoundary } from './components/ui/ErrorBoundary';

// Code-splitting routes for fast initial loading, instant tab switching, and low memory usage
const HomePage = React.lazy(() =>
  import('./pages/HomePage').then((m) => ({ default: m.HomePage }))
);
const CollectionPage = React.lazy(() =>
  import('./pages/CollectionPage').then((m) => ({ default: m.CollectionPage }))
);
const GameDetailPage = React.lazy(() =>
  import('./pages/GameDetailPage').then((m) => ({ default: m.GameDetailPage }))
);
const AddGamePage = React.lazy(() =>
  import('./pages/AddGamePage').then((m) => ({ default: m.AddGamePage }))
);
const SessionsPage = React.lazy(() =>
  import('./pages/SessionsPage').then((m) => ({ default: m.SessionsPage }))
);
const NewSessionPage = React.lazy(() =>
  import('./pages/NewSessionPage').then((m) => ({ default: m.NewSessionPage }))
);
const SessionDetailPage = React.lazy(() =>
  import('./pages/SessionDetailPage').then((m) => ({ default: m.SessionDetailPage }))
);
const PlayersPage = React.lazy(() =>
  import('./pages/PlayersPage').then((m) => ({ default: m.PlayersPage }))
);
const PlayerDetailPage = React.lazy(() =>
  import('./pages/PlayerDetailPage').then((m) => ({ default: m.PlayerDetailPage }))
);
const StatsPage = React.lazy(() =>
  import('./pages/StatsPage').then((m) => ({ default: m.StatsPage }))
);
const PickerPage = React.lazy(() =>
  import('./pages/PickerPage').then((m) => ({ default: m.PickerPage }))
);
const SpectatorShell = React.lazy(() =>
  import('./components/public/SpectatorShell').then((m) => ({ default: m.SpectatorShell }))
);
const PublicGroupPage = React.lazy(() =>
  import('./pages/PublicGroupPage').then((m) => ({ default: m.PublicGroupPage }))
);
const PublicPlayerPage = React.lazy(() =>
  import('./pages/PublicPlayerPage').then((m) => ({ default: m.PublicPlayerPage }))
);
const YearRecapPage = React.lazy(() =>
  import('./pages/YearRecapPage').then((m) => ({ default: m.YearRecapPage }))
);
const PublicRecapPage = React.lazy(() =>
  import('./pages/PublicRecapPage').then((m) => ({ default: m.PublicRecapPage }))
);

const PageFallback: React.FC = () => (
  <div className="w-full min-h-[50vh] flex items-center justify-center p-8">
    <div className="w-6 h-6 border-2 border-[var(--accent)] border-t-transparent rounded-full animate-spin opacity-50" />
  </div>
);

// Ensures that upon fresh entry into the app, it always defaults to Home ('/')
const AppStartupGuard: React.FC = () => {
  const navigate = useNavigate();

  useEffect(() => {
    const isFirstLaunchInSession = !sessionStorage.getItem('bg_vault_launched');
    sessionStorage.setItem('bg_vault_launched', 'true');

    if (isFirstLaunchInSession) {
      const hash = window.location.hash;
      if (!hash || hash === '#') {
        navigate('/', { replace: true });
      }
    }
  }, [navigate]);

  return null;
};

// Preload the most frequent tabs during browser idle time to achieve 0ms tab switching
const IdleRoutePreloader: React.FC = () => {
  useEffect(() => {
    const preload = () => {
      import('./pages/CollectionPage');
      import('./pages/SessionsPage');
      import('./pages/StatsPage');
      import('./pages/PlayersPage');
    };

    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const handle = (window as any).requestIdleCallback(preload, { timeout: 2500 });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return () => (window as any).cancelIdleCallback(handle);
    } else {
      const timeout = setTimeout(preload, 1500);
      return () => clearTimeout(timeout);
    }
  }, []);

  return null;
};

const AnimatedRoutes: React.FC = () => {
  return (
    <Suspense fallback={<PageFallback />}>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/collection" element={<CollectionPage />} />
        <Route path="/collection/add" element={<AddGamePage />} />
        <Route path="/collection/:id" element={<GameDetailPage />} />
        <Route path="/sessions" element={<SessionsPage />} />
        <Route path="/sessions/new" element={<NewSessionPage />} />
        <Route path="/sessions/:id" element={<SessionDetailPage />} />
        <Route path="/players" element={<PlayersPage />} />
        <Route path="/players/:id" element={<PlayerDetailPage />} />
        <Route path="/stats" element={<StatsPage />} />
        <Route path="/recap" element={<YearRecapPage />} />
        <Route path="/recap/:year" element={<YearRecapPage />} />
        <Route path="/picker" element={<PickerPage />} />
        <Route path="/tools" element={<PickerPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
};

export function App() {
  return (
    <HashRouter>
      <ErrorBoundary>
        <AppStartupGuard />
        <Suspense fallback={<PageFallback />}>
          <Routes>
            {/* Isolated Public Spectator Routes: zero AppShell, zero auto-sync/Realtime, zero localStorage */}
            <Route path="/view/:slug" element={<SpectatorShell />}>
              <Route index element={<PublicGroupPage />} />
              <Route path="players/:playerId" element={<PublicPlayerPage />} />
              <Route path="recap" element={<PublicRecapPage />} />
              <Route path="recap/:year" element={<PublicRecapPage />} />
            </Route>

            {/* Primary Authenticated / Owner Vault Application */}
            <Route
              path="/*"
              element={
                <>
                  <IdleRoutePreloader />
                  <AppShell>
                    <AnimatedRoutes />
                  </AppShell>
                </>
              }
            />
          </Routes>
        </Suspense>
      </ErrorBoundary>
    </HashRouter>
  );
}

export default App;
