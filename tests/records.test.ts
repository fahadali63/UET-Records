// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { extractPage, isoDate, mapHeaders, studentOf } from '../src/core/records/extract';
import { mergeCapture } from '../src/core/records/merge';
import { attendanceSummary, cgpa, estimateGrade, gpa, marksSummary, neededOnRemaining } from '../src/core/records/calc';

const load = (name: string) => {
  const html = readFileSync(`tests/fixtures/flex/${name}`, 'utf8');
  return new DOMParser().parseFromString(html, 'text/html');
};
const NOW = new Date('2026-12-10T10:00:00Z');

describe('header mapping', () => {
  it('maps Flex-style headers to fields', () => {
    expect(mapHeaders(['#', 'Weightage', 'Obtained Marks', 'Total Marks', 'Average', 'Std Dev', 'Minimum', 'Maximum']))
      .toEqual({ name: 0, weightage: 1, obtained: 2, total: 3, average: 4, stdDev: 5, min: 6, max: 7 });
    expect(mapHeaders(['Code', 'Course Name', 'Section', 'CrdHrs', 'Grade', 'Points']))
      .toMatchObject({ code: 0, title: 1, section: 2, credits: 3, grade: 4, points: 5 });
    expect(mapHeaders(['Lecture No', 'Date', 'Duration (Hour)', 'Presence']))
      .toMatchObject({ name: 0, date: 1, duration: 2, presence: 3 });
  });
  it('reads dates in Flex formats', () => {
    expect(isoDate('01-Sep-2026')).toBe('2026-09-01');
    expect(isoDate('Sep 3, 2026')).toBe('2026-09-03');
    expect(isoDate('15/09/2026')).toBe('2026-09-15');
  });
});

describe('marks page', () => {
  const doc = load('marks.html');
  const cap = extractPage(doc, 'https://flexstudent.nu.edu.pk/Student/StudentMarks', NOW);
  it('finds each course by its code from the tab label', () => {
    expect(cap.kind).toBe('marks');
    expect(cap.warnings).toEqual([]);
    expect(cap.marks.map(m => m.code)).toEqual(['CS2001', 'MT1008']);
    expect(cap.marks[0]).toMatchObject({ title: 'Data Structures', semester: 'Fall 2026' });
  });
  it('keeps the category from the accordion header and marks total rows', () => {
    const cs = cap.marks[0].assessments;
    expect(cs.map(a => [a.category, a.isTotal])).toEqual([['Assignment', false], ['Assignment', false], ['Assignment', true], ['Sessional-I', false]]);
    expect(cs[3]).toMatchObject({ weightage: 15, obtained: 30, total: 40, average: 24, min: 8, max: 38 });
  });
  it('summarises weighted marks without double counting total rows', () => {
    const s = marksSummary(cap.marks[0]);
    expect(s.covered).toBe(25);
    expect(s.earned).toBeCloseTo(4.5 + 4 + 11.25);             // 19.75
    expect(s.classAvg).toBeCloseTo(3.5 + 3 + 9);               // 15.5
    expect(s.percentSoFar).toBeCloseTo(79);
    expect(neededOnRemaining(s, 86)!).toBeCloseTo((86 - 19.75) / 75 * 100);
    expect(estimateGrade(s).absolute).toBe('B+');
    expect(estimateGrade(s).vsClass).toBeCloseTo(79 - 62);
  });
  it('reads the roll number', () => expect(studentOf(doc).rollNo).toBe('23L-1234'));
});

