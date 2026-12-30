/** What is coming up, in one list: for the dashboard's ruler, the reminders, and a calendar file (.ics) any calendar app opens. */
import { DAYS, type ClassCourse, type Exam } from './timetable/types';
import { clock, isoDate, localDate, weekday } from './timetable/plan';
import type { FeeItem } from './records/fees';
import { isPaid, rupees } from './records/fees';
import type { Survey } from './records/surveys';

export type Kind = 'exam' | 'fee' | 'survey';
/** start: minutes after midnight, or null for a whole day. */
export interface Due { id: string; kind: Kind; title: string; date: string; start: number | null; end: number | null; place: string; code: string }

export function dues(exams: Exam[], fees: FeeItem[], surveys: Survey[]): Due[] {
  return [
    ...exams.map((e): Due => ({ id: `exam-${e.code}-${e.kind}`, kind: 'exam', title: e.title || e.code, date: e.date, start: e.start, end: e.end, place: e.room, code: e.code })),
    ...fees.filter(f => f.dueDate && !isPaid(f)).map((f): Due => ({ id: `fee-${f.no || f.key}`, kind: 'fee', title: `${f.title}${f.due ?? f.amount ? `, ${rupees((f.due ?? f.amount)!)}` : ''}`, date: f.dueDate, start: null, end: null, place: '', code: '' })),
    ...surveys.filter(s => s.state === 'open' && s.until).map((s): Due => ({ id: `survey-${s.key}`, kind: 'survey', title: `Survey: ${s.subject}`, date: s.until, start: null, end: null, place: '', code: s.code }))
  ].sort((a, b) => a.date.localeCompare(b.date) || (a.start ?? 0) - (b.start ?? 0));
}

/* ---------- .ics ---------- */

const ZONE = 5 * 60; // Pakistan is UTC+5 all year, so times can be written in UTC and never shift
const pad = (n: number) => String(n).padStart(2, '0');
const utc = (iso: string, min: number) => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d, 0, min - ZONE)).toISOString().replace(/[-:]|\.\d+/g, ''); };
const day = (iso: string, add = 0) => { const d = localDate(iso); d.setDate(d.getDate() + add); return isoDate(d).replace(/-/g, ''); };
const text = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
/** Lines longer than 75 bytes are folded, as the format asks. */
const fold = (l: string) => { const out: string[] = []; let cur = '', size = 0; for (const ch of l) { const n = new TextEncoder().encode(ch).length; if (size + n > 73) { out.push(cur); cur = ' '; size = 1; } cur += ch; size += n; } return [...out, cur].join('\r\n'); };

/** before: minutes ahead of the event to alert, for each kind. An all-day event starts at midnight, so its alerts are counted from there. */
export interface CalendarOptions { classes: boolean; exams: boolean; fees: boolean; surveys: boolean; alerts: boolean; until: string }
export function calendarFile(items: Due[], courses: ClassCourse[], o: CalendarOptions, now: Date): string {
  const stamp = now.toISOString().replace(/[-:]|\.\d+/g, ''), today = isoDate(now), out: string[] = [];
  const alarm = (trigger: string, title: string) => (o.alerts ? ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${text(title)}`, `TRIGGER:${trigger}`, 'END:VALARM'] : []);
  const event = (id: string, title: string, lines: string[], alerts: string[]) => out.push('BEGIN:VEVENT', `UID:${id.replace(/[^\w-]/g, '')}@uet-records`, `DTSTAMP:${stamp}`, `SUMMARY:${text(title)}`, ...lines, ...alerts.flatMap(t => alarm(t, title)), 'END:VEVENT');
  for (const d of items) {
    if (d.date < today || !o[({ exam: 'exams', fee: 'fees', survey: 'surveys' } as const)[d.kind]]) continue;
    const place = d.place ? [`LOCATION:${text(d.place)}`] : [];
    if (d.start !== null) event(d.id, `${d.title} exam`, [`DTSTART:${utc(d.date, d.start)}`, `DTEND:${utc(d.date, d.end ?? d.start + 60)}`, ...place], ['-P1D', '-PT2H']);
    else event(d.id, d.kind === 'fee' ? `Last day to pay: ${d.title}` : `${d.title} closes`, [`DTSTART;VALUE=DATE:${day(d.date)}`, `DTEND;VALUE=DATE:${day(d.date, 1)}`, 'TRANSP:TRANSPARENT'], ['-PT63H', 'PT9H']); // 9 am three days before, and 9 am on the day
  }
  if (o.classes) for (const c of courses) for (const s of c.slots) {
    const first = new Date(now); first.setDate(now.getDate() + ((s.day - weekday(now) + 7) % 7));
    const iso = isoDate(first);
    if (iso > o.until) continue;
    event(`class-${c.code}-${DAYS[s.day]}-${s.start}`, c.title, [`DTSTART:${utc(iso, s.start)}`, `DTEND:${utc(iso, s.end)}`, `RRULE:FREQ=WEEKLY;UNTIL=${utc(o.until, 24 * 60 - 1)}`, ...(s.room ? [`LOCATION:${text(s.room)}`] : []), ...(c.teacher ? [`DESCRIPTION:${text(c.teacher)}`] : [])], ['-PT15M']);
  }
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//UET Records//EN', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:UET', ...out, 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
}

/** What to say today: things within `days`, worded for a list or a notification. */
export function reminders(items: Due[], now: Date, days = 7): { due: Due; inDays: number; text: string }[] {
  const today = isoDate(now), min = now.getHours() * 60 + now.getMinutes();
  return items.flatMap(due => {
    const inDays = Math.round((localDate(due.date).getTime() - localDate(today).getTime()) / 86_400_000);
    if (inDays < 0 || inDays > days || (inDays === 0 && due.end !== null && due.end <= min)) return [];
    const when = inDays === 0 ? 'today' : inDays === 1 ? 'tomorrow' : `in ${inDays} days`;
    const text = due.kind === 'exam' ? `${due.title} exam ${when}, ${clock(due.start!)}${due.place ? `, ${due.place}` : ''}` : due.kind === 'fee' ? `${due.title}: last day to pay is ${when}` : `${due.title} closes ${when}`;
    return [{ due, inDays, text }];
  });
}
