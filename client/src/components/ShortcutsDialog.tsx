import { SHORTCUT_SCOPES, SHORTCUTS, shortcutLabel } from '../core/shortcuts';
import { Dialog, Kbd } from '../ui';

export function ShortcutsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="Keyboard shortcuts">
      <div className="space-y-4">
        {SHORTCUT_SCOPES.map((scope) => {
          const items = SHORTCUTS.filter((s) => s.scope === scope);
          return (
            <div key={scope} className="space-y-1.5">
              <h3 className="text-[11px] font-medium tracking-wide text-fg-subtle uppercase">{scope}</h3>
              <ul className="divide-y divide-border rounded-lg border border-border bg-bg">
                {items.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-4 px-3 py-2 text-[13px]">
                    <span className="text-fg">{item.description}</span>
                    <Kbd>{shortcutLabel(item)}</Kbd>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </Dialog>
  );
}
