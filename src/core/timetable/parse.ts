/**
 * Reads classes and exams from a list-style sheet (Excel or CSV): one header row, then one row per class or paper.
 * Columns are found by their heading, not their position. Rows that cannot be read are reported, never guessed.
 */
import { byTitle, type Known } from './match';
import { DAYS, codeKey, type ClassCourse, type Exam, type Plan, type Slot } from './types';

export type Cell = string | number | boolean | Date | null | undefined;
export interface Sheet { name: string; rows: Cell[][] }
/** openEnded: exams whose sheet gives only a starting time, so their end is `paper` minutes later. */
export interface Parsed extends Plan { problems: string[]; openEnded: number }
export const PAPER = 120;

const norm = (v: Cell) => (v == null || v instanceof Date ? '' : String(v)).replace(/\s+/g, ' ').trim();

const HEADS: Record<Head, RegExp> = {
  code: /^(course|subject)?\s*(code|no\.?|number)$/,
  title: /^((course|subject)\s*)?(title|name)$|^(course|subject)$/,
  section: /^(section|sec\.?)$/,
  teacher: /^(teacher|instructor|faculty|lecturer)(\s*name)?$/,
  kind: /^(exam|exam\s*type|type)$/,
  day: /^days?(\s*1)?$/,
  date: /^(exam\s*)?date(\s*(\/|&|and)\s*day)?$|^day\s*(\/|&|and)\s*date$/,
  time: /^(time|timing|timings|slot|time\s*slot)(\s*1)?$/,
  start: /^(start|starts|from|start\s*time)$/,
  end: /^(end|ends|to|end\s*time|till)$/,
  duration: /^duration(\s*\(?(in\s*)?(min|mins|minutes)\)?)?$/,
  room: /^(room|venue|location|hall|place|class\s*room)(\s*no\.?)?(\s*1)?$/
};

/** Times written without am/pm: UET's day starts at 8:00, so 1:00 to 7:59 mean the afternoon. */
export function parseTime(v: Cell): number | null {
  if (v instanceof Date) return v.getUTCHours() * 60 + v.getUTCMinutes();
  if (typeof v === 'number') return v > 0 && v < 1 ? Math.round(v * 1440) : null; // Excel stores a time as part of a day
  const m = norm(v).match(/^(\d{1,2})(?:[:.](\d{2}))?(?::\d{2})?\s*([ap])?\.?(?:m\.?)?$/i);
  if (!m || (!m[2] && !m[3])) return null;
  let h = +m[1];
  const min = +(m[2] ?? 0);
  if (m[3]) { if (h < 1 || h > 12) return null; h = (h % 12) + (m[3].toLowerCase() === 'p' ? 12 : 0); }
  else if (h >= 1 && h < 8) h += 12;
  return h < 24 && min < 60 ? h * 60 + min : null;
}

/** "8:30 - 10:00", "09:00 to 12:00", "1:00-4:00 pm" */
export function parseRange(v: Cell): [number, number] | null {
  const parts = norm(v).split(/\s*(?:-|–|—|\bto\b)\s*/i);
  if (parts.length !== 2) return null;
  let [a, b] = parts.map(p => parseTime(/^\d{1,2}$/.test(p) ? p + ':00' : p));
  if (a === null || b === null) return null;
  if (b <= a && b + 720 < 1440) b += 720;
  if (b - a > 360 && a + 720 < b) a += 720; // "8:00-9:30 pm" is an evening class, not a 13-hour one
  return b > a ? [a, b] : null;
}

const DAY = /\b(mon|tue|wed|thu|fri|sat|sun)[a-z]*\b/gi;
export const parseDays = (v: Cell): number[] => [...new Set([...norm(v).matchAll(DAY)].map(m => DAYS.findIndex(d => d.toLowerCase() === m[1].toLowerCase())))];

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** Dates in numbers are read day first (14/12/2026), as in Pakistan. */
export function parseDate(v: Cell): string | null {
  if (v instanceof Date) return isNaN(v.getTime()) ? null : v.toISOString().slice(0, 10);
  if (typeof v === 'number') return v > 40000 && v < 60000 ? new Date(Math.round((Math.floor(v) - 25569) * 86_400_000)).toISOString().slice(0, 10) : null;
  const s = norm(v).replace(/^\(?(mon|tue|wed|thu|fri|sat|sun)[a-z]*\)?[\s,.-]*/i, '').replace(/[\s,.(-]*\b(mon|tue|wed|thu|fri|sat|sun)[a-z]*\)?$/i, '');
  let y = 0, m = 0, d = 0, x: RegExpMatchArray | null;
  const month = (t: string) => MONTHS.indexOf(t.slice(0, 3).toLowerCase()) + 1;
  if ((x = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) [y, m, d] = [+x[1], +x[2], +x[3]];
  else if ((x = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/))) [y, m, d] = [+x[3], +x[2], +x[1]];
  else if ((x = s.match(/^(\d{1,2})(?:st|nd|rd|th)?[-\s/]*([a-z]{3,9})[-\s/,.]*(\d{2}|\d{4})$/i))) [y, m, d] = [+x[3], month(x[2]), +x[1]];
  else if ((x = s.match(/^([a-z]{3,9})\s*(\d{1,2})(?:st|nd|rd|th)?[\s,]+(\d{4})$/i))) [y, m, d] = [+x[3], month(x[1]), +x[2]];
  else return null;
  if (y < 100) y += 2000;
  const t = new Date(Date.UTC(y, m - 1, d));
  return m > 0 && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : null;
}

