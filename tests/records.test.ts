import { describe, expect, it } from 'vitest';
import { buildRecords, fetchRaw, semesterName, SignedOut, splitSubject, type Raw, type Rpc } from '../src/core/records/uet';
import { attendanceSummary, cgpa, gpa, gradeOf, marksSummary, neededOnRemaining } from '../src/core/records/calc';
import { diffResults, newer } from '../src/core/records/merge';
import { cleanSettings } from '../src/core/validate';

// Made-up student and grades; only the row shapes follow the real portal.
const ME: [number, string] = [7, 'Test Student'];
const reg = (id: number, subject: string, sem: string, ch: number) => ({ student_id: ME, section_id: [id, subject + ' A'] as [number, string], subject_name: subject, semester_name: sem, credit_hr: ch });
const res = (subject: string, sem: string, ch: number, grade: string | false, pct: number) => ({ student_id: ME, subject_name_for_grade_book: subject, semester_name: sem, ch_rel: ch, weightage: pct, rel_grade: grade, result_uo_status_rel: 'Confirmed', section_name: 'A' });
const raw = (): Raw => ({
  rollNo: '2099-XYZ-01',
  registers: [reg(1, 'MA-101 Calculus', 'FALL 2025', 3), reg(2, 'PID-207L Workshop Practice (Model Making)', 'FALL 2025', 1), reg(3, 'MA-101 Calculus', 'SPRING 2026', 3), reg(4, 'EnE-308 Environment', 'FALL 2026', 2)],
  results: [res('MA-101 Calculus', 'Fall 2025', 3, 'B', 70), res('PID-207L Workshop Practice (Model Making)', 'Fall 2025', 1, 'A-', 81.5), res('MA-101 Calculus', 'Spring 2026', 3, 'C+ R', 62), res('EnE-308 Environment', 'Fall 2026', 2, false, 0)],
  assessments: [{ section_id: [4, ''], name: 'Quiz', weightage: 10, total_marks: 20 }, { section_id: [4, ''], name: 'quiz', weightage: 10, total_marks: 10 }, { section_id: [4, ''], name: 'Final', weightage: 80, total_marks: 100 }],
  heads: [{ id: 11, date: '2026-09-08', section_id: [4, ''] }, { id: 10, date: '2026-09-01', section_id: [4, ''] }],
  details: [{ student_id: ME, attendance_id: [11, ''], status: 'Absent' }, { student_id: ME, attendance_id: [10, ''], status: 'Present' }]
});

describe('reading the portal rows', () => {
  const s = buildRecords(raw(), new Date('2026-12-13T00:00:00Z'));
  it('splits codes, keeps brackets in titles, and normalises semesters', () => {
    expect(splitSubject('EnE-308L  Environmental Engineering')).toEqual({ code: 'EnE-308L', title: 'Environmental Engineering' });
    expect(splitSubject('no code here')).toBeNull();
    expect(semesterName('FALL 2026')).toBe('Fall 2026');
    expect(s.marks['Fall 2025|PID-207L'].title).toBe('Workshop Practice (Model Making)');
  });
  it('joins registrations and results for the same course and semester', () => {
    expect(Object.keys(s.marks)).toHaveLength(4);
    expect(s.marks['Fall 2025|MA-101']).toMatchObject({ section: 'A', credits: 3, finalPercent: 70, finalGrade: 'B', status: 'Confirmed' });
    expect(s.marks['Fall 2026|EnE-308']).toMatchObject({ credits: 2, finalPercent: null, finalGrade: null });
  });
  it('builds the transcript, leaving out courses with no grade yet', () => {
    expect(Object.keys(s.transcript)).toEqual(['Fall 2025', 'Spring 2026']);
    expect(s.transcript['Fall 2025'].sgpa).toBeCloseTo((3 * 3 + 3.7) / 4);
    // MA-101 repeated with a LOWER grade: the new grade still replaces the old one.
    expect(s.transcript['Spring 2026'].courses[0].grade).toBe('C+');
    expect(s.transcript['Spring 2026'].cgpa).toBeCloseTo((2.3 * 3 + 3.7) / 4);
  });
  it('gives repeated assessment names their own name, and sorts attendance by date', () => {
    expect(s.marks['Fall 2026|EnE-308'].assessments.map(a => a.name)).toEqual(['Quiz', 'quiz (2)', 'Final']);
    expect(s.attendance['Fall 2026|EnE-308'].entries).toEqual([{ date: '2026-09-01', presence: 'P' }, { date: '2026-09-08', presence: 'A' }]);
  });
  it('reports rows it cannot read instead of dropping them silently', () => {
    const r = raw(); r.registers.push(reg(9, 'Mystery', 'FALL 2026', 1)); r.details[0].status = 'Leave';
    expect(buildRecords(r).warnings).toEqual(['Could not read "Mystery" (FALL 2026).', 'Unknown attendance status "Leave".']);
  });
});

