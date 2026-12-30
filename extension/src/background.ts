/// <reference types="chrome" />
import { diffResults, keepPages } from '../../src/core/records/merge';
import type { RecordsStore } from '../../src/core/records/types';
import type { ExtMsg, FmsReply, RecordsReply, SaveReply } from './protocol';

// Records are kept only on this computer (chrome.storage.local). The one thing sent anywhere is the student's CNIC, to UET's
// own finance site, which finds challans by it. It is used for that request and not saved.
const FMS = 'https://fms.uet.edu.pk/income/login/search_by_cnic';
async function askFms(cnic: string): Promise<FmsReply> {
  if (!/^\d{13}$/.test(cnic)) return { error: 'The LMS has no usable CNIC for you' };
  const r = await fetch(FMS, { method: 'POST', credentials: 'omit', cache: 'no-store', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ strSearch: cnic, strSraechBy: 'candidate_nic', search: 'Search' }) }); // the site's own spelling
  return r.ok ? { html: await r.text() } : { error: `The finance site answered with an error (${r.status})` };
}


async function load(): Promise<RecordsReply> {
  const v = await chrome.storage.local.get(['records', 'changes', 'shape']);
  return { store: (v.records as RecordsStore) ?? null, changes: (v.changes as string[]) ?? [], shape: (v.shape as RecordsReply['shape']) ?? null };
}

async function badge(changes: string[]) {
  await chrome.action.setBadgeBackgroundColor({ color: '#C6F432' });
  await chrome.action.setBadgeTextColor?.({ color: '#141517' });
  await chrome.action.setBadgeText({ text: changes.length ? String(Math.min(changes.length, 99)) : '' });
}

// Handle saves one at a time, so two open LMS tabs cannot overwrite each other's updates.
let queue: Promise<unknown> = Promise.resolve();
const serial = <T>(fn: () => Promise<T>) => (queue = queue.then(fn, fn)) as Promise<T>;

chrome.runtime.onMessage.addListener((msg: ExtMsg, sender, reply) => {
  if (msg.type === 'save') {
    serial(async () => {
      const cur = await load();
      const fresh = diffResults(cur.store, msg.store);
      const sameStudent = cur.store?.student.rollNo === msg.store.student.rollNo;
      const all = [...(sameStudent ? cur.changes : []), ...fresh].slice(-50);
      await chrome.storage.local.set({ records: keepPages(cur.store, msg.store), changes: all, shape: msg.shape });
      await badge(all);
      reply({ ok: true, newChanges: fresh } satisfies SaveReply);
    }).catch(e => { console.error('[UET Records]', e); reply({ ok: false } satisfies SaveReply); }); // always answer, or the LMS page waits forever
    return true;
  }
  if (msg.type === 'fms') {
    if (!sender.url?.startsWith('https://lms.uet.edu.pk/')) return false;
    askFms(msg.cnic).then(reply, () => reply({ error: 'The finance site could not be reached' } satisfies FmsReply));
    return true;
  }
  if (msg.type === 'getRecords') { load().then(r => reply(r satisfies RecordsReply)); return true; }
  if (msg.type === 'ackChanges') { serial(async () => { await chrome.storage.local.set({ changes: [] }); await badge([]); reply({ ok: true }); }); return true; }
  if (msg.type === 'clear') { serial(async () => { await chrome.storage.local.clear(); await badge([]); reply({ ok: true }); }); return true; }
  return false;
});
