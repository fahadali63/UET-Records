/** A carousel of cards that glide through one focus area in the middle, built on GSAP.
 *  With 4 or more cards it loops, so the card in focus always has neighbours on both sides.
 *
 *  use:carousel on a positioned, clipped element whose children carry data-slide. The children are absolutely placed in
 *  the middle (CSS) and GSAP moves them along the element's --axis: 'y' (a column, the default) or 'x' (a row, for
 *  phones, where a column would trap the page's own scrolling). The CSS decides the axis per layout.
 *  - drag or flick: Draggable with InertiaPlugin, landing on a card; a flick carries on like a native scroll
 *  - mouse wheel and trackpad: Observer; a slight scroll only tilts the cards toward the next one, a wheel notch
 *    moves one card, and a long scroll carries the cards along with it and lands once, when it stops. The page under them never moves, except past the first or last card
 *    when there are too few to loop
 *  - keys and buttons: the owner changes `at` and the carousel glides there
 *  The gaps are elastic: they open with speed, stay open for the whole scroll and spring back once at the end.
 *  onpick reports the card nearest the middle as soon as it changes. Nothing moves on load, and with
 *  prefers-reduced-motion every move jumps straight to the end. */
import { tick } from 'svelte';
import { gsap } from 'gsap';
import { Draggable } from 'gsap/Draggable';
import { InertiaPlugin } from 'gsap/InertiaPlugin';
import { Observer } from 'gsap/Observer';

gsap.registerPlugin(Draggable, InertiaPlugin, Observer);

const still = matchMedia('(prefers-reduced-motion: reduce)');
/** Scale of the cards beside the one in focus; the next ones out shrink by the same step. */
const NEAR = 0.94;
/** Room left above and below a row of cards (phones) for the focused card's shadow. */
const ROW_PAD = 40;

export interface CarouselParams { at: number; key: string; onpick: (i: number) => void }

