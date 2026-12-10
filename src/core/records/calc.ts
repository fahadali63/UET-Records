import type { CourseAttendance, CourseMarks, TranscriptSemester } from './types';

/* ---------- attendance ---------- */

export interface AttendanceSummary {
  held: number;      // classes recorded so far
  present: number;   // P (and L, counted as present)
  absent: number;
  percent: number;   // 0-100
  /** More classes you can miss right now and still stay at or above the threshold. */
  canMiss: number;
  /** Classes in a row you must attend to get back above the threshold (0 if already above). */
  needToAttend: number;
  belowThreshold: boolean;
}

/** threshold is a fraction, e.g. 0.8. Counted per class; Flex's own % is shown next to it when the page has one. */
export function attendanceSummary(a: CourseAttendance, threshold = 0.8): AttendanceSummary {
  const rec = a.entries.filter(e => e.presence !== '?');
  const held = rec.length;
  const present = rec.filter(e => e.presence === 'P' || e.presence === 'L').length;
  const absent = held - present;
  const percent = held ? (present / held) * 100 : 100;
  const canMiss = Math.max(0, Math.floor(present / threshold - held + 1e-9));
  const needToAttend = percent / 100 >= threshold ? 0 : Math.ceil((threshold * held - present) / (1 - threshold) - 1e-9);
  return { held, present, absent, percent, canMiss, needToAttend, belowThreshold: percent / 100 < threshold };
}

/* ---------- marks ---------- */

export interface CategorySummary {
  category: string;
  weight: number;       // weightage of graded items
  earned: number;       // your weighted marks
  classAvg: number | null;
}

export interface MarksSummary {
  categories: CategorySummary[];
  covered: number;   // weightage graded so far (out of 100)
  earned: number;    // your weighted marks so far
  classAvg: number | null; // class average, weighted the same way
  /** Your percentage of what has been graded so far. */
  percentSoFar: number | null;
  classPercentSoFar: number | null;
}

export function marksSummary(cm: CourseMarks): MarksSummary {
  const graded = (a: CourseMarks['assessments'][number]) => a.weightage !== null && a.total !== null && a.total > 0 && a.obtained !== null;
  let items = cm.assessments.filter(a => !a.isTotal && graded(a));
  if (!items.length) items = cm.assessments.filter(a => a.isTotal && graded(a)); // page only lists category totals
  const cats = new Map<string, CategorySummary>();
  let avgKnown = true;
  for (const a of items) {
    const c = cats.get(a.category) ?? { category: a.category, weight: 0, earned: 0, classAvg: 0 };
    c.weight += a.weightage!;
    c.earned += (a.obtained! / a.total!) * a.weightage!;
    if (a.average !== null && c.classAvg !== null) c.classAvg += (a.average / a.total!) * a.weightage!;
    else { c.classAvg = null; avgKnown = false; }
    cats.set(a.category, c);
  }
  const categories = [...cats.values()];
  const covered = sum(categories.map(c => c.weight));
  const earned = sum(categories.map(c => c.earned));
  const classAvg = avgKnown && categories.length ? sum(categories.map(c => c.classAvg ?? 0)) : null;
  return {
    categories, covered, earned, classAvg,
    percentSoFar: covered ? (earned / covered) * 100 : null,
    classPercentSoFar: covered && classAvg !== null ? (classAvg / covered) * 100 : null
  };
}

/** Percentage you need on everything still ungraded to finish at `target` (out of 100). null if nothing is left. */
export function neededOnRemaining(s: MarksSummary, target: number): number | null {
  const left = 100 - s.covered;
  if (left <= 0.0001) return null;
  return ((target - s.earned) / left) * 100;
}

/* ---------- grades & GPA ---------- */

/** FAST grade points. */
export const GRADE_POINTS: Record<string, number> = {
  'A+': 4, A: 4, 'A-': 3.67, 'B+': 3.33, B: 3, 'B-': 2.67, 'C+': 2.33, C: 2, 'C-': 1.67, 'D+': 1.33, D: 1, F: 0
};

/** Absolute-grading cut-offs (percent). An ASSUMPTION; editable in the app. Relative grading differs per class. */
export const ABSOLUTE_SCALE: [string, number][] = [
  ['A+', 90], ['A', 86], ['A-', 82], ['B+', 78], ['B', 74], ['B-', 70],
  ['C+', 66], ['C', 62], ['C-', 58], ['D+', 54], ['D', 50], ['F', 0]
];

export function absoluteGrade(percent: number, scale = ABSOLUTE_SCALE): string {
  for (const [g, min] of scale) if (percent >= min) return g;
  return 'F';
}

export interface GradeEstimate {
  absolute: string | null;   // grade on the absolute scale from your % so far
  vsClass: number | null;    // your % minus the class average %, in points
  note: string;
}

/** A rough estimate only: marks so far, against the absolute scale and against the class average. */
export function estimateGrade(s: MarksSummary): GradeEstimate {
  if (s.percentSoFar === null) return { absolute: null, vsClass: null, note: 'No graded work yet.' };
  if (s.covered < 10) return { absolute: absoluteGrade(s.percentSoFar), vsClass: s.classPercentSoFar !== null ? s.percentSoFar - s.classPercentSoFar : null, note: 'Too little graded so far for a useful estimate.' };
  const vs = s.classPercentSoFar !== null ? s.percentSoFar - s.classPercentSoFar : null;
  const abs = absoluteGrade(s.percentSoFar);
  let note = `Based on ${round(s.covered)}% of the course graded so far.`;
  if (vs !== null) {
    note += vs >= 10 ? ' Well above the class average: with relative grading this usually means an A-range grade.'
      : vs >= 3 ? ' Above the class average: usually a B+ or better with relative grading.'
      : vs > -3 ? ' Close to the class average: usually around a B / B- with relative grading.'
      : vs > -10 ? ' Below the class average: usually C-range with relative grading.'
      : ' Well below the class average: at risk with relative grading.';
  }
  return { absolute: abs, vsClass: vs, note };
}

const COUNTS = (g: string) => g in GRADE_POINTS;

/** SGPA for a list of courses; grades like W, I, S are skipped. */
export function gpa(courses: { credits: number | null; grade: string }[]): number | null {
  let pts = 0, cr = 0;
  for (const c of courses) if (c.credits && COUNTS(c.grade)) { pts += GRADE_POINTS[c.grade] * c.credits; cr += c.credits; }
  return cr ? pts / cr : null;
}

/** CGPA over all semesters, in order. A repeated course counts only its latest attempt. */
export function cgpa(semesters: TranscriptSemester[], extra: { code: string; credits: number | null; grade: string }[] = []): number | null {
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

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
export const round = (x: number, d = 1) => Math.round(x * 10 ** d) / 10 ** d;
