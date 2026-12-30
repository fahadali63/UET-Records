/**
 * Finds the table lines in a scan or photo, so a picture of a timetable becomes the same Page a PDF gives.
 * Pure pixel work; reading the letters is in src/app/timetable/ocr.ts.
 */
import type { Line, Page } from './pdfPage';

export interface Gray { data: Uint8Array | Uint8ClampedArray; w: number; h: number }
/** slope: how far the page leans, in pixels per pixel along the horizontal lines. */
export interface Lines { h: Line[]; v: Line[]; slope: number }

const GAP = 3;        // a printed line may be broken by this many pixels
const LEAN = 0.06;    // more than about 3.5 degrees is handwriting or a crease, not a table line

/** 1 where a pixel is clearly darker than the paper around it, so shadows and yellow paper do not matter. */
function ink({ data, w, h }: Gray): Uint8Array {
  const r = Math.max(8, Math.round(Math.max(w, h) / 80)), sum = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) for (let x = 0, row = 0; x < w; x++) { row += data[y * w + x]; sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + row; }
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      const mean = (sum[y1 * (w + 1) + x1] - sum[y0 * (w + 1) + x1] - sum[y1 * (w + 1) + x0] + sum[y0 * (w + 1) + x0]) / ((y1 - y0) * (x1 - x0));
      out[y * w + x] = data[y * w + x] < mean * 0.8 ? 1 : 0;
    }
  }
  return out;
}

interface Run extends Line { lean: number }
/** Long, nearly level dark runs. A run may drift a pixel up or down as it goes, because scans are never quite straight. */
function level(dark: Uint8Array, w: number, h: number, min: number, thick: number): Run[] {
  const len = new Uint16Array(w * h), miss = new Uint8Array(w * h), from = new Int8Array(w * h);
  for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) {
    const i = y * w + x;
    let best = 0, dir = 0, m = 0;
    if (x) for (const d of [0, -1, 1]) { const j = i - 1 + d * w; if (y + d >= 0 && y + d < h && len[j] > best) { best = len[j]; dir = d; m = miss[j]; } }
    if (dark[i]) { len[i] = best + 1; from[i] = dir; }
    else if (best > 6 && m < GAP) { len[i] = best; from[i] = dir; miss[i] = m + 1; }
  }
  const ends: number[] = [];
  for (let i = 0; i < len.length; i++) if (len[i] >= min && dark[i]) ends.push(i);
  ends.sort((a, b) => len[b] - len[a]);
  const used = new Uint8Array(w * h), out: Run[] = [];
  for (const end of ends) {
    if (used[end]) continue;
    const ys: number[] = [];
    let x = end % w, y = (end - x) / w, seen = 0;
    const x1 = x;
    for (;;) {
      const i = y * w + x;
      ys.push(y);
      if (used[i]) seen++;
      const d = from[i];
      if (!x || !len[i - 1 + d * w]) break;
      x--; y += d;
    }
    const lean = (ys[0] - ys.at(-1)!) / Math.max(1, x1 - x);
    ys.forEach((yy, k) => { for (let d = -3; d <= 3; d++) if (yy + d >= 0 && yy + d < h) used[(yy + d) * w + x1 - k] = 1; });
    // A row of letters is dark here and there, and tall where it is dark; a ruled line is thin and unbroken.
    let on = 0, fat = 0;
    ys.forEach((yy, k) => {
      const c = x1 - k;
      if (!dark[yy * w + c]) return;
      on++;
      let a = yy, b = yy;
      while (a > 0 && dark[(a - 1) * w + c] && b - a <= thick) a--;
      while (b < h - 1 && dark[(b + 1) * w + c] && b - a <= thick) b++;
      if (b - a >= thick) fat++;
    });
    if (on < ys.length * 0.93 || fat > on * 0.25) continue;
    if (seen > ys.length * 0.4 || Math.abs(ys[0] - ys.at(-1)!) > 3 + LEAN * (x1 - x)) continue;
    out.push({ at: [...ys].sort((a, b) => a - b)[ys.length >> 1], from: x, to: x1, lean });
  }
  return out;
}