export function carousel(node: HTMLElement, params: CarouselParams) {
  let { key, onpick } = params;
  let axis: 'x' | 'y' = 'y', step = 1, count = 0, loop = false;
  let p = params.at;          // position in cards; 2.5 is halfway between the third and fourth
  let target = params.at;     // the card we are on or gliding to
  let steering = false;       // gliding to a card picked with a key or button: the cards passed on the way are not picks
  let dragged = false;
  let travel = 0;             // 1 while a wheel gesture is under way
  const proxy = document.createElement('div'); // what Draggable moves; the cards follow it
  let drag: Draggable | null = null;

  const slides = () => [...node.querySelectorAll<HTMLElement>(':scope > [data-slide]')];
  /** The card at a position: wrapped round when looping, held at the ends when not. */
  const indexOf = (q: number) => (loop ? gsap.utils.wrap(0, count, Math.round(q)) : Math.max(0, Math.min(count - 1, Math.round(q))));
  const at = () => -(gsap.getProperty(proxy, axis) as number) / step;

  // Elastic spacing: the cards spread apart with the speed they travel at, as if joined by springs. When they stop
  // the springs pull them together, a touch too close, and settle. One damped spring drives the spread; it runs
  // only while something moves.
  const SPREAD = 0.45, STIFF = 190, DAMP = 11; // damping ratio 0.4: one soft rebound
  let spread = 0, pull = 0, open = 0, lastP = p, live = false;
  function spring(_time: number, ms: number) {
    const dt = Math.min(ms, 40) / 1000;
    if (!dt) return;
    const speed = Math.abs(p - lastP) / dt; // cards per second
    lastP = p;
    // while a scroll or a drag goes on, the gaps may open further but hardly close, so passing several courses is one
    // stretch, not one per course; they spring back once, when the cards arrive
    const want = Math.min(0.5, speed * 0.07);
    open = travel || drag?.isPressed || (chasing && Math.abs(aim - p) > 0.12) ? Math.max(want, open * Math.exp(-dt / 1.5)) : want;
    pull += ((open - spread) * STIFF - pull * DAMP) * dt;
    spread += pull * dt;
    if (speed < 0.01 && Math.abs(spread) < 0.001 && Math.abs(pull) < 0.01) {
      spread = pull = open = 0; live = false;
      gsap.ticker.remove(spring);
    }
    place();
  }

  function render() {
    place();
    if (live || still.matches) return;
    live = true;
    gsap.ticker.add(spring);
  }

  function place() {
    slides().forEach((el, i) => {
      // looping: each card takes the place nearest the middle, so one leaves at the far edge, unseen, as one arrives
      const d = loop ? gsap.utils.wrap(-count / 2, count / 2, i - p) : i - p, a = Math.abs(d);
      gsap.set(el, {
        [axis]: d * step * (1 + spread * SPREAD),
        scale: 1 - Math.min(a, 2) * (1 - NEAR),
        // the card in focus and its two neighbours are fully opaque at rest; cards further out are gone
        opacity: gsap.utils.clamp(0, 1, (1.9 - a) / 0.5),
        zIndex: 20 - Math.round(a * 4)
      });
      el.style.pointerEvents = a > 1.6 ? 'none' : '';
    });
  }

  function sync() {
    p = at();
    render();
    if (steering) return;
    const i = indexOf(p);
    if (i !== target) { target = i; onpick(i); }
  }

  /** The position of card i closest to where the cards are now. Looping past the last card counts on (card 1 is then at
   *  6, 12, ...), so a card's index alone would send the cards back through the whole list. */
  function near(i: number): number {
    const here = Math.round(p), delta = indexOf(i) - indexOf(here);
    return here + (loop ? gsap.utils.wrap(-count / 2, count / 2, delta) : delta);
  }

  // The wheel moves an aim, and the cards chase it on a critically damped spring: speed carries over from one wheel
  // event to the next, from one swipe to the next and into the landing, so a long scroll is one movement.
  const CHASE = 13; // higher follows the fingers more tightly
  let aim = p, v = 0, chasing = false;
  function chase(_time: number, ms: number) {
    const dt = Math.min(ms, 40) / 1000, x = p - aim, c = v + CHASE * x, e = Math.exp(-CHASE * dt);
    v = (v - CHASE * c * dt) * e;
    let to = aim + (x + c * dt) * e;
    if (Math.abs(to - aim) < 0.0005 && Math.abs(v) < 0.005) { to = aim; stopChase(); if (!travel) steering = false; }
    gsap.set(proxy, { [axis]: -to * step });
    sync();
    if (!chasing) drag?.update();
  }
  function stopChase() { chasing = false; v = 0; gsap.ticker.remove(chase); }
  function follow(pos: number) {
    aim = pos;
    if (chasing) return;
    gsap.killTweensOf(proxy);
    chasing = true;
    gsap.ticker.add(chase);
  }

  /** Glides to card i, the short way round when looping. Returns the card it settles on. */
  function go(i: number, instant = false): number {
    if (!count) return 0;
    const pos = near(i);
    target = indexOf(pos);
    stopChase();
    gsap.killTweensOf(proxy);
    if (instant || still.matches) {
      gsap.set(proxy, { x: 0, y: 0, [axis]: -pos * step });
      p = lastP = pos; render(); drag?.update();
      return target;
    }
    steering = true;
    gsap.to(proxy, {
      [axis]: -pos * step, duration: 0.55, ease: 'power3.out',
      onUpdate: () => { p = at(); render(); },
      onComplete: () => { steering = false; drag?.update(); }
    });
    return target;
  }

  function makeDrag() {
    drag?.kill();
    drag = Draggable.create(proxy, {
      type: axis, trigger: node, inertia: true, edgeResistance: 0.85, minimumMovement: 6,
      cursor: 'grab', activeCursor: 'grabbing', zIndexBoost: false,
      ...(loop ? {} : { bounds: axis === 'y' ? { minY: -(count - 1) * step, maxY: 0 } : { minX: -(count - 1) * step, maxX: 0 } }),
      snap: (v: number) => Math.round(v / step) * step,
      // a press takes over: whatever scroll was under way must not land in the middle of the drag
      onPress() { travel = 0; spent = false; stopChase(); gsap.killTweensOf(proxy); steering = false; },
      onDragStart() { dragged = true; },
      onDrag: sync,
      onThrowUpdate: sync,
      onThrowComplete: sync,
      // the click that ends a drag is not a tap on a card
      onRelease() { setTimeout(() => (dragged = false)); }
    })[0];
  }

  /** Measures the cards and places them again: on start, when the cards change and when their size or axis does.
   *  A resize that changes none of those (the page around the stage growing, say) leaves a glide running. */
  let measured = '';
  function layout(force = false) {
    const css = getComputedStyle(node);
    const list = slides();
    const nextAxis = css.getPropertyValue('--axis').trim() === 'x' ? 'x' : 'y';
    const size = Math.max(1, ...list.map(el => (nextAxis === 'x' ? el.offsetWidth : el.offsetHeight)));
    const tall = Math.max(0, ...list.map(el => el.offsetHeight));
    const gap = parseFloat(css.getPropertyValue('--gap')) || 12;
    const sig = [nextAxis, list.length, Math.round(size), Math.round(tall), gap].join();
    if (sig === measured && !force) return;
    measured = sig;
    axis = nextAxis;
    count = list.length;
    loop = count >= 4; // with 3, a card would have to jump while still in sight
    step = (size * (1 + NEAR)) / 2 + gap;
    if (axis === 'x') node.style.height = tall + ROW_PAD + 'px';
    else node.style.removeProperty('height');
    gsap.set(list, { x: 0, y: 0, xPercent: axis === 'x' ? -50 : 0, yPercent: axis === 'y' ? -50 : 0 });
    makeDrag();
    p = target;
    go(target, true);
  }

  // Wheel and trackpad. The first TURN px of a scroll meet resistance: the cards only lean toward the next one (at most
  // LEAN of a card) and ease back if it stops short of LAND, so a slight scroll never changes the course. Past that
  // they follow the scroll px for px through as many courses as it goes, and land on one when it stops: the next one
  // along once a third of the way there. A wheel notch (about 100 px) lands on the next card.
  // debounce: false runs onWheel inside the event: Observer otherwise batches wheel events into the next frame, when
  // the page has already scrolled under the cards and preventDefault comes too late. passive: false is supported
  // but missing from the types.
  const TURN = 150, LAND = 80, LEAN = 0.3, PAST = 0.35;
  let sum = 0, from = 0, way = 0, px = 1; // px scrolled, where from (in cards), direction, page px per card
  let loose = false;                      // no resistance: this scroll carries on from one still moving
  let peak = 0, spent = false;            // the hardest push so far; true once its fading momentum is being ignored
  const reach = () => {
    const n = Math.abs(sum);
    return from + Math.sign(sum) * (loose ? n / px : n <= TURN ? (LEAN * n) / TURN : LEAN + (n - TURN) / px);
  };
  function land() {
    const pos = reach(), turned = loose || Math.abs(sum) >= LAND;
    let to = way > 0 ? Math.ceil(pos - PAST) : Math.floor(pos + PAST);
    if (!turned) to = Math.round(from);
    else if (!loose && way === Math.sign(sum) && Math.abs(to - from) < 1) to = from + way; // past the resistance: at least one
    if (!loop) to = Math.max(0, Math.min(count - 1, to));
    if (still.matches) { if (indexOf(to) !== target) onpick(go(to)); return; }
    steering = true;
    follow(to);
    if (indexOf(to) !== target) { target = indexOf(to); onpick(target); }
  }
  const wheel = Observer.create(<Observer.ObserverVars & { passive: boolean }>{
    target: node, type: 'wheel', passive: false, debounce: false, onStopDelay: 0.14,
    onWheel(self) {
      const e = self.event as WheelEvent;
      if (e.ctrlKey || !count || drag?.isPressed) return; // ctrl + wheel is a pinch to zoom the page
      const unit = e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? node.clientHeight : 1; // lines (Firefox) or pages
      const d = (axis === 'y' ? e.deltaY : Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : 0) * unit;
      if (!d) return;
      const dir = Math.sign(d), size = Math.abs(d);
      if (spent && size < 12 && dir === way) { e.preventDefault(); return; } // the tail of a flick that has landed
      if (!travel || spent) {
        // the first or last card, with too few to loop: the page scrolls on
        if (!loop && indexOf(target + dir) === target) return;
        loose = chasing && steering && dir === way && Math.abs(aim - p) > 0.05;
        from = chasing && steering ? aim : near(target);
        px = step * (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--zoom')) || 1);
        sum = peak = 0; spent = false;
      }
      e.preventDefault();
      travel = 1; way = dir; steering = false;
      peak = Math.max(peak, size);
      sum += d;
      const pos = reach();
      if (!loop && (pos < 0 || pos > count - 1)) sum -= d; // held at the ends
      else if (!still.matches) follow(pos);
      else if (indexOf(pos) !== target) onpick(go(pos)); // reduced motion: jump from card to card as the scroll passes them
      // a trackpad keeps sending ever smaller steps after a flick: land as it fades instead of creeping along with it
      if (peak >= 20 && size <= 4 && Math.abs(sum) >= LAND) { spent = true; land(); }
    },
    onStop() {
      if (!travel) return;
      travel = 0;
      if (!spent) land();
      spent = false;
    }
  });

  const swallow = (e: MouseEvent) => { if (dragged) { e.stopPropagation(); e.preventDefault(); } };
  node.addEventListener('click', swallow, true);
  // focusing a card must never scroll the clipped stage itself
  const pin = () => { node.scrollTop = 0; node.scrollLeft = 0; };
  node.addEventListener('scroll', pin);

  const ro = new ResizeObserver(() => layout());
  const watch = () => { ro.disconnect(); ro.observe(node); slides().forEach(el => ro.observe(el)); };
  watch();
  layout();

  return {
    update(next: CarouselParams) {
      onpick = next.onpick;
      if (next.key !== key) {
        key = next.key;
        target = next.at;
        tick().then(() => { watch(); layout(true); });
      } else if (next.at !== target) go(next.at);
    },
    destroy() {
      ro.disconnect(); gsap.ticker.remove(spring); stopChase(); wheel.kill(); drag?.kill(); gsap.killTweensOf(proxy);
      node.removeEventListener('click', swallow, true);
      node.removeEventListener('scroll', pin);
    }
  };
}
