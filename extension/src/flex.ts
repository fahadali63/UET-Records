/// <reference types="chrome" />
/**
 * Runs on flexstudent.nu.edu.pk. Whenever a page with marks, attendance or a transcript is
 * shown (after the student logged in normally), it reads the tables and saves a copy.
 * "Save all" (from the popup) opens the Marks / Attendance / Transcript pages of the
 * current session one by one, slowly, using the student's own login. Passwords are never read.
 */
import { extractPage, studentOf } from '../../src/core/records/extract';
import type { ExtMsg } from './protocol';

const PAGES = /marks|attendance|transcript/i;
const send = (m: ExtMsg) => chrome.runtime.sendMessage(m);

function toast(text: string) {
  const el = document.createElement('div');
  el.textContent = text;
  el.style.cssText = 'position:fixed;z-index:2147483647;right:16px;bottom:16px;max-width:340px;padding:10px 14px;border-radius:12px;' +
    'background:#1c1c1c;color:#fff;font:600 13px/1.35 system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.25)';
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 4500);
}

function describe(c: ReturnType<typeof extractPage>): string {
  const p: string[] = [];
  if (c.marks.length) p.push(`marks for ${c.marks.length} course${c.marks.length > 1 ? 's' : ''}`);
  if (c.attendance.length) p.push(`attendance for ${c.attendance.length} course${c.attendance.length > 1 ? 's' : ''}`);
  if (c.transcript.length) p.push(`transcript (${c.transcript.length} semester${c.transcript.length > 1 ? 's' : ''})`);
  return p.join(', ');
}

async function capture(doc: Document, url: string, quiet = false) {
  const cap = extractPage(doc, url);
  const found = cap.marks.length + cap.attendance.length + cap.transcript.length;
  // Keep raw HTML only when the reader was unsure, so the reader can be fixed. It stays on this computer.
  const html = cap.warnings.length ? doc.documentElement.outerHTML : '';
  if (!found && !cap.warnings.length) return cap;
  const res = await send({ type: 'capture', cap, html, student: studentOf(doc) });
  if (!quiet) {
    if (found) {
      const n = (res?.newChanges ?? []).length;
      toast(`TT Maker saved ${describe(cap)}.${n ? ` ${n} new update${n > 1 ? 's' : ''}.` : ''}`);
    } else toast('TT Maker could not read this page fully. A copy was kept so it can be fixed.');
  }
  return cap;
}

/* Flex fills some tabs after load; read again when the page changes, at most every 2 s. */
let timer = 0;
const observer = new MutationObserver(() => { clearTimeout(timer); timer = window.setTimeout(() => capture(document, location.href, true), 2000); });
if (PAGES.test(location.pathname) || document.querySelector('table')) {
  capture(document, location.href);
  observer.observe(document.body, { childList: true, subtree: true });
}

/* ---- Save all ---- */
function recordLinks(): string[] {
  const urls = new Set<string>();
  for (const a of Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href]'))) {
    const label = (a.textContent || '') + ' ' + a.getAttribute('href');
    if (!PAGES.test(label)) continue;
    const u = new URL(a.href, location.href);
    if (u.origin === location.origin && !/logout|signout/i.test(u.pathname)) urls.add(u.href.split('#')[0]);
  }
  return [...urls].slice(0, 10);
}

chrome.runtime.onMessage.addListener((msg: { type: string }, _s, reply) => {
  if (msg.type !== 'syncAll') return false;
  (async () => {
    const links = recordLinks();
    if (!links.length) { reply({ ok: false, error: 'No Marks / Attendance / Transcript links found on this page. Open the Flex home page after logging in.' }); return; }
    let saved = 0;
    for (const [i, url] of links.entries()) {
      send({ type: 'syncProgress', done: i, total: links.length, label: url });
      const r = await fetch(url, { credentials: 'same-origin' });
      if (r.redirected && /login/i.test(r.url)) { reply({ ok: false, error: 'Your Flex session has ended. Log in again, then press Save all.' }); return; }
      const doc = new DOMParser().parseFromString(await r.text(), 'text/html');
      const c = await capture(doc, url, true);
      saved += c.marks.length + c.attendance.length + c.transcript.length;
      await new Promise(res => setTimeout(res, 1500)); // go easy on the portal
    }
    toast(`TT Maker: saved ${saved} item${saved === 1 ? '' : 's'} from ${links.length} page${links.length === 1 ? '' : 's'}.`);
    reply({ ok: true, pages: links.length, saved });
  })().catch(e => reply({ ok: false, error: String(e) }));
  return true;
});
