/** Light / dark / follow the system. The choice is saved; index.html applies it before first paint. */
export type ThemeChoice = 'system' | 'light' | 'dark';
const KEY = 'uet.theme';
const media = matchMedia('(prefers-color-scheme: dark)');

const saved = (localStorage.getItem(KEY) as ThemeChoice | null) ?? 'system';
export const theme = $state({ choice: saved, resolved: resolve(saved) });

function resolve(c: ThemeChoice): 'light' | 'dark' { return c === 'system' ? (media.matches ? 'dark' : 'light') : c; }
function apply() {
  theme.resolved = resolve(theme.choice);
  document.documentElement.dataset.theme = theme.resolved;
}
export function setTheme(c: ThemeChoice) {
  theme.choice = c;
  try { localStorage.setItem(KEY, c); } catch { /* private mode */ }
  apply();
}
media.addEventListener('change', () => { if (theme.choice === 'system') apply(); });
apply();
