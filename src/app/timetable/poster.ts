/** Draws the week or the exams as a poster (PNG), on this device. */
import { DAYS, type Plan } from '../../core/timetable/types';
import { clock, examDays, localDate, shortDate, week } from '../../core/timetable/plan';
import { isLab } from '../records/status';

export type PosterKind = 'week' | 'exams';
export const SIZES = { post: { w: 1080, h: 1350, top: 0, label: 'To share (1080 × 1350)' }, wallpaper: { w: 1080, h: 2340, top: 520, label: 'Phone wallpaper (1080 × 2340)' } };
export type PosterSize = keyof typeof SIZES;

const INK = '#1c1a1b', LIME = '#c6f432', PAPER = '#f3f3f3', RED = '#e4473c', M = 60;
interface Card { title: string; sub: string; time: string; fill: string; line: string }
interface Row { label: string; cards: Card[] }

export async function drawPoster(kind: PosterKind, size: PosterSize, plan: Plan, semester: string): Promise<Blob> {
  await Promise.all(['500', '600'].map(w => document.fonts.load(`${w} 40px Poppins`)));
  const { w: W, h: H, top } = SIZES[size];
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const g = canvas.getContext('2d')!;
  const font = (px: number, weight = 500) => { g.font = `${weight} ${px}px Poppins, sans-serif`; };
  const fit = (t: string, max: number) => { if (g.measureText(t).width <= max) return t; while (t && g.measureText(t + '…').width > max) t = t.slice(0, -1); return t.trimEnd() + '…'; };
  const text = (t: string, x: number, y: number, color: string, max = W, align: CanvasTextAlign = 'left') => { g.fillStyle = color; g.textAlign = align; g.fillText(fit(t, max), x, y); };
  const box = (x: number, y: number, w: number, h: number, fill: string, line: string) => { g.beginPath(); g.roundRect(x, y, w, h, 16); g.fillStyle = fill; g.fill(); g.lineWidth = 2.5; g.strokeStyle = line; g.stroke(); };

  const card = (title: string, sub: string, time: string, lab: boolean, clash: boolean): Card => ({ title, sub, time, fill: clash ? '#fde9e7' : lab ? LIME : '#fff', line: clash ? RED : INK });
  let rows: Row[], lead: string, big: string, note: string;
  if (kind === 'week') {
    const days = week(plan.courses), n = days.flat().length, off = days.slice(0, 5).flatMap((d, i) => (d.length ? [] : [DAYS[i]]));
    rows = days.map((d, i) => ({ label: DAYS[i], cards: d.map(m => card(m.course.title, [m.room, m.course.teacher].filter(Boolean).join(' · ') || (m.course.code === m.course.title ? '' : m.course.code), clock(m.start, false), isLab(m.course.code, m.course.title), m.clash)) })).filter((r, i) => i < 5 || r.cards.length);
    [lead, big] = ['Your week in', `${n} class${n === 1 ? '' : 'es'}`];
    note = off.length ? `${off.join(' and ')} off.` : 'Classes every weekday.';
  } else {
    const days = examDays(plan.exams), n = plan.exams.length;
    rows = days.map(d => ({ label: shortDate(d.date), cards: d.exams.map(e => card(e.title || e.code, [e.code === e.title ? '' : e.code, e.kind, e.room].filter(Boolean).join(' · '), clock(e.start), false, e.clash)) }));
    [lead, big] = ['Your exams in', `${n} paper${n === 1 ? '' : 's'}`];
    note = days.length ? `${localDate(days[0].date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })} to ${localDate(days.at(-1)!.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}` : '';
  }

  g.fillStyle = PAPER; g.fillRect(0, 0, W, H);
  let y = top + 84;
  font(28); text(kind === 'week' ? 'class timetable' : 'date sheet', M, y, '#6b6869'); text(semester || 'UET Lahore', W - M, y, '#6b6869', 500, 'right');
  font(82, 600); y += 118; text(lead, M, y, INK);
  y += 96; const bw = g.measureText(big).width; g.fillStyle = LIME; g.fillRect(M - 4, y - 74, bw + 28, 92); text(big, M + 10, y, INK);
  font(30); y += 66; text(note, M, y, INK, W - 2 * M);

  const footer = 130, labelW = kind === 'week' ? 100 : 180, x0 = M + labelW, area = W - M - x0, per = 3, gap = 10;
  const yTop = y + 44, bottom = H - footer - (size === 'wallpaper' ? 230 : 90);
  // Up to three cards on a line; every line shrinks together so that a busy week still fits.
  const lines = rows.reduce((t, r) => t + Math.max(1, Math.ceil(r.cards.length / per)), 0);
  const h = Math.min(124, (bottom - yTop) / Math.max(1, lines) - gap), k = Math.min(1, h / 100);
  y = yTop;
  for (const r of rows) {
    font(28 * Math.max(0.6, k), 500); text(r.label, M, y + 38 * k, INK, labelW - 12);
    if (!r.cards.length) {
      box(x0, y, area, h, INK, INK); font(27 * k, 600); text('No classes', x0 + 20, y + 40 * k, '#fff'); font(22 * k); text('you earned it', x0 + 20, y + 72 * k, '#c9c7c8'); y += h + gap; continue;
    }
    for (let i = 0; i < r.cards.length; i += per) {
      const line = r.cards.slice(i, i + per), cw = (area - gap * (line.length - 1)) / line.length;
      line.forEach((c, j) => {
        const x = x0 + j * (cw + gap);
        box(x, y, cw, h, c.fill, c.line);
        font(21 * k); const tw = g.measureText(c.time).width; text(c.time, x + cw - 16, y + 38 * k, '#5b5859', cw, 'right');
        font(25 * k, 600); text(c.title, x + 16, y + 40 * k, INK, cw - tw - 46);
        font(20 * k); text(c.sub, x + 16, y + 72 * k, '#5b5859', cw - 32);
      });
      y += h + gap;
    }
  }
  if (kind === 'week') {
    let x = x0; font(22);
    for (const [t, fill, line] of [['lecture', '#fff', INK], ['lab', LIME, INK], ['day off', INK, INK], ...(rows.some(r => r.cards.some(c => c.line === RED)) ? [['clash', '#fde9e7', RED]] : [])]) { g.beginPath(); g.roundRect(x, y + 18, 24, 24, 7); g.fillStyle = fill; g.fill(); g.lineWidth = 2; g.strokeStyle = line; g.stroke(); text(t, x + 34, y + 38, '#5b5859'); x += 66 + g.measureText(t).width; }
  }
  g.fillStyle = INK; g.fillRect(0, H - footer, W, footer);
  font(32, 600); text('UET Records', M, H - 72, '#fff'); font(24); text(location.host, M, H - 34, LIME, 600);
  text('Made ' + new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }), W - M, H - 52, '#c9c7c8', 400, 'right');
  return new Promise((ok, no) => canvas.toBlob(b => (b ? ok(b) : no(new Error('no image'))), 'image/png'));
}
