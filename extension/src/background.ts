/// <reference types="chrome" />
import { diffResults } from '../../src/core/records/merge';
import type { RecordsStore } from '../../src/core/records/types';
import type { ExtMsg, RecordsReply, SaveReply } from './protocol';

// Records are kept only on this computer (chrome.storage.local). Nothing is sent to any server.
async function load(): Promise<{ store: RecordsStore | null; changes: string[] }> {
  const v = await chrome.storage.local.get(['records', 'changes']);
  return { store: (v.records as RecordsStore) ?? null, changes: (v.changes as string[]) ?? [] };
}

async function badge(changes: string[]) {
  await chrome.action.setBadgeBackgroundColor({ color: '#C6F432' });
  await chrome.action.setBadgeTextColor?.({ color: '#141517' });
  await chrome.action.setBadgeText({ text: changes.length ? String(Math.min(changes.length, 99)) : '' });
}

// Handle saves one at a time, so two open LMS tabs cannot overwrite each other's updates.
let queue: Promise<unknown> = Promise.resolve();
const serial = <T>(fn: () => Promise<T>) => (queue = queue.then(fn, fn)) as Promise<T>;

chrome.runtime.onMessage.addListener((msg: ExtMsg, _sender, reply) => {
  if (msg.type === 'save') {
    serial(async () => {
      const cur = await load();
      const fresh = diffResults(cur.store, msg.store);
      const sameStudent = cur.store?.student.rollNo === msg.store.student.rollNo;
      const all = [...(sameStudent ? cur.changes : []), ...fresh].slice(-50);
      await chrome.storage.local.set({ records: msg.store, changes: all });
      await badge(all);
      reply({ ok: true, newChanges: fresh } satisfies SaveReply);
    }).catch(e => { console.error('[UET Records]', e); reply({ ok: false } satisfies SaveReply); }); // always answer, or the LMS page waits forever
    return true;
  }
  if (msg.type === 'getRecords') { load().then(r => reply(r satisfies RecordsReply)); return true; }
  if (msg.type === 'ackChanges') { serial(async () => { await chrome.storage.local.set({ changes: [] }); await badge([]); reply({ ok: true }); }); return true; }
  if (msg.type === 'clear') { serial(async () => { await chrome.storage.local.clear(); await badge([]); reply({ ok: true }); }); return true; }
  return false;
});
