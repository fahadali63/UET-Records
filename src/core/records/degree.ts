/** How much of the degree is done, what is left of it, and the grades it takes to finish at a chosen CGPA. */
import { codeKey } from '../timetable/types';
import { likeness } from '../timetable/match';
import { GRADE_POINTS, sortSemesters } from './calc';
import { schemeFor, type SchemeCourse } from './schemes';
import type { CourseMarks, TranscriptSemester } from './types';

export interface Degree { total: number | null; done: number; now: number; left: number | null; points: number; counted: number; toTake: SchemeCourse[]; toRepeat: { code: string; title: string; credits: number }[]; fromScheme: boolean }

const base = (code: string) => codeKey(code).replace(/L$/, '');
/** The same course, though a department may give it a new code between schemes (MGT-402 became CRP-402). */
const sameCourse = (s: SchemeCourse, c: { code: string; title: string }) => base(s.code) === base(c.code) || likeness(s.title, c.title) > 0.95;

/** hours: the student's own figure for the whole degree, when they have set one. */
export function degree(rollNo: string, transcript: TranscriptSemester[], marks: CourseMarks[], hours: number | null = null): Degree {
  const latest = new Map<string, { code: string; title: string; credits: number; grade: string }>();
  for (const s of sortSemesters(transcript)) for (const c of s.courses) if (c.grade in GRADE_POINTS) latest.set(c.code, { code: c.code, title: c.title, credits: c.credits ?? 0, grade: c.grade });
  const graded = [...latest.values()], passed = graded.filter(c => GRADE_POINTS[c.grade] > 0);
  const newest = sortSemesters(marks).at(-1)?.semester, running = marks.filter(m => m.semester === newest && !m.finalGrade);
  const scheme = schemeFor(rollNo), total = hours ?? scheme?.credits ?? null;
  const sum = (l: { credits: number | null }[]) => l.reduce((t, c) => t + (c.credits ?? 0), 0);
  const done = sum(passed), now = sum(running.filter(m => !passed.some(p => p.code === m.code)));
  const has = [...passed, ...running];
  return {
    total, done, now, left: total === null ? null : Math.max(0, total - done - now), fromScheme: hours === null && !!scheme,
    points: graded.reduce((t, c) => t + GRADE_POINTS[c.grade] * c.credits, 0), counted: sum(graded),
    toTake: (scheme?.courses ?? []).filter(s => s.credits && !has.some(c => sameCourse(s, c))),
    toRepeat: graded.filter(c => GRADE_POINTS[c.grade] === 0 && !running.some(m => m.code === c.code))
  };
}

export type Plan = { state: 'done' | 'reached' | 'possible' | 'impossible'; need: number; best: number; hours: number };
/** The average grade points needed on every credit hour still to come, to finish at `target`. null without a total. */
export function planFor(d: Degree, target: number): Plan | null {
  if (d.total === null) return null;
  const hours = Math.max(0, d.total - d.done), all = d.counted + hours, best = all ? (d.points + 4 * hours) / all : 0;
  if (!hours) return { state: 'done', need: 0, best, hours };
  const need = (target * all - d.points) / hours;
  return { state: need <= 0 ? 'reached' : need > 4.0005 ? 'impossible' : 'possible', need: Math.max(0, need), best, hours };
}
/** The CGPA to aim for: the student's own, or the next tenth above where they are. */
export const aimFor = (d: Degree, own?: number) => own ?? (!d.counted ? 3 : Math.min(4, Math.max(2, Math.ceil((d.points / d.counted + 0.001) * 10) / 10)));
/** Never more promising than the truth: 3.641 needed is shown as 3.65. */
export const roundUp = (x: number) => (Math.ceil(x * 100 - 1e-6) / 100).toFixed(2);
/** The semesters still ahead, starting with the one running now, with the credit hours left spread over them (at most 18 each). */
export function pathAhead(d: Degree, last: string, running: string): { semester: string; credits: number; now: boolean }[] {
  const out: { semester: string; credits: number; now: boolean }[] = [];
  let at = last;
  if (d.now) { at = running; out.push({ semester: running, credits: d.now, now: true }); }
  const left = d.left ?? 0, n = Math.ceil(left / 18);
  for (let i = 0; i < n; i++) {
    const m = at.match(/^(Fall|Spring|Summer) (\d{4})$/);
    if (!m) break;
    at = m[1] === 'Fall' ? `Spring ${+m[2] + 1}` : `Fall ${m[2]}`;
    out.push({ semester: at, credits: Math.floor(left / n) + (i < left % n ? 1 : 0), now: false });
  }
  return out;
}
/** The CGPA after one more course with each grade. */
export function afterCourse(d: Degree, credits: number, grades: string[]): { grade: string; cgpa: number }[] {
  return grades.map(grade => ({ grade, cgpa: (d.points + GRADE_POINTS[grade] * credits) / (d.counted + credits) }));
}