describe('attendance page', () => {
  const cap = extractPage(load('attendance.html'), '', NOW);
  it('reads entries and the percentage Flex shows', () => {
    expect(cap.kind).toBe('attendance');
    const a = cap.attendance[0];
    expect(a).toMatchObject({ code: 'CS2001', semester: 'Fall 2026', shownPercent: 80 });
    expect(a.entries.map(e => e.presence).join('')).toBe('PPAPP');
    expect(a.entries[0]).toEqual({ date: '2026-09-01', duration: 1.5, presence: 'P' });
  });
  it('works out how many more classes can be missed', () => {
    const s = attendanceSummary(cap.attendance[0], 0.8);
    expect(s).toMatchObject({ held: 5, present: 4, absent: 1, percent: 80, canMiss: 0, needToAttend: 0 });
    const low = attendanceSummary({ ...cap.attendance[0], entries: [...cap.attendance[0].entries, { date: 'x', duration: 1.5, presence: 'A' }] }, 0.8);
    expect(low.belowThreshold).toBe(true);
    expect(low.needToAttend).toBe(4); // (4+4)/(6+4) = 80%
    const high = attendanceSummary({ ...cap.attendance[0], entries: Array(10).fill({ date: '', duration: 1, presence: 'P' }) }, 0.8);
    expect(high.canMiss).toBe(2); // 10/12 = 83%, 10/13 = 77%
  });
});

describe('transcript page', () => {
  const cap = extractPage(load('transcript.html'), '', NOW);
  it('reads each semester with its courses and GPA', () => {
    expect(cap.kind).toBe('transcript');
    expect(cap.transcript.map(s => s.semester)).toEqual(['Fall 2025', 'Spring 2026']);
    expect(cap.transcript[0]).toMatchObject({ sgpa: 3.43, cgpa: 3.43, creditsAttempted: 7, creditsEarned: 7 });
    expect(cap.transcript[0].courses[1]).toMatchObject({ code: 'CL1002', credits: 1, grade: 'A', points: 4 });
  });
  it('computes SGPA, and CGPA counting only the latest attempt of a repeated course', () => {
    expect(gpa(cap.transcript[0].courses)!).toBeCloseTo((3.67 * 3 + 4 + 9) / 7);
    // MT1003 repeated: B -> A, so it counts once as A
    expect(cgpa(cap.transcript)!).toBeCloseTo((3.67 * 3 + 4 + 3.33 * 3 + 4 * 3) / 10);
  });
});

describe('merging captures', () => {
  it('reports newly posted and changed marks', () => {
    const first = extractPage(load('marks.html'), '', NOW);
    const { store } = mergeCapture(null, first, '', { rollNo: '23L-1234', name: '' });
    const html = readFileSync('tests/fixtures/flex/marks.html', 'utf8')
      .replace('<td>1</td><td>2.5</td><td>-</td>', '<td>1</td><td>2.5</td><td>7</td>')
      .replace('<td>2</td><td>5</td><td>8</td>', '<td>2</td><td>5</td><td>9</td>');
    const second = extractPage(new DOMParser().parseFromString(html, 'text/html'), '', new Date('2026-12-11T10:00:00Z'));
    const { store: s2, changes } = mergeCapture(store, second);
    expect(changes).toEqual(['CS2001 Assignment 2: changed from 8 to 9', 'MT1008 Quiz 1: 7 / 10 posted']);
    expect(s2.student.rollNo).toBe('23L-1234');
    expect(Object.keys(s2.marks)).toEqual(['Fall 2026|CS2001', 'Fall 2026|MT1008']);
  });
  it('keeps raw HTML when the reader is unsure, so it can be fixed later', () => {
    const doc = new DOMParser().parseFromString('<table><tr><th>Obtained Marks</th><th>Total Marks</th></tr><tr><td>5</td><td>10</td></tr></table>', 'text/html');
    const cap = extractPage(doc, 'u', NOW);
    expect(cap.warnings.length).toBe(1);
    expect(mergeCapture(null, cap, '<html>raw</html>').store.debug[0].html).toBe('<html>raw</html>');
  });
});

describe('course titles', async () => {
  const { splitTitle } = await import('../src/core/records/extract');
  it('separates the section and repairs titles cut short', () => {
    expect(splitTitle('- Data Structures - Lab (BCS-3A)')).toEqual({ title: 'Data Structures - Lab', section: 'BCS-3A' });
    expect(splitTitle('Data Structures (BCS-3A')).toEqual({ title: 'Data Structures', section: 'BCS-3A' });
    expect(splitTitle('Software Design and Analysis (BCS-7A/9A)')).toEqual({ title: 'Software Design and Analysis', section: 'BCS-7A/9A' });
    expect(splitTitle('Multivariable Calculus')).toEqual({ title: 'Multivariable Calculus', section: '' });
  });
});
