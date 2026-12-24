/** The student's weekly classes and exams. Courses are told apart by code, never by name. */

export interface Slot {
  day: number;   // 0 = Monday … 6 = Sunday
  start: number; // minutes after midnight
  end: number;
  room: string;
}

export interface ClassCourse {
  code: string;
  title: string;
  section: string;
  teacher: string;
  slots: Slot[];
}

export interface Exam {
  code: string;
  title: string;
  /** Empty when the sheet lists one paper for every section. */
  section: string;
  /** "Mid", "Final", "Quiz"… A course can have one exam of each kind. */
  kind: string;
  date: string; // ISO yyyy-mm-dd
  start: number;
  end: number;
  room: string;
}

export interface Plan { courses: ClassCourse[]; exams: Exam[] }

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** "EnE-308L", "ene 308l" and "ENE308L" are the same course. */
export const codeKey = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, '');
export const examKey = (e: Pick<Exam, 'code' | 'kind'>) => codeKey(e.code) + '|' + e.kind.trim().toLowerCase();
