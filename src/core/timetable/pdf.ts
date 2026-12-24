/**
 * Reads timetables and date sheets out of PDF pages.
 * Works from the table's own lines, so a lab cell merged over three periods gets all three. Pages without lines are
 * reported, not guessed. Two layouts: a grid (days against times, either way round) and a list with a heading row.
 */
import { columns, parseDays, parseRange, parseSheets, parseTime, type Cell, type Parsed } from './parse';
import { codeKey, type ClassCourse, type Slot } from './types';
import type { Line, Page, Word } from './pdfPage';

interface Box { x0: number; y0: number; x1: number; y1: number; text: string }
export interface Known { code: string; title: string; section: string }
/** What the headings around a table say it is for. */
export interface Group { section: string; semester: number | null; session: number | null; term: string }
export interface PdfCourse extends ClassCourse { group: Group }
export interface PdfParsed extends Omit<Parsed, 'courses'> { courses: PdfCourse[] }

const cx = (b: Box | Word) => (b.x0 + b.x1) / 2, cy = (b: Box | Word) => (b.y0 + b.y1) / 2;
const PAD = 2;

/** Words in reading order, as one string. */
function readText(words: Word[]): string {
  const rows: Word[][] = [];
  for (const w of [...words].sort((a, b) => cy(a) - cy(b))) {
    const r = rows.at(-1);
    if (r && Math.abs(cy(r[0]) - cy(w)) < Math.max(2, (r[0].y1 - r[0].y0) * 0.5)) r.push(w); else rows.push([w]);
  }
  return rows.map(r => r.sort((a, b) => a.x0 - b.x0).reduce((t, w, i) => t + (i && w.x0 - r[i - 1].x1 > (w.y1 - w.y0) * 0.12 ? ' ' : '') + w.text, '')).join(' ').replace(/\s+/g, ' ').trim();
}

/** Puts every word into the table cell drawn around it. loose: words outside any table. */
function cellsOf(page: Page): { cells: Box[]; loose: Word[] } {
  const near = (lines: Line[], pos: number, across: number, dir: 1 | -1) => {
    let best: number | null = null;
    for (const l of lines) if (across >= l.from - PAD && across <= l.to + PAD && (l.at - pos) * dir > 0 && (best === null || (l.at - best) * dir < 0)) best = l.at;
    return best;
  };
  const by = new Map<string, { box: Box; words: Word[] }>(), loose: Word[] = [];
  for (const w of page.words) {
    const x = cx(w), y = cy(w);
    const x0 = near(page.v, x, y, -1), x1 = near(page.v, x, y, 1), y0 = near(page.h, y, x, -1), y1 = near(page.h, y, x, 1);
    if (x0 === null || x1 === null || y0 === null || y1 === null) { loose.push(w); continue; }
    const key = [x0, y0, x1, y1].map(n => Math.round(n)).join();
    const c = by.get(key) ?? { box: { x0, y0, x1, y1, text: '' }, words: [] };
    c.words.push(w); by.set(key, c);
  }
  return { cells: [...by.values()].map(({ box, words }) => ({ ...box, text: readText(words) })), loose };
}

/* ---------- headings ---------- */

