/** Who is using the app: a name and a UET registration number such as 2023-CRP-01. */
export interface Profile { name: string; rollNo: string; photo?: string; /** For the printed record. */ program?: string; father?: string; /** The CGPA to finish with, and the credit hours of the whole degree when the student set them. */ aim?: number; hours?: number }

/** Only a small picture held in the data itself: never an address, which would be fetched when shown. */
export const isPhoto = (s: unknown): s is string => typeof s === 'string' && s.length < 200_000 && /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s);

/** Tidies what was typed ("2023 crp 21", "2023crp21"). null when it is not a registration number. */
export function readRoll(typed: string): string | null {
  const t = typed.trim().toUpperCase();
  const m = t.match(/^(20\d\d)[\s\-/.]*([A-Z]{1,6})[\s\-/.]*(\d{1,4})$/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  const long = t.replace(/[\s.]+/g, '-'); // e.g. a master's number with more parts
  return /^20\d\d(-[A-Z0-9/]{1,8}){2,4}$/.test(long) ? long : null;
}
/** 2023-CRP-1 and 2023-crp-01 are the same student. */
export const sameRoll = (a: string, b: string) => { const k = (s: string) => s.toUpperCase().replace(/\b0+(?=\d)/g, ''); return k(a) === k(b); };

export const departmentOf = (rollNo: string) => rollNo.match(/^20\d\d-([A-Z]{1,6})\b/i)?.[1].toUpperCase() ?? '';
/** The running semester by the calendar, until the LMS records say. End-term exams of the fall run into January. */
export function termOn(d: Date): string {
  const m = d.getMonth(), y = d.getFullYear();
  return m === 0 ? `Fall ${y - 1}` : m < 7 ? `Spring ${y}` : `Fall ${y}`;
}
