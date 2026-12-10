/**
 * The app's copy of the student's Flex records.
 * Source 1: the Chrome extension (via the bridge script, window.postMessage on this origin).
 * Source 2: a file exported from the extension (for phones, where Chrome has no extensions).
 * Saved in localStorage so the records open offline and when Flex is down.
 */
import { mergeStores } from '../../core/records/merge';
import type { RecordsStore } from '../../core/records/types';

const APP = 'tt-maker-app', EXT = 'tt-maker-ext';
const KEY = 'tt.records', SETTINGS = 'tt.recordSettings';

function read<T>(k: string, d: T): T { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } }
function write(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full or blocked */ } }

export const rec = $state({
  store: read<RecordsStore | null>(KEY, null),
  changes: [] as string[],
  extension: '' as string, // extension version when connected
});

export const settings = $state(read(SETTINGS, { attendance: 80, target: 'B+' }));
export function saveSettings() { write(SETTINGS, $state.snapshot(settings)); }

function accept(store: RecordsStore | null) {
  if (!store) return;
  rec.store = mergeStores($state.snapshot(rec.store) as RecordsStore | null, store);
  write(KEY, $state.snapshot(rec.store));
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
    if (s?.schema !== 1 || !s.marks) return 'That file is not a TT Maker records export.';
    accept(s);
    return 'Records imported.';
  } catch { return 'Could not read that file.'; }
}

export function forget() { rec.store = null; localStorage.removeItem(KEY); }
