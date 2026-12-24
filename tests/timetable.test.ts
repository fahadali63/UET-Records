import { describe, expect, it } from 'vitest';
import { classesCsv, examsCsv, isMine, parseCsv, parseDate, parseDays, parseRange, parseSheets, parseTime } from '../src/core/timetable/parse';
import { clock, daysUntil, examDays, gaps, mergePlan, nextClass, span, upcoming, week } from '../src/core/timetable/plan';
import type { ClassCourse, Exam } from '../src/core/timetable/types';
import { cleanSettings, isPlan, isRecords } from '../src/core/validate';

const t = (h: number, m = 0) => h * 60 + m;
const course = (code: string, ...slots: [number, number, number][]): ClassCourse => ({ code, title: code, section: 'A', teacher: '', slots: slots.map(([day, start, end]) => ({ day, start, end, room: '' })) });
const exam = (code: string, date: string, start: number, end: number, kind = 'Final'): Exam => ({ code, title: '', section: '', kind, date, start, end, room: '' });

describe('reading cells', () => {
  it('reads times, taking 1:00 to 7:59 as afternoon', () => {
    expect(['8:30', '08:30', '1:00', '01:00', '13:00', '12:15 am', '12:15 pm', '8 PM', '8.30'].map(parseTime)).toEqual([510, 510, 780, 780, 780, 15, 735, 1200, 510]);
    expect([0.5, new Date('1899-12-30T09:30:00Z')].map(parseTime)).toEqual([720, 570]);
    expect(['', 'Lab', '9', '25:00', '13:00 pm', 3, null].map(parseTime)).toEqual(Array(7).fill(null));
  });
  it('reads ranges', () => {
    expect(['8:30 - 10:00', '09:00 to 12:00', '1:00–4:00 pm', '11:00-1:00', '8-9', '8:00-9:30 pm'].map(parseRange))
      .toEqual([[510, 600], [540, 720], [780, 960], [660, 780], [480, 540], [1200, 1290]]);
    expect(parseRange('8:30')).toBeNull();
  });
  it('reads days and dates, day first', () => {
    expect(parseDays('Monday, Wed')).toEqual([0, 2]);
    expect(parseDays('TBA')).toEqual([]);
    expect(['14-Dec-2026', '14/12/2026', 'Mon, 14 December 2026', 'Dec 14, 2026', '2026-12-14', '14th Dec 26', 46370, new Date('2026-12-14T00:00:00Z')].map(parseDate)).toEqual(Array(8).fill('2026-12-14'));
    expect(['31/02/2026', 'soon', '', 5].map(parseDate)).toEqual([null, null, null, null]);
  });
});

describe('reading sheets', () => {
  const list = [['UET Lahore'], ['Code', 'Course Title', 'Sec', 'Instructor', 'Day', 'Time', 'Venue'],
    ['CE-206', 'Sociology', 'A', 'Dr. X', 'Mon', '8:00 - 9:30', 'R1'], [null, null, null, null, 'Wed', '8:00 - 9:30', 'R2'],
    ['CE 206', 'Sociology', 'B', 'Dr. Y', 'Tue', 'after lunch', 'R1'], ['Labs'], ['CE-208L Transport Lab', null, 'A', null, 'Thu', '2:00 - 5:00', 'Lab']];
  it('reads one row per class, fills merged cells down, and reports what it could not read', () => {
    const p = parseSheets([{ name: 'S', rows: list }]);
    expect(p.courses.map(c => [c.code, c.section, c.slots.length])).toEqual([['CE-206', 'A', 2], ['CE-206', 'B', 0], ['CE-208L', 'A', 1]]);
    expect(p.courses[0].slots[1]).toEqual({ day: 2, start: 480, end: 570, room: 'R2' });
    expect(p.courses[2].title).toBe('Transport Lab');
    expect(p.problems).toEqual(['row 5: could not read the time for CE-206']);
  });
  it('reads one row per course with numbered day columns', () => {
    const p = parseSheets([{ name: 'S', rows: [['Code', 'Section', 'Duration in Minutes', 'Day 1', 'Slot 1', 'Venue 1', 'Day 2', 'Slot 2', 'Venue 2'], ['MA-101', 'A', 90, 'Mon', '8:30', 'R1', 'Wed', '1:00', 'R2']] }]);
    expect(p.courses[0].slots).toEqual([{ day: 0, start: 510, end: 600, room: 'R1' }, { day: 2, start: 780, end: 870, room: 'R2' }]);
    expect(p.problems).toEqual([]);
  });
  it('reads a date sheet, carrying the date down', () => {
    const p = parseSheets([{ name: 'S', rows: [['Day', 'Date', 'Subject Code', 'Subject', 'Time'], ['Mon', '14-Dec-2026', 'MA-101', 'Calculus', '9:00 - 12:00'], [null, null, 'CS-103', 'Computing', '2:00 - 5:00'], ['Tue', 'someday', 'PHY-1', 'X', '9:00-12:00']] }], 'Final');
    expect(p.exams).toEqual([{ ...exam('MA-101', '2026-12-14', 540, 720), title: 'Calculus' }, { ...exam('CS-103', '2026-12-14', 840, 1020), title: 'Computing' }]);
    expect(p.problems[0]).toContain('someday');
  });
  it('says so when there is no list', () => expect(parseSheets([{ name: 'S', rows: [['hello']] }]).problems[0]).toMatch(/^No list found/));
  it('reads its own CSV files back unchanged', () => {
    const c = { ...course('MA-101', [0, t(7), t(8, 30)], [2, t(13), t(14, 30)]), title: 'Calculus, "I"' };
    expect(parseSheets([{ name: '', rows: parseCsv(classesCsv([c])) }]).courses).toEqual([c]);
    const e = exam('MA-101', '2026-12-14', t(9), t(12));
    expect(parseSheets([{ name: '', rows: parseCsv(examsCsv([e])) }]).exams).toEqual([e]);
  });
  it('reads semicolon CSV with CRLF and line breaks in quotes', () => expect(parseCsv('a;b\r\n"x\ny";2')).toEqual([['a', 'b'], ['x\ny', '2']]));
  it('matches rows to the student by code and section', () => {
    const mine = [{ code: 'EnE-308', section: 'A' }];
    expect([['ENE308', 'Section A'], ['ENE-308', 'B'], ['ENE-308', ''], ['ENE-308L', 'A']].map(([code, section]) => isMine({ code, section }, mine))).toEqual([true, false, true, false]);
  });
});

