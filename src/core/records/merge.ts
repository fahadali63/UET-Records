import { isPaid, rupees } from './fees';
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
  // Only against an earlier read of the fees: the first one is not news.
  if (old.fees && now.fees) {
    const before = new Map(old.fees.items.map(f => [f.key, f]));
    for (const f of now.fees.items) {
      const was = before.get(f.key), what = [f.title, f.semester].filter(Boolean).join(', ');
      if (!was) changes.push(`Fees: ${what}${f.amount !== null ? ', ' + rupees(f.amount) : ''}${isPaid(f) ? ' (paid)' : f.dueDate ? `, due ${f.dueDate}` : ''}`);
      else if (!isPaid(was) && isPaid(f)) changes.push(`Fees: ${what} is paid`);
      else if (was.dueDate !== f.dueDate && f.dueDate) changes.push(`Fees: ${what} is now due ${f.dueDate}`);
    }
  }
  if (old.surveys && now.surveys) {
    const before = new Map(old.surveys.map(s => [s.key, s]));
    for (const s of now.surveys) if (s.state === 'open' && before.get(s.key)?.state !== 'open') changes.push(`Survey open: ${s.subject}${s.until ? `, until ${s.until}` : ''}`);
  }
  return changes;
}

/** A page that failed this time keeps what was read of it before, for the same student. */
export function keepPages(old: RecordsStore | null, now: RecordsStore): RecordsStore {
  if (!old || old.student.rollNo !== now.student.rollNo) return now;
  const dues = old.dues || now.dues ? { ...old.dues, ...now.dues } : undefined;
  return { ...now, ...((now.fees ?? old.fees) && { fees: now.fees ?? old.fees }), ...(dues && { dues }), ...((now.surveys ?? old.surveys) && { surveys: now.surveys ?? old.surveys }) };
}

/** Every read is complete, so the newer copy replaces the older one. */
export const newer = (a: RecordsStore | null, b: RecordsStore | null): RecordsStore | null =>
  !a ? b : !b ? a : a.updatedAt > b.updatedAt ? a : b;
