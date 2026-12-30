/** Everything the app has saved in this browser, as one file: for a new phone, or before clearing the browser. */
import { ask } from './ask.svelte';
import { cleanSettings, isMineData, isOthers, isPlans, isProfile, isRecords } from '../core/validate';
import { sameRoll } from '../core/records/person';
import { eraseFinance } from './records/feeSync.svelte';
import { importRecords, rec } from './records/state.svelte';

const KEYS = { records: 'uet.records', mine: 'uet.mine', timetable: 'uet.timetable', settings: 'uet.settings', profile: 'uet.profile', others: 'uet.others' };

export function makeBackup(): string {
  const data = Object.fromEntries(Object.entries(KEYS).map(([k, key]) => { try { return [k, JSON.parse(localStorage.getItem(key) ?? 'null')]; } catch { return [k, null]; } }));
  return JSON.stringify({ app: 'uet-records', backup: 1, made: new Date().toISOString(), ...data });
}

/** Opens either kind of file: a backup of this app, or records exported by the extension. */
export async function openFile(f: File): Promise<string | null> {
  let b: any;
  try { b = JSON.parse(await f.text()); } catch { return 'Could not read that file.'; }
  return b?.app === 'uet-records' ? restore(b) : importRecords(b);
}

/** Replaces what is saved here. Returns a message when the file is not usable; nothing is changed then. */
async function restore(b: any): Promise<string | null> {
  if (b?.app !== 'uet-records' || b.backup !== 1) return 'That file is not a UET Records backup.';
  if ((b.records && !isRecords(b.records)) || (b.mine && !isMineData(b.mine)) || (b.timetable && !isPlans(b.timetable)) || (b.profile && !isProfile(b.profile)) || (b.others && !isOthers(b.others))) return 'That backup is damaged, so nothing was changed.';
  const me = rec.profile;
  // older backups do not say whose they are
  if (!b.profile && b.records && me && sameRoll(me.rollNo, b.records.student.rollNo)) b.profile = { name: me.name, rollNo: b.records.student.rollNo };
  const empty = Object.values(KEYS).every(k => localStorage.getItem(k) === null);
  if (!empty && !(await ask({ title: 'Restore this backup?', body: 'It replaces everything saved in this app, including your scores, classes and timetable.', action: 'Replace', danger: true }))) return '';
  const before = Object.values(KEYS).map(k => [k, localStorage.getItem(k)] as const);
  const put = (k: string, v: string | null) => (v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v));
  try {
    for (const [k, key] of Object.entries(KEYS)) put(key, b[k] ? JSON.stringify(k === 'settings' ? cleanSettings(b[k]) : b[k]) : null);
  } catch { for (const [k, v] of before) put(k, v); return 'This browser has no room for that backup, so nothing was changed.'; }
  location.reload();
  return null;
}

export function eraseAll() { for (const k of Object.values(KEYS)) localStorage.removeItem(k); eraseFinance(); location.reload(); }
