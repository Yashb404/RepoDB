// A one-time message carried across a navigation, held in App state (never in the URL or storage).
export type Flash =
  | { kind: 'created'; slug: string; ownerToken: string; how: 'saved' | 'forked' }
  | { kind: 'deleted'; title: string };
