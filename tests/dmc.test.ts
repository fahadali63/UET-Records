import { expect, it } from 'vitest';
import { creditsEarned, dmc } from '../src/core/records/dmc';

const sem = (semester: string, courses: [string, number, string, string?][]) => ({ semester, sgpa: 3, cgpa: 3, creditsEarned: 0, courses: courses.map(([code, credits, grade, status = 'Confirmed']) => ({ code, title: code, credits, grade, percent: null, status })) });
const list = [sem('Spring 2026', [['B-101', 2, 'A', 'Provisional'], ['A-101', 3, 'B']]), sem('Fall 2025', [['A-101', 3, 'F'], ['C-101', 1, 'A-']]), sem('Summer 2026', [['D-101', 3, 'W']]), sem('Fall 2026', [['E-101', 3, 'A+']])];

it('puts each academic year together, in order', () =>
  expect(dmc(list).map(y => [y.name, y.semesters.map(s => s.name)])).toEqual([['2025–26', ['Fall 2025', 'Spring 2026', 'Summer 2026']], ['2026–27', ['Fall 2026']]]));
it('works out points and running credits, counting a repeated course once', () => {
  const [a, b] = dmc(list), [fall, spring, summer] = a.semesters;
  expect(fall.rows.map(r => r.points)).toEqual([0, 3.7]);
  expect([fall.earned, spring.earned, summer.earned, b.semesters[0].earned, creditsEarned(list)]).toEqual([1, 6, 6, 9, 9]);
  expect([spring.rows[0].provisional, summer.rows[0].points]).toEqual([true, null]);
});
