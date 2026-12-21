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

/**
 * Runs `task` once, the first time the visitor scrolls, taps, clicks or types, or after `lateMs` if they never do.
 * Work that only matters once someone is actually using the page waits for this instead of competing with the
 * page becoming interactive. Returns a cancel function.
 */
export function whenVisitorActs(task: () => void, lateMs = 12000): () => void {
  if (typeof window === 'undefined') return () => {};
  const events = ['scroll', 'pointerdown', 'touchstart', 'keydown', 'wheel'] as const;
  let done = false;
  let timer = 0;
  const cleanup = () => {
    events.forEach(name => window.removeEventListener(name, run));
    window.clearTimeout(timer);
  };
  function run() {
    if (done) return;
    done = true;
    cleanup();
    task();
  }
  events.forEach(name => window.addEventListener(name, run, { passive: true, once: true }));
  timer = window.setTimeout(run, lateMs);
  return () => {
    done = true;
    cleanup();
  };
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

/** Starts `task` right away for a returning signed-in visitor, otherwise when the visitor first acts (sign-in needs a tap or key press, so the listener is always in place before one can happen). */
export function whenIdleUnlessSignedIn(task: () => void): () => void {
  if (typeof window !== 'undefined' && hasStoredSession()) {
    task();
    return () => {};
  }
  return whenVisitorActs(task);
}
