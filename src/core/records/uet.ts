/**
 * Reads one student's records from UET's LMS (Odoo 8) through the same JSON calls the portal's own
 * pages make. Read-only: only `read` and `search_read` are used, always for the signed-in student.
 *
 * Two portal quirks this depends on (checked on a live account, December 2026):
 *  - A filter on a computed field such as semester_name is silently IGNORED and every row comes back.
 *    So we filter only on ids, and check the ids on each returned row again here.
 *  - Scores per assessment (obe.core.result.detail) are closed to student accounts. Students can read
 *    the assessments, their weights, and the final percentage and grade.
 */
import type { CourseMarks, RecordsStore, TranscriptSemester } from './types';
import { keyOf } from './types';
import { GRADE_POINTS, cgpa, gpa, sortSemesters } from './calc';

/** Performs one Odoo JSON call and returns its result, or throws. */
export type Rpc = (path: string, params: Record<string, unknown>) => Promise<any>;
export class SignedOut extends Error { constructor() { super('You are not signed in to the UET LMS.'); } }

type Ref = [number, string] | false;
interface Register { id?: number; student_id: Ref; section_id: Ref; subject_name: string | false; semester_name: string | false; credit_hr: number }
interface Result { student_id: Ref; subject_name_for_grade_book: string | false; semester_name: string | false; ch_rel: number; weightage: number; rel_grade: string | false; result_uo_status_rel: string | false; section_name: string | false }
interface AssessmentRow { section_id: Ref; name: string | false; weightage: number; total_marks: number }
interface Head { id: number; date: string | false; section_id: Ref }
interface Detail { student_id: Ref; attendance_id: Ref; status: string | false }

/** ids: for reading the fees afterwards. */
export interface Raw { ids?: { uid: number; student: number; registers: number[] }; rollNo: string; registers: Register[]; results: Result[]; assessments: AssessmentRow[]; heads: Head[]; details: Detail[] }

const PAGE = 500;
const refId = (r: Ref) => (r ? r[0] : 0);
const text = (v: string | false | null | undefined) => (v || '').replace(/\s+/g, ' ').trim();

/** Fetches everything the app needs. */
export async function fetchRaw(rpc: Rpc, step: (label: string) => void = () => {}): Promise<Raw> {
  const session = await rpc('/web/session/get_session_info', {});
  if (!session?.uid) throw new SignedOut();
  const call = (model: string, method: string, args: unknown[], kwargs = {}) => rpc('/web/dataset/call_kw', { model, method, args, kwargs });
  const all = async <T>(model: string, domain: unknown[], fields: string[]): Promise<T[]> => {
    const rows: T[] = [];
    for (;;) {
      const page: T[] = await call(model, 'search_read', [domain, fields], { limit: PAGE, offset: rows.length, order: 'id' });
      rows.push(...page);
      if (page.length < PAGE) return rows;
    }
  };
  const byIds = async <T>(model: string, field: string, ids: number[], fields: string[]) => {
    const rows: T[] = [];
    for (let i = 0; i < ids.length; i += 200) rows.push(...await all<T>(model, [[field, 'in', ids.slice(i, i + 200)]], fields));
    return rows;
  };

  const [me] = await call('res.users', 'search_read', [[['id', '=', session.uid]], ['student_id']], { limit: 1 });
  const sid = refId(me?.student_id ?? false);
  if (!sid) throw new Error('This LMS account is not linked to a student record.');
  const [profile] = await call('obe.core.student', 'read', [[sid], ['roll_no']]);

  step('Courses and results');
  const own: [string, string, number][] = [['student_id', '=', sid]];
  const mine = <T extends { student_id: Ref }>(rows: T[]) => rows.filter(r => refId(r.student_id) === sid);
  const registers = mine(await all<Register>('obe.core.register', own, ['student_id', 'section_id', 'subject_name', 'semester_name', 'credit_hr']));
  const results = mine(await all<Result>('obe.core.result', own, ['student_id', 'subject_name_for_grade_book', 'semester_name', 'ch_rel', 'weightage', 'rel_grade', 'result_uo_status_rel', 'section_name']));
  if (!registers.length && !results.length) throw new Error('The LMS returned no courses for your account.');

  step('Assessments and attendance');
  const sections = [...new Set(registers.map(r => refId(r.section_id)).filter(Boolean))];
  const assessments = await byIds<AssessmentRow>('obe.section.assessment', 'section_id', sections, ['section_id', 'name', 'weightage', 'total_marks']);
  const details = mine(await all<Detail>('obe.section.attendance.detail', own, ['student_id', 'attendance_id', 'status']));
  const heads = await byIds<Head>('obe.section.attendance', 'id', [...new Set(details.map(d => refId(d.attendance_id)).filter(Boolean))], ['date', 'section_id']);
  return { ids: { uid: session.uid, student: sid, registers: registers.flatMap(r => r.id ?? []) }, rollNo: text(profile?.roll_no), registers, results, assessments, heads, details };
}

