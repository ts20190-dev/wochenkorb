(() => {
  const root = document.documentElement;
  const themeColor = document.querySelector('meta[name="theme-color"]');
  const system = matchMedia('(prefers-color-scheme: dark)');
  const storageKey = 'wochenkorb-theme';
  const themes = ['system', 'light', 'dark'];
  let preference = 'system';

  try {
    const saved = localStorage.getItem(storageKey);
    if (themes.includes(saved)) preference = saved;
  } catch {
    // The theme remains available for this session when storage is blocked.
  }

  function applyTheme() {
    const dark = preference === 'dark' || (preference === 'system' && system.matches);
    root.dataset.themePreference = preference;
    root.dataset.theme = dark ? 'dark' : 'light';
    themeColor.content = dark ? '#131b17' : '#f6f7f2';
  }

  applyTheme();
  system.addEventListener('change', applyTheme);
  document.addEventListener('change', event => {
    if (event.target.id !== 'theme-preference' || !themes.includes(event.target.value)) return;
    preference = event.target.value;
    applyTheme();
    try {
      localStorage.setItem(storageKey, preference);
    } catch {
      // The choice still applies until the page is reloaded.
    }
  });
})();
