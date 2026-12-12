import { blueprintPath } from './route';

export function badgeMarkdown(origin: string, slug: string, rev?: number | null): string {
  const base = origin.replace(/\/+$/, '');
  const path = blueprintPath(slug, rev ?? undefined);
  return `[![Open in RepoDB](${base}/badge.svg)](${base}${path})`;
}
