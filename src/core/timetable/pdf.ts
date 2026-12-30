/**
 * Reads timetables and date sheets out of PDF pages.
 * Works from the table's own lines, so a lab cell merged over three periods gets all three. Pages without lines are
 * reported, not guessed. Two layouts: a grid (days against times, either way round) and a list with a heading row.
 */
import { isList, parseDays, parseRange, parseSheets, parseTime, PAPER, type Cell, type Parsed } from './parse';
import { byTitle, likeness, type Known } from './match';
import { clock } from './plan';
import { DAYS, codeKey, type ClassCourse, type Exam, type Slot } from './types';
import type { Line, Page, Word } from './pdfPage';

interface Box { x0: number; y0: number; x1: number; y1: number; text: string }
/** What the headings around a table say it is for. */
export interface Group { section: string; semester: number | null; session: number | null; term: string }
export interface PdfCourse extends ClassCourse { group: Group }
export interface PdfExam extends Exam { group: Group }
export interface PdfParsed extends Omit<Parsed, 'courses' | 'exams'> { courses: PdfCourse[]; exams: PdfExam[] }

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
  const bare = t.match(/(?:^|· )([1-8])(?:st|nd|rd|th)(?= ·|$)/i); // a row label under a "Semester" heading
  if (bare) return +bare[1];
  const w = t.match(new RegExp(String.raw`\b(${WORDS.join('|')})\s+sem(?:ester)?\b`, 'i'));
  return w ? WORDS.indexOf(w[1].toLowerCase()) + 1 : null;
}
const sectionIn = (t: string) => t.match(/\bsec(?:tion)?\b\s*[-:.]?\s*["'(]?([A-Z]\d?)\b/i)?.[1].toUpperCase() ?? '';
function heading(t: string): Group {
  const term = t.match(/\b(fall|spring|summer)\b(?:\s+sem(?:ester)?\b)?[\s,-]*(20\d\d)\b/i);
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

/** "Estate Management (Th) MA": the title, whether it is the practical, and who teaches it. */
function marked(text: string): { title: string; lab: boolean; teacher: string } | null {
  const m = text.match(/^(.*?)\s*[([{]\s*(T[hn]?[il!1]?|[PF][rt]?)\s*[)\]}]?(?=[\s_.,)]|$)\s*[_.,]*\s*(.*)$/i);
  const title = m?.[1].replace(/^[^A-Za-z]+|[^A-Za-z0-9)]+$/g, '') ?? '';
  return m && /[A-Za-z]{4}/.test(title) ? { title, lab: /^[pf]/i.test(m[2]), teacher: m[3].replace(CODE, ' ').replace(/^[\s_.|-]+|[\s_.|-]+$/g, '').replace(/[\s_]+/g, ' ') } : null;
}

/** The LMS code for a course written as "CE-305 (Lab)", or only by its title. */
interface Found { code: string; title: string; teacher?: string }
function coursesIn(raw: string, known: Known[]): Found[] {
  const text = raw.replace(/_+/g, ' '); // "(Th)_MA-153_MD"
  const mark = marked(text);
  const lab = mark ? mark.lab : /\b(lab|laboratory|practical)\b|\(\s*[lp]\s*\)/i.test(text.replace(/\blab\s*[-#]?\s*\d+/gi, '')); // "Lab 2" alone is a room
  const find = (code: string) => known.find(k => codeKey(k.code) === codeKey(code));
  const out = new Map<string, Found>();
  for (const m of text.matchAll(CODE)) {
    const code = `${m[1]}-${m[2]}${m[3].toUpperCase()}`;
    const hit = (lab && !m[3] ? find(code + 'L') : undefined) ?? find(code);
    if (!hit && NOT_CODES.test(m[1])) continue;
    out.set(codeKey(hit?.code ?? code), { code: hit?.code ?? code, title: hit?.title ?? mark?.title ?? '', teacher: mark?.teacher });
  }
  if (out.size) return [...out.values()];
  if (mark) {
    const hit = byTitle(mark.title, known, lab);
    // Not one of the student's LMS courses: offered under its title, for them to pick.
    return [hit ? { code: hit.code, title: hit.title, teacher: mark.teacher } : { code: mark.title + (lab ? ' (Pr)' : ''), title: mark.title + (lab ? ' (Pr)' : ''), teacher: mark.teacher }];
  }
  const whole = byTitle(text.replace(/[_\s]+ISD\b.*$/i, ''), known, lab);
  if (whole) return [{ code: whole.code, title: whole.title }];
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

function readGrids(cells: Box[], loose: Word[], known: Known[], out: PdfParsed, scan = false): boolean {
  const times = cells.flatMap(box => { const t = timeOf(box.text); return t ? [{ box, start: t[0], end: t[1] }] : []; });
  const days = cells.flatMap(box => { const day = isDay(box); return day >= 0 ? [{ box, day }] : []; });
  // Usual way: times across the top, days down the side. Otherwise days across the top.
  const across = rowsOf(times, cy, 3), down = across.length ? [] : rowsOf(days, cy, 3);
  fillDays(days, cells);
  // A scan's small print is too uncertain to put a name to someone's initials.
  const names = scan ? new Map<string, string>() : initials(readText(loose) + ' ' + cells.map(c => c.text).join(' '));
  const teacher = (t = '') => names.get(t) ?? (scan ? t.match(/^[A-Z][A-Z/][\w/.]*(?: [A-Z(][\w./()]*)*/)?.[0] ?? '' : t);
  const styled = scan || cells.some(c => marked(c.text)); // cells written as "Title (Th) Teacher"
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
    if (across.length) fillGaps(slots, Math.max(...dayMarks.map(d => d.box.x1)), out);
    // The next table's title sits between this table's last row and its own header.
    const last = Math.max(...(across.length ? dayMarks : timeMarks).map(m => m.box.y1));
    bottom = last;

    const left = Math.min(...(across.length ? slots : dayMarks).map(m => m.box.x0)) - PAD;
    const labels = cells.filter(b => below(b) && cx(b) < left && cy(b) < last && isDay(b) < 0 && !timeOf(b.text));
    for (const b of cells) {
      if (!below(b) || cy(b) > last || cx(b) < left) continue;
      const found = coursesIn(b.text, known);
      const inX = (m: { box: Box }) => cx(m.box) > b.x0 && cx(m.box) < b.x1 || cx(b) > m.box.x0 && cx(b) < m.box.x1;
      const inY = (m: { box: Box }) => cy(m.box) > b.y0 && cy(m.box) < b.y1 || cy(b) > m.box.y0 && cy(b) < m.box.y1;
      const ts = slots.filter(across.length ? inX : inY), ds = dayMarks.filter(across.length ? inY : inX);
      const placed = heading(labels.filter(l => cy(b) > l.y0 && cy(b) < l.y1).map(l => l.text).join(' · ')).semester;
      const where = [placed ? `semester ${placed}` : '', ds.length ? DAYS[ds[0].day] : '', ts.length ? clock(Math.min(...ts.map(t => t.start))) : ''].filter(Boolean).join(', ');
      if (!found.length) {
        // Say what was left out, but not free periods or the squiggles a scan makes of Arabic.
        if (styled && ts.length && ds.length && /[a-z]{5}/i.test(b.text) && !/guidance|tut[oa]r|student|seminar|break|lunch|prayer|jum/i.test(b.text)) out.problems.push(`${where}: “${b.text.slice(0, 60)}” was not recognised as a course`);
        continue;
      }
      if (scan && across.length && ds.length > 1) { out.problems.push(`${where}: “${b.text.slice(0, 60)}” is two rows that ran together in the picture`); continue; }
      if (!ts.length || !ds.length) { out.problems.push(`${found[0].code}: could not tell its day or time`); continue; }
      const start = Math.min(...ts.map(t => t.start)), end = Math.max(...ts.map(t => t.end));
      // Some tables give each section or semester its own row inside a day.
      const label = labels.filter(l => cy(b) > l.y0 && cy(b) < l.y1).map(l => l.text);
      const row = heading(label.join(' · ')), place = label.find(t => /\b(room|lab|hall|theat(?:re|er)|auditorium|studio)\b/i.test(t)) ?? '', bare = label.find(t => /^[A-Z]\d?$/.test(t)) ?? '';
      const mine: Group = { ...group, section: sectionIn(b.text) || row.section || bare || group.section, semester: row.semester ?? group.semester, session: row.session ?? group.session };
      for (const c of found) for (const d of ds) add(out, c, mine, { day: d.day, start, end, room: roomIn(b.text.replace(CODE, (m, p) => (NOT_CODES.test(p) ? m : ' '))) || place }, teacher(c.teacher));
    }
  });
  return true;
}

/** A day label that could not be read, between two that could: Wed, ?, Fri. */
function fillDays(days: { box: Box; day: number }[], cells: Box[]) {
  const list = [...days].sort((a, b) => cy(a.box) - cy(b.box));
  for (const [i, a] of list.slice(0, -1).entries()) {
    const b = list[i + 1];
    if (b.day - a.day !== 2 || Math.abs(cx(a.box) - cx(b.box)) > PAD * 3) continue;
    const between = cells.filter(c => cy(c) > a.box.y1 && cy(c) < b.box.y0 && cx(a.box) > c.x0 && cx(a.box) < c.x1 && c.x1 - c.x0 < (a.box.x1 - a.box.x0) * 1.5);
    if (between.length === 1) days.push({ box: between[0], day: a.day + 1 });
  }
}

/** A period whose heading could not be read (scans) is worked out from the ones beside it, and said so: leaving it out would move classes. */
function fillGaps(slots: { box: Box; start: number; end: number }[], from: number, out: PdfParsed) {
  if (slots.length < 3) return;
  slots.sort((a, b) => a.box.x0 - b.box.x0);
  const mid = (v: number[]) => v.sort((a, b) => a - b)[v.length >> 1];
  const wide = mid(slots.map(s => s.box.x1 - s.box.x0)), long = mid(slots.map(s => s.end - s.start));
  const put = (x0: number, x1: number, start: number, end: number) => {
    slots.push({ box: { ...slots[0].box, x0, x1, text: '' }, start, end });
    out.problems.push(`One period's time was unclear, so it was taken as ${clock(start)} to ${clock(end)}. Check it against the picture`);
  };
  const first = slots[0], n = Math.round((first.box.x0 - from) / wide);
  for (let i = 1; i <= n; i++) { const w = (first.box.x0 - from) / n; put(first.box.x0 - i * w, first.box.x0 - (i - 1) * w, first.start - i * long, first.start - (i - 1) * long); }
  for (const [i, s] of [...slots].slice(0, -1).entries()) {
    const next = slots[i + 1], m = i + 1 < slots.length - Math.max(0, n) ? Math.round((next.box.x0 - s.box.x1) / wide) : 0;
    if (m === 1 && next.start - s.end >= long) put(s.box.x1, next.box.x0, s.end, s.end + long);
  }
}

/** The key under a table: "AB....Teacher Name". */
function initials(text: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const m of text.matchAll(/\b([A-Z]{2,3})\s*[.…_=:]{1,}[\s.…_]*((?:(?:Prof|Dr|Mr|Ms|Mrs|Engr)\.?\s*){0,3}[A-Z][a-z]+(?: [A-Z][a-z]+){1,2})/g)) out.set(m[1], m[2].trim());
  return out;
}

function add(out: PdfParsed, c: { code: string; title: string }, group: Group, slot: Slot, teacher = '') {
  // The same title can be spelled two ways in one scan. Only for courses that have no code.
  const bare = (x: { code: string; title: string }) => x.code === x.title, pr = (t: string) => / \(Pr\)$/.test(t);
  const one = (x: PdfCourse) => codeKey(x.code) === codeKey(c.code) || (bare(x) && bare(c) && pr(x.title) === pr(c.title) && likeness(x.title, c.title) > 0.95);
  const same = (x: PdfCourse) => one(x) && x.section === group.section && x.group.semester === group.semester && x.group.session === group.session;
  let course = out.courses.find(same);
  if (!course) out.courses.push((course = { ...c, section: group.section, teacher, slots: [], group }));
  course.teacher ||= teacher; course.title ||= c.title;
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
/** The separate tables on a page: nothing upright is drawn between one and the next. */
function tablesOf(cells: Box[], page: Page): Box[][] {
  const out: Box[][] = [];
  let end = -Infinity;
  for (const c of [...cells].sort((a, b) => a.y0 - b.y0)) {
    const mid = (end + c.y0) / 2;
    if (out.length && (c.y0 <= end + PAD || page.v.some(l => l.from < mid && l.to > mid))) out.at(-1)!.push(c); else out.push([c]);
    end = Math.max(end, c.y1);
  }
  return out;
}
const kindIn = (t: string) => (/\bmid[\s-]*(term|sem|exam)?/i.test(t) ? 'Mid' : /\b(end[\s-]*(term|sem\w*)|finals?)\b/i.test(t) ? 'Final' : '');

export function parsePdf(pages: Page[], known: Known[], defaultKind = '', paper = PAPER): PdfParsed {
  const out: PdfParsed = { courses: [], exams: [], problems: [], openEnded: 0 };
  let last: Cell[][] | null = null, words = 0, tables = 0, term = '', kind = '';
  const lists: { rows: Cell[][]; group: Group; kind: string }[] = [];
  pages.forEach((page, i) => {
    words += page.words.length;
    if (!page.words.length) return;
    const { cells, loose } = cellsOf(page);
    if (cells.length < 6) { out.problems.push(`Page ${i + 1} has no table lines, so it was not read`); return; }
    tables++;
    const parts = tablesOf(cells, page).map(t => ({ cells: t, rows: toRows(t), y0: Math.min(...t.map(c => c.y0)), y1: Math.max(...t.map(c => c.y1)) }));
    if (parts.some(t => t.rows.some(isList))) {
      let above = -Infinity;
      for (const t of parts) {
        const at = t.rows.findIndex(isList), text = [readText(loose.filter(w => cy(w) > above && cy(w) < t.y0 + 1)), ...t.rows.slice(0, Math.max(0, at)).flat()].filter(Boolean).join(' ');
        const group = heading(text);
        // the term and "End Term" are printed once, above the first table
        term = group.term ||= term; kind = kindIn(text) || kind;
        above = t.y1;
        if (at >= 0) { last = t.rows; lists.push({ rows: t.rows, group, kind }); }
        else if (last && t.rows[0].length === last[0].length) last.push(...t.rows);
      }
      return;
    }
    if (readGrids(cells, loose, known, out, page.scan)) { last = null; return; }
    const rows = toRows(cells);
    // A long list often repeats no heading on its next page.
    if (last && rows[0].length === last[0].length) { last.push(...rows); return; }
    out.problems.push(`Page ${i + 1}: no timetable or date sheet was recognised`);
  });
  for (const { rows, group, kind } of lists) {
    const p = parseSheets([{ name: '', rows }], kind || defaultKind, known, paper);
    out.exams.push(...p.exams.map(e => ({ ...e, section: e.section || group.section, group }))); out.problems.push(...p.problems); out.openEnded += p.openEnded;
    for (const c of p.courses) for (const s of c.slots) add(out, { code: c.code, title: c.title }, { ...group, section: c.section || group.section }, s, c.teacher);
  }
  if (!words) out.problems.unshift('This PDF is a scan or photo, so it has no text to read. Ask for the original file, or add your classes by hand.');
  else if (tables && !out.courses.length && !out.exams.length) out.problems.unshift(known.length ? 'No course codes or titles were found in the tables.' : 'No course codes were found in the tables.');
  return out;
}
