/// <reference types="chrome" />
import type { RecordsReply, SyncReply } from './protocol';
declare const __APP_ORIGINS__: string[];

const $ = (id: string) => document.getElementById(id)!;
const status = (t: string) => { $('status').textContent = t; };

async function refresh() {
  const r: RecordsReply = await chrome.runtime.sendMessage({ type: 'getRecords' });
  const s = r.store;
  if (s) {
    const n = (o: object) => Object.keys(o).length;
    const mark = document.createElement('mark');
    mark.textContent = s.student.rollNo;
    $('title').replaceChildren('Records for ', mark);
    const head = document.createElement('b'), when = document.createElement('span');
    head.textContent = `${n(s.marks)} courses · ${n(s.transcript)} semesters of results`;
    when.className = 'mute';
    when.textContent = `Last saved ${new Date(s.updatedAt).toLocaleString()}` + (s.warnings.length ? ` · ${s.warnings.length} item(s) not read` : '');
    $('summary').replaceChildren(head, when);
  }
  $('changes').hidden = !r.changes.length;
  $('changeList').replaceChildren(...r.changes.slice(-8).map(c => { const li = document.createElement('li'); li.textContent = c; return li; }));
}

$('sync').addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !/^https:\/\/lms\.uet\.edu\.pk\//.test(tab.url ?? '')) {
    status('Open lms.uet.edu.pk in this tab and sign in first, then press Save now.');
    return;
  }
  ($('sync') as HTMLButtonElement).disabled = true;
  status('Saving… this takes a few seconds.');
  try {
    const res: SyncReply = await chrome.tabs.sendMessage(tab.id, { type: 'syncNow' });
    status(res.ok ? `Saved ${res.courses} courses.` : res.error);
  } catch {
    status('Reload the LMS page once (the saver starts on page load), then try again.');
  }
  ($('sync') as HTMLButtonElement).disabled = false;
  refresh();
});

$('open').addEventListener('click', () => chrome.tabs.create({ url: __APP_ORIGINS__[0] + '/#overview' }));

$('export').addEventListener('click', async () => {
  const r: RecordsReply = await chrome.runtime.sendMessage({ type: 'getRecords' });
  if (!r.store) return status('Nothing saved yet, so there is nothing to export.');
  const blob = new Blob([JSON.stringify(r.store, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `uet-records-${r.store.student.rollNo || 'me'}-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
});

$('clear').addEventListener('click', async () => {
  if (!confirm('Delete all records saved by this extension on this computer?')) return;
  await chrome.runtime.sendMessage({ type: 'clear' });
  location.reload();
});

refresh();
