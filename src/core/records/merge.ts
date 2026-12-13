import type { RecordsStore } from './types';

/** Readable lines about what is new for the student, e.g. "CRP-401 final grade: A- (84%)". Starts with the code. */
export type Change = string;

export function diffResults(old: RecordsStore | null, now: RecordsStore): Change[] {
  // Nothing is "new" on the first read, or when another student signs in on this computer.
  if (!old || old.student.rollNo !== now.student.rollNo) return [];
  const changes: Change[] = [];
  for (const [key, m] of Object.entries(now.marks)) {
    if (!m.finalGrade) continue;
    const before = old.marks[key];
    const pct = m.finalPercent !== null ? ` (${m.finalPercent}%)` : '';
    if (!before?.finalGrade) changes.push(`${m.code} final grade: ${m.finalGrade}${pct}`);
    else if (before.finalGrade !== m.finalGrade) changes.push(`${m.code} grade changed from ${before.finalGrade} to ${m.finalGrade}${pct}`);
    else if (before.finalPercent !== m.finalPercent) changes.push(`${m.code} marks changed from ${before.finalPercent ?? '–'}% to ${m.finalPercent ?? '–'}%`);
  }
  return changes;
}

/** Every read is complete, so the newer copy replaces the older one. */
export const newer = (a: RecordsStore | null, b: RecordsStore | null): RecordsStore | null =>
  !a ? b : !b ? a : a.updatedAt > b.updatedAt ? a : b;
