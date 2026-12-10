/**
 * Reads Flex portal pages (marks, attendance, transcript) into plain data.
 *
 * It finds tables by their COLUMN HEADERS, not by position or CSS classes, so small
 * layout changes on the portal don't break it. The course a table belongs to is taken
 * from the nearest course code around it (tab label, card header, heading).
 *
 * Pure DOM code: runs in the extension's content script and in tests (happy-dom).
 */
import type {
  Assessment, AttendanceEntry, CourseAttendance, CourseMarks, PageCapture, PageKind,
  Presence, TranscriptCourse, TranscriptSemester
} from './types';

const norm = (s: unknown) => (s == null ? '' : String(s)).replace(/\s+/g, ' ').trim();
const CODE_RE = /\b([A-Z]{2,3})\s?-?\s?(\d{3,4}[A-Z]?|X{3,4})\b/;
const SEM_RE = /\b(Fall|Spring|Summer)[\s-]*(\d{4})\b/i;
const ROLL_RE = /\b(\d{2}[A-Z]-\d{4})\b/;

export function num(v: unknown): number | null {
  const s = norm(v).replace(/,/g, '');
  const m = s.match(/^-?\d+(\.\d+)?/);
  return m ? parseFloat(m[0]) : null;
}

/* ---------- column headers ---------- */

type Field =
  | 'code' | 'title' | 'section' | 'credits' | 'points' | 'grade'
  | 'weightage' | 'obtained' | 'total' | 'average' | 'stdDev' | 'min' | 'max'
  | 'date' | 'duration' | 'presence' | 'name';

