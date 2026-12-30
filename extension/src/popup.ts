/// <reference types="chrome" />
import { sortSemesters } from '../../src/core/records/calc';
import { creditsEarned } from '../../src/core/records/dmc';
import { outstanding, rupees } from '../../src/core/records/fees';
import type { ExtMsg, RecordsReply, SyncReply } from './protocol';
declare const __APP_ORIGINS__: string[];

const LMS = 'https://lms.uet.edu.pk/';
const $ = (id: string) => document.getElementById(id)!;
const show = (id: string, on: boolean) => { $(id).hidden = !on; };
const status = (t: string, bad = false) => { $('status').textContent = t; $('status').classList.toggle('bad', bad); };
/** Text goes in as text, never as HTML: course names and fee titles come from the LMS. */
const el = (tag: string, text: string, cls = '') => Object.assign(document.createElement(tag), { textContent: text, className: cls });

function ago(iso: string): string {
  const min = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (min < 1) return 'Saved just now';
  if (min < 60) return `Saved ${min} min ago`;
  if (min < 60 * 24) { const h = Math.round(min / 60); return `Saved ${h} hour${h === 1 ? '' : 's'} ago`; }
  const d = Math.round(min / 1440);
  return `Saved ${d} day${d === 1 ? '' : 's'} ago`;
}
function when(iso: string): { text: string; cls: string } {
  if (!iso) return { text: 'No due date given', cls: '' };
  const [y, m, d] = iso.split('-').map(Number), day = new Date(y, m - 1, d), now = new Date();
  const n = Math.round((day.getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86_400_000);
  const date = day.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  if (n < 0) return { text: `Was due ${date}`, cls: 'late' };
  return { text: n === 0 ? 'Due today' : n === 1 ? 'Due tomorrow' : `Due ${date}, in ${n} days`, cls: n <= 7 ? 'soon' : '' };
}

const lmsTab = async () => {
  const tabs = await chrome.tabs.query({ url: LMS + '*' });
  return tabs.find(t => t.active) ?? tabs[0];
};

async function refresh() {
  const [r, tab]: [RecordsReply, chrome.tabs.Tab | undefined] = await Promise.all([chrome.runtime.sendMessage({ type: 'getRecords' }), lmsTab()]);
  $('where').textContent = tab ? 'LMS is open' : 'LMS is not open';
  $('sync').textContent = tab ? 'Save now' : 'Open the LMS';
  const s = r.store;
  show('intro', !s); show('big', !!s); show('cells', !!s);
  if (s) {
    const sems = sortSemesters(Object.values(s.transcript)), newest = sortSemesters(Object.values(s.marks)).at(-1)?.semester ?? '';
    const now = Object.values(s.marks).filter(m => m.semester === newest);
    $('roll').textContent = s.student.rollNo;
    $('when').textContent = ago(s.updatedAt);
    $('cgpa').textContent = sems.at(-1)?.cgpa?.toFixed(2) ?? '–';
    $('credits').textContent = `${creditsEarned(sems)} credit hours`;
    $('results').textContent = `${now.filter(m => m.finalGrade).length} of ${now.length}`;
    $('courses').textContent = String(Object.keys(s.marks).length);
    const due = s.fees ? outstanding(s.fees.items) : null;
    $('fees').textContent = !due ? 'Not found' : due.total ? rupees(due.total) : due.open.length ? `${due.open.length} open` : 'Nothing';
    show('dues', !!due?.open.length);
    $('dueList').replaceChildren(...(due?.open ?? []).slice(0, 4).map(f => {
      const li = document.createElement('li'), left = el('span', f.title), w = when(f.dueDate), amount = f.due ?? f.amount;
      left.append(el('small', w.text, w.cls));
      li.append(left, el('span', amount === null ? '' : rupees(amount)));
      return li;
    }));
    if (s.warnings.length) status(`${s.warnings.length} item(s) on the LMS could not be read. The app lists them in Settings.`);
  }
  ($('tell') as HTMLInputElement).checked = !r.quiet;
  show('shape', !!r.shape);
  show('changes', r.changes.length > 0);
  $('changeList').replaceChildren(...r.changes.slice(-6).reverse().map(c => { const li = document.createElement('li'); li.append(el('span', c)); return li; }));
}

chrome.runtime.onMessage.addListener((m: ExtMsg) => {
  if (m.type !== 'progress') return;
  show('busy', true);
  $('fill').style.width = `${(m.step / (m.of + 1)) * 100}%`;
  status(`Reading: ${m.label.toLowerCase()}`);
});

$('sync').addEventListener('click', async () => {
  const tab = await lmsTab(), button = $('sync') as HTMLButtonElement;
  if (!tab?.id) { chrome.tabs.create({ url: LMS }); return; }
  button.disabled = true; button.textContent = 'Saving…';
  show('busy', true); status('Reading: your account');
  let said: [string, boolean];
  try {
    const res: SyncReply = await chrome.tabs.sendMessage(tab.id, { type: 'syncNow' });
    said = res.ok ? [`Saved ${res.courses} courses${res.fees === null ? '' : `, ${res.fees} challan${res.fees === 1 ? '' : 's'}`}${res.surveys === null ? '' : `, ${res.surveys} survey${res.surveys === 1 ? '' : 's'}`}.${res.fees === null ? ' No challans could be read.' : ''}`, false] : [res.error, true];
  } catch { said = ['Reload the LMS page once, then press Save now again.', true]; }
  $('fill').style.width = '100%';
  await refresh();
  show('busy', false); $('fill').style.width = '0';
  status(...said);
  button.disabled = false;
});

$('open').addEventListener('click', () => chrome.tabs.create({ url: __APP_ORIGINS__[0] + '/#overview' }));

$('export').addEventListener('click', async () => {
  const r: RecordsReply = await chrome.runtime.sendMessage({ type: 'getRecords' });
  if (!r.store) return status('Nothing saved yet, so there is nothing to export.');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(r.store, null, 1)], { type: 'application/json' }));
  a.download = `uet-records-${r.store.student.rollNo || 'me'}-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
});

// Names of the fee page's menus and fields, without any of the student's values: enough to fix the reader with.
$('shape').addEventListener('click', async () => {
  const r: RecordsReply = await chrome.runtime.sendMessage({ type: 'getRecords' });
  await navigator.clipboard.writeText(JSON.stringify(r.shape, null, 1));
  status('Copied how the dues and survey pages are built: field names only, none of your details. Send it to whoever looks after the app.');
});

$('tell').addEventListener('change', e => { chrome.runtime.sendMessage({ type: 'quiet', on: !(e.target as HTMLInputElement).checked }); });

const asking = (on: boolean) => { show('confirm', on); show('links', !on); $(on ? 'no' : 'clear').focus(); };
$('clear').addEventListener('click', () => asking(true));
$('no').addEventListener('click', () => asking(false));
$('yes').addEventListener('click', async () => { await chrome.runtime.sendMessage({ type: 'clear' }); location.reload(); });

refresh();
