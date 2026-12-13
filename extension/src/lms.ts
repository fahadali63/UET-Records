/// <reference types="chrome" />
/**
 * Runs on lms.uet.edu.pk. After the student has signed in normally, it reads their own courses,
 * results and attendance with the student's own session and saves a copy on this computer.
 * It only reads; it never changes anything on the portal, and never sees the password.
 */
import { buildRecords, fetchRaw, SignedOut, type Rpc } from '../../src/core/records/uet';
import type { ExtMsg, SaveReply, SyncReply } from './protocol';

const AUTO_EVERY = 30 * 60_000; // at most one automatic read per half hour: go easy on the portal

const rpc: Rpc = async (path, params) => {
  const r = await fetch(path, {
    method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', method: 'call', params })
  });
  if (!r.ok) throw new Error(`The LMS answered with an error (${r.status}). Try again later.`);
  const j = await r.json().catch(() => { throw new Error('The LMS sent an unexpected page. Reload it and try again.'); });
  if (j.error) {
    const why: string = j.error.data?.message || j.error.message || 'unknown error';
    if (/session (expired|invalid)/i.test(why)) throw new SignedOut();
    throw new Error('The LMS refused a request: ' + why.slice(0, 160));
  }
  return j.result;
};

function toast(text: string) {
  const el = document.createElement('div');
  el.textContent = text;
  el.setAttribute('role', 'status');
  el.style.cssText = 'position:fixed;z-index:2147483647;right:16px;bottom:16px;max-width:340px;padding:10px 14px;border-radius:12px;' +
    'background:#1c1c1c;color:#fff;font:600 13px/1.35 system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.25)';
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 4500);
}

async function sync(): Promise<SyncReply> {
  const store = buildRecords(await fetchRaw(rpc));
  const res: SaveReply = await chrome.runtime.sendMessage({ type: 'save', store } satisfies ExtMsg);
  if (!res?.ok) throw new Error('The extension could not save your records.');
  const courses = Object.keys(store.marks).length, fresh = res.newChanges.length;
  toast(`UET Records saved ${courses} courses.${fresh ? ` ${fresh} new update${fresh > 1 ? 's' : ''}.` : ''}`);
  return { ok: true, courses };
}

// One read at a time, whether started by the page load or by the popup.
let running: Promise<SyncReply> | null = null;
const syncOnce = () => (running ??= sync().finally(() => { running = null; }));

chrome.runtime.onMessage.addListener((msg: { type: string }, _s, reply) => {
  if (msg.type !== 'syncNow') return false;
  syncOnce().then(reply, e => reply({ ok: false, error: e instanceof Error ? e.message : String(e) } satisfies SyncReply));
  return true;
});

(async () => {
  const { records } = await chrome.storage.local.get('records');
  const last = Date.parse((records as { updatedAt?: string } | undefined)?.updatedAt ?? '') || 0;
  if (Date.now() - last > AUTO_EVERY) await syncOnce();
})().catch(e => { if (!(e instanceof SignedOut)) console.warn('[UET Records]', e); }); // signed out is normal on the login page