const ROMAN = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii'];
const WORDS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'];
function semesterNumber(t: string): number | null {
  const n = String.raw`([1-8]|viii|vii|vi|iv|v|iii|ii|i)`;
  const m = t.match(new RegExp(String.raw`\b${n}\s*(?:st|nd|rd|th)?[\s-]*sem(?:ester)?\b`, 'i')) ?? t.match(new RegExp(String.raw`\bsem(?:ester)?\s*[-:.#]?\s*${n}\b`, 'i'));
  if (m) return +m[1] || ROMAN.indexOf(m[1].toLowerCase()) + 1;
  const w = t.match(new RegExp(String.raw`\b(${WORDS.join('|')})\s+sem(?:ester)?\b`, 'i'));
  return w ? WORDS.indexOf(w[1].toLowerCase()) + 1 : null;
}
const sectionIn = (t: string) => t.match(/\bsec(?:tion)?\b\s*[-:.]?\s*["'(]?([A-Z]\d?)\b/i)?.[1].toUpperCase() ?? '';
function heading(t: string): Group {
  const term = t.match(/\b(fall|spring|summer)\b[\s,-]*(20\d\d)\b/i);
  return {
    section: sectionIn(t), semester: semesterNumber(t),
    session: +(t.match(/\b(?:session|batch|entry)\s*[-:.]?\s*(20\d\d)\b/i)?.[1] ?? t.match(/\b(20\d\d)[\s-]*(?:session|batch|entry)\b/i)?.[1] ?? 0) || null,
    term: term ? term[1][0].toUpperCase() + term[1].slice(1).toLowerCase() + ' ' + term[2] : ''
  };
}

/** A student's semester number now, from a roll number such as 2023-CE-01 and "Fall 2026". Spring is even. */
export function currentSemester(rollNo: string, term: string): number | null {
  const entry = +(rollNo.match(/^(20\d\d)\b/)?.[1] ?? 0), t = term.match(/^(Fall|Spring|Summer) (\d{4})$/);
  if (!entry || !t) return null;
  const n = (+t[2] - entry) * 2 + (t[1] === 'Fall' ? 1 : 0);
  return n >= 1 && n <= 8 ? n : null;
}
/** Does a table belong to the student's own semester? null when its headings do not say. */
export function ownSemester(g: Group, rollNo: string, term: string): boolean | null {
  const mine = currentSemester(rollNo, term), entry = +(rollNo.match(/^(20\d\d)\b/)?.[1] ?? 0);
  if (g.semester !== null && mine !== null) return g.semester === mine;
  if (g.session !== null && entry) return g.session === entry;
  return null;
}
export const groupName = (g: Group) => [g.semester ? `Semester ${g.semester}` : g.session ? `Session ${g.session}` : '', g.section ? `Section ${g.section}` : ''].filter(Boolean).join(', ');

/* ---------- courses named in a cell ---------- */

const NOT_CODES = /^(ROOM|RM|LAB|CR|LH|LT|HALL|SEC|BLOCK|FALL|TO|AND|FLOOR|GF|FF|SF)$/i;
const CODE = /\b([A-Za-z]{2,5})\s?[-–]?\s?(\d{3})\s?(L?)\b/g;
const flat = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** The LMS code for a course written as "CE-305 (Lab)", or only by its title. */
function coursesIn(text: string, known: Known[]): { code: string; title: string }[] {
  const lab = /\b(lab|laboratory|practical)\b|\(\s*[lp]\s*\)/i.test(text.replace(/\blab\s*[-#]?\s*\d+/gi, '')); // "Lab 2" alone is a room
  const find = (code: string) => known.find(k => codeKey(k.code) === codeKey(code));
  const out = new Map<string, { code: string; title: string }>();
  for (const m of text.matchAll(CODE)) {
    const code = `${m[1]}-${m[2]}${m[3].toUpperCase()}`;
    const hit = (lab && !m[3] ? find(code + 'L') : undefined) ?? find(code);
    if (!hit && NOT_CODES.test(m[1])) continue;
    out.set(codeKey(hit?.code ?? code), { code: hit?.code ?? code, title: hit?.title ?? '' });
  }
  if (out.size) return [...out.values()];
  const t = ` ${flat(text)} `;
  const named = known.filter(k => flat(k.title).length > 3 && t.includes(` ${flat(k.title)} `));
  const longest = Math.max(0, ...named.map(k => flat(k.title).length)), best = named.filter(k => flat(k.title).length === longest);
  const one = best.length > 1 ? best.filter(k => /L$/i.test(k.code) === lab) : best; // UET gives a course and its lab the same title
  return one.length === 1 ? [{ code: one[0].code, title: one[0].title }] : [];
}
const roomIn = (text: string) => text.match(/\b(?:room|rm|cr|lh|lt|hall|lab)\b\.?\s*(?:no\.?)?\s*[-:#]?\s*[A-Z]?-?\d+[A-Z]?\b/i)?.[0].trim() ?? '';

/* ---------- grids ---------- */

const timeOf = (text: string): [number, number | null] | null => {
  if (/[A-Za-z]{2,}[\s-]*\d{3}/.test(text) || text.length > 40) return null;
  const m = text.match(/\d{1,2}(?:[:.]\d{2})?\s*(?:[ap]\.?\s?m\.?)?\s*(?:-|–|—|\bto\b)\s*\d{1,2}(?:[:.]\d{2})?\s*(?:[ap]\.?\s?m\.?)?/i);
  const r = m && parseRange(m[0].replace(/([ap])\.?\s?m\.?/gi, '$1m'));
  if (r) return r;
  const one = parseTime(text);
  return one === null ? null : [one, null];
};
const isDay = (b: Box) => { const t = b.text.replace(/\s/g, ''); return /^(mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?$/i.test(t) ? parseDays(t)[0] : -1; };

type Axis = { a: number; b: number };
interface Mark extends Axis { box: Box }
/** Rows (or columns) of at least `min` marked cells that line up. */
function rowsOf<T extends { box: Box }>(marks: T[], mid: (b: Box) => number, min: number): T[][] {
  const rows: T[][] = [];
  for (const m of [...marks].sort((x, y) => mid(x.box) - mid(y.box))) { const r = rows.at(-1); if (r && mid(m.box) - mid(r[0].box) < 6) r.push(m); else rows.push([m]); }
  return rows.filter(r => r.length >= min);
}

function readGrids(cells: Box[], loose: Word[], known: Known[], out: PdfParsed): boolean {
  const times = cells.flatMap(box => { const t = timeOf(box.text); return t ? [{ box, start: t[0], end: t[1] }] : []; });
  const days = cells.flatMap(box => { const day = isDay(box); return day >= 0 ? [{ box, day }] : []; });
  // Usual way: times across the top, days down the side. Otherwise days across the top.
  const across = rowsOf(times, cy, 3), down = across.length ? [] : rowsOf(days, cy, 3);
  const heads = across.length ? across.map(r => r[0].box) : down.map(r => r[0].box);
  if (!heads.length || !days.length || !times.length) return false;

  const top = heading(readText([...loose, ...cells].filter(w => cy(w) < heads[0].y0)));
  let bottom = -Infinity;
  heads.forEach((head, g) => {
    const until = heads[g + 1]?.y0 ?? Infinity;
    const below = (b: Box) => cy(b) > head.y1 && cy(b) < until;
    const at = heading(readText([...loose, ...cells].filter(w => cy(w) > bottom && cy(w) < head.y0)));
    const group: Group = { section: at.section, semester: at.semester ?? top.semester, session: at.session ?? top.session, term: at.term || top.term };

    const timeMarks = (across.length ? across[g] : times.filter(t => below(t.box))).sort((a, b) => a.start - b.start);
    const dayMarks = across.length ? days.filter(d => below(d.box)) : down[g];
    if (!dayMarks.length || !timeMarks.length) return;
    // Headings with only a start time run until the next one.
    const step = timeMarks.length > 1 ? timeMarks[1].start - timeMarks[0].start : 60;
    const slots = timeMarks.map((t, i) => ({ box: t.box, start: t.start, end: t.end ?? timeMarks[i + 1]?.start ?? t.start + step }));
    // The next table's title sits between this table's last row and its own header.
    const last = Math.max(...(across.length ? dayMarks : timeMarks).map(m => m.box.y1));
    bottom = last;

    const left = Math.min(...(across.length ? slots : dayMarks).map(m => m.box.x0)) - PAD;
    const labels = cells.filter(b => below(b) && cx(b) < left && cy(b) < last && isDay(b) < 0 && !timeOf(b.text));
    for (const b of cells) {
      if (!below(b) || cy(b) > last || cx(b) < left) continue;
      const found = coursesIn(b.text, known);
      if (!found.length) continue;
      const inX = (m: { box: Box }) => cx(m.box) > b.x0 && cx(m.box) < b.x1 || cx(b) > m.box.x0 && cx(b) < m.box.x1;
      const inY = (m: { box: Box }) => cy(m.box) > b.y0 && cy(m.box) < b.y1 || cy(b) > m.box.y0 && cy(b) < m.box.y1;
      const ts = slots.filter(across.length ? inX : inY), ds = dayMarks.filter(across.length ? inY : inX);
      if (!ts.length || !ds.length) { out.problems.push(`${found[0].code}: could not tell its day or time`); continue; }
      const start = Math.min(...ts.map(t => t.start)), end = Math.max(...ts.map(t => t.end));
      // Some tables give each section or semester its own row inside a day.
      const label = labels.filter(l => cy(b) > l.y0 && cy(b) < l.y1).map(l => l.text);
      const row = heading(label.join(' · ')), bare = label.find(t => /^[A-Z]\d?$/.test(t)) ?? '';
      const mine: Group = { ...group, section: sectionIn(b.text) || row.section || bare || group.section, semester: row.semester ?? group.semester, session: row.session ?? group.session };
      for (const c of found) for (const d of ds) add(out, c, mine, { day: d.day, start, end, room: roomIn(b.text.replace(CODE, (m, p) => (NOT_CODES.test(p) ? m : ' '))) });
    }
  });
  return true;
}

function add(out: PdfParsed, c: { code: string; title: string }, group: Group, slot: Slot) {
  const same = (x: PdfCourse) => codeKey(x.code) === codeKey(c.code) && x.section === group.section && x.group.semester === group.semester && x.group.session === group.session;
  let course = out.courses.find(same);
  if (!course) out.courses.push((course = { ...c, section: group.section, teacher: '', slots: [], group }));
  // Two periods next to each other are one class.
  const touching = course.slots.find(s => s.day === slot.day && slot.start <= s.end + 10 && s.start <= slot.end + 10 && (s.room === slot.room || !slot.room || !s.room));
  if (touching) { touching.start = Math.min(touching.start, slot.start); touching.end = Math.max(touching.end, slot.end); touching.room ||= slot.room; }
  else course.slots.push(slot);
}

/* ---------- lists ---------- */

/** The table as spreadsheet rows: a merged cell appears once, in its first row and column. */
function toRows(cells: Box[]): Cell[][] {
  const edges = (v: number[]) => v.sort((a, b) => a - b).filter((n, i) => i === 0 || n - v[i - 1] > PAD);
  const xs = edges(cells.map(c => c.x0)), ys = edges(cells.map(c => c.y0));
  const rows: Cell[][] = ys.map(() => xs.map(() => null));
  const index = (list: number[], n: number) => { let i = 0; while (i + 1 < list.length && list[i + 1] <= n + PAD) i++; return i; };
  for (const c of cells) rows[index(ys, c.y0)][index(xs, c.x0)] = c.text;
  return rows;
}
const isHead = (row: Cell[]) => { const c = columns(row); return c.code !== undefined && (c.day !== undefined || c.date !== undefined); };

export function parsePdf(pages: Page[], known: Known[], defaultKind = ''): PdfParsed {
  const out: PdfParsed = { courses: [], exams: [], problems: [] };
  let head: Cell[] | null = null, words = 0, tables = 0, lastList: Cell[][] | null = null;
  const lists: { rows: Cell[][]; group: Group }[] = [];
  pages.forEach((page, i) => {
    words += page.words.length;
    if (!page.words.length) return;
    const { cells, loose } = cellsOf(page);
    if (cells.length < 6) { out.problems.push(`Page ${i + 1} has no table lines, so it was not read`); return; }
    tables++;
    const rows = toRows(cells), at = rows.findIndex(isHead);
    if (at >= 0) { head = rows[at]; lastList = rows; lists.push({ rows, group: heading(readText([...loose, ...cells].filter(w => cy(w) < Math.min(...cells.map(c => c.y0)) + 1))) }); return; }
    if (readGrids(cells, loose, known, out)) { head = null; return; }
    // A long list often repeats no heading on its next page.
    if (head && lastList && rows[0].length === head.length) { lastList.push(...rows); return; }
    out.problems.push(`Page ${i + 1}: no timetable or date sheet was recognised`);
  });
  for (const { rows, group } of lists) {
    const p = parseSheets([{ name: '', rows }], defaultKind);
    out.exams.push(...p.exams); out.problems.push(...p.problems);
    for (const c of p.courses) for (const s of c.slots) add(out, { code: c.code, title: c.title }, { ...group, section: c.section || group.section }, s);
    for (const c of p.courses) { const o = out.courses.find(x => codeKey(x.code) === codeKey(c.code) && x.section === (c.section || group.section)); if (o) o.teacher ||= c.teacher; }
  }
  if (!words) out.problems.unshift('This PDF is a scan or photo, so it has no text to read. Ask for the original file, or add your classes by hand.');
  else if (tables && !out.courses.length && !out.exams.length) out.problems.unshift(known.length ? 'No course codes or titles were found in the tables.' : 'No course codes were found in the tables.');
  return out;
}
