/** Checks files before they replace saved data, so a damaged file can never break the app. */
import type { RecordsStore } from './records/types';
import { isChallanLink, type FeeItem } from './records/fees';
import { isPhoto, type Profile } from './records/person';
import type { Plan } from './timetable/types';

type Obj = Record<string, any>;
const obj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const all = (v: unknown, ok: (x: any) => boolean) => Array.isArray(v) && v.every(ok);
const each = (v: unknown, ok: (x: any) => boolean) => obj(v) && Object.values(v).every(ok);
const str = (v: unknown) => typeof v === 'string';
const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
const maybe = (v: unknown) => v === null || num(v);

const assessment = (a: any) => obj(a) && str(a.name) && maybe(a.weightage) && maybe(a.total) && maybe(a.obtained);
const entry = (e: any) => obj(e) && str(e.date) && (e.presence === 'P' || e.presence === 'A');
const course = (c: any) => obj(c) && str(c.code) && str(c.title) && str(c.section) && str(c.semester);

const pair = (m: any) => Array.isArray(m) && m.length === 2 && m.every(str);
export const isFee = (f: any): f is FeeItem => obj(f) && [f.key, f.title, f.no, f.semester, f.dueDate, f.paidDate, f.status].every(str) && [f.amount, f.paid, f.due].every(maybe) &&
  all(f.parts, p => obj(p) && str(p.title) && maybe(p.amount)) && all(f.more, pair) && (f.link === undefined || isChallanLink(f.link));
const survey = (s: any) => obj(s) && [s.key, s.subject, s.code, s.title, s.teacher, s.semester, s.state, s.status, s.until].every(str) && all(s.more, pair);
const dues = (d: any) => obj(d) && (d.profile === undefined || all(d.profile, pair)) && [d.summary, d.scholarships, d.requests].every(l => l === undefined || all(l, r => all(r, pair)));

export const isRecords = (s: any): s is RecordsStore =>
  obj(s) && s.schema === 2 && obj(s.student) && str(s.student.rollNo) && str(s.updatedAt) && !isNaN(Date.parse(s.updatedAt)) && all(s.warnings, str) &&
  (s.fees === undefined || (obj(s.fees) && str(s.fees.readAt) && all(s.fees.items, isFee))) && (s.dues === undefined || dues(s.dues)) && (s.surveys === undefined || all(s.surveys, survey)) &&
  each(s.marks, c => course(c) && maybe(c.credits) && maybe(c.finalPercent) && (c.finalGrade === null || str(c.finalGrade)) && str(c.status) && all(c.assessments, assessment)) &&
  each(s.attendance, c => course(c) && all(c.entries, entry)) &&
  each(s.transcript, t => obj(t) && str(t.semester) && maybe(t.sgpa) && maybe(t.cgpa) && num(t.creditsEarned) &&
    all(t.courses, c => obj(c) && str(c.code) && str(c.title) && str(c.grade) && str(c.status) && maybe(c.credits) && maybe(c.percent)));

const extras = (x: Obj) => (x.photo === undefined || isPhoto(x.photo)) && [x.program, x.father].every(v => v === undefined || str(v)) && [x.aim, x.hours].every(v => v === undefined || num(v));
export const isProfile = (p: any): p is Profile => obj(p) && str(p.name) && str(p.rollNo) && !!p.rollNo && extras(p);
/** Other students who use the same browser, by registration number. */
export type Others = Record<string, { name: string; records: RecordsStore | null } & Omit<Profile, 'rollNo'>>;
export const isOthers = (o: any): o is Others => each(o, x => obj(x) && str(x.name) && extras(x) && (x.records === null || isRecords(x.records)));

export interface Mine { scores: Record<string, any[]>; classes: Record<string, any[]>; fees?: Record<string, FeeItem[]> }
export const isMineData = (m: any): m is Mine => obj(m) && each(m.scores, l => all(l, assessment)) && each(m.classes, l => all(l, entry)) && (m.fees === undefined || each(m.fees, l => all(l, isFee)));

const times = (x: Obj) => num(x.start) && num(x.end) && x.start >= 0 && x.end > x.start && str(x.room);
export const isPlan = (p: any): p is Plan => obj(p) &&
  all(p.courses, c => obj(c) && [c.code, c.title, c.section, c.teacher].every(str) && all(c.slots, s => obj(s) && Number.isInteger(s.day) && s.day >= 0 && s.day < 7 && times(s))) &&
  all(p.exams, e => obj(e) && [e.code, e.title, e.section, e.kind].every(str) && /^\d{4}-\d{2}-\d{2}$/.test(e.date) && times(e));
export const isPlans = (p: any): p is Record<string, Plan> => each(p, isPlan);

export interface Settings { attendance: number; target: string }
export function cleanSettings(s: any): Settings {
  const a = Number(obj(s) ? s.attendance : NaN);
  return { attendance: a >= 1 ? Math.min(99, Math.max(50, Math.round(a))) : 75, target: obj(s) && str(s.target) ? (s.target === 'A+' ? 'A' : s.target) : 'B+' };
}
