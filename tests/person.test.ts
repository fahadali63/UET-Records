import { describe, expect, it } from 'vitest';
import { departmentOf, isPhoto, readRoll, sameRoll, termOn } from '../src/core/records/person';
import { isOthers, isProfile } from '../src/core/validate';

describe('registration numbers', () => {
  it('are read however they are typed', () => {
    for (const t of ['2099-XYZ-01', ' 2099 xyz 01 ', '2099xyz01', '2099/XYZ/01']) expect(readRoll(t)).toBe('2099-XYZ-01');
    expect(readRoll('2099-MS-XYZ-7')).toBe('2099-MS-XYZ-7');
    for (const t of ['', 'xyz-01', '2099', '99-XYZ-01', '2099-XYZ']) expect(readRoll(t)).toBeNull();
  });
  it('match with or without a leading zero, but not another student', () => {
    expect([sameRoll('2099-XYZ-1', '2099-xyz-01'), sameRoll('2099-XYZ-1', '2099-XYZ-10'), sameRoll('2099-XYZ-1', '2098-XYZ-1')]).toEqual([true, false, false]);
    expect(departmentOf('2099-XYZ-01')).toBe('XYZ');
  });
});
it('takes January as the end of the fall semester', () =>
  expect([[2026, 8], [2026, 11], [2027, 0], [2027, 1], [2027, 6]].map(([y, m]) => termOn(new Date(y, m, 15)))).toEqual(['Fall 2026', 'Fall 2026', 'Fall 2026', 'Spring 2027', 'Spring 2027']));
it('accepts only small pictures held in the data as a photo', () => {
  const ok = 'data:image/jpeg;base64,AAAA';
  expect(isPhoto(ok)).toBe(true);
  for (const bad of ['https://example.com/a.jpg', 'data:image/svg+xml;base64,AAAA', ok + '"', 'data:image/png;base64,' + 'A'.repeat(210_000)]) expect(isPhoto(bad)).toBe(false);
  expect([isProfile({ name: 'A', rollNo: '2099-XYZ-01', photo: ok }), isProfile({ name: 'A', rollNo: '' }), isOthers({ x: { name: '', records: null, photo: 'https://example.com' } })]).toEqual([true, false, false]);
});
