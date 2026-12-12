import type { ReactNode } from 'react';

/** One idea per section: an eyebrow, a heading, a short paragraph, and optionally a visual beside it. */
export function Section({
  id,
  eyebrow,
  title,
  children,
  visual,
  flip = false,
  tinted = false,
}: {
  id?: string;
  eyebrow?: string;
  title: string;
  children: ReactNode;
  visual?: ReactNode;
  flip?: boolean;
  tinted?: boolean;
}) {
  return (
    <section id={id} className={`border-t border-border ${tinted ? 'bg-surface/60' : ''}`}>
      <div className={`mx-auto grid max-w-6xl items-center gap-10 px-5 py-20 lg:px-8 lg:py-28 ${visual ? 'lg:grid-cols-2 lg:gap-16' : ''}`}>
        <div className={`max-w-xl space-y-4 ${flip && visual ? 'lg:order-2' : ''}`}>
          {eyebrow && <p className="font-code text-xs text-brand-fg">{eyebrow}</p>}
          <h2 className="text-3xl font-semibold tracking-tight text-balance text-fg sm:text-4xl">{title}</h2>
          <div className="space-y-4 text-[15px] leading-relaxed text-fg-muted">{children}</div>
        </div>
        {visual && <div className="min-w-0">{visual}</div>}
      </div>
    </section>
  );
}

export function Checklist({ items }: { items: string[] }) {
  return (
    <ul className="space-y-2 pt-1">
      {items.map((item) => (
        <li key={item} className="flex gap-2.5 text-[14px] text-fg">
          <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-full bg-brand" />
          {item}
        </li>
      ))}
    </ul>
  );
}
