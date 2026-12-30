/** Student records read from UET's LMS (lms.uet.edu.pk, Odoo).
 *  Everything is keyed on semester + course CODE, never on course name. */

import type { Fees } from './fees';
import type { Pair } from './portal';
import type { Survey } from './surveys';

export interface Assessment {
  name: string;
  weightage: number | null;
  total: number | null;
  /** The portal does not show students their score per assessment, so this is what the student typed in. */
  obtained: number | null;
  /** Added by the student, not from the portal. */
  own?: boolean;
}

export interface CourseMarks {
  code: string;
  title: string;
  section: string;
  semester: string;
  credits: number | null;
  assessments: Assessment[];
  /** Final result, once the portal has one. */
  finalPercent: number | null;
  finalGrade: string | null;
  /** "Provisional" or "Confirmed". */
  status: string;
}

export type Presence = 'P' | 'A';

export interface AttendanceEntry {
  date: string; // ISO yyyy-mm-dd
  presence: Presence;
  /** Logged by the student, not from the portal. */
  own?: boolean;
}

export interface CourseAttendance {
  code: string;
  title: string;
  section: string;
  semester: string;
  entries: AttendanceEntry[];
}

export interface TranscriptCourse {
  code: string;
  title: string;
  credits: number | null;
  grade: string;
  percent: number | null;
  status: string;
}

/** sgpa and cgpa are worked out from the grades; the portal only prints them on a requested grade book. */
export interface TranscriptSemester {
  semester: string;
  courses: TranscriptCourse[];
  sgpa: number | null;
  cgpa: number | null;
  creditsEarned: number;
}

/** One complete read of the portal. */
export interface RecordsStore {
  schema: 2;
  student: { rollNo: string };
  updatedAt: string; // ISO timestamp
  /** key: SEMESTER|CODE */
  marks: Record<string, CourseMarks>;
  attendance: Record<string, CourseAttendance>;
  /** key: semester name */
  transcript: Record<string, TranscriptSemester>;
  /** Missing in copies made before version 1.1 of the extension, and when the LMS shows no fee page. */
  fees?: Fees;
  /** The other Dues Management pages, under the LMS's own labels. */
  dues?: { profile?: Pair[]; summary?: Pair[][]; scholarships?: Pair[][]; requests?: Pair[][] };
  surveys?: Survey[];
  /** Things the reader could not interpret; shown in the app so bugs are visible. */
  warnings: string[];
}

export const keyOf = (c: { semester: string; code: string }) => c.semester + '|' + c.code;