/** Lines within a few pixels of each other are one line of the table. */
function snap(list: Line[], near: number, drawn: (at: number, from: number, to: number) => boolean = () => false): Line[] {
  const groups: Line[][] = [];
  for (const l of [...list].sort((a, b) => a.at - b.at)) { const g = groups.at(-1); if (g && l.at - g.at(-1)!.at <= near / 2 && l.at - g[0].at <= near) g.push(l); else groups.push([l]); }
  return groups.flatMap(g => {
    const total = g.reduce((t, l) => t + l.to - l.from, 0), at = g.reduce((t, l) => t + l.at * (l.to - l.from), 0) / total, out: Line[] = [];
    for (const l of g.sort((a, b) => a.from - b.from)) {
      const cur = out.at(-1);
      if (cur && (l.from <= cur.to + near || drawn((cur.at + l.at) / 2, cur.to, l.from))) cur.to = Math.max(cur.to, l.to); else out.push({ at, from: l.from, to: l.to });
    }
    return out;
  });
}

export function tableLines(img: Gray): Lines {
  const { w, h } = img, dark = ink(img), turned = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) turned[x * h + y] = dark[y * w + x];
  const near = Math.max(4, w / 200), thick = Math.max(5, Math.round(w / 260));
  const long = level(dark, w, h, Math.round(w * 0.03), thick);
  const wide = long.filter(l => l.to - l.from > w * 0.25);
  const total = wide.reduce((t, l) => t + l.to - l.from, 0);
  const slope = total ? wide.reduce((t, l) => t + l.lean * (l.to - l.from), 0) / total : 0;
  // Print that touches a line hides part of it: join the two ends when most of the way between them is still dark.
  const drawn = (at: number, from: number, to: number) => {
    let on = 0;
    for (let x = from; x < to; x++) for (let d = -3; d <= 3; d++) if (dark[Math.round(at + d) * w + x]) { on++; break; }
    return to - from < w * 0.2 && on > (to - from) * 0.7;
  };
  const rows = snap(long, near, drawn);
  // Letters are tall strokes too: an upright line must reach from one level line to another.
  const reaches = (v: Line, slack: number) => rows.filter(r => v.at >= r.from - near && v.at <= r.to + near && r.at >= v.from - slack && r.at <= v.to + slack).length > 1;
  const tall = snap(level(turned, h, w, Math.max(12, Math.round(w * 0.012)), thick).filter(v => reaches(v, near * 0.75)), near);
  // An upright line ends at a level one; a letter standing on its end must not make it longer.
  const v = tall.map(t => {
    const on = rows.filter(r => t.at >= r.from - near && t.at <= r.to + near && r.at >= t.from - near && r.at <= t.to + near).map(r => r.at);
    return { at: t.at, from: Math.min(...on), to: Math.max(...on) };
  });
  return { h: rows, v, slope };
}

export interface Rect { x0: number; y0: number; x1: number; y1: number }
/** Every box the lines enclose, in reading order. */
export function rects({ h, v }: Pick<Page, 'h' | 'v'>): Rect[] {
  const mids = (ls: Line[]) => { const at = [...new Set(ls.map(l => l.at))].sort((a, b) => a - b); return at.slice(1).map((n, i) => (n + at[i]) / 2); };
  const near = (ls: Line[], pos: number, across: number, dir: 1 | -1) => {
    let best: number | null = null;
    for (const l of ls) if (across >= l.from && across <= l.to && (l.at - pos) * dir > 0 && (best === null || (l.at - best) * dir < 0)) best = l.at;
    return best;
  };
  const out = new Map<string, Rect>();
  for (const y of mids(h)) for (const x of mids(v)) {
    const x0 = near(v, x, y, -1), x1 = near(v, x, y, 1), y0 = near(h, y, x, -1), y1 = near(h, y, x, 1);
    if (x0 !== null && x1 !== null && y0 !== null && y1 !== null) out.set([x0, y0, x1, y1].map(Math.round).join(), { x0, y0, x1, y1 });
  }
  // A gap in a faint line can also give the two boxes beside it as one: keep the small ones.
  const all = [...out.values()], holds = (a: Rect, b: Rect) => { const x = (b.x0 + b.x1) / 2, y = (b.y0 + b.y1) / 2; return a !== b && x > a.x0 && x < a.x1 && y > a.y0 && y < a.y1; };
  return all.filter(a => !all.some(b => holds(a, b) && (b.x1 - b.x0) * (b.y1 - b.y0) < 0.8 * (a.x1 - a.x0) * (a.y1 - a.y0))).sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
}