describe('the week', () => {
  const cs = [course('A-101', [0, t(8), t(9, 30)]), course('B-101', [0, t(9), t(10)], [4, t(14), t(15)]), course('C-101', [0, t(11, 40), t(13)])];
  it('sorts classes, marks overlaps, and finds free time', () => {
    const mon = week(cs)[0];
    expect(mon.map(m => [m.course.code, m.clash])).toEqual([['A-101', true], ['B-101', true], ['C-101', false]]);
    expect(gaps(mon)).toEqual([0, 0, 100]);
    expect([span(100), span(60), clock(0), clock(t(13, 5))]).toEqual(['1h 40m', '1h', '12:00 am', '1:05 pm']);
  });
  it('back-to-back classes do not clash', () => expect(week([course('A-101', [0, 480, 540]), course('B-101', [0, 540, 600])])[0].some(m => m.clash)).toBe(false));
  it('finds the current or next class, across the weekend', () => {
    const at = (d: number, h: number) => nextClass(cs, new Date(2026, 11, d, h)); // 14 Dec 2026 is a Monday
    expect(at(14, 9)).toMatchObject({ now: true, inDays: 0, meeting: { course: { code: 'A-101' } } });
    expect(at(14, 10)).toMatchObject({ now: false, inDays: 0, meeting: { course: { code: 'C-101' } } });
    expect(at(18, 16)).toMatchObject({ inDays: 3, meeting: { course: { code: 'A-101' } } });
    expect(nextClass([course('A-101', [0, 480, 540])], new Date(2026, 11, 14, 12))).toMatchObject({ inDays: 7 });
    expect(nextClass([], new Date())).toBeNull();
  });
});

describe('exams', () => {
  const es = [exam('B-101', '2026-12-15', 540, 720), exam('A-101', '2026-12-14', 600, 700), exam('C-101', '2026-12-14', 540, 720)];
  it('groups by date and marks papers at the same time', () => {
    expect(examDays(es).map(d => [d.date, d.exams.map(e => e.clash)])).toEqual([['2026-12-14', [true, true]], ['2026-12-15', [false]]]);
    expect(daysUntil('2026-12-15', new Date(2026, 11, 14, 23, 59))).toBe(1);
    expect(upcoming(es, new Date(2026, 11, 14, 12)).map(e => e.code)).toEqual(['B-101']);
  });
});

describe('importing a newer file', () => {
  it('replaces matching courses, keeps the rest, and says what changed', () => {
    const old = { courses: [{ ...course('MA-101', [0, 480, 570]), teacher: 'Dr. X' }, course('CS-103', [1, 480, 570])], exams: [exam('MA-101', '2026-12-14', 540, 720), exam('MA-101', '2026-10-14', 540, 600, 'Mid')] };
    const { plan, changes } = mergePlan(old, { courses: [course('MA101', [0, 600, 690]), course('PH-1', [0, 480, 570])], exams: [exam('MA-101', '2026-12-16', 540, 720)] });
    expect(plan.courses.map(c => [c.code, c.slots[0].start, c.teacher])).toEqual([['MA-101', 600, 'Dr. X'], ['CS-103', 480, ''], ['PH-1', 480, '']]);
    expect(plan.exams.map(e => e.date)).toEqual(['2026-12-16', '2026-10-14']);
    expect(changes).toEqual(['MA-101: Mon 8:00 am–9:30 am → Mon 10:00 am–11:30 am', 'PH-1 added: Mon 8:00 am–9:30 am', 'MA-101 Final: Mon 14 Dec 9:00 am–12:00 pm → Wed 16 Dec 9:00 am–12:00 pm']);
    expect(mergePlan(plan, plan).changes).toEqual([]);
  });
});

describe('checking files', () => {
  it('refuses damaged data and repairs settings', () => {
    expect(isRecords({ schema: 2, student: { rollNo: 'x' }, updatedAt: '2026-01-01', warnings: [], marks: { a: {} }, attendance: {}, transcript: {} })).toBe(false);
    expect(isRecords({ schema: 2, student: { rollNo: 'x' }, updatedAt: '2026-01-01', warnings: [], marks: {}, attendance: {}, transcript: {} })).toBe(true);
    expect(isPlan({ courses: [course('A-1', [7, 1, 2])], exams: [] })).toBe(false);
    expect([null, { attendance: 100 }, { attendance: null }, { attendance: 80, target: 'A' }].map(s => cleanSettings(s).attendance)).toEqual([75, 99, 75, 80]);
  });
});
