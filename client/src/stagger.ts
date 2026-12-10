import type { CSSProperties } from 'react';

// Position in the page-load reveal; index.css turns --i into an animation delay.
export const stagger = (i: number) => ({ '--i': i }) as CSSProperties;
