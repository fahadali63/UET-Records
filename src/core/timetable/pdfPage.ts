/** Takes the text and the table lines of each page out of a PDF. Coordinates are in points, y downwards. */

export interface Word { text: string; x0: number; y0: number; x1: number; y1: number }
/** at: the fixed coordinate; from/to: its extent. */
export interface Line { at: number; from: number; to: number }
/** scan: read from a picture, so single letters can be wrong. */
export interface Page { words: Word[]; h: Line[]; v: Line[]; scan?: boolean }

type M = number[];
const mul = (a: M, b: M): M => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
const at = (m: M, x: number, y: number) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const MOVE = 0, LINE = 1, CURVE = 2, QUAD = 3, CLOSE = 4; // pdf.js path opcodes
const THIN = 3; // a filled box thinner than this is a drawn line

/** pdfjs is passed in: the app loads it only when a PDF is opened, and tests use the same code in Node. */
export async function readPdf(pdfjs: any, data: Uint8Array, maxPages = 60): Promise<{ pages: Page[]; total: number }> {
  const task = pdfjs.getDocument({ data, isEvalSupported: false, disableFontFace: true, useSystemFonts: false, verbosity: 0 });
  try {
    const doc = await task.promise, pages: Page[] = [];
    for (let n = 1; n <= Math.min(doc.numPages, maxPages); n++) {
      const page = await doc.getPage(n);
      const view: M = page.getViewport({ scale: 1 }).transform;
      const [content, ops] = await Promise.all([page.getTextContent(), page.getOperatorList()]);
      pages.push({ words: words(content.items, view), ...lines(ops, view, pdfjs.OPS) });
      page.cleanup();
    }
    return { pages, total: doc.numPages };
  } finally { await task.destroy(); }
}

function words(items: any[], view: M): Word[] {
  return items.filter(i => i.str?.trim()).map(i => {
    const m = mul(view, i.transform), len = Math.hypot(m[0], m[1]) || 1, up = Math.hypot(m[2], m[3]) || 1;
    // Along the baseline and up from it, so day names written sideways get the right box too.
    const ux = m[0] / len, uy = m[1] / len, vx = m[2] / up, vy = m[3] / up, h = i.height || up;
    const xs = [m[4], m[4] + ux * i.width, m[4] + vx * h, m[4] + ux * i.width + vx * h], ys = [m[5], m[5] + uy * i.width, m[5] + vy * h, m[5] + uy * i.width + vy * h];
    return { text: i.str, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  });
}

function lines(ops: { fnArray: number[]; argsArray: any[] }, view: M, OPS: Record<string, number>): { h: Line[]; v: Line[] } {
  const h: Line[] = [], v: Line[] = [], stack: M[] = [];
  let m = view;
  const strokes = new Set([OPS.stroke, OPS.closeStroke, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke]);
  const fills = new Set([OPS.fill, OPS.eoFill]);
  const segment = (a: number[], b: number[]) => {
    const dx = Math.abs(a[0] - b[0]), dy = Math.abs(a[1] - b[1]);
    if (dy < 1 && dx > 1) h.push({ at: (a[1] + b[1]) / 2, from: Math.min(a[0], b[0]), to: Math.max(a[0], b[0]) });
    else if (dx < 1 && dy > 1) v.push({ at: (a[0] + b[0]) / 2, from: Math.min(a[1], b[1]), to: Math.max(a[1], b[1]) });
  };
  const path = (op: number, d: Float32Array) => {
    const stroke = strokes.has(op);
    if (!stroke && !fills.has(op)) return; // clipping paths draw nothing
    let sub: number[][] = [];
    const flush = () => {
      if (!stroke && sub.length > 1) { // e.g. Excel and browsers draw borders as thin filled boxes
        const xs = sub.map(p => p[0]), ys = sub.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
        if (y1 - y0 <= THIN && x1 - x0 > THIN) segment([x0, (y0 + y1) / 2], [x1, (y0 + y1) / 2]);
        else if (x1 - x0 <= THIN && y1 - y0 > THIN) segment([(x0 + x1) / 2, y0], [(x0 + x1) / 2, y1]);
      }
      sub = [];
    };
    for (let i = 0; i < d.length;) {
      const c = d[i++];
      if (c === MOVE) { flush(); sub.push(at(m, d[i++], d[i++])); }
      else if (c === LINE) { const p = at(m, d[i++], d[i++]); if (stroke && sub.length) segment(sub.at(-1)!, p); sub.push(p); }
      else if (c === CURVE) { i += 4; sub.push(at(m, d[i++], d[i++])); }
      else if (c === QUAD) { i += 2; sub.push(at(m, d[i++], d[i++])); }
      else if (c === CLOSE) { if (stroke && sub.length) { segment(sub.at(-1)!, sub[0]); sub.push(sub[0]); } }
      else return;
    }
    flush();
  };
  ops.fnArray.forEach((fn, i) => {
    const a = ops.argsArray[i];
    if (fn === OPS.save) stack.push(m);
    else if (fn === OPS.restore) m = stack.pop() ?? m;
    else if (fn === OPS.transform) m = mul(m, [...a]);
    else if (fn === OPS.paintFormXObjectBegin) { stack.push(m); if (a?.[0]) m = mul(m, [...a[0]]); }
    else if (fn === OPS.paintFormXObjectEnd) m = stack.pop() ?? m;
    else if (fn === OPS.constructPath && a[1]?.[0]?.length) path(a[0], a[1][0]);
  });
  return { h: join(h), v: join(v) };
}

/** Borders are often drawn cell by cell; this joins the pieces that touch. */
function join(list: Line[]): Line[] {
  const out: Line[] = [], groups: Line[][] = [];
  for (const l of [...list].sort((a, b) => a.at - b.at)) { const g = groups.at(-1); if (g && l.at - g[0].at <= 1.5) g.push(l); else groups.push([l]); }
  for (const g of groups) {
    const at = g.reduce((t, l) => t + l.at, 0) / g.length;
    let cur: Line | null = null;
    for (const l of g.sort((a, b) => a.from - b.from)) {
      if (cur && l.from <= cur.to + 3) cur.to = Math.max(cur.to, l.to);
      else out.push((cur = { at, from: l.from, to: l.to }));
    }
  }
  return out;
}
