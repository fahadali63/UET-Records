/// <reference types="chrome" />
/**
 * Runs on lms.uet.edu.pk. After the student has signed in normally, it reads their own courses,
 * results, attendance and fees with the student's own session and saves a copy on this computer.
 * It only reads; it never changes anything on the portal, and never sees the password.
 */
import { challansFrom, joinFees, parseFms, type FeeItem } from '../../src/core/records/fees';
import { caller, pairs, readPages, words, type Fields, type Menu, type Shape } from '../../src/core/records/portal';
import { surveysFrom } from '../../src/core/records/surveys';
import type { RecordsStore } from '../../src/core/records/types';
import { buildRecords, fetchRaw, SignedOut, type Rpc } from '../../src/core/records/uet';
import type { ExtMsg, FmsReply, SaveReply, SyncReply } from './protocol';

const STEPS = ['Your account', 'Courses and results', 'Assessments and attendance', 'Dues and surveys', 'Challans on the finance site'];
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
  el.style.cssText = 'position:fixed;z-index:2147483647;right:16px;bottom:16px;max-width:340px;padding:12px 18px;border-radius:22px;' +
    'background:#12291f;color:#f4f6f1;font:500 13px/1.4 Poppins,system-ui,sans-serif;box-shadow:0 14px 28px -10px rgba(16,32,26,.5)';
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 4500);
}

/** The menus of the LMS's back office, as printed on its page. Empty on the public pages. */
const menusHere = (): Menu[] => [...document.querySelectorAll<HTMLElement>('a[data-menu][data-action-id]')].map(a => ({ name: (a.textContent ?? '').replace(/\s+/g, ' ').trim(), action: `${a.dataset.actionModel || 'ir.actions.act_window'},${a.dataset.actionId}` })).filter(m => /,\d+$/.test(m.action));

/** The student's own CNIC from their LMS record. Used for one question to the finance site; never saved or passed on. */
async function ownCnic(student: number): Promise<string> {
  const call = caller(rpc), fields: Fields = await call('obe.core.student', 'fields_get', []);
  const name = Object.keys(fields).find(n => fields[n].type === 'char' && /\bc?nic\b/i.test(words(fields[n], n)) && !/father|guardian|mother|parent|expiry|date/i.test(words(fields[n], n)));
  if (!name) return '';
  const [me] = await call('obe.core.student', 'read', [[student], [name]]);
  return String(me?.[name] || '').replace(/\D/g, '');
}
async function challansOnFms(cnic: string, rollNo: string): Promise<{ items: FeeItem[] | null; note: string }> {
  if (cnic.length !== 13) return { items: null, note: 'The LMS shows no CNIC for you, so the finance site was not asked' };
  const r: FmsReply = await chrome.runtime.sendMessage({ type: 'fms', cnic } satisfies ExtMsg);
  if (!r?.html) return { items: null, note: r?.error ?? 'The finance site gave no answer' };
  const items = parseFms(new DOMParser().parseFromString(r.html, 'text/html'), rollNo);
  return { items, note: items ? '' : 'The finance site has changed its page' };
}

async function extras(store: RecordsStore, ids: NonNullable<Awaited<ReturnType<typeof fetchRaw>>['ids']>, step: (label: string) => void): Promise<Shape> {
  step(STEPS[3]);
  const today = new Date().toLocaleDateString('en-CA');
  const { sheets, shape } = await readPages(rpc, { 'obe.core.student': [ids.student], 'res.users': [ids.uid], 'obe.core.register': ids.registers }, menusHere());
  const own = (k: string) => !/\b(student|roll)\b/i.test(k);
  if (sheets.surveys) store.surveys = surveysFrom(sheets.surveys, today);
  const list = (page: 'summary' | 'scholarships' | 'requests') => sheets[page]?.flatMap(s => s.rows.map(r => pairs(r, s.fields).filter(([k]) => own(k)))).filter(r => r.length);
  const dues = { profile: sheets.profile?.flatMap(s => s.rows.slice(0, 1).flatMap(r => pairs(r, s.fields, [], 24))), summary: list('summary'), scholarships: list('scholarships'), requests: list('requests') };
  store.dues = Object.fromEntries(Object.entries(dues).filter(([, v]) => v)) as RecordsStore['dues'];
  const lms = sheets.challans ? await challansFrom(rpc, sheets.challans) : null;
  step(STEPS[4]);
  const fms = await ownCnic(ids.student).then(c => challansOnFms(c, store.student.rollNo)).catch(() => ({ items: null, note: 'The finance site could not be read' }));
  if (fms.note) shape.notes.push(fms.note);
  if (lms || fms.items) store.fees = { readAt: store.updatedAt, items: joinFees(lms ?? [], fms.items ?? []) };
  return shape;
}

async function sync(): Promise<SyncReply> {
  const step = (label: string) => { chrome.runtime.sendMessage({ type: 'progress', step: STEPS.indexOf(label) + 1, of: STEPS.length, label } satisfies ExtMsg).catch(() => {}); }; // no popup open to hear it
  step(STEPS[0]);
  const raw = await fetchRaw(rpc, step), store = buildRecords(raw);
  // The rest comes last and on its own: if one of these pages fails, the records are still saved.
  const shape = await extras(store, raw.ids!, step).catch((e): Shape => ({ menus: [], models: [], notes: [e instanceof Error ? e.message.slice(0, 160) : 'The dues pages could not be read'] }));
  const res: SaveReply = await chrome.runtime.sendMessage({ type: 'save', store, shape } satisfies ExtMsg);
  if (!res?.ok) throw new Error('The extension could not save your records.');
  const courses = Object.keys(store.marks).length, fresh = res.newChanges.length;
  toast(`UET Records saved ${courses} courses.${fresh ? ` ${fresh} new update${fresh > 1 ? 's' : ''}.` : ''}`);
  return { ok: true, courses, fees: store.fees?.items.length ?? null, surveys: store.surveys?.length ?? null };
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
  const { records, shape } = await chrome.storage.local.get(['records', 'shape']);
  const last = Date.parse((records as { updatedAt?: string } | undefined)?.updatedAt ?? '') || 0;
  if (Date.now() - last > AUTO_EVERY || shape === undefined) // the second: saved before the extension could read dues
    await syncOnce();
})().catch(e => { if (!(e instanceof SignedOut)) console.warn('[UET Records]', e); }); // signed out is normal on the login page
