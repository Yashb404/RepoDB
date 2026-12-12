export const AUTH_ERROR_CODES = ['denied', 'state', 'github'] as const;
export type AuthErrorCode = (typeof AUTH_ERROR_CODES)[number];

export function authErrorRedirect(code: AuthErrorCode): string {
  return `/?auth_error=${code}`;
}

export const RETURN_TO_PATTERN =
  /^\/(?:me(?:\/proposals)?|settings|new(?:\?preset=[a-z0-9-]{1,64})?|b\/[A-Za-z0-9_-]{21}(?:\/(?:history|settings)(?:\?rev=[1-9]\d{0,2})?|\/compare(?:\?(?:base=[1-9]\d{0,2}(?:&head=[1-9]\d{0,2})?|head=[1-9]\d{0,2}))?|\/proposals(?:\/[1-9]\d{0,2})?|(?:\?rev=[1-9]\d{0,2}))?)?$/;

export type BlueprintTab = 'sql' | 'history' | 'compare' | 'proposals' | 'settings';

export const landingPath = '/';
export const dashboardPath = '/me';
export const myProposalsPath = '/me/proposals';
export const accountPath = '/settings';
export const localPath = '/local';
export const howItWorksPath = '/how-it-works';
export const securityPath = '/security';

export function playgroundPath(preset?: string | null): string {
  return preset ? `/new?preset=${encodeURIComponent(preset)}` : '/new';
}

export function blueprintPath(
  slug: string,
  options: {
    rev?: number | null | undefined;
    tab?: BlueprintTab | undefined;
    base?: number | null | undefined;
    head?: number | null | undefined;
    proposalNumber?: number | null | undefined;
  } = {},
): string {
  const tab = options.tab ?? 'sql';
  if (tab === 'compare') {
    const params = new URLSearchParams();
    if (options.base) params.set('base', String(options.base));
    if (options.head) params.set('head', String(options.head));
    const qs = params.toString();
    return qs ? `/b/${slug}/compare?${qs}` : `/b/${slug}/compare`;
  }
  if (tab === 'proposals') {
    return options.proposalNumber ? `/b/${slug}/proposals/${options.proposalNumber}` : `/b/${slug}/proposals`;
  }
  const suffix = tab === 'sql' ? '' : `/${tab}`;
  return options.rev ? `/b/${slug}${suffix}?rev=${options.rev}` : `/b/${slug}${suffix}`;
}
