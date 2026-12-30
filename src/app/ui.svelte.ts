import { rec, allClasses, withScores } from './records/state.svelte';
import { sortSemesters } from '../core/records/calc';
import { keyOf, type CourseAttendance, type CourseMarks } from '../core/records/types';

export type Page = 'overview' | 'marks' | 'attendance' | 'gpa' | 'dmc' | 'fees' | 'surveys' | 'requests' | 'timetable' | 'exams' | 'updates' | 'settings' | 'help';
const PAGES: Page[] = ['overview', 'marks', 'attendance', 'gpa', 'dmc', 'fees', 'surveys', 'requests', 'timetable', 'exams', 'updates', 'settings', 'help'];

export interface Course { code: string; title: string; section: string; semester: string; marks: CourseMarks; attendance?: CourseAttendance }

class Ui {
  page = $state<Page>(fromHash());
  query = $state('');
  chosenSemester = $state('');
  focusCode = $state(''); // course opened from the overview / sidebar
  menuOpen = $state(false);

  /** Newest first. */
  get semesters(): string[] {
    const names = new Set(Object.values(rec.store?.marks ?? {}).map(x => x.semester));
    return sortSemesters([...names].map(semester => ({ semester }))).reverse().map(x => x.semester);
  }
  get semester(): string { return this.semesters.includes(this.chosenSemester) ? this.chosenSemester : this.semesters[0] ?? ''; }

  /** One semester's courses, with the student's own scores and classes added in. */
  coursesOf(sem: string): Course[] {
    const s = rec.store;
    if (!s) return [];
    return Object.values(s.marks).filter(m => m.semester === sem).map(m => {
      const { code, title, section, semester } = m;
      const entries = allClasses(m);
      return { code, title, section, semester, marks: withScores(m), attendance: entries.length ? { code, title, section, semester, entries } : undefined };
    }).sort((a, b) => a.code.localeCompare(b.code));
  }
  get courses(): Course[] { return this.coursesOf(this.semester); }
  /** Courses matching the search box (code, title or section). */
  get shown(): Course[] {
    const q = this.query.trim().toLowerCase();
    if (!q) return this.courses;
    return this.courses.filter(c => [c.code, c.title, c.section].some(v => v.toLowerCase().includes(q)));
  }

  go(p: Page, code = '') {
    // A result can belong to an earlier semester than the one on screen.
    if (code && !this.courses.some(c => c.code === code)) this.chosenSemester = this.semesters.find(s => rec.store?.marks[keyOf({ semester: s, code })]) ?? '';
    this.page = p; this.focusCode = code; this.menuOpen = false;
    if (location.hash !== '#' + p) history.pushState(null, '', '#' + p);
    if (code) requestAnimationFrame(() => document.getElementById('c-' + code)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    else scrollTo({ top: 0 }); // each page opens at its large title
  }
}

function fromHash(): Page {
  const h = location.hash.slice(1);
  return (PAGES as string[]).includes(h) ? (h as Page) : 'overview';
}

export const ui = new Ui();
addEventListener('popstate', () => { ui.page = fromHash(); });
