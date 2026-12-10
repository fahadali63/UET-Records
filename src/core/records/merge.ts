import type { CourseMarks, PageCapture, RecordsStore } from './types';
import { emptyStore } from './types';

const MAX_DEBUG = 5;
const MAX_DEBUG_HTML = 400_000;

/** Readable lines about what is new for the student, e.g. "CS2001 Quiz 3: 8 / 10 posted". */
export type Change = string;

const itemId = (a: CourseMarks['assessments'][number]) => a.category + '|' + a.name;

/** Merges one page capture into the saved records. The newest capture of a course wins. */
export function mergeCapture(prev: RecordsStore | null, cap: PageCapture, html = '', student?: { rollNo: string; name: string }): { store: RecordsStore; changes: Change[] } {
  const store: RecordsStore = prev ? structuredClone(prev) : emptyStore();
  const changes: Change[] = [];
  const at = cap.capturedAt;

  for (const m of cap.marks) {
    const key = m.semester + '|' + m.code;
    const old = store.marks[key];
    if (old) {
      const before = new Map(old.assessments.map(a => [itemId(a), a]));
      for (const a of m.assessments) {
        if (a.isTotal || a.obtained === null) continue;
        const b = before.get(itemId(a));
        const label = `${m.code} ${[a.category, a.name].filter(Boolean).join(' ')}`;
        if (!b || b.obtained === null) changes.push(`${label}: ${a.obtained}${a.total !== null ? ' / ' + a.total : ''} posted`);
        else if (b.obtained !== a.obtained) changes.push(`${label}: changed from ${b.obtained} to ${a.obtained}`);
      }
    }
    store.marks[key] = { ...m, capturedAt: at };
  }
  for (const a of cap.attendance) store.attendance[a.semester + '|' + a.code] = { ...a, capturedAt: at };
  for (const s of cap.transcript) store.transcript[s.semester] = { ...s, capturedAt: at };

  if (student?.rollNo) store.student = student;
  if (cap.marks.length || cap.attendance.length || cap.transcript.length) store.updatedAt = at;
  if (cap.warnings.length) {
    store.debug = [{ url: cap.url, capturedAt: at, warnings: cap.warnings, html: html.slice(0, MAX_DEBUG_HTML) }, ...store.debug].slice(0, MAX_DEBUG);
  }
  return { store, changes };
}

/** Combines two stores (e.g. the app's saved copy and a fresh one from the extension). Newer entries win. */
export function mergeStores(a: RecordsStore | null, b: RecordsStore | null): RecordsStore {
  if (!a) return b ?? emptyStore();
  if (!b) return a;
  const pick = <T extends { capturedAt: string }>(x: Record<string, T>, y: Record<string, T>) => {
    const out = { ...x };
    for (const [k, v] of Object.entries(y)) if (!out[k] || out[k].capturedAt <= v.capturedAt) out[k] = v;
    return out;
  };
  return {
    schema: 1,
    student: b.student.rollNo ? b.student : a.student,
    updatedAt: a.updatedAt > b.updatedAt ? a.updatedAt : b.updatedAt,
    marks: pick(a.marks, b.marks),
    attendance: pick(a.attendance, b.attendance),
    transcript: pick(a.transcript, b.transcript),
    debug: [...b.debug, ...a.debug].slice(0, MAX_DEBUG)
  };
}
