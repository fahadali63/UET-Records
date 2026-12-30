/** The printed record: semesters paired by academic year, with grade points and running totals. */
import { GRADE_POINTS, sortSemesters } from './calc';
import type { TranscriptSemester } from './types';

export interface DmcRow { code: string; title: string; credits: number | null; grade: string; points: number | null; percent: number | null; provisional: boolean }
export interface DmcSemester { name: string; rows: DmcRow[]; credits: number; earned: number; sgpa: number | null; cgpa: number | null }
export interface DmcYear { name: string; semesters: DmcSemester[] }

/** Credits passed, counting a repeated course once: by its latest attempt, as the CGPA does. */
export function creditsEarned(semesters: Pick<TranscriptSemester, 'semester' | 'courses'>[]): number {
  const latest = new Map<string, number>();
  for (const s of sortSemesters(semesters)) for (const c of s.courses) if (c.grade in GRADE_POINTS) latest.set(c.code, GRADE_POINTS[c.grade] > 0 ? c.credits ?? 0 : 0);
  return [...latest.values()].reduce((t, c) => t + c, 0);
}

export function dmc(semesters: TranscriptSemester[]): DmcYear[] {
  const list = sortSemesters(semesters), years: DmcYear[] = [];
  list.forEach((s, i) => {
    const [, term, y] = s.semester.match(/^(\w+) (\d{4})$/) ?? [];
    const from = term === 'Fall' ? +y : +y - 1, name = y ? `${from}–${String(from + 1).slice(2)}` : '';
    let year = years.at(-1);
    if (!year || year.name !== name) years.push((year = { name, semesters: [] }));
    year.semesters.push({
      name: s.semester, sgpa: s.sgpa, cgpa: s.cgpa, earned: creditsEarned(list.slice(0, i + 1)), credits: s.courses.reduce((t, c) => t + (c.credits ?? 0), 0),
      rows: s.courses.map(c => ({ code: c.code, title: c.title, credits: c.credits, grade: c.grade, percent: c.percent, provisional: c.status === 'Provisional', points: c.credits && c.grade in GRADE_POINTS ? GRADE_POINTS[c.grade] * c.credits : null }))
    });
  });
  return years;
}