/** "MA-101 Calculus" in the code column also gives the title. */
function splitCode(v: Cell): { code: string; title: string } | null {
  const m = norm(v).match(/^([A-Za-z]{2,5})[\s-]*(\d{3,4}[A-Za-z]?)(?:[\s:–-]+(.*))?$/);
  return m && { code: `${m[1]}-${m[2]}`, title: m[3]?.trim() ?? '' };
}

export type Head = 'code' | 'title' | 'section' | 'teacher' | 'kind' | 'day' | 'date' | 'time' | 'start' | 'end' | 'duration' | 'room';
type Cols = Partial<Record<Head, number>> & { more: { day: number; time?: number; room?: number }[] };
export function columns(row: Cell[]): Cols {
  const heads = row.map(c => norm(c).toLowerCase());
  const cols: Cols = { more: [] };
  for (const [k, re] of Object.entries(HEADS)) { const i = heads.findIndex(h => re.test(h)); if (i >= 0) cols[k as Head] = i; }
  // One row per course: Day 1 | Slot 1 | Venue 1 | Day 2 | Slot 2 | Venue 2 …
  for (let n = 2; n <= 7; n++) {
    const at = (re: string) => { const i = heads.findIndex(h => new RegExp(`^(${re})\\s*${n}$`).test(h)); return i < 0 ? undefined : i; };
    const day = at('day');
    if (day !== undefined) cols.more.push({ day, time: at('time|slot|timing'), room: at('room|venue') });
  }
  return cols;
}

/** A list needs a course (its code, or at least its title) and a day or a date. */
export const isList = (row: Cell[]) => { const c = columns(row); return (c.code !== undefined || c.title !== undefined) && (c.date !== undefined || c.day !== undefined); };

export function parseSheets(sheets: Sheet[], defaultKind = '', known: Known[] = [], paper = PAPER): Parsed {
  const out: Parsed = { courses: [], exams: [], problems: [], openEnded: 0 };
  const byKey = new Map<string, ClassCourse>();
  let headers = 0;

  for (const { name, rows } of sheets) {
    const h = rows.slice(0, 20).findIndex(isList);
    if (h < 0) continue;
    headers++;
    const c = columns(rows[h]);
    const isExams = c.date !== undefined;
    const kindOf = (row: Cell[]) => norm(row[c.kind ?? -1]) || defaultKind;
    let last: { code: string; title: string; section: string; teacher: string } | null = null;
    let lastDate: string | null = null, lastDays: number[] = [];

    rows.slice(h + 1).forEach((row, i) => {
      if (!row.some(v => v instanceof Date || norm(v))) return;
      const at = (k: Head) => (c[k] === undefined ? null : row[c[k]!]);
      const where = `${sheets.length > 1 ? name + ', ' : ''}row ${h + i + 2}`;
      const bad = (what: string) => { out.problems.push(`${where}: ${what}`); };

      // Merged cells arrive as blanks below the first row, so a blank code, day or date repeats the one above.
      const rawDate = at('date'), hasDate = rawDate instanceof Date || !!norm(rawDate);
      if (hasDate) { lastDate = parseDate(rawDate); if (!lastDate) bad(`could not read the date "${norm(rawDate)}"`); }
      const rawDay = norm(at('day'));
      if (rawDay && !isExams) lastDays = parseDays(rawDay);

      const time = (cell: Cell): [number, number] | null => {
        const start = parseTime(c.start !== undefined ? at('start') : cell);
        const end = parseTime(at('end')), dur = parseInt(norm(at('duration')), 10);
        if (start !== null && end !== null) return end > start ? [start, end] : null;
        if (start !== null && dur > 0) return [start, start + dur];
        const range = parseRange(cell);
        if (range || start === null || !isExams) return range;
        out.openEnded++;
        return [start, start + paper];
      };

      const title = norm(at('title'));
      // Without a code, the title finds the student's LMS course; otherwise the title itself tells the course apart.
      const code = c.code !== undefined ? norm(at('code')) : title && (byTitle(title, known, /\b(lab|practical)\b|\(\s*pr?\s*\)/i.test(title))?.code ?? title);
      const hasTime = [at('time'), at('start')].some(v => v instanceof Date || norm(v));
      if (code) {
        const s = splitCode(code) ?? (c.code === undefined ? { code, title } : null);
        if (!s) { if (hasTime) bad(`"${code}" is not a course code`); last = null; return; }
        last = { code: s.code, title: title || s.title, section: norm(at('section')), teacher: norm(at('teacher')) };
      } else if (!hasTime || !last) return; // a heading between rows
      const cur = last!;

      if (isExams) {
        const t = time(at('time'));
        if (!lastDate) { if (!hasDate) bad(`${cur.code} has no date`); return; }
        if (!t) return bad(`could not read the time for ${cur.code}`);
        out.exams.push({ code: cur.code, title: cur.title, section: cur.section, kind: kindOf(row), date: lastDate, start: t[0], end: t[1], room: norm(at('room')) });
        return;
      }

      const key = codeKey(cur.code) + '|' + cur.section.toUpperCase();
      let course = byKey.get(key);
      if (!course) { course = { ...cur, slots: [] }; byKey.set(key, course); out.courses.push(course); }
      course.teacher ||= cur.teacher; course.title ||= cur.title;
      const add = (days: number[], t: [number, number] | null, room: string, label: string) => {
        if (!days.length) return bad(`could not read the day "${label}" for ${cur.code}`);
        if (!t) return bad(`could not read the time for ${cur.code}`);
        for (const day of days) {
          const slot: Slot = { day, start: t[0], end: t[1], room };
          if (!course!.slots.some(s => s.day === day && s.start === slot.start)) course!.slots.push(slot);
        }
      };
      if (rawDay || hasTime) add(lastDays, time(at('time')), norm(at('room')), rawDay);
      for (const m of c.more) if (norm(row[m.day])) {
        const cell = m.time === undefined ? null : row[m.time], start = parseTime(cell), dur = parseInt(norm(at('duration')), 10);
        add(parseDays(row[m.day]), start !== null && dur > 0 ? [start, start + dur] : parseRange(cell), m.room === undefined ? '' : norm(row[m.room]), norm(row[m.day]));
      }
    });
  }
  if (!headers) out.problems.push('No list found. The sheet needs a heading row with Code or Subject, and Day (classes) or Date (exams).');
  return out;
}

