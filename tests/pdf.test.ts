import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { currentSemester, ownSemester, parsePdf, type PdfCourse } from '../src/core/timetable/pdf';
import { readPdf } from '../src/core/timetable/pdfPage';

// Made-up timetables, printed by LibreOffice, ReportLab and Chrome.
const KNOWN = [['CE-301', 'Structural Analysis'], ['CE-305', 'Soil Mechanics'], ['CE-305L', 'Soil Mechanics'], ['CE-311', 'Fluid Mechanics']].map(([code, title]) => ({ code, title, section: 'A' }));
async function read(name: string, known = KNOWN) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  return parsePdf((await readPdf(pdfjs, new Uint8Array(readFileSync(new URL(`./fixtures/${name}.pdf`, import.meta.url))))).pages, known, 'Final');
}
const show = (list: PdfCourse[]) => list.map(c => `${c.code} ${c.group.semester ?? '-'}${c.section} ${c.slots.map(s => `${s.day}:${s.start / 60}-${s.end / 60}${s.room && ' ' + s.room}`).join(', ')}`);

describe('timetable PDFs', () => {
  it('reads one grid per semester and section, with labs merged over three periods', async () => {
    const p = await read('grid-excel');
    expect(show(p.courses).sort()).toEqual(['CE-201 3A 0:11-12', 'CE-301 5A 0:8-10 Room 12', 'CE-301 5B 1:8-10 Room 14', 'CE-305 5A 2:11-12', 'CE-305 5B 3:11-12', 'CE-305L 5A 1:14-17', 'CE-305L 5B 2:14-17', 'CE-311 3A 4:12-13', 'CE-311 5A 4:10-11', 'MA-201 3A 3:8-9']);
    expect([p.problems, p.courses[0].group.term]).toEqual([[], 'Fall 2026']);
  });
  it('finds courses by title, and tells a lab from its course', async () => {
    const p = await read('stacked');
    expect(show(p.courses)).toEqual(['CE-301 -A 0:8-9.5', 'CE-311 -A 0:11-12.5', 'CE-305L -A 1:11-15.5', 'CE-301 -B 0:9.5-11', 'CE-305 -B 1:8-9.5', 'CE-311 -B 1:11-15.5']);
    expect(p.courses[0].group.session).toBe(2024);
  });
  it('reads days across the top, times down the side, and sections inside cells', async () => {
    expect(show((await read('chrome')).courses).sort()).toEqual(['CE-301 -A 0:8-9, 4:9-10', 'CE-301 -B 0:9-10', 'CE-305L -A 2:8-10', 'CE-311 - 1:9-10 CR-101']);
  });
  it('reads a date sheet over several pages, with merged dates', async () => {
    const p = await read('datesheet');
    expect(p.exams).toHaveLength(50);
    expect(p.exams.find(e => e.code === 'CE-305')).toMatchObject({ date: '2027-01-27', start: 840, end: 1020, kind: 'Final' });
    expect(p.problems).toEqual([]);
  });
  it('says why a scan cannot be read', async () => expect((await read('scan')).problems[0]).toMatch(/scan or photo/));
});

it('works out the semester from the roll number', () => {
  expect([['2024-CE-01', 'Fall 2026'], ['2024-CE-01', 'Spring 2027'], ['2026-CE-01', 'Fall 2026'], ['2015-CE-01', 'Fall 2026'], ['', 'Fall 2026']].map(([r, t]) => currentSemester(r, t))).toEqual([5, 6, 1, null, null]);
  const g = { section: '', semester: 5, session: null, term: '' };
  expect([ownSemester(g, '2024-CE-01', 'Fall 2026'), ownSemester({ ...g, semester: 3 }, '2024-CE-01', 'Fall 2026'), ownSemester({ ...g, semester: null, session: 2024 }, '2024-CE-01', 'Fall 2026'), ownSemester({ ...g, semester: null }, '2024-CE-01', 'Fall 2026')]).toEqual([true, false, true, null]);
});
