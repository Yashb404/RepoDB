export type ToastTone = 'ok' | 'error' | 'info';

export type ToastItem = {
  id: number;
  message: string;
  tone: ToastTone;
};

const MAX_TOASTS = 3;
const timers = new Map<number, ReturnType<typeof setTimeout>>();
const listeners = new Set<() => void>();
let nextId = 1;
let items: ToastItem[] = [];

function emit() {
  for (const listener of listeners) listener();
}

export function getToasts(): ToastItem[] {
  return items;
}

export function subscribeToasts(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function dismissToast(id: number): void {
  const timer = timers.get(id);
  if (timer !== undefined) {
    clearTimeout(timer);
    timers.delete(id);
  }
  const next = items.filter((t) => t.id !== id);
  if (next.length !== items.length) {
    items = next;
    emit();
  }
}

export function clearToasts(): void {
  for (const timer of timers.values()) clearTimeout(timer);
  timers.clear();
  if (items.length > 0) {
    items = [];
    emit();
  }
}

export function toast(message: string, options: { tone?: ToastTone } = {}): number {
  const tone: ToastTone = options.tone ?? 'info';
  const id = nextId++;
  const ttl = tone === 'error' ? 8000 : 4000;

  const next = [...items, { id, message, tone }];
  while (next.length > MAX_TOASTS) {
    const evicted = next.shift()!;
    const oldTimer = timers.get(evicted.id);
    if (oldTimer !== undefined) {
      clearTimeout(oldTimer);
      timers.delete(evicted.id);
    }
  }
  items = next;
  timers.set(
    id,
    setTimeout(() => {
      dismissToast(id);
    }, ttl),
  );
  emit();
  return id;
}
