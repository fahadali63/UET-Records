import type { AttendanceEntry, CourseAttendance, CourseMarks, TranscriptSemester } from './types';

/* ---------- attendance ---------- */

export interface AttendanceSummary {
  held: number;      // classes recorded so far
  present: number;
  percent: number;   // 0-100
  /** More classes you can miss right now and still stay at or above the threshold. */
  canMiss: number;
  /** Classes in a row you must attend to get back above the threshold (0 if already above). */
  needToAttend: number;
  belowThreshold: boolean;
}

/** threshold is a fraction. UET's minimum is 75% (UG Semester Regulations, section 21). */
export function attendanceSummary(a: CourseAttendance, threshold = 0.75): AttendanceSummary {
  const held = a.entries.length;
  const present = a.entries.filter(e => e.presence === 'P').length;
  const percent = held ? (present / held) * 100 : 100;
  const belowThreshold = percent / 100 < threshold;
  return {
    held, present, percent, belowThreshold,
    canMiss: Math.max(0, Math.floor(present / threshold - held + 1e-9)),
    needToAttend: belowThreshold ? Math.ceil((threshold * held - present) / (1 - threshold) - 1e-9) : 0
  };
}

/** A class with its number in the semester and the attendance percentage after it. */
export interface ClassRecord extends AttendanceEntry { no: number; percentAfter: number }
export function attendanceLog(a: CourseAttendance): ClassRecord[] {
  let present = 0;
  return [...a.entries].sort((x, y) => x.date.localeCompare(y.date)).map((e, i) => {
    if (e.presence === 'P') present++;
    return { ...e, no: i + 1, percentAfter: (present / (i + 1)) * 100 };
  });
}

/* ---------- marks ---------- */

/** The LMS names each assessment freely; "Quiz 2", "quiz (2)" and "Quiz-2" are all the second of one kind of work. */
export function workOf(name: string): { kind: string; no: string } {
  const m = name.trim().match(/^(.*?[A-Za-z.)])[\s#(_-]*(\d+)\)?$/);
  const kind = (m?.[1] ?? name.trim()) || 'Other';
  return { kind: kind[0].toUpperCase() + kind.slice(1), no: m?.[2] ?? '' };
}

export interface MarksSummary {
  covered: number;   // weightage graded so far (out of 100)
  earned: number;    // your weighted marks so far
  percentSoFar: number | null; // your percentage of what has been graded so far
  /** The grade on the portal; null while only your own entries are known. */
  finalGrade: string | null;
}

export function marksSummary(cm: CourseMarks): MarksSummary {
  if (cm.finalPercent !== null) return { covered: 100, earned: cm.finalPercent, percentSoFar: cm.finalPercent, finalGrade: cm.finalGrade };
  let covered = 0, earned = 0;
  for (const a of cm.assessments) if (a.weightage && a.total && a.obtained !== null) {
    covered += a.weightage;
    earned += (a.obtained / a.total) * a.weightage;
  }
  return { covered, earned, percentSoFar: covered ? (earned / covered) * 100 : null, finalGrade: cm.finalGrade };
}

/** Percentage you need on everything still ungraded to finish at `target` (out of 100). null if nothing is left. */
export function neededOnRemaining(s: MarksSummary, target: number): number | null {
  const left = 100 - s.covered;
  if (left <= 0.0001) return null;
  return ((target - s.earned) / left) * 100;
}

/* ---------- grades & GPA ---------- */

/** UET grade points (UG Semester Regulations, section 10c). W, WF, I and IP carry none.
 *  A+ is worth the same as A, so the app never offers it; it stays here so an A+ on the LMS still counts. */
export const GRADE_POINTS: Record<string, number> = {
  'A+': 4, A: 4, 'A-': 3.7, 'B+': 3.3, B: 3, 'B-': 2.7, 'C+': 2.3, C: 2, 'C-': 1.7, 'D+': 1.3, D: 1, F: 0
};

/** Rough percent cut-offs. An ASSUMPTION: UET grades relative to the class, so real cut-offs differ per course. */
export const ROUGH_SCALE: [string, number][] = [
  ['A', 85], ['A-', 80], ['B+', 75], ['B', 70], ['B-', 67],
  ['C+', 64], ['C', 60], ['C-', 57], ['D+', 54], ['D', 50], ['F', 0]
];

/** The portal's grade when there is one, else a rough guess from the marks entered so far (null under 10% graded). */
export function gradeOf(s: MarksSummary): { grade: string; final: boolean } | null {
  if (s.finalGrade) return { grade: s.finalGrade, final: true };
  if (s.percentSoFar === null || s.covered < 10) return null;
  return { grade: ROUGH_SCALE.find(([, min]) => s.percentSoFar! >= min)?.[0] ?? 'F', final: false };
}

const COUNTS = (g: string) => g in GRADE_POINTS;

/** SGPA for a list of courses; grades like W, I, IP are skipped. */
export function gpa(courses: { credits: number | null; grade: string }[]): number | null {
  let pts = 0, cr = 0;
  for (const c of courses) if (c.credits && COUNTS(c.grade)) { pts += GRADE_POINTS[c.grade] * c.credits; cr += c.credits; }
  return cr ? pts / cr : null;
}

/** CGPA over all semesters, in order. A repeated course counts only its latest attempt, higher or lower (section 13c). */
export function cgpa(semesters: Pick<TranscriptSemester, 'semester' | 'courses'>[], extra: { code: string; credits: number | null; grade: string }[] = []): number | null {
  const latest = new Map<string, { credits: number | null; grade: string }>();
  for (const s of sortSemesters(semesters)) for (const c of s.courses) if (COUNTS(c.grade)) latest.set(c.code, c);
  for (const c of extra) if (COUNTS(c.grade)) latest.set(c.code, c);
  return gpa([...latest.values()]);
}

export function sortSemesters<T extends { semester: string }>(list: T[]): T[] {
  const order = (s: string) => {
    const m = s.match(/(Spring|Summer|Fall)\s*(\d{4})/i);
    return m ? +m[2] * 10 + ({ spring: 1, summer: 2, fall: 3 } as Record<string, number>)[m[1].toLowerCase()] : 0;
  };
  return [...list].sort((a, b) => order(a.semester) - order(b.semester));
}
