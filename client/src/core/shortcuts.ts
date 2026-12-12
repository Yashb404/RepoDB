export type ShortcutScope = 'Editor' | 'Workspace' | 'Global';

export type Shortcut = {
  id: string;
  keys: string;
  macKeys?: string;
  description: string;
  scope: ShortcutScope;
};

export const SHORTCUT_SCOPES: ShortcutScope[] = ['Editor', 'Workspace', 'Global'];

export const SHORTCUTS: Shortcut[] = [
  { id: 'run', keys: 'Ctrl ↵', macKeys: '⌘ ↵', description: 'Run SQL', scope: 'Editor' },
  { id: 'format', keys: 'Shift + Alt + F', macKeys: '⇧ + ⌥ + F', description: 'Format active SQL file', scope: 'Editor' },
  { id: 'tab-schema', keys: 'Alt + 1', macKeys: '⌥ + 1', description: 'Switch to schema.sql', scope: 'Workspace' },
  { id: 'tab-seed', keys: 'Alt + 2', macKeys: '⌥ + 2', description: 'Switch to seed.sql', scope: 'Workspace' },
  { id: 'tab-query', keys: 'Alt + 3', macKeys: '⌥ + 3', description: 'Switch to query.sql', scope: 'Workspace' },
  { id: 'shortcuts', keys: '?', description: 'Show keyboard shortcuts', scope: 'Global' },
  { id: 'close', keys: 'Escape', description: 'Close open dialog or menu', scope: 'Global' },
];

export const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent);

export function shortcutLabel(item: Shortcut, isMac = IS_MAC): string {
  return isMac && item.macKeys ? item.macKeys : item.keys;
}

export const RUN_KEY = shortcutLabel(SHORTCUTS.find((s) => s.id === 'run')!);

export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return Boolean(target.closest('.cm-editor'));
}