// Order matters: the first rule that matches a header wins, and each field is used once.
const RULES: [Field, RegExp][] = [
  ['code', /\bcode\b/],
  ['obtained', /obtain/],
  ['weightage', /weight/],
  ['average', /\bav(era)?g/],
  ['stdDev', /\bstd\b|deviation|\bsd\b/],
  ['min', /^min/],
  ['max', /^max/],
  ['total', /^total(\s*marks)?$/],
  ['credits', /credit|^cr\.?d?\s*\.?\s*(hrs?|hours)\.?$|^crs?\.?$/],
  ['points', /points?$|^gp$/],
  ['grade', /^grade$/],
  ['section', /^section$|^sec$/],
  ['title', /course(\s*(name|title))?$|^title$|^subject$/],
  ['date', /\bdate\b/],
  ['duration', /duration|^hours?$/],
  ['presence', /presence|status|attendance|^p\s*\/\s*a$/],
  ['name', /^(#|sr\.?\s*#?|s\.?\s*no\.?|no\.?|lecture(\s*no\.?)?|assessment|name|item)$/]
];

function headerCells(table: HTMLTableElement): { cells: string[]; bodyStart: number } {
  const rows = Array.from(table.rows);
  // A header row is the first row made of <th>, or the thead's last row.
  const head = table.tHead?.rows;
  if (head && head.length) {
    return { cells: Array.from(head[head.length - 1].cells).map(c => norm(c.textContent)), bodyStart: rows.indexOf(head[head.length - 1]) + 1 };
  }
  for (let i = 0; i < Math.min(rows.length, 3); i++) {
    const cells = Array.from(rows[i].cells);
    if (cells.length && cells.every(c => c.tagName === 'TH')) return { cells: cells.map(c => norm(c.textContent)), bodyStart: i + 1 };
  }
  return { cells: rows[0] ? Array.from(rows[0].cells).map(c => norm(c.textContent)) : [], bodyStart: 1 };
}

export function mapHeaders(cells: string[]): Partial<Record<Field, number>> {
  const out: Partial<Record<Field, number>> = {};
  cells.forEach((raw, i) => {
    const h = raw.toLowerCase().replace(/[:*]/g, '').trim();
    if (!h) return;
    for (const [f, re] of RULES) if (out[f] === undefined && re.test(h)) { out[f] = i; return; }
  });
  return out;
}

function bodyRows(table: HTMLTableElement, start: number): string[][] {
  return Array.from(table.rows).slice(start)
    .map(r => Array.from(r.cells).map(c => norm(c.textContent)))
    .filter(r => r.some(Boolean));
}

/* ---------- context around a table ---------- */

const headerish = (el: Element) => {
  const t = norm(el.textContent);
  return t.length > 0 && t.length <= 120 ? t : '';
};

/** Walks outward from `el`, looking at labels before it: previous siblings, tab labels, card headers. */
function labelsAround(el: Element, doc: Document, maxUp = 8): string[] {
  const found: string[] = [];
  let node: Element | null = el;
  for (let up = 0; node && up < maxUp; up++, node = node.parentElement) {
    // a tab pane: the nav link pointing at it carries the course name
    if (node.id) {
      const sel = `a[href="#${CSS.escape(node.id)}"], [aria-controls="${CSS.escape(node.id)}"], [data-target="#${CSS.escape(node.id)}"], [data-bs-target="#${CSS.escape(node.id)}"]`;
      const link = doc.querySelector(sel);
      if (link) found.push(headerish(link));
    }
    const lb = node.getAttribute?.('aria-labelledby');
    if (lb) { const l = doc.getElementById(lb); if (l) found.push(headerish(l)); }
    let sib = node.previousElementSibling;
    for (let k = 0; sib && k < 3; k++, sib = sib.previousElementSibling) {
      if (sib.querySelector('table')) break; // don't read labels belonging to another table
      found.push(headerish(sib));
    }
  }
  return found.filter(Boolean);
}

function courseFor(el: Element, doc: Document): { code: string; title: string; section: string } {
  for (const t of labelsAround(el, doc)) {
    const m = t.match(CODE_RE);
    if (m) {
      const code = (m[1] + m[2]).toUpperCase();
      return { code, ...splitTitle(t.replace(m[0], '')) };
    }
  }
  return { code: '', title: '', section: '' };
}

/** "- Data Structures - Lab (BCS-3A)" -> { title: "Data Structures - Lab", section: "BCS-3A" }.
 *  Also repairs titles saved by older versions, e.g. "Data Structures (BCS-3A". */
export function splitTitle(raw: string): { title: string; section: string } {
  let t = norm(raw).replace(/^[\s\-:–|]+/, '');
  let section = '';
  const s = t.match(/\(\s*([A-Z]{2,4}-\d+[A-Z0-9/-]*)\s*\)?\s*$/i);
  if (s) { section = s[1].toUpperCase(); t = t.slice(0, s.index); }
  t = t.replace(/[\s\-:–|(]+$/, '');
  return { title: norm(t), section };
}

function categoryFor(table: HTMLTableElement, doc: Document): string {
  if (table.caption) return norm(table.caption.textContent);
  for (const t of labelsAround(table, doc, 4)) {
    if (CODE_RE.test(t) || SEM_RE.test(t)) continue;
    if (t.length <= 40) return t;
  }
  return '';
}

function semesterOf(doc: Document, near?: Element): string {
  if (near) for (const t of labelsAround(near, doc)) { const m = t.match(SEM_RE); if (m) return cap(m[1]) + ' ' + m[2]; }
  for (const opt of Array.from(doc.querySelectorAll('select option'))) {
    if ((opt as HTMLOptionElement).selected) { const m = norm(opt.textContent).match(SEM_RE); if (m) return cap(m[1]) + ' ' + m[2]; }
  }
  const m = norm(doc.body?.textContent).match(SEM_RE);
  return m ? cap(m[1]) + ' ' + m[2] : '';
}
const cap = (s: string) => s[0].toUpperCase() + s.slice(1).toLowerCase();

/** The text of the smallest container around `el` that holds no other table. */
function ownBlockText(el: Element): string {
  let node: Element = el;
  while (node.parentElement && node.parentElement.querySelectorAll('table').length <= 1 && node.parentElement.tagName !== 'BODY') node = node.parentElement;
  return norm(node.textContent);
}

/* ---------- date ---------- */

const MON = 'janfebmaraprmayjunjulaugsepoctnovdec';
export function isoDate(raw: string): string {
  const s = norm(raw);
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/(\d{1,2})[-\s/]([A-Za-z]{3,})[-\s/,]*(\d{2,4})/);
  if (m) {
    const mi = MON.indexOf(m[2].slice(0, 3).toLowerCase()) / 3;
    if (mi >= 0) return ymd(+m[3] < 100 ? 2000 + +m[3] : +m[3], mi + 1, +m[1]);
  }
  m = s.match(/([A-Za-z]{3,})\s+(\d{1,2}),?\s+(\d{4})/);
  if (m) {
    const mi = MON.indexOf(m[1].slice(0, 3).toLowerCase()) / 3;
    if (mi >= 0) return ymd(+m[3], mi + 1, +m[2]);
  }
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); // Pakistan: day/month/year
  if (m) return ymd(+m[3], +m[2], +m[1]);
  return s;
}
const ymd = (y: number, mo: number, d: number) => `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

function presenceOf(v: string): Presence {
  const s = v.trim().toUpperCase();
  if (/^(P|PRESENT)$/.test(s)) return 'P';
  if (/^(A|ABSENT)$/.test(s)) return 'A';
  if (/^(L|LEAVE|LATE)$/.test(s)) return 'L';
  return '?';
}

/* ---------- page readers ---------- */

function kindOfTable(h: Partial<Record<Field, number>>): PageKind {
  if (h.obtained !== undefined && (h.total !== undefined || h.weightage !== undefined)) return 'marks';
  if (h.presence !== undefined && h.date !== undefined) return 'attendance';
  if (h.grade !== undefined && (h.code !== undefined || h.title !== undefined)) return 'transcript';
  return 'unknown';
}

export function extractPage(doc: Document, url = '', now = new Date()): PageCapture {
  const cap: PageCapture = { kind: 'unknown', url, capturedAt: now.toISOString(), marks: [], attendance: [], transcript: [], warnings: [] };
  const marks = new Map<string, CourseMarks>();
  const att = new Map<string, CourseAttendance>();
  const sems = new Map<string, TranscriptSemester>();
  const pageSem = semesterOf(doc);

  for (const table of Array.from(doc.querySelectorAll('table'))) {
    if (table.querySelector('table')) continue; // layout table wrapping real ones
    const { cells, bodyStart } = headerCells(table);
    const h = mapHeaders(cells);
    const kind = kindOfTable(h);
    if (kind === 'unknown') continue;
    const rows = bodyRows(table, bodyStart);

    if (kind === 'marks') {
      const c = courseFor(table, doc);
      if (!c.code) { cap.warnings.push(`Marks table without a course code (headers: ${cells.join(', ')})`); continue; }
      const sem = semesterOf(doc, table) || pageSem;
      const key = sem + '|' + c.code;
      if (!marks.has(key)) marks.set(key, { code: c.code, title: c.title, section: c.section, semester: sem, assessments: [] });
      const cm = marks.get(key)!;
      if (!cm.title && c.title) cm.title = c.title;
      const category = categoryFor(table, doc);
      for (const r of rows) {
        const get = (f: Field) => (h[f] !== undefined ? r[h[f]!] ?? '' : '');
        const label = get('name') || r[0] || '';
        const a: Assessment = {
          category, name: label,
          weightage: num(get('weightage')), obtained: num(get('obtained')), total: num(get('total')),
          average: num(get('average')), stdDev: num(get('stdDev')), min: num(get('min')), max: num(get('max')),
          isTotal: /total/i.test(r.slice(0, 2).join(' '))
        };
        if (a.obtained === null && a.total === null && a.weightage === null) continue;
        cm.assessments.push(a);
      }
    }

    if (kind === 'attendance') {
      const c = courseFor(table, doc);
      if (!c.code) { cap.warnings.push(`Attendance table without a course code (headers: ${cells.join(', ')})`); continue; }
      const sem = semesterOf(doc, table) || pageSem;
      const entries: AttendanceEntry[] = rows.map(r => ({
        date: isoDate(r[h.date!] ?? ''),
        duration: h.duration !== undefined ? num(r[h.duration]) : null,
        presence: presenceOf(r[h.presence!] ?? '')
      })).filter(e => e.presence !== '?' || e.date);
      const pct = ownBlockText(table).match(/(\d{1,3}(?:\.\d+)?)\s*%/);
      att.set(sem + '|' + c.code, { code: c.code, title: c.title, section: c.section, semester: sem, entries, shownPercent: pct ? parseFloat(pct[1]) : null });
    }

    if (kind === 'transcript') {
      const sem = semesterOf(doc, table) || pageSem || 'Unknown semester';
      const courses: TranscriptCourse[] = [];
      for (const r of rows) {
        const get = (f: Field) => (h[f] !== undefined ? r[h[f]!] ?? '' : '');
        const codeM = get('code').toUpperCase().replace(/\s/g, '').match(/^[A-Z]{2,3}-?\d{3,4}[A-Z]?$/);
        if (!codeM) continue;
        courses.push({
          code: codeM[0].replace('-', ''), title: get('title'), section: get('section'),
          credits: num(get('credits')), grade: get('grade').toUpperCase(), points: num(get('points'))
        });
      }
      const text = ownBlockText(table);
      const pick = (re: RegExp) => { const m = text.match(re); return m ? parseFloat(m[1]) : null; };
      sems.set(sem, {
        semester: sem, courses,
        sgpa: pick(/SGPA\s*:?\s*(\d+(?:\.\d+)?)/i), cgpa: pick(/CGPA\s*:?\s*(\d+(?:\.\d+)?)/i),
        creditsAttempted: pick(/(?:Cr\.?\s*Att(?:empted)?|Credits?\s*Attempted)\s*:?\s*(\d+(?:\.\d+)?)/i),
        creditsEarned: pick(/(?:Cr\.?\s*Ernd|Cr\.?\s*Earned|Credits?\s*Earned)\s*:?\s*(\d+(?:\.\d+)?)/i)
      });
    }
  }

  cap.marks = [...marks.values()].filter(m => m.assessments.length);
  cap.attendance = [...att.values()];
  cap.transcript = [...sems.values()].filter(s => s.courses.length);
  cap.kind = cap.transcript.length ? 'transcript' : cap.marks.length ? 'marks' : cap.attendance.length ? 'attendance' : 'unknown';
  return cap;
}

export function studentOf(doc: Document): { rollNo: string; name: string } {
  const text = norm(doc.body?.textContent);
  const m = text.match(ROLL_RE);
  return { rollNo: m ? m[1] : '', name: '' };
}
