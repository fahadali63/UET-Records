// Applies the saved theme, glass and scale before first paint, so the wrong ones never flash (look.svelte.ts takes over).
// A separate file (not inline) because the site's Content-Security-Policy blocks inline scripts.
try {
  var r = document.documentElement, look = JSON.parse(localStorage.getItem('uet.look') || '{}') || {};
  var theme = look.theme || localStorage.getItem('uet.theme'); // uet.theme: older versions
  var dark = theme === 'dark' || (theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  r.dataset.theme = dark ? 'dark' : 'light';
  if (dark) document.querySelector('meta[name="theme-color"]').setAttribute('content', '#090c0a');
  if (typeof look.solid === 'boolean') r.dataset.glass = look.solid ? 'off' : 'on';
  if (typeof look.blur === 'number') r.style.setProperty('--glass-blur', look.blur + 'px');
  r.style.setProperty('--zoom', String(innerWidth < 961 ? 1 : Math.min(1.3, Math.max(1, innerWidth / 1400))));
} catch (e) {}
