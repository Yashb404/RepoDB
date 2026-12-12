/* global window, document */
// Runs before first paint (a plain file, so the CSP needs no inline script): picks the theme
// from the saved choice, else defaults to light. client/src/core/theme.ts owns changes after load.
(function () {
  var choice = null;
  try {
    choice = window.localStorage.getItem('repodb:theme:v1');
  } catch {
    // Storage blocked (private mode): fall back to light.
  }
  var dark = choice === 'dark' || (choice === 'system' && !window.matchMedia('(prefers-color-scheme: light)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
})();
