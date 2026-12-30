/**
 * Reads scans and photos of timetables on this device: the lines give the boxes, and the letters in each box are read
 * by Tesseract. Its files (about 7 MB) are served with the app and load only when a picture is opened.
 */
import { rects, tableLines, type Gray, type Rect } from '../../core/timetable/imagePage';
import type { Page, Word } from '../../core/timetable/pdfPage';

const LONG = 2600; // pixels on the long side: enough for the smallest print, small enough for a phone
const DAY = /\b(mon|tue|wed|thu|fri|sat|sun)/i, TIMES = /(\d{1,2})[:.]?([0-5]\d)\s*[-–—]\s*(\d{1,2})[:.]?([0-5]\d)$/, NTH = /^(1st|2nd|3rd|[4-8]th)$/, DAYS = /^(Mon|Tue|Wed|Thu|Fri|Sat)$/;
const time = (t: string) => { const m = t.match(TIMES); return m ? `${m[1]}:${m[2]}-${m[3]}:${m[4]}` : ''; };
type Progress = (done: number) => void;

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.imageSmoothingQuality = 'high';
  return { c, g };
}
function gray(c: HTMLCanvasElement): Gray {
  const { data } = c.getContext('2d')!.getImageData(0, 0, c.width, c.height), out = new Uint8Array(c.width * c.height);
  for (let i = 0; i < out.length; i++) out[i] = (data[i * 4] * 77 + data[i * 4 + 1] * 150 + data[i * 4 + 2] * 29) >> 8;
  return { data: out, w: c.width, h: c.height };
}
function turn(src: HTMLCanvasElement, angle: number) {
  const { c, g } = canvas(src.width, src.height);
  g.translate(c.width / 2, c.height / 2); g.rotate(angle); g.drawImage(src, -c.width / 2, -c.height / 2);
  return c;
}

/** A picture file, no bigger than it needs to be. */
export async function openPicture(f: Blob): Promise<HTMLCanvasElement> {
  const img = await createImageBitmap(f), k = Math.min(1, LONG / Math.max(img.width, img.height));
  const { c, g } = canvas(img.width * k, img.height * k);
  g.drawImage(img, 0, 0, c.width, c.height);
  img.close();
  return c;
}

/** The pages of a scanned PDF as pictures. */
export async function pdfPictures(pdfjs: any, data: Uint8Array, most = 4): Promise<HTMLCanvasElement[]> {
  const task = pdfjs.getDocument({ data, isEvalSupported: false, verbosity: 0 }), out: HTMLCanvasElement[] = [];
  try {
    const doc = await task.promise;
    for (let n = 1; n <= Math.min(doc.numPages, most); n++) {
      const page = await doc.getPage(n), one = page.getViewport({ scale: 1 }), viewport = page.getViewport({ scale: LONG / Math.max(one.width, one.height) });
      const { c } = canvas(viewport.width, viewport.height);
      await page.render({ canvas: c, viewport }).promise;
      out.push(c);
    }
    return out;
  } finally { await task.destroy(); }
}

