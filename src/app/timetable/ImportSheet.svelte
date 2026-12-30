<script lang="ts">
  import Dialog from '../Dialog.svelte';
  import { currentSemester, groupName, ownSemester, parsePdf, type PdfCourse } from '../../core/timetable/pdf';
  import type { Page } from '../../core/timetable/pdfPage';
  import { rec } from '../records/state.svelte';
  import { PAPER, classesCsv, examsCsv, isMine, parseCsv, parseSheets, type Sheet } from '../../core/timetable/parse';
  import { mendTitle } from '../../core/timetable/match';
  import { schemeFor } from '../../core/records/schemes';
  import { clock, shortDate, sortSlots, span } from '../../core/timetable/plan';
  import { DAYS, codeKey, examKey, type ClassCourse, type Exam } from '../../core/timetable/types';
  import { download, tt } from './state.svelte';

  let { kind, onclose }: { kind: 'classes' | 'exams'; onclose: () => void } = $props();
  type Row = { key: string; unique: string; code: string; title: string; section: string; info: string; group: string; own: boolean | null; on: boolean; course?: ClassCourse; exam?: Exam };
  let rows = $state<Row[]>([]);
  let problems = $state<string[]>([]);
  let file = $state(''), error = $state(''), query = $state(''), examKind = $state('Final'), busy = $state(false), read = $state(0);
  let paper = $state(PAPER), openEnded = $state(0), scanned = $state(false);
  let done = $state<string[] | null>(null);
  let last = $state.raw<{ sheets: Sheet[] } | { pages: Page[]; total: number }>({ sheets: [] });
  let group = $state(''), missing = $state<string[]>([]), otherTerm = $state('');
  const roll = $derived(rec.rollNo), semester = $derived(currentSemester(roll, tt.semester));
  const groups = $derived([...new Set(rows.map(r => r.group).filter(Boolean))].sort());

  const shown = $derived(rows.filter(r => { const q = query.trim().toLowerCase(); return (!group || !r.group || r.group === group) && (!q || [r.code, r.title, r.section].some(v => v.toLowerCase().includes(q))); }));
  const picked = $derived(rows.filter(r => r.on));
  const result = $derived(tt.preview({ courses: picked.flatMap(r => r.course ?? []), exams: picked.flatMap(r => r.exam ?? []) }));

  async function open(e: Event) {
    const input = e.target as HTMLInputElement, f = input.files?.[0];
    input.value = ''; // so picking the same file again works
    if (!f) return;
    error = ''; rows = []; problems = []; file = ''; query = ''; group = ''; missing = []; otherTerm = ''; read = 0; scanned = false; busy = true;
    try {
      if (f.size > 15_000_000) throw new Error('That file is too large (over 15 MB).');
      if (/\.xlsx$/i.test(f.name)) {
        const { default: readXlsx } = await import('read-excel-file/browser');
        last = { sheets: (await readXlsx(f)).map(s => ({ name: s.sheet, rows: s.data })) };
      } else if (/\.(csv|txt)$/i.test(f.name)) last = { sheets: [{ name: '', rows: parseCsv(await f.text()) }] };
      else if (/\.pdf$/i.test(f.name)) {
        const [{ readPdf }, pdfjs, worker] = await Promise.all([import('../../core/timetable/pdfPage'), import('pdfjs-dist/legacy/build/pdf.min.mjs'), import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')]);
        pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
        const data = new Uint8Array(await f.arrayBuffer());
        last = await readPdf(pdfjs, data.slice());
        if (last.pages.every(p => !p.words.length)) { // a scan inside a PDF
          const ocr = await import('./ocr'), pictures = await ocr.pdfPictures(pdfjs, data);
          last = { pages: await ocr.readPictures(pictures, x => (read = x)), total: last.total };
          scanned = true;
        }
      }
      else if (/^image\//.test(f.type) || /\.(png|jpe?g|webp|heic)$/i.test(f.name)) {
        const ocr = await import('./ocr');
        const picture = await ocr.openPicture(f).catch(() => { throw new Error('This browser cannot open that kind of picture. Save it as a JPG or PNG, or take a screenshot of it.'); });
        last = { pages: await ocr.readPictures([picture], x => (read = x)), total: 1 };
        scanned = true;
      }
      else throw new Error(/\.xls$/i.test(f.name) ? 'This is the old .xls format. Open it in Excel or Google Sheets and save it as .xlsx.' : 'Choose a picture, or a .pdf, .xlsx or .csv file.');
      file = f.name;
      load();
    } catch (x) { error = x instanceof Error && /^(That|This|Choose)/.test(x.message) ? x.message : 'Could not read that file. It may be damaged or protected.'; }
    busy = false;
  }

  function load() {
    const mine = tt.mine, p = 'pages' in last ? parsePdf(last.pages, mine, examKind, paper) : parseSheets(last.sheets, examKind, mine, paper);
    if (scanned) {
      const titles = [...Object.values(rec.store?.marks ?? {}), ...(schemeFor(roll)?.courses ?? [])];
      for (const c of [...p.courses, ...p.exams]) if (c.code === c.title) c.code = c.title = mendTitle(c.title, titles);
    }
    problems = scanned ? p.problems.map(x => x.replace(/^This PDF is a scan.*/, 'No writing was found in this picture.').replace(/has no table lines, so it was not read/, 'shows no table lines. Take the picture straight on, in good light, with the whole table in it')) : p.problems;
    openEnded = kind === 'exams' ? p.openEnded : 0;
    if ('pages' in last && last.total > last.pages.length) problems = [...problems, `Only the first ${last.pages.length} of ${last.total} pages were read`];
    const info = (c: ClassCourse | Exam) => (c as Partial<PdfCourse>).group; // only PDFs say which semester a table is for
    const make = (x: ClassCourse | Exam, key: string, info: string, i: number) => ({ key, unique: key + '#' + i, code: x.code, title: x.title, section: x.section, info, group: '', own: null, on: false });
    const whose = (x: ClassCourse | Exam) => { const g = info(x); return { group: g ? groupName(g) : '', own: g ? ownSemester(g, roll, tt.semester) : null }; };
    rows = kind === 'classes'
      ? p.courses.filter(c => c.slots.length).map((c, i) => ({ ...make(c, codeKey(c.code), sortSlots(c.slots).map(s => `${DAYS[s.day]} ${clock(s.start)}–${clock(s.end)}`).join(', '), i), course: { code: c.code, title: c.title, section: c.section, teacher: c.teacher, slots: c.slots }, ...whose(c) }))
      : p.exams.map((x, i) => ({ ...make(x, examKey(x), `${x.kind ? x.kind + ' · ' : ''}${shortDate(x.date)}, ${clock(x.start)}–${clock(x.end)}`, i), exam: { code: x.code, title: x.title, section: x.section, kind: x.kind, date: x.date, start: x.start, end: x.end, room: x.room }, ...whose(x) }));
    // Tick the student's own rows, but only where the file leaves no choice between sections.
    const own = rows.filter(r => isMine(r, mine));
    for (const r of own) {
      const same = own.filter(o => o.key === r.key), sem = same.filter(o => o.own); // the same course can be in two semesters' tables
      r.on = same.length === 1 || (sem.length === 1 && sem[0] === r);
    }
    // Open on the student's own semester when the headings give it. With no LMS course found in it, take that semester's
    // rows as theirs, unless it has sections to choose from.
    const term = rows.filter(r => r.own);
    group = term[0]?.group ?? '';
    if (!own.length && new Set(term.map(r => r.group)).size === 1) for (const r of term) r.on = !term.some(o => o !== r && o.key === r.key);
    if (rows.length && own.length) missing = mine.filter(m => !(kind === 'exams' && /L$/i.test(m.code)) && !own.some(r => codeKey(r.code) === codeKey(m.code))).map(m => m.title);
    const terms = [...new Set((kind === 'classes' ? p.courses : p.exams).map(c => info(c)?.term).filter(Boolean))];
    otherTerm = tt.semester && terms.length && !terms.includes(tt.semester) ? terms.join(', ') : '';
    if (!rows.length && !problems.length) error = `No ${kind} found in that file.`;
    if (!rows.length && p[kind === 'classes' ? 'exams' : 'courses'].length) error = kind === 'classes' ? 'This looks like a date sheet. Import it on the Exams page.' : 'This looks like a class timetable. Import it on the Timetable page.';
  }
  const noTable = $derived(!!semester && groups.some(g => /^Semester/.test(g)) && !groups.some(g => g.startsWith(`Semester ${semester}`)) && !rows.some(r => r.on));
  function toggle(r: Row) {
    r.on = !r.on;
    if (r.on) for (const o of rows) if (o !== r && o.key === r.key) o.on = false; // one section per course
  }
  function tickShown() { for (const r of shown) if (!rows.some(o => o.on && o.key === r.key)) r.on = true; }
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
    <p class="muted small">{#if kind === 'classes'}Upload your department's timetable as a PDF, a scan or a photo, and the app looks for your classes in it{semester ? `, in semester ${semester}` : ''}.{:else}Upload your department's date sheet as a PDF, a scan or a photo, and the app looks for your papers in it{semester ? `, in semester ${semester}` : ''}.{/if} It also reads an Excel (.xlsx) or CSV list: one heading row with <b>Code</b> or <b>Subject</b>, {#if kind === 'classes'}<b>Day</b> and <b>Time</b> (or Start and End), and optionally Title, Section, Teacher and Room{:else}<b>Date</b> and <b>Time</b> (or Start and End), and optionally Title, Section, Exam and Room{/if}. The file is read on your device and is not uploaded.</p>
    <div class="pick">
      <label class="btn primary">{busy ? (read ? `Reading… ${Math.round(read * 100)}%` : 'Reading…') : file ? 'Choose another file' : 'Choose file'}<input type="file" accept=".pdf,.xlsx,.csv,.txt,image/*" onchange={open} disabled={busy}></label>
      <button class="btn" onclick={template}>Template</button>
      {#if kind === 'exams'}<label class="kind small">If the sheet doesn't say, these are
        <select bind:value={examKind} onchange={() => file && load()}><option value="Mid">Mid</option><option value="Final">Final</option></select> exams</label>{/if}
    </div>
    {#if error}<p class="err" role="alert">{error}</p>{/if}

    {#if rows.length}
      <div class="found"><b>{rows.length} found in {file}</b><input bind:value={query} placeholder="Search code, title or section" aria-label="Search the file"></div>
      {#if scanned}<p class="small note"><b class="state warn">Read from a picture.</b> Letters can be wrong, so check each one against it. You can correct them after adding.</p>{/if}
      {#if otherTerm}<p class="small note" role="alert"><b class="state warn">Another semester.</b> This file says {otherTerm}, but your current semester is {tt.semester}.</p>{/if}
      {#if noTable}<p class="small note"><b class="state warn">Not your semester.</b> You are in semester {semester}, and this file has nothing for it.</p>{/if}
      {#if openEnded}<p class="small note"><b class="state warn">No finishing times.</b> The sheet gives only when papers start. Papers last
        <select value={paper} onchange={e => { paper = +e.currentTarget.value; load(); }} aria-label="How long papers last">{#each [60, 90, 120, 150, 180] as m}<option value={m}>{span(m)}</option>{/each}</select></p>{/if}
      {#if groups.length > 1}<div class="pick"><select bind:value={group} aria-label="Show one semester or section"><option value="">All semesters and sections</option>{#each groups as g}<option value={g}>{g}</option>{/each}</select>
        {#if group}<button class="btn" onclick={tickShown}>Tick all shown</button>{/if}</div>{/if}
      <p class="muted small">{picked.length ? `${picked.length} ticked. ` : ''}Check these before adding them. Yours are ticked when the file leaves no doubt; otherwise choose them yourself.</p>
      <div class="rows">
        {#each shown.slice(0, 200) as r (r.unique)}
          <label class="row" class:on={r.on}><input type="checkbox" checked={r.on} onchange={() => toggle(r)}>
            <span class="t"><b>{r.title || r.code}</b><span class="faint small">{r.code === r.title ? '' : r.code + ' · '}{r.group ? r.group : r.section ? 'Section ' + r.section : groups.length ? 'Semester not given' : ''}</span></span><span class="small muted i">{r.info}</span></label>
        {:else}<p class="faint small none">Nothing here{query ? ` matches “${query}”` : ''}.</p>{/each}
        {#if shown.length > 200}<p class="faint small none">Showing 200 of {shown.length}. Search to narrow it down.</p>{/if}
      </div>
    {/if}
    {#if missing.length}<p class="small note miss"><b class="state warn">Not in this file:</b> {missing.join(', ')}. Add {missing.length > 1 ? 'these' : 'this one'} by hand{kind === 'exams' ? ' if you expect a paper' : ''}.</p>{/if}
    {#if problems.length}
      <details class="small prob" open={!rows.length}><summary>{rows.length ? `${problems.length} ${'pages' in last ? 'thing' : 'row'}${problems.length > 1 ? 's' : ''} to check or add by hand` : 'This file could not be read'}</summary>
        <ul>{#each problems.slice(0, 30) as p}<li>{p}</li>{/each}</ul>{#if problems.length > 30}<p>and {problems.length - 30} more</p>{/if}</details>
    {/if}
    {#if rows.length}<div class="end"><button class="btn primary" disabled={!picked.length} onclick={apply}>Add {picked.length || ''} to my {kind === 'classes' ? 'timetable' : 'exams'}</button></div>{/if}
  {/if}
</Dialog>

<style>
  .pick { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 14px 0; }
  .pick label.btn { position: relative; cursor: pointer; }
  .pick input[type='file'] { position: absolute; inset: 0; opacity: 0; width: 100%; height: 100%; cursor: pointer; }
  .pick label.btn:focus-within { outline: 2px solid var(--text); outline-offset: 2px; }
  .kind { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
  .found { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-bottom: 6px; }
  .found input { width: 260px; max-width: 100%; }
  .rows { margin-top: 10px; max-height: 320px; overflow-y: auto; border: 1px solid var(--border); border-radius: var(--r); background: var(--surface); }
  .row { display: grid; grid-template-columns: auto minmax(0, 1fr) minmax(0, 1fr); gap: 12px; align-items: center; padding: 9px 14px; cursor: pointer; }
  .row + .row { border-top: 1px solid var(--border); }
  .row:hover { background: var(--surface-2); } .row.on { background: var(--accent-soft); }
  .row input { width: 18px; height: 18px; accent-color: var(--accent-mark); }
  .t { display: grid; } .none { padding: 12px 14px; }
  .prob { margin-top: 12px; color: var(--warn); } .prob summary { cursor: pointer; } .prob ul { margin: 6px 0; padding-left: 18px; color: var(--text-2); }
  .changes { margin: 8px 0; padding-left: 18px; display: grid; gap: 4px; }
  .note { margin: 6px 0; } .note select { margin-left: 4px; } .miss { margin-top: 10px; }
  @media (max-width: 560px) { .row { grid-template-columns: auto minmax(0, 1fr); } .i { grid-column: 2; } }
</style>
