import type { AttendanceSummary } from '../../core/records/calc';

export type Tone = 'good' | 'warn' | 'bad';
export interface Status { tone: Tone; label: string; detail: string }

/** Attendance state. Always said in words, never colour alone. */
export function attendanceStatus(s: AttendanceSummary, limit: number): Status {
  if (s.belowThreshold) return { tone: 'bad', label: 'Below limit', detail: s.needToAttend === 1 ? `Attend the next class to reach ${limit}%` : `Attend the next ${s.needToAttend} classes in a row to reach ${limit}%` };
  if (s.canMiss === 0) return { tone: 'warn', label: 'At limit', detail: "Don't miss the next class" };
  if (s.canMiss === 1) return { tone: 'warn', label: 'Close', detail: 'You can miss 1 more class' };
  return { tone: 'good', label: 'Safe', detail: `You can miss ${s.canMiss} more classes` };
}

export const isLab = (code: string, title: string) => /\dL$/i.test(code) || /\blab\b/i.test(title);
export const fmt = (x: number | null | undefined, d = 1) => (x == null ? '–' : String(Math.round(x * 10 ** d) / 10 ** d));
export const signed = (x: number, d = 1) => (x >= 0 ? '+' : '−') + fmt(Math.abs(x), d);
