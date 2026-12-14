'use client';

// F2 (docs/REDESIGN_ROLLOUT_DESIGN.md §7.3): renders nothing. Installs, once per page, the listeners that send an
// uncaught error's or an unhandled rejection's SHAPE to /api/bff/client-error (lib/observability/client-error.ts).
// Mounted in the root layout outside ErrorBoundary, so it is there even when the boundary has caught something.
import { useEffect } from 'react';
import { installClientErrorListeners } from '@/lib-client/observability/clientErrors';

export function ClientErrorReporter(): null {
  useEffect(() => installClientErrorListeners(), []);
  return null;
}