/** "CRP-208L Transportation Planning" -> code and title. null if it does not look like a UET course. */
export function splitSubject(s: string): { code: string; title: string } | null {
  const m = text(s).match(/^([A-Za-z]{2,5}-\d{3}[A-Za-z]?)\s+(.+)$/);
  return m && { code: m[1], title: m[2] };
}

/** The portal writes "FALL 2026" on registrations and "Fall 2026" on results. */
export function semesterName(s: string): string | null {
  const m = text(s).match(/^(fall|spring|summer)\s+(\d{4})$/i);
  return m && m[1][0].toUpperCase() + m[1].slice(1).toLowerCase() + ' ' + m[2];
}

/** A repeated subject's grade carries an "R" suffix on UET transcripts. */
const cleanGrade = (g: string) => { const base = g.replace(/\s*R$/, ''); return base in GRADE_POINTS ? base : g; };

/** Turns the portal's rows into the app's records. */
export function buildRecords(raw: Raw, now = new Date()): RecordsStore {
  const warnings = new Set<string>();
  const store: RecordsStore = { schema: 2, student: { rollNo: raw.rollNo }, updatedAt: now.toISOString(), marks: {}, attendance: {}, transcript: {}, warnings: [] };
  const bySection = new Map<number, CourseMarks>();

  const course = (subject: string | false, sem: string | false): CourseMarks | null => {
    const c = splitSubject(text(subject)), semester = semesterName(text(sem));
    if (!c || !semester) { warnings.add(`Could not read "${text(subject) || 'a course'}" (${text(sem) || 'no semester'}).`); return null; }
    return (store.marks[keyOf({ semester, code: c.code })] ??= { ...c, semester, section: '', credits: null, assessments: [], finalPercent: null, finalGrade: null, status: '' });
  };

  for (const r of raw.registers) {
    const c = course(r.subject_name, r.semester_name);
    if (!c) continue;
    c.credits = r.credit_hr || null;
    // section_id reads "CRP-206 Sociology A"; register.section_name disagrees with the results, so it is not used.
    if (r.section_id) { c.section = text(r.section_id[1]).match(/\s([A-Z]\d?)$/)?.[1] ?? ''; bySection.set(r.section_id[0], c); }
  }

  const sems = new Map<string, TranscriptSemester>();
  for (const r of raw.results) {
    const grade = cleanGrade(text(r.rel_grade));
    if (!grade) continue;
    const c = course(r.subject_name_for_grade_book, r.semester_name);
    if (!c) continue;
    c.credits = r.ch_rel || c.credits;
    c.section ||= text(r.section_name);
    c.finalGrade = grade;
    c.finalPercent = r.weightage || null;
    c.status = text(r.result_uo_status_rel);
    const s = sems.get(c.semester) ?? { semester: c.semester, courses: [], sgpa: null, cgpa: null, creditsEarned: 0 };
    s.courses.push({ code: c.code, title: c.title, credits: c.credits, grade, percent: c.finalPercent, status: c.status });
    if (GRADE_POINTS[grade] > 0) s.creditsEarned += c.credits ?? 0;
    sems.set(c.semester, s);
  }
  const ordered = sortSemesters([...sems.values()]);
  ordered.forEach((s, i) => {
    s.courses.sort((a, b) => a.code.localeCompare(b.code));
    s.sgpa = gpa(s.courses);
    s.cgpa = cgpa(ordered.slice(0, i + 1));
    store.transcript[s.semester] = s;
  });

  for (const a of raw.assessments) {
    const c = bySection.get(refId(a.section_id));
    if (!c) continue;
    const base = text(a.name) || 'Assessment';
    let name = base;
    for (let n = 2; c.assessments.some(x => x.name.toLowerCase() === name.toLowerCase()); n++) name = `${base} (${n})`; // names key the student's own scores
    c.assessments.push({ name, weightage: a.weightage || null, total: a.total_marks || null, obtained: null });
  }

  const heads = new Map(raw.heads.map(h => [h.id, h]));
  for (const d of raw.details) {
    const h = heads.get(refId(d.attendance_id)), c = h && bySection.get(refId(h.section_id));
    if (!h || !c) continue;
    if (d.status !== 'Present' && d.status !== 'Absent') { warnings.add(`Unknown attendance status "${d.status || 'empty'}".`); continue; }
    const a = (store.attendance[keyOf(c)] ??= { code: c.code, title: c.title, section: c.section, semester: c.semester, entries: [] });
    a.entries.push({ date: text(h.date), presence: d.status === 'Present' ? 'P' : 'A' });
  }
  for (const a of Object.values(store.attendance)) a.entries.sort((x, y) => x.date.localeCompare(y.date));

  store.warnings = [...warnings];
  return store;
}
