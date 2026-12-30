/**
 * The app's copy of the student's UET records.
 * Source 1: the Chrome extension (via the bridge script, window.postMessage on this origin).
 * Source 2: a file exported from the extension (for phones, where Chrome has no extensions).
 * Source 3: what the student types in: scores per assessment and classes, which the LMS does not give them.
 * One student is shown at a time, by registration number; others who used this browser are kept aside.
 * Saved in localStorage so the records open offline and when the LMS is down.
 */
import { newer } from '../../core/records/merge';
import { sameRoll, type Profile } from '../../core/records/person';
import type { FeeItem } from '../../core/records/fees';
import { cleanSettings, isMineData, isOthers, isProfile, isRecords, type Mine, type Others } from '../../core/validate';
import { keyOf, type Assessment, type AttendanceEntry, type CourseMarks, type Presence, type RecordsStore } from '../../core/records/types';

const APP = 'uet-records-app', EXT = 'uet-records-ext';
const KEY = 'uet.records', SETTINGS = 'uet.settings', MINE = 'uet.mine', PROFILE = 'uet.profile', OTHERS = 'uet.others';

/** Anything damaged in storage reads as null, so it can never stop the app from opening. */
export function read<T>(k: string, ok: (v: unknown) => v is T): T | null { try { const v = JSON.parse(localStorage.getItem(k) ?? 'null'); return ok(v) ? v : null; } catch { return null; } }
export function write(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); rec.full = false; } catch { rec.full = true; } }

const people = $state<{ profile: Profile | null; others: Others }>({ profile: read(PROFILE, isProfile), others: read(OTHERS, isOthers) ?? {} });
export const rec = $state({
  store: read(KEY, isRecords),
  /** Whose app this is. null until they have said so on the first screen. */
  get profile() { return people.profile; },
  get others() { return people.others; },
  /** Fees read by the extension; undefined when it has read none. */
  get fees() { return this.store?.fees; },
  get rollNo(): string { return people.profile?.rollNo ?? this.store?.student.rollNo ?? ''; },
  changes: [] as string[],
  extension: '' as string, // extension version when connected
  full: false, // the last save did not fit in this browser's storage
});

export const settings = $state(cleanSettings(read(SETTINGS, (v): v is unknown => true)));
/** Clamps first: an emptied box or 100% would make "classes you can miss" meaningless. */
export function saveSettings() { Object.assign(settings, cleanSettings($state.snapshot(settings))); write(SETTINGS, $state.snapshot(settings)); }

/* ---- typed in by the student, kept per roll number ---- */
const mine = $state((read(MINE, isMineData) ?? { scores: {}, classes: {} }) as Mine & { scores: Record<string, Assessment[]>; classes: Record<string, AttendanceEntry[]> });
const saveMine = () => write(MINE, $state.snapshot(mine));
const myKey = (c: { semester: string; code: string }) => rec.rollNo + '|' + keyOf(c);
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** The LMS's assessments with the student's scores filled in, then the ones they added. */
export function withScores(m: CourseMarks): CourseMarks {
  const own = mine.scores[myKey(m)] ?? [];
  const portal = m.assessments.map(a => ({ ...a, obtained: own.find(o => same(o.name, a.name))?.obtained ?? null }));
  return { ...m, assessments: [...portal, ...own.filter(o => o.own && !m.assessments.some(a => same(a.name, o.name)))] };
}
/** Adds or replaces one score; null removes it. */
export function setScore(c: { semester: string; code: string }, name: string, a: Assessment | null) {
  const k = myKey(c), list = mine.scores[k] ?? [];
  const at = list.findIndex(o => same(o.name, name));
  mine.scores[k] = at < 0 ? (a ? [...list, a] : list) : list.flatMap((o, i) => (i !== at ? [o] : a ? [a] : []));
  saveMine();
}
export const myClasses = (c: { semester: string; code: string }) => mine.classes[myKey(c)] ?? [];
/** The portal's classes plus the ones the student logged. Once the teacher posts a day, the portal's entries replace the student's. */
export function allClasses(c: { semester: string; code: string }): AttendanceEntry[] {
  const portal = rec.store?.attendance[keyOf(c)]?.entries ?? [], posted = new Set(portal.map(e => e.date));
  return [...portal, ...myClasses(c).filter(e => !posted.has(e.date))].sort((a, b) => a.date.localeCompare(b.date));
}
export function logClass(c: { semester: string; code: string }, presence: Presence, date: string) {
  mine.classes[myKey(c)] = [...myClasses(c), { date, presence, own: true }];
  saveMine();
}
export function undoClass(c: { semester: string; code: string }) { mine.classes[myKey(c)] = myClasses(c).slice(0, -1); saveMine(); }

