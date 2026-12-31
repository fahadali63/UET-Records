import { describe, expect, it } from 'vitest';
import { calendarFile, dues, reminders } from '../src/core/calendar';
import { afterCourse, aimFor, degree, pathAhead, planFor, roundUp } from '../src/core/records/degree';
import { SCHEMES, schemeFor } from '../src/core/records/schemes';
import type { CourseMarks, TranscriptSemester } from '../src/core/records/types';

const sem = (semester: string, courses: [string, string, number, string][]): TranscriptSemester => ({ semester, sgpa: null, cgpa: null, creditsEarned: 0, courses: courses.map(([code, title, credits, grade]) => ({ code, title, credits, grade, percent: null, status: '' })) });
const run = (code: string, title: string, credits: number, semester = 'Fall 2026'): CourseMarks => ({ code, title, section: '', semester, credits, assessments: [], finalPercent: null, finalGrade: null, status: '' });

describe('the published schemes', () => {
  it('add up to the totals printed in the documents', () => expect(SCHEMES.map(s => [s.credits, s.courses.reduce((t, c) => t + c.credits, 0), [1, 2, 3, 4, 5, 6, 7, 8].map(n => s.courses.filter(c => c.semester === n).reduce((t, c) => t + c.credits, 0))])).toEqual([
    [140, 140, [17, 18, 18, 18, 18, 16, 17, 18]], [144, 144, [18, 18, 18, 18, 18, 18, 18, 18]]]));
  it('are picked by department and session', () => expect(['2023-CRP-01', '2025-CRP-01', '2015-CRP-01', '2023-XYZ-01', ''].map(r => schemeFor(r)?.credits ?? null)).toEqual([140, 144, null, null, null]));
});

describe('the degree', () => {
  const past = [sem('Fall 2025', [['CRP-101', 'Introduction to City and Regional Planning', 3, 'B'], ['CRP-105', 'History of Urban Planning', 2, 'F']]), sem('Spring 2026', [['HU-102', 'Functional English', 3, 'A']])];
  const d = degree('2023-CRP-01', past, [run('CRP-402', 'Finance Planning and Management', 2), run('CRP-402L', 'Finance Planning and Management', 1)]);
  it('counts what is done, running and left', () => expect([d.total, d.done, d.now, d.left, d.points, d.counted]).toEqual([140, 6, 3, 131, 21, 8]));
  it('leaves out courses taken under another code, and lists failed ones to repeat', () => {
    const codes = d.toTake.map(c => c.code);
    expect(['CRP-101', 'HU-001', 'MGT-402'].filter(c => codes.includes(c))).toEqual([]);
    expect([codes.includes('CRP-411'), d.toRepeat.map(c => c.code)]).toEqual([true, ['CRP-105']]);
  });
  it('takes the student\'s own total, and has none for a department it does not know', () => expect([degree('2023-XYZ-01', past, [], 130).total, degree('2023-XYZ-01', past, []).total, planFor(degree('2023-XYZ-01', past, []), 3)]).toEqual([130, null, null]));
  it('works out the average still needed, and says when it cannot be reached', () => {
    const x = { ...d, total: 16, done: 8, points: 24, counted: 8 }; // 3.0 over 8 hours, 8 to go
    expect(planFor(x, 3.5)).toMatchObject({ state: 'possible', need: 4, best: 3.5, hours: 8 });
    expect([planFor(x, 3.6)!.state, planFor(x, 1.4)!.state, planFor({ ...x, done: 16 }, 3)!.state]).toEqual(['impossible', 'reached', 'done']);
    expect(afterCourse(x, 2, ['A', 'C']).map(a => a.cgpa)).toEqual([3.2, 2.8]);
  });
});

