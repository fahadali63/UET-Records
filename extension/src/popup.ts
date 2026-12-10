/// <reference types="chrome" />
import type { RecordsReply } from './protocol';
declare const __APP_ORIGINS__: string[];

const $ = (id: string) => document.getElementById(id)!;
const status = (t: string) => { $('status').textContent = t; };

async function refresh() {
  const r: RecordsReply = await chrome.runtime.sendMessage({ type: 'getRecords' });
  const s = r.store;
  if (s && s.updatedAt) {
    const n = (o: object) => Object.keys(o).length;
    $('title').innerHTML = s.student.rollNo ? `Records for <mark>${s.student.rollNo}</mark>` : 'Your records';
    $('summary').innerHTML = `<b>${n(s.marks)} courses with marks · ${n(s.attendance)} with attendance · ${n(s.transcript)} transcript semesters</b>` +
      `<span class="mute">Last saved ${new Date(s.updatedAt).toLocaleString()}</span>` +
      (s.debug.length ? `<span class="mute"> · ${s.debug.length} page(s) not fully read (included in Export file)</span>` : '');
  }
  $('changes').hidden = !r.changes.length;
  $('changeList').innerHTML = r.changes.slice(-8).map(c => `<li>${c.replace(/[<&]/g, ch => (ch === '<' ? '&lt;' : '&amp;'))}</li>`).join('');
}

$('sync').addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !/^https:\/\/flexstudent\.nu\.edu\.pk\//.test(tab.url ?? '')) {
    status('Open flexstudent.nu.edu.pk in this tab and log in first, then press Save all.');
    return;
  }
  ($('sync') as HTMLButtonElement).disabled = true;
  status('Saving… this takes a few seconds per page.');
  try {
    const res = await chrome.tabs.sendMessage(tab.id, { type: 'syncAll' });
    status(res?.ok ? `Done: ${res.saved} item(s) from ${res.pages} page(s).` : res?.error ?? 'Something went wrong.');
  } catch {
    status('Reload the Flex page once (the saver starts on page load), then try again.');
  }
  ($('sync') as HTMLButtonElement).disabled = false;
  refresh();
});

$('open').addEventListener('click', () => chrome.tabs.create({ url: __APP_ORIGINS__[0] + '/#overview' }));

$('export').addEventListener('click', async () => {
  const r: RecordsReply = await chrome.runtime.sendMessage({ type: 'getRecords' });
  const blob = new Blob([JSON.stringify(r.store, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `flex-records-${r.store?.student.rollNo || 'me'}-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
});

$('clear').addEventListener('click', async () => {
  if (!confirm('Delete all records saved by this extension on this computer?')) return;
  await chrome.runtime.sendMessage({ type: 'clear' });
  location.reload();
});

refresh();
