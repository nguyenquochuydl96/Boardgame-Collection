import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';

/**
 * Checks whether React Router / browser history has at least one in-app entry before the current route.
 * Direct external landings (shared links opened in a new tab or webview) have `idx <= 0`.
 */
export function hasInternalHistory(): boolean {
  if (typeof window === 'undefined') return false;
  const idx = (window.history.state as { idx?: unknown } | null)?.idx;
  return typeof idx === 'number' && idx > 0;
}

/**
 * Smart Back navigation hook: returns to the previous route (`navigate(-1)`) when internal
 * session history exists, and safely falls back to `fallbackPath` when launched directly.
 */
export function useSmartBack() {
  const navigate = useNavigate();
  const canGoBack = hasInternalHistory();

  const goBack = useCallback(
    (fallbackPath: string) => {
      if (hasInternalHistory()) {
        navigate(-1);
      } else {
        navigate(fallbackPath);
      }
    },
    [navigate]
  );

  return { goBack, canGoBack };
}