describe('fetching', () => {
  const data = raw();
  const tables: Record<string, unknown[]> = {
    'obe.core.register': data.registers, 'obe.core.result': data.results, 'obe.section.assessment': data.assessments,
    'obe.section.attendance.detail': data.details, 'obe.section.attendance': data.heads, 'res.users': [{ student_id: ME }], 'obe.core.student': [{ roll_no: '2099-XYZ-01' }]
  };
  const methods = new Set<string>();
  const rpc = (extra: unknown[] = []): Rpc => async (path, p: any) => {
    if (path === '/web/session/get_session_info') return { uid: 5 };
    methods.add(p.method);
    const rows = p.model === 'obe.core.register' ? [...data.registers, ...extra] : tables[p.model];
    return p.method === 'read' ? rows : rows.slice(p.kwargs.offset ?? 0, (p.kwargs.offset ?? 0) + p.kwargs.limit);
  };
  it("only ever reads, and drops other students' rows if the portal ignores a filter", async () => {
    const other = { ...data.registers[0], student_id: [8, 'Someone else'] as [number, string] };
    expect(await fetchRaw(rpc([other]))).toEqual({ ...data, ids: { uid: 5, student: 7, registers: [] } });
    expect([...methods].sort()).toEqual(['read', 'search_read']);
  });
  it('reads past the first page', async () => {
    expect((await fetchRaw(rpc(Array(700).fill(data.registers[0])))).registers).toHaveLength(704);
  });
  it('says so when the session has ended', async () => {
    await expect(fetchRaw(async () => ({ uid: false }))).rejects.toBeInstanceOf(SignedOut);
  });
});

describe('sums', () => {
  const s = buildRecords(raw());
  const now = s.marks['Fall 2026|EnE-308'];
  it('uses the portal result when there is one', () => {
    const m = marksSummary(s.marks['Fall 2025|PID-207L']);
    expect(m).toEqual({ covered: 100, earned: 81.5, percentSoFar: 81.5, finalGrade: 'A-' });
    expect(gradeOf(m)).toEqual({ grade: 'A-', final: true });
    expect(neededOnRemaining(m, 75)).toBeNull();
  });
  it("otherwise works from the student's own scores", () => {
    expect(gradeOf(marksSummary(now))).toBeNull();
    const m = marksSummary({ ...now, assessments: now.assessments.map((a, i) => ({ ...a, obtained: [15, 8, null][i] })) });
    expect(m).toMatchObject({ covered: 20, earned: 15.5, percentSoFar: 77.5 });
    expect(gradeOf(m)).toEqual({ grade: 'B+', final: false });
    expect(neededOnRemaining(m, 75)).toBeCloseTo((75 - 15.5) / 80 * 100);
  });
  it('keeps an A+ from the LMS as A+, worth the same as A, but never suggests one', () => {
    const r = raw(); r.results[0].rel_grade = 'A+'; r.results[2].rel_grade = 'A+ R';
    const t = buildRecords(r).transcript['Spring 2026'];
    expect([t.courses[0].grade, t.sgpa]).toEqual(['A+', 4]);
    expect(gradeOf({ covered: 100, earned: 98, percentSoFar: 98, finalGrade: null })).toEqual({ grade: 'A', final: false });
    expect(gpa([{ credits: 3, grade: 'A+' }, { credits: 3, grade: 'B' }])).toBe(3.5);
    expect(cleanSettings({ attendance: 75, target: 'A+' }).target).toBe('A');
  });
  it('works out classes you can miss at 75%', () => {
    const att = (p: number, a: number) => attendanceSummary({ code: '', title: '', section: '', semester: '', entries: [...Array(p).fill({ date: '', presence: 'P' }), ...Array(a).fill({ date: '', presence: 'A' })] });
    expect(att(12, 2)).toMatchObject({ held: 14, canMiss: 2, belowThreshold: false });       // 12/16 = 75%
    expect(att(6, 4)).toMatchObject({ percent: 60, belowThreshold: true, needToAttend: 6 }); // 12/16 = 75%
  });
  it('skips W, I and IP in the GPA', () => {
    expect(gpa([{ credits: 3, grade: 'A' }, { credits: 3, grade: 'W' }, { credits: 3, grade: 'I' }])).toBe(4);
    expect(cgpa(Object.values(s.transcript), [{ code: 'EnE-308', credits: 2, grade: 'A' }])).toBeCloseTo((2.3 * 3 + 3.7 + 8) / 6);
  });
});

describe('updates', () => {
  it('reports a new or changed result, but nothing on the first read or for another student', () => {
    const a = buildRecords(raw(), new Date(1));
    const r = raw(); r.results[0].rel_grade = 'B+'; r.results[3] = res('EnE-308 Environment', 'Fall 2026', 2, 'A', 88);
    const b = buildRecords(r, new Date(2));
    expect(diffResults(a, b).sort()).toEqual(['EnE-308 final grade: A (88%)', 'MA-101 grade changed from B to B+ (70%)']);
    expect(diffResults(null, b)).toEqual([]);
    expect(diffResults({ ...a, student: { rollNo: 'other' } }, b)).toEqual([]);
    expect(newer(b, a)).toBe(b);
  });
});