it('lays out the semesters still ahead', () => {
  const d = { total: 140, done: 60, now: 17, left: 40, points: 180, counted: 60, toTake: [], toRepeat: [], fromScheme: true };
  expect(pathAhead(d, 'Spring 2026', 'Fall 2026')).toEqual([{ semester: 'Fall 2026', credits: 17, now: true }, { semester: 'Spring 2027', credits: 14, now: false }, { semester: 'Fall 2027', credits: 13, now: false }, { semester: 'Spring 2028', credits: 13, now: false }]);
  expect([pathAhead({ ...d, now: 0, left: 18 }, 'Summer 2026', '').map(x => x.semester), pathAhead({ ...d, now: 0, left: null }, 'Spring 2026', '')]).toEqual([['Fall 2026'], []]);
  expect([aimFor(d), aimFor(d, 3.5), aimFor({ ...d, points: 240 }), aimFor({ ...d, points: 0, counted: 0 }), roundUp(3.641), roundUp(3.65)]).toEqual([3.1, 3.5, 4, 3, '3.65', '3.65']);
});

describe('the calendar', () => {
  const now = new Date(2026, 11, 30, 12, 0);
  const exam = { code: 'XYZ-401', title: 'Test, Planning; I', section: '', kind: 'Final', date: '2027-01-14', start: 600, end: 720, room: 'Hall 1' };
  const fee = { key: 'a', title: 'Semester fee', no: '9', semester: '', amount: 500, paid: null, due: 500, dueDate: '2027-01-06', paidDate: '', status: 'Unpaid', parts: [], more: [] };
  const survey = { key: 's', subject: 'Test Course', code: '', title: '', teacher: '', semester: '', state: 'open' as const, status: '', until: '2027-01-08', more: [] };
  const items = dues([exam, { ...exam, code: 'OLD', date: '2026-12-01' }], [fee, { ...fee, no: '8', due: 0 }], [survey, { ...survey, key: 't', state: 'filled' }]);
  const all = { classes: true, exams: true, fees: true, surveys: true, alerts: true, until: '2027-01-10' };
  const course = { code: 'XYZ-401', title: 'Test Planning', section: '', teacher: '', slots: [{ day: 0, start: 480, end: 540, room: '' }] };
  const ics = calendarFile(items, [course], all, now), body = ics.replace(/\r\n /g, '');
  it('lists only what is unpaid, open or an exam, by date', () => expect(items.map(i => [i.kind, i.date])).toEqual([['exam', '2026-12-01'], ['fee', '2027-01-06'], ['survey', '2027-01-08'], ['exam', '2027-01-14']]));
  it('writes Pakistan times in UTC, escapes text, and leaves out the past', () => {
    expect(body).toContain('SUMMARY:Test\\, Planning\\; I exam\r\nDTSTART:20270114T050000Z\r\nDTEND:20270114T070000Z\r\nLOCATION:Hall 1');
    expect(body).toContain('DTSTART;VALUE=DATE:20270106\r\nDTEND;VALUE=DATE:20270107');
    expect([body.match(/BEGIN:VEVENT/g)!.length, body.includes('OLD')]).toEqual([4, false]);
  });
  it('repeats classes weekly until the last teaching day', () => expect(body).toContain('DTSTART:20270104T030000Z\r\nDTEND:20270104T040000Z\r\nRRULE:FREQ=WEEKLY;UNTIL=20270110T185900Z'));
  it('gives alerts only when asked, and keeps every line within the limit', () => {
    expect([body.match(/BEGIN:VALARM/g)!.length, calendarFile(items, [], { ...all, alerts: false }, now).includes('VALARM')]).toEqual([7, false]);
    expect(Math.max(...ics.split('\r\n').map(l => new TextEncoder().encode(l).length))).toBeLessThanOrEqual(75);
  });
  it('words the reminders for the coming week', () => expect(reminders(items, now, 8).map(r => r.text)).toEqual(['Semester fee, Rs 500: last day to pay is in 7 days']));
  it('drops an exam once it is over', () => expect([reminders([items[3]], new Date(2027, 0, 14, 9), 1).map(r => r.text), reminders([items[3]], new Date(2027, 0, 14, 13), 1)]).toEqual([['Test, Planning; I exam today, 10:00 am, Hall 1'], []]));
});
