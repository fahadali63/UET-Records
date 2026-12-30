import { describe, expect, it } from 'vitest';
import { rects, tableLines, type Gray } from '../src/core/timetable/imagePage';
import { parsePdf } from '../src/core/timetable/pdf';
import type { Page, Word } from '../src/core/timetable/pdfPage';

/** A made-up scan: grey paper, a table that leans a little, broken lines and rows of fake letters. */
function scan(xs: number[], ys: number[], skip: (col: number, row: number) => boolean = () => false): Gray {
  const w = 900, h = 420, data = new Uint8Array(w * h).fill(225), lean = (x: number) => Math.round(x * 0.004);
  const dot = (x: number, y: number, v = 60) => { if (x >= 0 && y >= 0 && x < w && y < h) data[y * w + x] = v; };
  for (const y of ys) for (let x = xs[0]; x <= xs.at(-1)!; x++) if (x % 97) { dot(x, y + lean(x)); dot(x, y + 1 + lean(x)); }
  xs.forEach((x, c) => ys.slice(1).forEach((to, r) => { if (!skip(c, r)) for (let y = ys[r]; y <= to; y++) { dot(x, y + lean(x)); dot(x + 1, y + lean(x)); } }));
  ys.slice(1).forEach((to, r) => xs.slice(1).forEach((x1, c) => { for (let x = xs[c] + 8; x < x1 - 12; x += 8) for (let y = ys[r] + 9; y < to - 8; y++) { dot(x, y + lean(x)); dot(x + 1, y + lean(x)); if (y % 5 === 0) for (let i = 0; i < 5; i++) dot(x + i, y + lean(x)); } }));
  return { data, w, h };
}

describe('the lines in a scan', () => {
  const xs = [40, 120, 300, 480, 660, 840], ys = [40, 70, 100, 130, 160];
  it('gives every box once, and no lines through the print', () => {
    const lines = tableLines(scan(xs, ys)), boxes = rects(lines);
    expect(boxes).toHaveLength(20);
    expect(lines.slope).toBeCloseTo(0.004, 2);
    boxes.forEach((b, i) => { expect(Math.abs(b.x0 - xs[i % 5])).toBeLessThan(4); expect(Math.abs(b.y0 - ys[Math.floor(i / 5)])).toBeLessThan(5); });
  });
  it('keeps a class merged over two periods as one box', () => {
    const boxes = rects(tableLines(scan(xs, ys, (c, r) => c === 3 && r === 2)));
    expect(boxes).toHaveLength(19);
    expect(boxes.filter(b => b.x1 - b.x0 > 300)).toHaveLength(1);
  });
});

describe('a room-based timetable read from a picture', () => {
  // Room | Semester | Day | four periods, as the City and Regional Planning department prints it
  const xs = [0, 80, 130, 200, 300, 400, 500, 600], ys = [0, 20, 40, 60, 80];
  const page = (cells: [number, number, number, number, string][]): Page => ({
    scan: true, words: cells.map(([c0, r0, c1, r1, text]): Word => ({ text, x0: xs[c0], y0: ys[r0], x1: xs[c1], y1: ys[r1] })),
    h: ys.map(at => ({ at, from: 0, to: 600 })),
    v: xs.flatMap((at, c) => ys.slice(1).flatMap((to, r) => (cells.some(([c0, r0, c1, r1]) => c > c0 && c < c1 && r >= r0 && r < r1) ? [] : [{ at, from: ys[r], to }])))
  });
  const cells: [number, number, number, number, string][] = [
    [0, 0, 1, 1, 'Class Rooms'], [1, 0, 2, 1, 'Semester'], [2, 0, 3, 1, 'Time/Days'], [4, 0, 5, 1, '9:00-10:00'], [5, 0, 6, 1, '10:00-11:00'], [6, 0, 7, 1, '11:00-12:00'],
    [0, 1, 1, 2, 'Seminar Room'], [1, 1, 2, 2, '7th'], [2, 1, 3, 2, 'Mon'], [3, 1, 4, 2, 'Master Planning-I (Th) MA'], [4, 1, 7, 2, 'Master Pianning-l (Pr) MA'],
    [0, 2, 1, 3, 'Lecture Theatre'], [1, 2, 2, 3, '5th'], [2, 2, 3, 3, 'Tu'], [3, 2, 5, 3, 'Urban Design (Th) ON'], [5, 2, 6, 3, 'Student Guidance/Tutorial'],
    [0, 3, 1, 4, 'Computer Lab'], [1, 3, 2, 4, '7th'], [2, 3, 3, 4, 'Wed'], [3, 3, 4, 4, 'Unclear scribble'], [4, 3, 6, 4, 'Rural Development Plg (Th) IA']
  ];
  const known = [['CRP-401', 'Master Planning-I'], ['CRP-401L', 'Master Planning-I'], ['CRP-410', 'Rural Development Planning'], ['CRP-402', 'Master Planning-II']].map(([code, title]) => ({ code, title, section: '' }));
  const p = parsePdf([page(cells)], known);
  const show = (code: string) => { const c = p.courses.find(c => c.code === code)!; return [c.group.semester, c.teacher, ...c.slots.map(s => `${s.day}:${s.start / 60}-${s.end / 60} ${s.room}`)]; };
  it('works out a period and a day that could not be read, and says so', () => {
    expect(show('CRP-401')).toEqual([7, 'MA', '0:8-9 Seminar Room']);
    expect(show('Urban Design')).toEqual([5, 'ON', '1:8-10 Lecture Theatre']);
    expect(p.problems[0]).toMatch(/taken as 8:00 am to 9:00 am/);
  });
  it('matches titles with abbreviations and misread letters, and keeps the practical apart', () => {
    expect(show('CRP-401L')).toEqual([7, 'MA', '0:9-12 Seminar Room']);
    expect(show('CRP-410')).toEqual([7, 'IA', '2:9-11 Computer Lab']);
    expect(p.courses).toHaveLength(4);
  });
  it('names the cells it left out, but not free periods', () => expect(p.problems.slice(1)).toEqual(['semester 7, Wed, 8:00 am: “Unclear scribble” was not recognised as a course']));
});
