/** The student's timetable, saved in this browser per roll number and semester. */
import { isFor } from '../../core/timetable/match';
import { codeKey, examKey, type ClassCourse, type Exam, type Plan } from '../../core/timetable/types';
import { mergePlan } from '../../core/timetable/plan';
import { isPlans } from '../../core/validate';
import { termOn } from '../../core/records/person';
import { onRename, rec, read, write } from '../records/state.svelte';
import { ui } from '../ui.svelte';

const KEY = 'uet.timetable', NOBODY = '|'; // NOBODY: made before the app knew the student
const EMPTY: Plan = { courses: [], exams: [] };
const plans = $state<Record<string, Plan>>(read(KEY, isPlans) ?? {});

/** A clock for "now" and "next", refreshed every half minute. */
export const time = $state({ now: new Date() });
setInterval(() => { time.now = new Date(); }, 30_000);

class Timetable {
  get semester(): string { return ui.semesters[0] ?? (rec.rollNo ? termOn(time.now) : ''); }
  private get key(): string { return rec.rollNo ? rec.rollNo + '|' + this.semester : NOBODY; }
  get plan(): Plan { return plans[this.key] ?? EMPTY; }
  get courses(): ClassCourse[] { return this.plan.courses; }
  get exams(): Exam[] { return this.plan.exams; }

  /** This semester's LMS courses that have no class times yet. */
  get untimed() { return this.missing(this.courses.filter(c => c.slots.length)); }
  get unexamined() { return this.missing(this.exams); }
  /** Every course the student is known to take, for matching an imported sheet. */
  get mine() { return ui.coursesOf(this.semester).map(({ code, title, section }) => ({ code, title, section })).concat(this.missing(ui.coursesOf(this.semester), this.courses)); }
  private missing(have: { code: string; title: string }[], from: { code: string; title: string; section: string }[] = ui.coursesOf(this.semester)) {
    return from.filter(c => !have.some(h => isFor(h, c)));
  }

  private save(plan: Plan) { plans[this.key] = plan; write(KEY, $state.snapshot(plans)); }

  /** Moves a timetable to the student and semester it belongs to: one made before the app knew the student, or one filed
   *  under the calendar's semester before the LMS records named the real one. */
  adopt() {
    if (this.key === NOBODY) return;
    const guess = ui.semesters.length ? Object.keys(plans).filter(k => k.startsWith(rec.rollNo + '|') && k !== this.key && !ui.semesters.includes(k.slice(rec.rollNo.length + 1))) : [];
    for (const k of [NOBODY, ...guess]) {
      const loose = plans[k];
      if (!loose) continue;
      const merged = mergePlan(loose, this.plan).plan;
      delete plans[k];
      this.save(merged);
    }
  }

  /** was: the code before editing, when an existing course was opened. */
  saveCourse(c: ClassCourse, was = '') {
    const at = this.courses.findIndex(x => codeKey(x.code) === codeKey(was));
    this.save({ ...this.plan, courses: at < 0 ? [...this.courses, c] : this.courses.map((x, i) => (i === at ? c : x)) });
  }
  hasCourse = (code: string) => this.courses.some(c => codeKey(c.code) === codeKey(code));
  removeCourse(code: string) { this.save({ ...this.plan, courses: this.courses.filter(c => codeKey(c.code) !== codeKey(code)) }); }

  saveExam(e: Exam, was: Exam | null = null) {
    const at = was ? this.exams.findIndex(x => examKey(x) === examKey(was)) : -1;
    this.save({ ...this.plan, exams: at < 0 ? [...this.exams, e] : this.exams.map((x, i) => (i === at ? e : x)) });
  }
  hasExam = (e: Exam) => this.exams.some(x => examKey(x) === examKey(e));
  removeExam(e: Exam) { this.save({ ...this.plan, exams: this.exams.filter(x => examKey(x) !== examKey(e)) }); }

  preview = (add: Plan) => mergePlan(this.plan, add);
  apply(plan: Plan) { this.save(plan); }
}
export const tt = new Timetable();
onRename.push((from, to) => {
  for (const k of Object.keys(plans)) if (k.startsWith(from + '|')) { plans[to + k.slice(from.length)] ??= plans[k]; delete plans[k]; }
  write(KEY, $state.snapshot(plans));
});

export function download(name: string, data: Blob | string, type = 'text/csv;charset=utf-8') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(typeof data === 'string' ? new Blob(['\uFEFF' + data], { type }) : data);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
