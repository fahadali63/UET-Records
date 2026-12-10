/** Student records captured from the Flex portal (flexstudent.nu.edu.pk).
 *  Everything is keyed on course CODE (+ semester), never on course name. */

export type PageKind = 'marks' | 'attendance' | 'transcript' | 'unknown';

export interface Assessment {
  /** Category as Flex groups it: "Assignment", "Quiz", "Sessional-I", "Final Exam", ... */
  category: string;
  /** Item label within the category ("Quiz 1", "#1"), may be empty. */
  name: string;
  weightage: number | null;
  obtained: number | null;
  total: number | null;
  average: number | null;
  stdDev: number | null;
  min: number | null;
  max: number | null;
  /** Row is a category/grand total line, not a single item. */
  isTotal: boolean;
}

export interface CourseMarks {
  code: string;
  title: string;
  section?: string;
  semester: string;
  assessments: Assessment[];
}

export type Presence = 'P' | 'A' | 'L' | '?';

export interface AttendanceEntry {
  date: string; // ISO yyyy-mm-dd when parseable, else raw text
  duration: number | null; // hours
  presence: Presence;
}

export interface CourseAttendance {
  code: string;
  title: string;
  section?: string;
  semester: string;
  entries: AttendanceEntry[];
  /** Percentage as shown by Flex, if the page prints one. */
  shownPercent: number | null;
}

export interface TranscriptCourse {
  code: string;
  title: string;
  section: string;
  credits: number | null;
  grade: string;
  points: number | null;
}

export interface TranscriptSemester {
  semester: string;
  courses: TranscriptCourse[];
  sgpa: number | null;
  cgpa: number | null;
  creditsAttempted: number | null;
  creditsEarned: number | null;
}

export interface PageCapture {
  kind: PageKind;
  url: string;
  capturedAt: string; // ISO timestamp
  marks: CourseMarks[];
  attendance: CourseAttendance[];
  transcript: TranscriptSemester[];
  /** Things the reader could not interpret; shown in the app so bugs are visible. */
  warnings: string[];
}

export interface RecordsStore {
  schema: 1;
  student: { rollNo: string; name: string };
  updatedAt: string;
  /** key: SEMESTER|CODE */
  marks: Record<string, CourseMarks & { capturedAt: string }>;
  attendance: Record<string, CourseAttendance & { capturedAt: string }>;
  /** key: semester name */
  transcript: Record<string, TranscriptSemester & { capturedAt: string }>;
  /** Last few captures that produced warnings, with raw HTML for debugging the reader. */
  debug: { url: string; capturedAt: string; warnings: string[]; html: string }[];
}

export const emptyStore = (): RecordsStore => ({
  schema: 1,
  student: { rollNo: '', name: '' },
  updatedAt: '',
  marks: {},
  attendance: {},
  transcript: {},
  debug: []
});
