// Applies the saved theme before first paint, so the wrong one never flashes.
// A separate file (not inline) because the site's Content-Security-Policy blocks inline scripts.
try {
  var t = localStorage.getItem('uet.theme') || 'system';
  document.documentElement.dataset.theme = t === 'system' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : t;
} catch (e) {}
