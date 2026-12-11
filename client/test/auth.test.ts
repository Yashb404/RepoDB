import { describe, expect, it } from 'vitest';
import { isBlueprintOwner, parseAuthError, shouldShowLinkBanner, signInHref, unlinkedSlugs } from '../src/core/auth';

describe('auth helpers', () => {
  it('signInHref encodes returnTo', () => {
    expect(signInHref('/b/abc?rev=2')).toBe('/api/auth/github/start?returnTo=%2Fb%2Fabc%3Frev%3D2');
    expect(signInHref('/me')).toBe('/api/auth/github/start?returnTo=%2Fme');
  });

  it('parseAuthError maps known codes and ignores unknown values', () => {
    expect(parseAuthError('?auth_error=denied')).toBe('Sign-in was cancelled.');
    expect(parseAuthError('?auth_error=state')).toBe('Sign-in failed, please try again.');
    expect(parseAuthError('?auth_error=github')).toBe('Sign-in failed, please try again.');
    expect(parseAuthError('?auth_error=unknown')).toBeNull();
    expect(parseAuthError('')).toBeNull();
  });

  it('shouldShowLinkBanner shows only when signed in, unlinked entries exist, and set is not dismissed', () => {
    const user = { login: 'alice', name: 'Alice', avatarUrl: null };
    expect(shouldShowLinkBanner(null, ['slug1'], null)).toBe(false);
    expect(shouldShowLinkBanner(user, [], null)).toBe(false);
    expect(shouldShowLinkBanner(user, ['slug1', 'slug2'], null)).toBe(true);
    expect(shouldShowLinkBanner(user, ['slug1', 'slug2'], 'slug1,slug2')).toBe(false);
    expect(shouldShowLinkBanner(user, ['slug1', 'slug2', 'slug3'], 'slug1,slug2')).toBe(true);
  });

  it('unlinkedSlugs drops local slugs the account already owns', () => {
    expect(unlinkedSlugs(['a', 'b', 'c'], ['b'])).toEqual(['a', 'c']);
    expect(unlinkedSlugs(['a', 'b'], ['a', 'b', 'z'])).toEqual([]);
    expect(unlinkedSlugs([], ['a'])).toEqual([]);
  });

  it('isBlueprintOwner returns true when local token OR ownedByYou is present', () => {
    expect(isBlueprintOwner('token-123', false)).toBe(true);
    expect(isBlueprintOwner(null, true)).toBe(true);
    expect(isBlueprintOwner('token-123', true)).toBe(true);
    expect(isBlueprintOwner(null, false)).toBe(false);
  });
});
