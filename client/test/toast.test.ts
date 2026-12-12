import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearToasts, dismissToast, getToasts, toast } from '../src/core/toast';

describe('toast store', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    clearToasts();
  });

  afterEach(() => {
    clearToasts();
    vi.useRealTimers();
  });

  it('caps visible toasts at 3 and supports manual dismissal', () => {
    const id1 = toast('One');
    toast('Two');
    toast('Three');
    const id4 = toast('Four');

    expect(getToasts().map((t) => t.message)).toEqual(['Two', 'Three', 'Four']);
    expect(getToasts().some((t) => t.id === id1)).toBe(false);

    dismissToast(id4);
    expect(getToasts().map((t) => t.message)).toEqual(['Two', 'Three']);
  });

  it('auto-dismisses ok/info toasts after 4s and error toasts after 8s', () => {
    toast('Saved', { tone: 'ok' });
    toast('Something failed', { tone: 'error' });

    vi.advanceTimersByTime(3999);
    expect(getToasts()).toHaveLength(2);

    vi.advanceTimersByTime(1);
    expect(getToasts().map((t) => t.message)).toEqual(['Something failed']);

    vi.advanceTimersByTime(3999);
    expect(getToasts()).toHaveLength(1);

    vi.advanceTimersByTime(1);
    expect(getToasts()).toHaveLength(0);
  });
});