/* ---------- CSV ---------- */

export function parseCsv(text: string): string[][] {
  const s = text.replace(/^\uFEFF/, ''), first = s.split(/\r?\n/, 1)[0];
  const sep = [',', ';', '\t'].reduce((a, b) => (first.split(b).length > first.split(a).length ? b : a));
  const rows: string[][] = [[]];
  let cell = '', quoted = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) { if (ch !== '"') cell += ch; else if (s[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (ch === '"' && !cell) quoted = true;
    else if (ch === sep) { rows.at(-1)!.push(cell); cell = ''; }
    else if (ch === '\n') { rows.at(-1)!.push(cell.replace(/\r$/, '')); cell = ''; rows.push([]); }
    else cell += ch;
  }
  rows.at(-1)!.push(cell.replace(/\r$/, ''));
  return rows;
}

const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
/** Times with am/pm, so reading the file back never has to guess. */
const exact = (m: number) => `${hhmm(m).replace(/^\d+/, String(Math.floor(m / 60) % 12 || 12))} ${m < 720 ? 'am' : 'pm'}`;
const toCsv = (rows: string[][]) => rows.map(r => r.map(v => {
  const safe = /^[=+@\t]/.test(v) ? "'" + v : v; // never let a cell run as a formula in Excel
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}).join(',')).join('\r\n') + '\r\n';

export const classesCsv = (courses: ClassCourse[]) => toCsv([['Code', 'Title', 'Section', 'Teacher', 'Day', 'Start', 'End', 'Room'],
  ...courses.flatMap(c => c.slots.map(s => [c.code, c.title, c.section, c.teacher, DAYS[s.day], exact(s.start), exact(s.end), s.room]))]);
export const examsCsv = (exams: Exam[]) => toCsv([['Code', 'Title', 'Section', 'Exam', 'Date', 'Start', 'End', 'Room'],
  ...exams.map(e => [e.code, e.title, e.section, e.kind, e.date, exact(e.start), exact(e.end), e.room])]);

export { hhmm };
/** Value of <input type="time">, always 24-hour. */
export const fromInput = (v: string): number | null => { const m = v.match(/^(\d{2}):(\d{2})/); return m ? +m[1] * 60 + +m[2] : null; };

/** Which rows of an import are the student's: same code, and the same section where both sides give one. */
export function isMine(row: { code: string; section: string }, mine: { code: string; section: string }[]): boolean {
  const sec = (s: string) => s.toUpperCase().replace(/^SEC(TION)?\b/, '').replace(/[^A-Z0-9]/g, '');
  return mine.some(m => codeKey(m.code) === codeKey(row.code) && (!m.section || !row.section || sec(m.section) === sec(row.section)));
}
