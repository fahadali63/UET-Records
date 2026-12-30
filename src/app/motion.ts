/** Motion for touch and change only: nothing animates on load or on scroll.
 *  Springs come from Motion (motion.dev); they run as Web Animations, so transforms stay on the compositor.
 *  Everything checks prefers-reduced-motion and then jumps straight to the end state. */
import { animate, press, spring } from 'motion';

const still = matchMedia('(prefers-reduced-motion: reduce)');
const SNAP = { type: spring, stiffness: 520, damping: 34, mass: 0.9 } as const;
const SOFT = { type: spring, stiffness: 300, damping: 30 } as const;

/** Sinks a little while pressed and springs back on release: feedback before anything else has happened. */
export function pressable(node: HTMLElement, depth = 0.96) {
  const off = press(node, el => {
    if (still.matches) return;
    animate(el, { scale: depth }, SNAP);
    return () => animate(el, { scale: 1 }, SOFT);
  });
  return { destroy: off };
}

/** A highlight that slides to the chosen item (the sidebar pill, a segmented thumb, the tab bar pill).
 *  `to` is the element to cover; the node is absolutely placed inside the same positioned parent.
 *  On the way it stretches along the direction of travel and settles, like a drop of liquid. */
export function glide(node: HTMLElement, to: HTMLElement | null | undefined) {
  let first = true;
  function go(target: HTMLElement | null | undefined) {
    if (!target) { node.style.opacity = '0'; return; }
    const p = node.offsetParent as HTMLElement | null;
    if (!p) return;
    const a = target.getBoundingClientRect(), b = p.getBoundingClientRect();
    // rects are in screen pixels; under CSS zoom the transform needs layout pixels
    const k = p.offsetWidth ? b.width / p.offsetWidth : 1;
    const box = { x: (a.left - b.left) / k + p.scrollLeft - p.clientLeft, y: (a.top - b.top) / k + p.scrollTop - p.clientTop, width: a.width / k, height: a.height / k };
    node.style.opacity = '1';
    if (first || still.matches) {
      first = false;
      animate(node, box, { duration: 0 });
      return;
    }
    animate(node, { x: box.x, y: box.y, width: box.width, height: box.height }, SNAP);
  }
  // remeasure when the layout changes (window resize, fonts arriving)
  const ro = new ResizeObserver(() => { first = true; go(to); });
  const parent = node.parentElement;
  if (parent) ro.observe(parent);
  requestAnimationFrame(() => go(to));
  return { update(t: HTMLElement | null | undefined) { to = t; go(t); }, destroy() { ro.disconnect(); } };
}
