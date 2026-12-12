import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { applyTheme, readThemeChoice, resolveTheme, saveThemeChoice, type ThemeChoice } from '../theme';

const LIGHT_QUERY = '(prefers-color-scheme: light)';

function subscribeSystem(onChange: () => void) {
  const media = window.matchMedia(LIGHT_QUERY);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}
const systemPrefersLight = () => window.matchMedia(LIGHT_QUERY).matches;

/** The theme choice (system, light, dark) and the theme it resolves to. Follows the OS live on "system". */
export function useTheme() {
  const [choice, setChoiceState] = useState<ThemeChoice>(() => readThemeChoice());
  const prefersLight = useSyncExternalStore(subscribeSystem, systemPrefersLight);
  const theme = resolveTheme(choice, prefersLight);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const setChoice = useCallback((next: ThemeChoice) => {
    saveThemeChoice(next);
    setChoiceState(next);
  }, []);

  return { choice, theme, setChoice };
}
