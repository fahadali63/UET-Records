/** Liquid glass for small floating controls, built the way liquid-glass-react builds it: one layer that blurs and
 *  saturates what is behind it (backdrop-filter) and then bends that picture with an SVG displacement filter.
 *
 *  use:liquid on a positioned element with a border-radius. It adds <span class="lq"> behind the content:
 *  - every browser: tint + backdrop blur (CSS, see .lq in global.css);
 *  - Chromium, glass on, a capable device, and the element no bigger than 140×72 (or, with { bar: true }, a header or
 *    tab bar up to 72 px tall, where the lens only bends a thin rim and the middle stays flat): the blurred backdrop is also bent
 *    at the edges and lit by a specular rim. The maps are a Snell's-law lens from @avenra/liquid-glass, made once per
 *    size and cached. Safari and Firefox do not apply SVG filters to a backdrop, so they keep the blur (the same
 *    limit liquid-glass-react documents).
 *  The layer is MARGIN px larger than the element so the lens has real pixels to pull in from the edges, and
 *  clip-path trims it back to the element's shape after the filter has run. */
import { buildMaps } from '@avenra/liquid-glass';
import { refracting } from './look.svelte';

const MAX_W = 140, MAX_H = 72, BAR_H = 72, MARGIN = 10;
const SVG_NS = 'http://www.w3.org/2000/svg';
const nav = navigator as Navigator & { userAgentData?: { brands: { brand: string }[] } };
const chromium = !!nav.userAgentData?.brands.some(b => /Chromium/.test(b.brand));
let defs: SVGDefsElement | null = null;
const filters = new Map<string, string>();

function filterFor(w: number, h: number, radius: number): string {
  const key = `${w}x${h}r${radius}`;
  const known = filters.get(key);
  if (known) return known;
  if (!defs) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
    defs = document.createElementNS(SVG_NS, 'defs');
    svg.appendChild(defs);
    document.body.appendChild(svg);
  }
  const { dispUrl, specUrl, maxDisplacement } = buildMaps({ width: w, height: h, radius, bezelWidth: Math.max(5, Math.min(14, radius)), glassThickness: 70, refractiveIndex: 1.5 });
  const id = 'lq-' + key;
  const f = document.createElementNS(SVG_NS, 'filter');
  const W = w + MARGIN * 2, H = h + MARGIN * 2;
  for (const [k, v] of Object.entries({ id, x: 0, y: 0, width: W, height: H, filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' })) f.setAttribute(k, String(v));
  f.innerHTML =
    `<feFlood flood-color="rgb(128,128,128)" result="flat"/>` +
    `<feImage href="${dispUrl}" x="${MARGIN}" y="${MARGIN}" width="${w}" height="${h}" preserveAspectRatio="none" result="lens"/>` +
    `<feComposite in="lens" in2="flat" operator="over" result="map"/>` +
    `<feDisplacementMap in="SourceGraphic" in2="map" scale="${Math.min(18, maxDisplacement).toFixed(1)}" xChannelSelector="R" yChannelSelector="G" result="bent"/>` +
    `<feImage href="${specUrl}" x="${MARGIN}" y="${MARGIN}" width="${w}" height="${h}" preserveAspectRatio="none" result="spec"/>` +
    `<feComponentTransfer in="spec" result="shine"><feFuncA type="linear" slope="0.7"/></feComponentTransfer>` +
    `<feBlend in="shine" in2="bent" mode="screen"/>`;
  defs.appendChild(f);
  filters.set(key, id);
  return id;
}

export function liquid(node: HTMLElement, opts: { bar?: boolean } = {}) {
  const layer = document.createElement('span');
  layer.className = 'lq';
  layer.setAttribute('aria-hidden', 'true');
  node.prepend(layer);
  let frame = 0;
  function fit() {
    frame = 0;
    const w = node.offsetWidth, h = node.offsetHeight;
    const radius = Math.round(Math.min(parseFloat(getComputedStyle(node).borderTopLeftRadius) || 0, h / 2, w / 2));
    layer.style.setProperty('--lq-r', radius + 'px');
    const fits = opts.bar ? h <= BAR_H : w <= MAX_W && h <= MAX_H;
    const live = chromium && refracting() && w > 0 && fits;
    layer.style.filter = live ? `url(#${filterFor(w, h, radius)})` : '';
    layer.classList.toggle('bend', live);
    node.classList.toggle('lq-flat', !live);
  }
  const soon = () => { if (!frame) frame = requestAnimationFrame(fit); };
  const ro = new ResizeObserver(soon);
  ro.observe(node);
  const stop = $effect.root(() => { $effect(() => { void refracting(); soon(); }); });
  return { destroy() { ro.disconnect(); stop(); cancelAnimationFrame(frame); layer.remove(); } };
}
