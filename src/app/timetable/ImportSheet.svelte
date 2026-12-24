<script lang="ts">
  import Dialog from '../Dialog.svelte';
  import Icon from '../Icon.svelte';
  import { classesCsv, examsCsv, isMine, parseCsv, parseSheets, type Parsed, type Sheet } from '../../core/timetable/parse';
  import { clock, shortDate, sortSlots } from '../../core/timetable/plan';
  import { DAYS, codeKey, examKey, type ClassCourse, type Exam } from '../../core/timetable/types';
  import { download, tt } from './state.svelte';

  let { kind, onclose }: { kind: 'classes' | 'exams'; onclose: () => void } = $props();
  type Row = { key: string; unique: string; code: string; title: string; section: string; info: string; on: boolean; course?: ClassCourse; exam?: Exam };
  let rows = $state<Row[]>([]);
  let problems = $state<string[]>([]);
  let file = $state(''), error = $state(''), query = $state(''), examKind = $state('Final'), busy = $state(false);
  let done = $state<string[] | null>(null);
  let last: Sheet[] = [];

  const shown = $derived(rows.filter(r => { const q = query.trim().toLowerCase(); return !q || [r.code, r.title, r.section].some(v => v.toLowerCase().includes(q)); }));
  const picked = $derived(rows.filter(r => r.on));
  const result = $derived(tt.preview({ courses: picked.flatMap(r => r.course ?? []), exams: picked.flatMap(r => r.exam ?? []) }));

  async function open(e: Event) {
    const input = e.target as HTMLInputElement, f = input.files?.[0];
    input.value = ''; // so picking the same file again works
    if (!f) return;
    error = ''; rows = []; problems = []; file = ''; query = ''; busy = true;
    try {
      if (f.size > 15_000_000) throw new Error('That file is too large (over 15 MB).');
      if (/\.xlsx$/i.test(f.name)) {
        const { default: readXlsx } = await import('read-excel-file/browser');
        last = (await readXlsx(f)).map(s => ({ name: s.sheet, rows: s.data }));
      } else if (/\.(csv|txt)$/i.test(f.name)) last = [{ name: '', rows: parseCsv(await f.text()) }];
      else throw new Error(/\.xls$/i.test(f.name) ? 'This is the old .xls format. Open it in Excel or Google Sheets and save it as .xlsx.' : 'Choose an .xlsx or .csv file. PDFs and photos cannot be read; add those classes by hand.');
      file = f.name;
      load();
    } catch (x) { error = x instanceof Error && /^(That|This|Choose)/.test(x.message) ? x.message : 'Could not read that file. It may be damaged or protected.'; }
    busy = false;
  }

  function load() {
    const p: Parsed = parseSheets(last, examKind), mine = tt.mine;
    problems = p.problems;
    const make = (x: ClassCourse | Exam, key: string, info: string, i: number) => ({ key, unique: key + '#' + i, code: x.code, title: x.title, section: x.section, info, on: false });
    rows = kind === 'classes'
      ? p.courses.filter(c => c.slots.length).map((c, i) => ({ ...make(c, codeKey(c.code), sortSlots(c.slots).map(s => `${DAYS[s.day]} ${clock(s.start)}–${clock(s.end)}`).join(', '), i), course: c }))
      : p.exams.map((x, i) => ({ ...make(x, examKey(x), `${x.kind ? x.kind + ' · ' : ''}${shortDate(x.date)}, ${clock(x.start)}–${clock(x.end)}`, i), exam: x }));
    // Tick the student's own rows, but only where the file leaves no choice between sections.
    const own = rows.filter(r => isMine(r, mine));
    for (const r of own) r.on = own.filter(o => o.key === r.key).length === 1;
    if (!rows.length && !problems.length) error = `No ${kind} found in that file.`;
    if (!rows.length && p[kind === 'classes' ? 'exams' : 'courses'].length) error = kind === 'classes' ? 'This looks like a date sheet. Import it on the Exams page.' : 'This looks like a class timetable. Import it on the Timetable page.';
  }
  function toggle(r: Row) {
    r.on = !r.on;
    if (r.on) for (const o of rows) if (o !== r && o.key === r.key) o.on = false; // one section per course
  }
  function apply() { const r = result; tt.apply(r.plan); done = r.changes; }

  function template() {
    if (kind === 'classes') download('uet-timetable-template.csv', classesCsv([
      { code: 'MA-101', title: 'Calculus', section: 'A', teacher: 'Teacher name', slots: [{ day: 0, start: 480, end: 570, room: 'Room 1' }, { day: 2, start: 480, end: 570, room: 'Room 1' }] }]));
    else download('uet-date-sheet-template.csv', examsCsv([{ code: 'MA-101', title: 'Calculus', section: '', kind: 'Final', date: '2027-01-11', start: 540, end: 720, room: 'Hall 1' }]));
  }
