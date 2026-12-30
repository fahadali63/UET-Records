import { describe, expect, it } from 'vitest';
import { attendanceLog, workOf } from '../src/core/records/calc';
import { byTitle, isFor, likeness, mendTitle } from '../src/core/timetable/match';
import { parsePdf } from '../src/core/timetable/pdf';
import type { Page } from '../src/core/timetable/pdfPage';

/** Made-up date sheet: one table per semester, titles without codes, and only starting times. */
function sheet(tables: { title: string; rows: string[][] }[], top = ''): Page {
  const xs = [0, 80, 170, 250, 400, 500], page: Page = { words: [], h: [], v: [] };
  if (top) page.words.push({ text: top, x0: 100, x1: 400, y0: 2, y1: 12 });
  let y = 20;
  for (const t of tables) {
    page.words.push({ text: t.title, x0: 150, x1: 350, y0: y, y1: y + 10 });
    const y0 = (y += 20), rows = [['Date/Day', 'Venue', 'Time', 'Subject', 'Internal Examiner/ Superintendent'], ...t.rows];
    rows.forEach((r, i) => r.forEach((text, c) => page.words.push({ text, x0: xs[c] + 3, x1: xs[c + 1] - 3, y0: y0 + i * 20 + 4, y1: y0 + i * 20 + 14 })));
    for (let i = 0; i <= rows.length; i++) page.h.push({ at: y0 + i * 20, from: 0, to: 500 });
    y = y0 + rows.length * 20;
    for (const at of xs) page.v.push({ at, from: y0, to: y });
    y += 10;
  }
  return page;
}
const known = [['CRP-401', 'Master Planning-I'], ['CRP-401L', 'Master Planning-I'], ['CRP-405', 'Professional Planning Practice']].map(([code, title]) => ({ code, title, section: 'A' }));

describe('a department date sheet', () => {
  const pages = [
    sheet([{ title: '1st Semester, Session 2026', rows: [['04-01-2027 Monday', 'New Auditorium', '01:30 PM', 'Applied Maths', 'Teacher One']] }], 'Date Sheet End Term Exam (Fall-2026)'),
    sheet([{ title: '5th Semester, Session 2024', rows: [['11-01-2027 Monday', 'Seminar Hall', '01:30 PM', 'Planning Law', 'Teacher Two']] },
      { title: '7th Semester, Session 2023', rows: [['14-01-2027 Thursday', 'Lecture Theatre', '10:00 AM', 'Master Planning – I', 'Teacher Three'], ['15-01-2027 Friday', 'Lecture Theatre', '10:00 AM', 'Professional Planning Practice', 'Teacher Three']] }])
  ];
  const p = parsePdf(pages, known, 'Mid', 180);
  it('gives each paper its table\'s semester, and carries the term to later pages', () =>
    expect(p.exams.map(e => [e.group.semester, e.group.session, e.group.term, e.code, e.kind])).toEqual([
      [1, 2026, 'Fall 2026', 'Applied Maths', 'Final'], [5, 2024, 'Fall 2026', 'Planning Law', 'Final'], [7, 2023, 'Fall 2026', 'CRP-401', 'Final'], [7, 2023, 'Fall 2026', 'CRP-405', 'Final']]));
  it('reads a date with its day, and uses the chosen length when only the start is given', () => {
    expect(p.exams[2]).toMatchObject({ date: '2027-01-14', start: 600, end: 780, room: 'Lecture Theatre' });
    expect([p.openEnded, p.problems]).toEqual([4, []]);
  });
});

describe('matching a title to an LMS course', () => {
  it('allows short forms, joining words and a wrong letter', () => {
    for (const [a, b] of [['Transportation Plg', 'Transportation Planning'], ['Islamic & Pak Studies-II', 'Islamic and Pakistan Studies-II'], ['Bullding Construction Technology', 'Building Construction Technology'], ['Industrial Estate Plg n Design', 'Industrial Estate Planning and Design']]) expect(likeness(a, b)).toBeGreaterThan(0.95);
  });
  it('never mixes up numbered courses or ones that share some words', () => {
    expect(likeness('Master Planning-II', 'Master Planning-I')).toBe(0);
    expect(byTitle('Environmental Planning and Management', [{ code: 'CRP-402', title: 'Project Planning and Management', section: '' }], false)).toBeNull();
    expect(byTitle('Project Planning and Management', [{ code: 'CRP-499', title: 'Project', section: '' }], false)).toBeNull();
  });
  it('puts a misread title right only when it is clearly one of the known ones', () => {
    const known = [{ title: 'Building Construction Technology' }, { title: 'Transportation Planning' }];
    expect(['Bullding Construction Technology (Pr)', 'Transportation Pig', 'Urban Design'].map(t => mendTitle(t, known))).toEqual(['Building Construction Technology (Pr)', 'Transportation Planning', 'Urban Design']);
  });
  it('tells a course from its lab', () => {
    expect([byTitle('Master Planning-I', known, false)?.code, byTitle('Master Planning-I', known, true)?.code]).toEqual(['CRP-401', 'CRP-401L']);
    expect([isFor({ code: 'Master Planning – I', title: 'Master Planning – I' }, known[0]), isFor({ code: 'Master Planning – I', title: 'Master Planning – I' }, known[1])]).toEqual([true, false]);
  });
});

it('splits an assessment into its kind and number', () => {
  expect(['Quiz 2', 'quiz (2)', 'Lab Task-3', 'Midterm', 'Final'].map(workOf)).toEqual([{ kind: 'Quiz', no: '2' }, { kind: 'Quiz', no: '2' }, { kind: 'Lab Task', no: '3' }, { kind: 'Midterm', no: '' }, { kind: 'Final', no: '' }]);
});
it('numbers classes by date with the percentage after each', () => {
  const log = attendanceLog({ code: 'X', title: '', section: '', semester: '', entries: [{ date: '2026-09-08', presence: 'A' }, { date: '2026-09-01', presence: 'P' }] });
  expect(log.map(c => [c.no, c.date, c.percentAfter])).toEqual([[1, '2026-09-01', 100], [2, '2026-09-08', 50]]);
});
