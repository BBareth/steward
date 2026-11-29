// Picks the light or dark palette before the page paints. It is loaded as a
// plain blocking script in <head> (the CSP forbids inline scripts), so a dark
// system never sees a flash of the light dashboard. app.js owns the toggle.
(() => {
  const KEY = 'steward-theme';
  const media = window.matchMedia('(prefers-color-scheme: dark)');

  function preference() {
    try {
      const v = window.localStorage.getItem(KEY);
      return v === 'light' || v === 'dark' ? v : 'system';
    } catch {
      return 'system';
    }
  }

  function apply() {
    const pref = preference();
    const theme = pref === 'system' ? (media.matches ? 'dark' : 'light') : pref;
    const root = document.documentElement;
    root.dataset.theme = theme;
    root.dataset.themePref = pref;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#0a1a15' : '#153e35');
  }

  function set(pref) {
    try {
      if (pref === 'system') window.localStorage.removeItem(KEY);
      else window.localStorage.setItem(KEY, pref);
    } catch {
      // Storage can be blocked; the choice then lasts until the page reloads.
      document.documentElement.dataset.themePref = pref;
    }
    apply();
  }

  apply();
  media.addEventListener('change', apply);
  window.stewardTheme = { apply, set, preference };
})();
