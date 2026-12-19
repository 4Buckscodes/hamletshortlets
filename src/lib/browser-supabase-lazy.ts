import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * The Supabase client is a large library (about 70 kB of JavaScript). Pages that only need it for a background check
 * (is the visitor signed in, current exchange rates) load it through here instead of importing it up front, so it
 * stays out of the first bundle and off the main thread while the page is becoming interactive.
 */
export async function loadBrowserSupabase(): Promise<SupabaseClient | null> {
  const { getBrowserSupabase } = await import('./next-supabase');
  return getBrowserSupabase();
}

/** Runs `task` once the browser is idle (or after `timeout` ms at the latest). Returns a cancel function. */
export function whenIdle(task: () => void, timeout = 1500): () => void {
  if (typeof window === 'undefined') return () => {};
  const w = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    cancelIdleCallback?: (id: number) => void;
  };
  if (w.requestIdleCallback) {
    const id = w.requestIdleCallback(task, { timeout });
    return () => w.cancelIdleCallback?.(id);
  }
  const id = window.setTimeout(task, 200);
  return () => window.clearTimeout(id);
}

/** True when Supabase has a saved sign-in on this device, so the account check should not wait for idle time. */
export function hasStoredSession(): boolean {
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && /^sb-.+-auth-token$/.test(key)) return true;
    }
  } catch {
    // Storage can be blocked; treat as signed out.
  }
  return false;
}

/** Starts `task` right away for a returning signed-in visitor, otherwise when the browser is idle. */
export function whenIdleUnlessSignedIn(task: () => void): () => void {
  if (typeof window !== 'undefined' && hasStoredSession()) {
    task();
    return () => {};
  }
  return whenIdle(task);
}