export async function readPictures(pictures: HTMLCanvasElement[], progress: Progress = () => {}): Promise<Page[]> {
  const { createWorker, PSM } = (await import('tesseract.js')).default;
  const start = () => createWorker('eng', 1, { workerPath: '/ocr/worker.min.js', corePath: '/ocr/tesseract-core-simd-lstm.wasm.js', langPath: '/ocr', workerBlobURL: false, cacheMethod: 'none' });
  const made = await Promise.allSettled(Array.from({ length: (navigator.hardwareConcurrency ?? 2) > 3 ? 3 : 1 }, start));
  const workers = made.flatMap(m => (m.status === 'fulfilled' ? [m.value] : []));
  if (!workers.length) throw new Error('That picture could not be read: the text reader did not load. Check your connection and try again.');
  type W = (typeof workers)[number];
  try {
    const pages: Page[] = [];
    for (const [n, picture] of pictures.entries()) {
      let page = picture, lines = tableLines(gray(page));
      if (Math.abs(lines.slope) * page.width > Math.max(12, page.width / 100)) { // turning blurs small print, so a slight lean is left alone
        page = turn(page, -Math.atan(lines.slope)); lines = tableLines(gray(page));
      }
      const boxes = rects(lines).filter(b => b.x1 - b.x0 > 12 && b.y1 - b.y0 > 8), words: Word[] = [];
      const scale = Math.max(1, Math.min(4, 4200 / page.width));
      const read = async (worker: W, b: Rect, by: number, mode: string, only = '') => {
        const w = b.x1 - b.x0, h = b.y1 - b.y0, pad = 12, { c, g } = canvas(w * by + pad * 2, h * by + pad * 2);
        g.drawImage(page, b.x0, b.y0, w, h, pad, pad, w * by, h * by);
        await worker.setParameters({ tessedit_pageseg_mode: mode as never, tessedit_char_whitelist: only });
        const { data } = await worker.recognize(c, {}, { blocks: true, text: false });
        const found = (data.blocks ?? []).flatMap(x => x.paragraphs).flatMap(p => p.lines).flatMap(l => l.words);
        return found.map(x => ({ text: x.text, sure: x.confidence, x0: b.x0 + (x.bbox.x0 - pad) / by, x1: b.x0 + (x.bbox.x1 - pad) / by, y0: b.y0 + (x.bbox.y0 - pad) / by, y1: b.y0 + (x.bbox.y1 - pad) / by }));
      };
      /** Small cells hold a time or a semester. Read with only those characters allowed, at a few sizes; the first answer given twice wins. */
      const vote = async (worker: W, b: Rect, only: string, ok: RegExp) => {
        const seen = new Map<string, number>();
        for (const k of [1, 0.8, 1.3, 0.65, 1.6]) {
          const t = (await read(worker, b, scale * k, PSM.SINGLE_LINE, only)).map(w => w.text).join('');
          if (!ok.test(t)) continue;
          seen.set(t, (seen.get(t) ?? 0) + 1);
          if (seen.get(t)! > 1) return t;
        }
        return [...seen].sort((x, y) => y[1] - x[1])[0]?.[0] ?? '';
      };
      /** A cell of ordinary text. A doubtful one is read again at other sizes, and the reading with the most sure letters is kept. */
      const cell = async (worker: W, b: Rect) => {
        let best = '', most = -1;
        for (const k of [1, 0.7, 1.35]) {
          const got = (await read(worker, b, scale * k, PSM.SINGLE_BLOCK)).filter(w => w.sure > 15);
          const letters = got.reduce((t, w) => t + w.text.length, 0), sum = got.reduce((t, w) => t + w.text.length * Math.max(0, w.sure - 40), 0);
          if (sum > most) { most = sum; best = got.map(w => w.text).join(' ').trim(); }
          if (letters > 2 && got.every(w => w.sure > 80)) break;
        }
        return best;
      };
      // titles, headings and the key to the teachers' initials are outside the boxes
      const whole = { x0: 0, y0: 0, x1: page.width, y1: page.height };
      const inBox = (w: Word) => boxes.some(b => (w.x0 + w.x1) / 2 > b.x0 && (w.x0 + w.x1) / 2 < b.x1 && (w.y0 + w.y1) / 2 > b.y0 && (w.y0 + w.y1) / 2 < b.y1);
      const outside = async (worker: W) => { for (const w of await read(worker, whole, Math.min(2, LONG / Math.max(page.width, page.height)), PSM.SPARSE_TEXT)) if (w.sure > 40 && !inBox(w)) words.push({ text: w.text, x0: w.x0, x1: w.x1, y0: w.y0, y1: w.y1 }); };

      const edge = Math.max(2, page.width / 640), todo = [...boxes];
      const total = todo.length;
      await Promise.all(workers.map(async (worker, i) => {
        if (!i) await outside(worker);
        for (let b = todo.shift(); b; b = todo.shift()) {
          const inner = { x0: b.x0 + edge, y0: b.y0 + edge * 0.7, x1: b.x1 - edge, y1: b.y1 - edge * 0.7 };
          let text = await cell(worker, inner);
          // days, times and semesters place every class, so a doubtful one is read again
          if (b.x1 - b.x0 < page.width * 0.16 && text.length < 24 && !/[a-z]{4}/i.test(text)) {
            const day = text.match(DAY);
            if (day) text = day[0];
            else if (NTH.test(text)) text = (await vote(worker, inner, '12345678stndrh', NTH)) || text;
            else text = (/\d/.test(text) && time(text)) || (await vote(worker, inner, '12345678stndrh', NTH)) || (await vote(worker, inner, 'MonTueWdhFriSat', DAYS)) || time(await vote(worker, inner, '0123456789:.-', TIMES)) || text;
          }
          if (text) words.push({ text, ...b });
          progress((n + (total - todo.length) / total) / pictures.length);
        }
      }));
      pages.push({ words, h: lines.h, v: lines.v, scan: true });
    }
    return pages;
  } finally { await Promise.all(workers.map(w => w.terminate())); }
}
