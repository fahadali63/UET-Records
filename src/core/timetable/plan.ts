import { DAYS, codeKey, examKey, type ClassCourse, type Exam, type Plan, type Slot } from './types';

export interface Meeting extends Slot { course: ClassCourse; clash: boolean }

/** 13:05 -> "1:05 pm" */
export function clock(min: number, suffix = true): string {
  const h = Math.floor(min / 60) % 24, m = String(min % 60).padStart(2, '0');
  return `${h % 12 || 12}:${m}${suffix ? (h < 12 ? ' am' : ' pm') : ''}`;
}
/** 100 -> "1h 40m" */
export const span = (min: number) => [Math.floor(min / 60) ? `${Math.floor(min / 60)}h` : '', min % 60 ? `${min % 60}m` : ''].filter(Boolean).join(' ') || '0m';

const overlap = (a: { start: number; end: number }, b: { start: number; end: number }) => a.start < b.end && b.start < a.end;

/** Seven lists, Monday first, each in time order with clashes marked. */
export function week(courses: ClassCourse[]): Meeting[][] {
  const days: Meeting[][] = DAYS.map(() => []);
  for (const course of courses) for (const s of course.slots) days[s.day]?.push({ ...s, course, clash: false });
  for (const d of days) {
    d.sort((a, b) => a.start - b.start || a.end - b.end);
    for (const a of d) a.clash = d.some(b => a !== b && overlap(a, b));
  }
  return days;
}

/** Free minutes between a day's classes: gap[i] is the time free before class i. */
export function gaps(day: Meeting[]): number[] {
  let end = day[0]?.start ?? 0;
  return day.map(m => { const free = Math.max(0, m.start - end); end = Math.max(end, m.end); return free; });
}

export const weekday = (d: Date) => (d.getDay() + 6) % 7; // Monday = 0
export const isoDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** Local midnight of an ISO date (new Date("2026-12-14") would be UTC). */
export const localDate = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
export const daysUntil = (iso: string, now: Date) => Math.round((localDate(iso).getTime() - localDate(isoDate(now)).getTime()) / 86_400_000);

/** The class going on now, or the next one within a week. */
export function nextClass(courses: ClassCourse[], now: Date): { meeting: Meeting; inDays: number; now: boolean } | null {
  const days = week(courses), min = now.getHours() * 60 + now.getMinutes(), today = weekday(now);
  for (let i = 0; i <= 7; i++) {
    const meeting = days[(today + i) % 7].find(m => i > 0 || m.end > min);
    if (meeting) return { meeting, inDays: i, now: i === 0 && meeting.start <= min };
  }
  return null;
}

export interface ExamDay { date: string; exams: (Exam & { clash: boolean })[] }
export function examDays(exams: Exam[]): ExamDay[] {
  const by = new Map<string, Exam[]>();
  for (const e of exams) by.set(e.date, [...(by.get(e.date) ?? []), e]);
  return [...by].sort(([a], [b]) => a.localeCompare(b)).map(([date, list]) => ({
    date, exams: list.sort((a, b) => a.start - b.start).map(e => ({ ...e, clash: list.some(o => o !== e && overlap(o, e)) }))
  }));
}
export const upcoming = (exams: Exam[], now: Date) => {
  const today = isoDate(now), min = now.getHours() * 60 + now.getMinutes();
  return exams.filter(e => e.date > today || (e.date === today && e.end > min)).sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start);
};

const slotText = (s: Slot) => `${DAYS[s.day]} ${clock(s.start)}–${clock(s.end)}${s.room ? ' in ' + s.room : ''}`;
const slotsText = (c: ClassCourse) => sortSlots(c.slots).map(slotText).join(', ') || 'no class times';
export const sortSlots = (s: Slot[]) => [...s].sort((a, b) => a.day - b.day || a.start - b.start);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "Mon 14 Dec" */
export const shortDate = (iso: string) => { const d = localDate(iso); return `${DAYS[weekday(d)]} ${d.getDate()} ${MONTHS[d.getMonth()]}`; };
const examText = (e: Exam) => `${shortDate(e.date)} ${clock(e.start)}–${clock(e.end)}${e.room ? ' in ' + e.room : ''}`;

/** Merges imported classes and exams into the plan: same course (or same exam) is replaced, the rest is kept. */
export function mergePlan(plan: Plan, add: Plan): { plan: Plan; changes: string[] } {
  const changes: string[] = [];
  const courses = [...plan.courses], exams = [...plan.exams];
  for (const c of add.courses) {
    const i = courses.findIndex(x => codeKey(x.code) === codeKey(c.code));
    if (i < 0) { courses.push({ ...c, title: c.title || c.code }); changes.push(`${c.code} added: ${slotsText(c)}`); continue; }
    const old = courses[i];
    // A blank in the new file is not news: keep what the student already had.
    const next = { code: old.code, title: old.title || c.title, section: c.section || old.section, teacher: c.teacher || old.teacher, slots: c.slots.length ? c.slots : old.slots };
    if (slotsText(old) !== slotsText(next)) changes.push(`${old.code}: ${slotsText(old)} → ${slotsText(next)}`);
    if (old.teacher && old.teacher !== next.teacher) changes.push(`${old.code} teacher: ${old.teacher} → ${next.teacher}`);
    if (old.section && old.section !== next.section) changes.push(`${old.code} section: ${old.section} → ${next.section}`);
    courses[i] = next;
  }
  for (const e of add.exams) {
    const i = exams.findIndex(x => examKey(x) === examKey(e));
    const name = `${e.code} ${e.kind || 'exam'}`;
    if (i < 0) { exams.push(e); changes.push(`${name} added: ${examText(e)}`); continue; }
    if (examText(exams[i]) !== examText(e)) changes.push(`${name}: ${examText(exams[i])} → ${examText(e)}`);
    exams[i] = { ...e, code: exams[i].code, title: exams[i].title || e.title };
  }
  return { plan: { courses, exams }, changes };
}
