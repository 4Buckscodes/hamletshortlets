import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { whenVisitorActs } from './browser-supabase-lazy';

describe('whenVisitorActs', () => {
  // The test runner has no DOM, so a bare EventTarget with the timer functions stands in for `window`.
  beforeEach(() => {
    const fakeWindow = Object.assign(new EventTarget(), {
      setTimeout: (...args: Parameters<typeof setTimeout>) => setTimeout(...args),
      clearTimeout: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
    });
    vi.stubGlobal('window', fakeWindow);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('runs the task once on the first scroll, tap or key press', () => {
    const task = vi.fn();
    whenVisitorActs(task);
    expect(task).not.toHaveBeenCalled();
    window.dispatchEvent(new Event('scroll'));
    window.dispatchEvent(new Event('pointerdown'));
    expect(task).toHaveBeenCalledTimes(1);
  });

  it('runs the task after the late timeout if the visitor never acts', () => {
    vi.useFakeTimers();
    const task = vi.fn();
    whenVisitorActs(task, 5000);
    vi.advanceTimersByTime(4999);
    expect(task).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(task).toHaveBeenCalledTimes(1);
    window.dispatchEvent(new Event('keydown'));
    expect(task).toHaveBeenCalledTimes(1);
  });

  it('does nothing once cancelled', () => {
    vi.useFakeTimers();
    const task = vi.fn();
    const cancel = whenVisitorActs(task, 1000);
    cancel();
    window.dispatchEvent(new Event('scroll'));
    vi.advanceTimersByTime(2000);
    expect(task).not.toHaveBeenCalled();
  });
});
