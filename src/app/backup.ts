/** Everything the app has saved in this browser, as one file: for a new phone, or before clearing the browser. */
import { ask } from './ask.svelte';
import { cleanSettings, isMineData, isPlans, isRecords } from '../core/validate';

const KEYS = { records: 'uet.records', mine: 'uet.mine', timetable: 'uet.timetable', settings: 'uet.settings' };

export function makeBackup(): string {
  const data = Object.fromEntries(Object.entries(KEYS).map(([k, key]) => { try { return [k, JSON.parse(localStorage.getItem(key) ?? 'null')]; } catch { return [k, null]; } }));
  return JSON.stringify({ app: 'uet-records', backup: 1, made: new Date().toISOString(), ...data });
}

/** Replaces what is saved here. Returns a message when the file is not usable; nothing is changed then. */
export async function restoreBackup(f: File): Promise<string | null> {
  let b: any;
  try { b = JSON.parse(await f.text()); } catch { return 'Could not read that file.'; }
  if (b?.app !== 'uet-records' || b.backup !== 1) return 'That file is not a UET Records backup.';
  if ((b.records && !isRecords(b.records)) || (b.mine && !isMineData(b.mine)) || (b.timetable && !isPlans(b.timetable))) return 'That backup is damaged, so nothing was changed.';
  if (!(await ask({ title: 'Restore this backup?', body: 'It replaces everything saved in this app, including your scores, classes and timetable.', action: 'Replace', danger: true }))) return '';
  const before = Object.values(KEYS).map(k => [k, localStorage.getItem(k)] as const);
  const put = (k: string, v: string | null) => (v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v));
  try {
    for (const [k, key] of Object.entries(KEYS)) put(key, b[k] ? JSON.stringify(k === 'settings' ? cleanSettings(b[k]) : b[k]) : null);
  } catch { for (const [k, v] of before) put(k, v); return 'This browser has no room for that backup, so nothing was changed.'; }
  location.reload();
  return null;
}

export function eraseAll() { for (const k of Object.values(KEYS)) localStorage.removeItem(k); location.reload(); }
