import { describe, expect, it } from 'vitest';
import { badgeMarkdown } from '../src/core/badge';

const SLUG = 'aB12_cD34-eF56gH78iJk';

describe('badgeMarkdown', () => {
  it('builds Markdown pointing to the blueprint and optionally pins a revision', () => {
    expect(badgeMarkdown('https://repodb.dev', SLUG)).toBe(
      `[![Open in RepoDB](https://repodb.dev/badge.svg)](https://repodb.dev/b/${SLUG})`,
    );
    expect(badgeMarkdown('https://repodb.dev/', SLUG, 3)).toBe(
      `[![Open in RepoDB](https://repodb.dev/badge.svg)](https://repodb.dev/b/${SLUG}?rev=3)`,
    );
  });
});