</script>

<Dialog title={kind === 'classes' ? 'Import class timetable' : 'Import date sheet'} {onclose} wide>
  {#if done}
    <p><b>{done.length ? 'Your ' + (kind === 'classes' ? 'timetable' : 'exam list') + ' was updated.' : 'Nothing changed: you already had all of this.'}</b></p>
    <ul class="changes">{#each done as c}<li>{c}</li>{/each}</ul>
    <div class="end"><button class="btn primary" onclick={onclose}>Done</button></div>
  {:else}
    <p class="muted small">Works with an Excel (.xlsx) or CSV list: one heading row with <b>Code</b>, {#if kind === 'classes'}<b>Day</b> and <b>Time</b> (or Start and End), and optionally Title, Section, Teacher and Room{:else}<b>Date</b> and <b>Time</b> (or Start and End), and optionally Title, Section, Exam and Room{/if}. The file is read on your device and is not uploaded.</p>
    <div class="pick">
      <label class="btn primary"><Icon name="upload" /> {busy ? 'Reading…' : file ? 'Choose another file' : 'Choose file'}<input type="file" accept=".xlsx,.csv,.txt" onchange={open} disabled={busy}></label>
      <button class="btn" onclick={template}><Icon name="download" /> Template</button>
      {#if kind === 'exams'}<label class="kind small">If the sheet doesn't say, these are
        <select bind:value={examKind} onchange={() => file && load()}><option value="Mid">Mid</option><option value="Final">Final</option></select> exams</label>{/if}
    </div>
    {#if error}<p class="err" role="alert">{error}</p>{/if}

    {#if rows.length}
      <div class="found"><b>{rows.length} found in {file}</b><input bind:value={query} placeholder="Search code, title or section" aria-label="Search the file"></div>
      <p class="muted small">{picked.length ? `${picked.length} ticked. ` : ''}Check these before adding them. Your LMS courses are ticked when the file has one clear match; otherwise choose your section.</p>
      <div class="rows">
        {#each shown.slice(0, 200) as r (r.unique)}
          <label class="row" class:on={r.on}><input type="checkbox" checked={r.on} onchange={() => toggle(r)}>
            <span class="t"><b>{r.title || r.code}</b><span class="faint small">{r.code}{r.section ? ' · Section ' + r.section : ''}</span></span><span class="small muted i">{r.info}</span></label>
        {:else}<p class="faint small none">Nothing matches “{query}”.</p>{/each}
        {#if shown.length > 200}<p class="faint small none">Showing 200 of {shown.length}. Search to narrow it down.</p>{/if}
      </div>
    {/if}
    {#if problems.length}
      <details class="small prob" open={!rows.length}><summary><Icon name="alert" size={13} /> {rows.length ? `${problems.length} row${problems.length > 1 ? 's' : ''} could not be read and will be left out` : 'This file could not be read'}</summary>
        <ul>{#each problems.slice(0, 30) as p}<li>{p}</li>{/each}</ul>{#if problems.length > 30}<p>and {problems.length - 30} more</p>{/if}</details>
    {/if}
    {#if rows.length}<div class="end"><button class="btn primary" disabled={!picked.length} onclick={apply}>Add {picked.length || ''} to my {kind === 'classes' ? 'timetable' : 'exams'}</button></div>{/if}
  {/if}
</Dialog>

<style>
  .pick { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 14px 0; }
  .pick label.btn { position: relative; cursor: pointer; }
  .pick input[type='file'] { position: absolute; inset: 0; opacity: 0; width: 100%; height: 100%; cursor: pointer; }
  .pick label.btn:focus-within { outline: 2px solid var(--accent-mark); outline-offset: 2px; }
  .kind { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
  .found { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-bottom: 6px; }
  .found input { width: 260px; max-width: 100%; }
  .rows { margin-top: 10px; max-height: 320px; overflow-y: auto; border: 1px solid var(--border); border-radius: var(--r); }
  .row { display: grid; grid-template-columns: auto minmax(0, 1fr) minmax(0, 1fr); gap: 12px; align-items: center; padding: 9px 14px; cursor: pointer; }
  .row + .row { border-top: 1px solid var(--border); }
  .row:hover { background: var(--surface-2); } .row.on { background: var(--accent-soft); }
  .row input { width: 18px; height: 18px; accent-color: var(--accent-mark); }
  .t { display: grid; } .none { padding: 12px 14px; }
  .prob { margin-top: 12px; color: var(--warn); } .prob summary { cursor: pointer; } .prob ul { margin: 6px 0; padding-left: 18px; color: var(--text-2); }
  .changes { margin: 8px 0; padding-left: 18px; display: grid; gap: 4px; }
  .err { color: var(--bad); }
  @media (max-width: 560px) { .row { grid-template-columns: auto minmax(0, 1fr); } .i { grid-column: 2; } }
</style>
