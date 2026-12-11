import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { formatRelativeTime } from '../src/ui/RelativeTime';
import { SecretField } from '../src/ui/SecretField';

describe('RelativeTime', () => {
  it('formats past timestamps concisely', () => {
    const now = new Date('2026-12-11T12:00:00Z').getTime();
    expect(formatRelativeTime('2026-12-11T11:59:45Z', now)).toBe('just now');
    expect(formatRelativeTime('2026-12-11T11:55:00Z', now)).toBe('5 minutes ago');
    expect(formatRelativeTime('2026-12-11T09:00:00Z', now)).toBe('3 hours ago');
    expect(formatRelativeTime('2026-12-09T12:00:00Z', now)).toBe('2 days ago');
  });
});

describe('SecretField', () => {
  it('masks the secret by default and shows it only when revealed', () => {
    const secret = 'secret_owner_key_1234567890123456789012345';
    const maskedHtml = renderToStaticMarkup(<SecretField value={secret} label="Owner key" />);
    expect(maskedHtml).not.toContain(secret);
    expect(maskedHtml).toContain('Reveal');

    const revealedHtml = renderToStaticMarkup(<SecretField value={secret} label="Owner key" defaultRevealed />);
    expect(revealedHtml).toContain(secret);
    expect(revealedHtml).toContain('Hide');
  });
});
