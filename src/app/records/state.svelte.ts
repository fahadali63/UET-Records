/**
 * The app's copy of the student's UET records.
 * Source 1: the Chrome extension (via the bridge script, window.postMessage on this origin).
 * Source 2: a file exported from the extension (for phones, where Chrome has no extensions).
 * Source 3: what the student types in: scores per assessment and classes, which the LMS does not give them.
 * Saved in localStorage so the records open offline and when the LMS is down.
 */
import { newer } from '../../core/records/merge';
import { keyOf, type Assessment, type AttendanceEntry, type CourseMarks, type Presence, type RecordsStore } from '../../core/records/types';

const APP = 'uet-records-app', EXT = 'uet-records-ext';
const KEY = 'uet.records', SETTINGS = 'uet.settings', MINE = 'uet.mine';

function read<T>(k: string, d: T): T { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } }
function write(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full or blocked */ } }

export const rec = $state({
  store: read<RecordsStore | null>(KEY, null),
  changes: [] as string[],
  extension: '' as string, // extension version when connected
});

export const settings = $state(read(SETTINGS, { attendance: 75, target: 'B+' }));
export function saveSettings() { write(SETTINGS, $state.snapshot(settings)); }

/* ---- typed in by the student, kept per roll number ---- */
const mine = $state(read(MINE, { scores: {} as Record<string, Assessment[]>, classes: {} as Record<string, AttendanceEntry[]> }));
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
export function logClass(c: { semester: string; code: string }, presence: Presence) {
  const date = new Date().toLocaleDateString('en-CA'); // local yyyy-mm-dd
  mine.classes[myKey(c)] = [...myClasses(c), { date, presence, own: true }];
  saveMine();
}
export function undoClass(c: { semester: string; code: string }) { mine.classes[myKey(c)] = myClasses(c).slice(0, -1); saveMine(); }

function accept(store: RecordsStore | null): boolean {
  if (store?.schema !== 2) return false;
  if (newer($state.snapshot(rec.store) as RecordsStore | null, store) !== store) return false;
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
    if (s?.schema !== 2 || !s.marks || !s.attendance || !s.transcript || !s.student) return 'That file is not a UET Records export.';
    return accept(s) ? 'Records imported.' : 'This app already has a newer copy of your records.';
  } catch { return 'Could not read that file.'; }
}

export function forget() { rec.store = null; localStorage.removeItem(KEY); }
