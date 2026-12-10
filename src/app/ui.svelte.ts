import { rec } from './records/state.svelte';
import { sortSemesters } from '../core/records/calc';
import { nameOf } from './records/names';
import type { CourseAttendance, CourseMarks } from '../core/records/types';

export type Page = 'overview' | 'marks' | 'attendance' | 'gpa' | 'timetable' | 'exams' | 'updates' | 'settings' | 'help';
const PAGES: Page[] = ['overview', 'marks', 'attendance', 'gpa', 'timetable', 'exams', 'updates', 'settings', 'help'];

export interface Course { code: string; title: string; section: string; marks?: CourseMarks; attendance?: CourseAttendance }

class Ui {
  page = $state<Page>(fromHash());
  query = $state('');
  chosenSemester = $state('');
  focusCode = $state(''); // course opened from the overview / sidebar
  menuOpen = $state(false);

  get semesters(): string[] {
    const s = rec.store;
    if (!s) return [];
    const names = new Set([...Object.values(s.marks), ...Object.values(s.attendance)].map(x => x.semester));
    return sortSemesters([...names].map(semester => ({ semester }))).reverse().map(x => x.semester);
  }
  get semester(): string { return this.semesters.includes(this.chosenSemester) ? this.chosenSemester : this.semesters[0] ?? ''; }

  /** This semester's courses, keyed by code, with marks and attendance joined. */
  get courses(): Course[] {
    const s = rec.store, sem = this.semester;
    if (!s) return [];
    const map = new Map<string, Course>();
    const add = (x: CourseMarks | CourseAttendance) => {
      const c = map.get(x.code) ?? { code: x.code, ...nameOf(x) };
      if (!c.section) c.section = nameOf(x).section;
      map.set(x.code, c);
      return c;
    };
    for (const m of Object.values(s.marks)) if (m.semester === sem) add(m).marks = m;
    for (const a of Object.values(s.attendance)) if (a.semester === sem) add(a).attendance = a;
    return [...map.values()].sort((a, b) => a.code.localeCompare(b.code));
  }
  /** Courses matching the search box (code, title or section). */
  get shown(): Course[] {
    const q = this.query.trim().toLowerCase();
    if (!q) return this.courses;
    return this.courses.filter(c => [c.code, c.title, c.section].some(v => v.toLowerCase().includes(q)));
  }

  go(p: Page, code = '') {
    this.page = p; this.focusCode = code; this.menuOpen = false;
    if (location.hash !== '#' + p) history.pushState(null, '', '#' + p);
    if (code) requestAnimationFrame(() => document.getElementById('c-' + code)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }
}

function fromHash(): Page {
  const h = location.hash.slice(1);
  if (h === 'records') return 'overview'; // old links
  return (PAGES as string[]).includes(h) ? (h as Page) : 'overview';
}

export const ui = new Ui();
addEventListener('popstate', () => { ui.page = fromHash(); });
