/// <reference types="chrome" />
import { diffResults, keepPages } from '../../src/core/records/merge';
import { dues, reminders, type Due } from '../../src/core/calendar';
import type { RecordsStore } from '../../src/core/records/types';
import type { ExtMsg, FmsReply, RecordsReply, SaveReply } from './protocol';

declare const __APP_ORIGINS__: string[];

// Records are kept only on this computer (chrome.storage.local). The one thing sent anywhere is the student's CNIC, to UET's
// own finance site, which finds challans by it. It is used for that request and not saved.
const FMS = 'https://fms.uet.edu.pk/income/login/search_by_cnic';
async function askFms(cnic: string): Promise<FmsReply> {
  if (!/^\d{13}$/.test(cnic)) return { error: 'The LMS has no usable CNIC for you' };
  const r = await fetch(FMS, { method: 'POST', credentials: 'omit', cache: 'no-store', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ strSearch: cnic, strSraechBy: 'candidate_nic', search: 'Search' }) }); // the site's own spelling
  return r.ok ? { html: await r.text() } : { error: `The finance site answered with an error (${r.status})` };
}


async function load(): Promise<RecordsReply> {
  const v = await chrome.storage.local.get(['records', 'changes', 'shape', 'quiet']);
  return { store: (v.records as RecordsStore) ?? null, changes: (v.changes as string[]) ?? [], shape: (v.shape as RecordsReply['shape']) ?? null, quiet: !!v.quiet };
}

async function badge(changes: string[]) {
  await chrome.action.setBadgeBackgroundColor({ color: '#C6F432' });
  await chrome.action.setBadgeTextColor?.({ color: '#141517' });
  await chrome.action.setBadgeText({ text: changes.length ? String(Math.min(changes.length, 99)) : '' });
}

/* ---- reminders: deadlines are checked every few hours, even when neither the LMS nor the app is open ---- */
const DAYS_AHEAD = [3, 1, 0];
const isExam = (d: any): d is Due => d?.kind === 'exam' && [d.id, d.title, d.date, d.place, d.code].every((x: unknown) => typeof x === 'string' && x.length < 200) && /^\d{4}-\d{2}-\d{2}$/.test(d.date) && typeof d.start === 'number' && typeof d.end === 'number';
function tell(id: string, title: string, message: string) { chrome.notifications.create(id, { type: 'basic', iconUrl: 'icons/128.png', title, message }); }

async function remind() {
  const v = await chrome.storage.local.get(['records', 'exams', 'told', 'quiet']), now = new Date();
  if (v.quiet || now.getHours() < 8) return; // nobody wants a fee deadline at 3 am
  const s = v.records as RecordsStore | undefined, told = (v.told ?? {}) as Record<string, string>;
  const items = [...dues([], s?.fees?.items ?? [], s?.surveys ?? []), ...((v.exams ?? []) as Due[])];
  const kept: Record<string, string> = {};
  for (const r of reminders(items, now, 3)) {
    // once each at 3 days, 1 day and on the day; a moved date counts as new
    const step = DAYS_AHEAD.filter(d => r.inDays <= d).at(-1)!, key = `${r.due.id}|${r.due.date}`, mark = String(step);
    if (told[key] !== mark) tell(key, r.due.kind === 'exam' ? 'Exam coming up' : r.due.kind === 'fee' ? 'Fee deadline' : 'Course survey', r.text);
    kept[key] = mark;
  }
  await chrome.storage.local.set({ told: kept });
}
chrome.runtime.onInstalled.addListener(() => { chrome.alarms.create('remind', { delayInMinutes: 1, periodInMinutes: 180 }); });
chrome.runtime.onStartup.addListener(() => { chrome.alarms.create('remind', { delayInMinutes: 1, periodInMinutes: 180 }); });
chrome.alarms.onAlarm.addListener(a => { if (a.name === 'remind') serial(remind); });
chrome.notifications.onClicked.addListener(id => { chrome.notifications.clear(id); chrome.tabs.create({ url: __APP_ORIGINS__[0] + (id.startsWith('fee-') ? '/#fees' : id.startsWith('survey-') ? '/#surveys' : id.startsWith('exam-') ? '/#exams' : '/#updates') }); });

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
      if (fresh.length && !cur.quiet) tell('new', fresh.length === 1 ? 'New on the LMS' : `${fresh.length} new things on the LMS`, fresh.slice(0, 4).join('\n'));
      reply({ ok: true, newChanges: fresh } satisfies SaveReply);
      await remind();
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
  if (msg.type === 'exams') {
    if (sender.url?.startsWith('https://lms.uet.edu.pk/') || !Array.isArray(msg.items)) return false;
    const items = msg.items.filter(isExam).slice(0, 60);
    serial(async () => { await chrome.storage.local.set({ exams: items }); await remind(); reply({ ok: true }); });
    return true;
  }
  if (msg.type === 'quiet') { serial(async () => { await chrome.storage.local.set({ quiet: msg.on }); reply({ ok: true }); }); return true; }
  if (msg.type === 'clear') { serial(async () => { await chrome.storage.local.clear(); await badge([]); reply({ ok: true }); }); return true; }
  return false;
});