/* ---- challans the student typed in ---- */
export const ownFees = (): FeeItem[] => mine.fees?.[rec.rollNo] ?? [];
export function saveFee(f: FeeItem) {
  const list = mine.fees?.[rec.rollNo] ?? [], at = list.findIndex(x => x.key === f.key);
  mine.fees = { ...mine.fees, [rec.rollNo]: at < 0 ? [f, ...list] : list.map((x, i) => (i === at ? f : x)) };
  saveMine();
}
export function removeFee(key: string) { mine.fees = { ...mine.fees, [rec.rollNo]: (mine.fees?.[rec.rollNo] ?? []).filter(f => f.key !== key) }; saveMine(); }

function accept(store: RecordsStore | null, chosen = false): boolean {
  if (!isRecords(store)) return false;
  const roll = store.student.rollNo, me = people.profile;
  if (me && !sameRoll(me.rollNo, roll)) {
    // Another student's records: kept under their number, and shown only when they were picked on purpose.
    const k = known(roll) ?? roll, had = people.others[k];
    if (newer(($state.snapshot(had?.records) ?? null) as RecordsStore | null, store) === store) people.others[k] = { ...had, name: had?.name ?? '', records: store };
    write(OTHERS, $state.snapshot(people.others));
    if (chosen) showStudent(k);
    return true;
  }
  const switching = chosen && !!rec.store && !sameRoll(rec.store.student.rollNo, roll);
  if (!switching && newer($state.snapshot(rec.store) as RecordsStore | null, store) !== store) return false;
  if (me && me.rollNo !== roll) { onRename.forEach(f => f(me.rollNo, roll)); me.rollNo = roll; } // the LMS's own spelling of the number
  rec.store = store;
  keep();
  return true;
}

/* ---- whose records are shown ---- */
/** Called with (from, to) when what is saved under one number moves to another. */
export const onRename: ((from: string, to: string) => void)[] = [(from, to) => {
  for (const part of [mine.scores, mine.classes] as Record<string, unknown[]>[]) for (const k of Object.keys(part)) if (k.startsWith(from + '|')) { part[to + k.slice(from.length)] ??= part[k]; delete part[k]; }
  if (mine.fees?.[from]) { mine.fees[to] ??= mine.fees[from]; delete mine.fees[from]; }
  saveMine();
}];
const keep = () => { write(PROFILE, $state.snapshot(people.profile)); write(OTHERS, $state.snapshot(people.others)); if (rec.store) write(KEY, $state.snapshot(rec.store)); else localStorage.removeItem(KEY); };
const known = (rollNo: string) => Object.keys(people.others).find(k => sameRoll(k, rollNo));

/** Sets the name, and opens whatever this browser has for the number. */
export function setProfile(name: string, rollNo: string) {
  const was = rec.rollNo, aside = known(rollNo), kept = aside ? { ...people.others[aside] } : null;
  let { name: _n, rollNo: _r, ...more } = people.profile ?? {} as Partial<Profile>; // photo, program, target and the like go with the student
  if (was && sameRoll(was, rollNo)) rollNo = was;
  else if (was && !rec.store && !aside) onRename.forEach(f => f(was, rollNo)); // nothing from the LMS yet: a corrected number, not another student
  else {
    if (was) people.others[was] = { name: people.profile?.name ?? '', records: $state.snapshot(rec.store) as RecordsStore | null, ...more };
    const { name: _a, records: _b, ...theirs } = kept ?? {} as Partial<Others[string]>;
    more = theirs;
    rec.store = aside ? $state.snapshot(people.others[aside].records) as RecordsStore | null : null;
    rec.changes = [];
    if (aside) { rollNo = aside; delete people.others[aside]; }
  }
  people.profile = { name: name.trim() || kept?.name || '', rollNo, ...more };
  keep();
  ask();
}
export function setDetails(d: Partial<Omit<Profile, 'rollNo'>>) { if (people.profile) { Object.assign(people.profile, d); keep(); } }
export const showStudent = (rollNo: string) => setProfile(people.others[rollNo]?.name ?? '', rollNo);

export function connect() {
  window.addEventListener('message', e => {
    if (e.source !== window || e.origin !== location.origin || e.data?.source !== EXT) return;
    if (e.data.type === 'hello') { rec.extension = e.data.version; ask(); }
    if (e.data.type === 'records') { accept(e.data.store); rec.changes = e.data.store && sameRoll(e.data.store.student?.rollNo ?? '', rec.rollNo) ? e.data.changes ?? [] : []; }
  });
  ask(); // in case the bridge said hello before we listened
}
const ask = () => window.postMessage({ source: APP, type: 'records:get' }, location.origin);

/** The extension reminds about exams too, so it is told when they change. */
export const tellExams = (items: unknown[]) => { if (rec.extension) window.postMessage({ source: APP, type: 'exams:set', items }, location.origin); };

export function ackChanges() {
  rec.changes = [];
  window.postMessage({ source: APP, type: 'records:ack' }, location.origin);
}

/** A file from the extension. Returns what happened, in words. */
export function importRecords(s: unknown): string {
  if (!isRecords(s)) return 'That file is not a UET Records export.';
  return accept(s, true) ? `Records for ${s.student.rollNo} opened.` : 'This app already has a newer copy of your records.';
}

export function forget() { rec.store = null; localStorage.removeItem(KEY); }
