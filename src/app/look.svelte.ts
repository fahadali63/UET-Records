/** Appearance: theme, glass blur, refraction and "reduce transparency". Saved on this device.
 *  Sets on <html>: data-theme ('light' | 'dark'), data-glass ('on' | 'off') and --glass-blur.
 *  public/theme.js applies the saved values before first paint. */
export const BLUR_MAX = 24;

const KEY = 'uet.look', OLD = 'uet.theme'; // OLD: versions that saved only the theme
export type Theme = 'light' | 'dark' | 'system';
interface Saved { blur: number; refraction: boolean; solid?: boolean; theme?: Theme; size?: number }
/** How big everything is. 1 is the browser's own size: the window's width never changes it. */
export const SIZES: { id: number; label: string }[] = [{ id: 0.9, label: 'Small' }, { id: 1, label: 'Normal' }, { id: 1.1, label: 'Large' }];
const reduce = matchMedia('(prefers-reduced-transparency: reduce)');
const darkQuery = matchMedia('(prefers-color-scheme: dark)');
let systemDark = $state(darkQuery.matches);
darkQuery.addEventListener('change', e => { systemDark = e.matches; });

/** Performance gate for live refraction: off on low-end devices (few cores or little memory). */
const nav = navigator as Navigator & { deviceMemory?: number };
export const strongDevice = (nav.hardwareConcurrency ?? 8) > 4 && (nav.deviceMemory ?? 8) > 4;

function load(): Saved {
  const d: Saved = { blur: 14, refraction: true };
  try {
    const saved = localStorage.getItem(KEY), old = localStorage.getItem(OLD);
    if (!saved) return old === 'light' || old === 'dark' ? { ...d, theme: old } : d;
    const s = JSON.parse(saved);
    return {
      blur: Number.isFinite(s?.blur) ? s.blur : d.blur,
      refraction: typeof s?.refraction === 'boolean' ? s.refraction : d.refraction,
      ...(typeof s?.solid === 'boolean' && { solid: s.solid }),
      ...((s?.theme === 'light' || s?.theme === 'dark') && { theme: s.theme }),
      ...(SIZES.some(x => x.id === s?.size) && { size: s.size })
    };
  } catch { return d; }
}
const saved = load();
export const look = $state({
  blur: Math.max(0, Math.min(BLUR_MAX, saved.blur)),
  refraction: saved.refraction,
  /** solid surfaces instead of glass: the student's choice, or the system's "reduce transparency" until they choose */
  solid: saved.solid ?? reduce.matches,
  /** light, dark, or whatever the system uses */
  theme: (saved.theme ?? 'system') as Theme,
  size: saved.size ?? 1
});
/** The theme on screen now. */
export const dark = () => (look.theme === 'system' ? systemDark : look.theme === 'dark');
/** Live refraction is allowed: switched on, glass on, and the device can afford it. */
export const refracting = () => look.refraction && !look.solid && strongDevice;

export function setLook(p: Partial<Saved>) {
  if (p.blur !== undefined) p.blur = Math.max(0, Math.min(BLUR_MAX, Math.round(p.blur)));
  Object.assign(look, p);
  const s: Saved = { blur: look.blur, refraction: look.refraction };
  if ('solid' in p || saved.solid !== undefined) s.solid = saved.solid = look.solid;
  if (look.theme !== 'system') s.theme = look.theme;
  if (look.size !== 1) s.size = look.size;
  try { localStorage.setItem(KEY, JSON.stringify(s)); localStorage.removeItem(OLD); } catch { /* private mode */ }
}
reduce.addEventListener('change', () => { if (saved.solid === undefined) look.solid = reduce.matches; });

$effect.root(() => {
  $effect(() => {
    const r = document.documentElement;
    r.dataset.glass = look.solid ? 'off' : 'on';
    r.style.setProperty('--glass-blur', look.blur + 'px');
    r.style.setProperty('--zoom', String(look.size));
    dispatchEvent(new Event('resize')); // the dashboard measures itself again
  });
  $effect(() => {
    const d = dark();
    document.documentElement.dataset.theme = d ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', d ? '#090c0a' : '#e5e4dd');
  });
});
