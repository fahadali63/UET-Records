/**
 * The app's copy of the student's UET records.
 * Source 1: the Chrome extension (via the bridge script, window.postMessage on this origin).
 * Source 2: a file exported from the extension (for phones, where Chrome has no extensions).
 * Source 3: what the student types in: scores per assessment and classes, which the LMS does not give them.
 * Saved in localStorage so the records open offline and when the LMS is down.
 */
import { newer } from '../../core/records/merge';
import { cleanSettings, isMineData, isRecords, type Mine } from '../../core/validate';
import { keyOf, type Assessment, type AttendanceEntry, type CourseMarks, type Presence, type RecordsStore } from '../../core/records/types';

const APP = 'uet-records-app', EXT = 'uet-records-ext';
const KEY = 'uet.records', SETTINGS = 'uet.settings', MINE = 'uet.mine';

/** Anything damaged in storage reads as null, so it can never stop the app from opening. */
export function read<T>(k: string, ok: (v: unknown) => v is T): T | null { try { const v = JSON.parse(localStorage.getItem(k) ?? 'null'); return ok(v) ? v : null; } catch { return null; } }
export function write(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); rec.full = false; } catch { rec.full = true; } }

export const rec = $state({
  store: read(KEY, isRecords),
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
const myKey = (c: { semester: string; code: string }) => (rec.store?.student.rollNo ?? '') + '|' + keyOf(c);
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

function accept(store: RecordsStore | null, chosen = false): boolean {
  if (!isRecords(store)) return false;
  // A file the student picked for another roll number is a deliberate switch, whatever its age.
  const switching = chosen && rec.store?.student.rollNo !== store.student.rollNo;
  if (!switching && newer($state.snapshot(rec.store) as RecordsStore | null, store) !== store) return false;
  rec.store = store;
  write(KEY, store);
  return true;
}

export function connect() {
  window.addEventListener('message', e => {
    if (e.source !== window || e.origin !== location.origin || e.data?.source !== EXT) return;
    if (e.data.type === 'hello') { rec.extension = e.data.version; ask(); }
    if (e.data.type === 'records') { accept(e.data.store); rec.changes = e.data.changes ?? []; }
  });
  ask(); // in case the bridge said hello before we listened
}
const ask = () => window.postMessage({ source: APP, type: 'records:get' }, location.origin);

export function ackChanges() {
  rec.changes = [];
  window.postMessage({ source: APP, type: 'records:ack' }, location.origin);
}

export async function importFile(f: File): Promise<string> {
  try {
    const s = JSON.parse(await f.text());
    if (!isRecords(s)) return 'That file is not a UET Records export.';
    return accept(s, true) ? 'Records imported.' : 'This app already has a newer copy of your records.';
  } catch { return 'Could not read that file.'; }
}

export function forget() { rec.store = null; localStorage.removeItem(KEY); }
