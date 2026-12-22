/* Sets the colour theme before the first paint: the reader's saved choice, or else the system setting. */
const systemLight = matchMedia('(prefers-color-scheme: light)');

function savedTheme() {
  try { return (localStorage.getItem('mra_theme') || '').replace(/"/g, ''); } catch { return ''; }
}

function applyTheme() {
  const theme = savedTheme() || (systemLight.matches ? 'light' : 'dark');
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name=theme-color]').content = theme === 'light' ? '#f5f5f0' : '#0a0a0e';
}

function toggleTheme() {
  const theme = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  try { localStorage.setItem('mra_theme', JSON.stringify(theme)); } catch { /* private mode: lasts for this visit only */ }
  applyTheme();
}

applyTheme();
systemLight.addEventListener('change', applyTheme);
