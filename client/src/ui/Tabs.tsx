import { Link } from '../components/Link';

export interface TabItem {
  id: string;
  label: string;
  href: string;
  active: boolean;
}

export function Tabs({ items }: { items: TabItem[] }) {
  return (
    <nav aria-label="Tabs" className="flex gap-1 border-b border-rule">
      {items.map((item) => (
        <Link
          key={item.id}
          to={item.href}
          aria-current={item.active ? 'page' : undefined}
          className={`border-b-2 px-3 py-2 text-xs transition-colors ${
            item.active
              ? 'border-signal font-semibold text-chalk'
              : 'border-transparent text-chalk-dim hover:text-chalk'
          }`}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
