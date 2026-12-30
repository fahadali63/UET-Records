<script lang="ts">
  import crest from '../../assets/uet-crest.png';
  import { ui } from '../ui.svelte';
  import { GRADE_POINTS, sortSemesters } from '../../core/records/calc';
  import { creditsEarned, dmc } from '../../core/records/dmc';
  import { departmentOf } from '../../core/records/person';
  import { rec, setDetails } from './state.svelte';

  const sems = $derived(rec.store ? sortSemesters(Object.values(rec.store.transcript)) : []);
  const years = $derived(dmc(sems));
  const current = $derived(ui.coursesOf(ui.semesters[0] ?? '').filter(c => !c.marks.finalGrade));
  const cg = $derived(sems.at(-1)?.cgpa ?? null);
  const provisional = $derived(years.some(y => y.semesters.some(s => s.rows.some(r => r.provisional))));
  const f3 = (x: number | null) => (x === null ? '–' : x.toFixed(3));
  const asOf = $derived(new Date(rec.store?.updatedAt ?? Date.now()).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }));
  const GUESS: Record<string, string> = { CRP: 'B.Sc. City and Regional Planning' };
  const program = $derived(rec.profile?.program ?? GUESS[departmentOf(rec.rollNo)] ?? '');

  /** Typed in here, or as the LMS profile has it. */
  const father = $derived(rec.profile?.father ?? rec.store?.dues?.profile?.find(([k]) => /father/i.test(k))?.[1] ?? '');

  let photo = $state(true), percent = $state(false), running = $state(false);
  let room = $state(0);
  const PAPER = 794; // A4 at 96 pixels to the inch

  /* Always one page: when there is more than fits, everything on it gets smaller together until it does. */
  let paper = $state<HTMLElement>(), sheet = $state<HTMLElement>(), fontsIn = $state(false);
  document.fonts.ready.then(() => (fontsIn = true));
  $effect(() => {
    void [years, running && current, percent, photo && rec.profile?.photo, program, rec.profile?.name, father, fontsIn, room];
    if (!paper || !sheet) return;
    const css = getComputedStyle(paper), box = paper.getBoundingClientRect(), k = box.height / paper.offsetHeight;
    const end = box.bottom - parseFloat(css.paddingBottom) * k;
    for (let z = 1; z > 0.5; z -= 0.02) {
      sheet.style.zoom = String(z);
      if (sheet.getBoundingClientRect().bottom <= end + 0.5) break;
    }
  });

  function print() {
    const title = document.title;
    document.title = `DMC ${rec.rollNo}`; // the name a browser gives the PDF
    addEventListener('afterprint', () => { document.title = title; }, { once: true });
    window.print();
  }
</script>

{#if !sems.length}
  <div class="card empty"><b>No results to print yet</b><p class="muted small">Sign in to the LMS with the extension installed, or open your backup in Settings.</p></div>
{:else}
  <section class="card tools">
    <div class="fields">
      <label>Program<input value={program} maxlength="60" placeholder="B.Sc. Civil Engineering" oninput={e => setDetails({ program: e.currentTarget.value })}></label>
      <label>Father's name<input value={father} maxlength="60" placeholder="Leave empty to leave out" oninput={e => setDetails({ father: e.currentTarget.value })}></label>
    </div>
    <div class="opts">
      {#if rec.profile?.photo}<label><input type="checkbox" bind:checked={photo}> Photo</label>{:else}<button class="btn" onclick={() => ui.go('settings')}>Add a photo</button>{/if}
      <label><input type="checkbox" bind:checked={percent}> Percentages</label>
      {#if current.length}<label><input type="checkbox" bind:checked={running}> {ui.semesters[0]} courses in progress</label>{/if}
      <button class="btn primary" onclick={print}>Print or save as PDF</button>
    </div>
    <p class="muted small">The page has a space for your department to sign and stamp, and says that it needs their verification.</p>
  </section>

  <div class="desk" bind:clientWidth={room}>
    <article class="paper" bind:this={paper} style="zoom:{Math.min(1, (room || PAPER) / PAPER)}" aria-label="Preview of the printed record">
    <div class="sheet" bind:this={sheet}>
      <header>
        <img class="crest" src={crest} alt="">
        <div class="uni">
          <p class="name">University of Engineering and Technology, Lahore</p>
          <p class="kind">DMC</p>
        </div>
        {#if photo && rec.profile?.photo}<img class="me" src={rec.profile.photo} alt="">{/if}
      </header>

      <div class="id">
        <dl>
          <div><dt>Name</dt><dd>{rec.profile?.name}</dd></div>
          <div><dt>Registration no.</dt><dd>{rec.rollNo}</dd></div>
          <div><dt>Session</dt><dd>{rec.rollNo.slice(0, 4)}</dd></div>
          {#if father}<div><dt>Father's name</dt><dd>{father}</dd></div>{/if}
          {#if program}<div class="wide"><dt>Program</dt><dd>{program}</dd></div>{/if}
        </dl>
        <div class="sum"><div><b>{f3(cg)}</b><span>CGPA of 4.0</span></div><div><b>{creditsEarned(sems)}</b><span>credit hours earned</span></div></div>
      </div>

      {#snippet term(name: string, rows: { code: string; title: string; credits: number | null; grade: string; points: number | null; percent: number | null; provisional?: boolean }[], foot: string[][])}
        <table class:pc={percent}>
          <thead><tr><th colspan="2" class="t">{name}</th><th>CH</th>{#if percent}<th>%</th>{/if}<th>Grade</th><th>Points</th></tr></thead>
          <tbody>{#each rows as r}<tr><td class="c">{r.code}</td><td class="t">{r.title}</td><td>{r.credits ?? '–'}</td>{#if percent}<td>{r.percent ?? '–'}</td>{/if}<td class="g">{r.grade}{r.provisional ? '*' : ''}</td><td>{r.points === null ? '–' : r.points.toFixed(1)}</td></tr>{/each}</tbody>
          {#if foot.length}<tfoot><tr><td colspan={percent ? 6 : 5}><div>{#each foot as [k, v]}<span>{k} <b>{v}</b></span>{/each}</div></td></tr></tfoot>{/if}
        </table>
      {/snippet}

      {#each years as y}
        <section class="year">
          {#each y.semesters as s}{@render term(s.name, s.rows, [['Semester CH', String(s.credits)], ['Total CH', String(s.earned)], ['GPA', f3(s.sgpa)], ['CGPA', f3(s.cgpa)]])}{/each}
        </section>
      {/each}
      {#if running && current.length}
        <section class="year">{@render term(`${ui.semesters[0]}, in progress`, current.map(c => ({ code: c.code, title: c.title, credits: c.marks.credits, grade: '–', points: null, percent: null })), [])}</section>
      {/if}

      <div class="closing">
      <section class="verify" aria-label="For the department to fill in">
        <div class="lines">
          <p class="vt">Verification by the department</p>
          <div><span>Name</span></div><div><span>Designation</span></div><div><span>Signature</span></div><div><span>Date</span></div>
        </div>
        <div class="stamp">Stamp</div>
      </section>

      <footer>
        <p class="scale">{#each Object.entries(GRADE_POINTS) as [g, p]}<span><b>{g}</b> {p.toFixed(1)}</span>{/each}</p>
        <p>CH: credit hours. Points: grade points × credit hours. Results from the UET LMS as of {asOf}.{provisional ? ' * Provisional result.' : ''}</p>
        <p class="needs">This DMC needs verification by the department.</p>
      </footer>
      </div>
    </div>
    </article>
  </div>
{/if}

<style>
  .tools { display: grid; gap: 14px; padding: var(--pad); margin-bottom: 16px; }
  .fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr)); gap: 10px; }
  .fields label { display: grid; gap: 4px; font-size: var(--fs-sm); color: var(--text-2); }
  .opts { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 20px; }
  .opts label { display: inline-flex; align-items: center; gap: 8px; min-height: var(--hit); cursor: pointer; }
  .opts input { width: 18px; height: 18px; min-height: 0; accent-color: var(--accent-mark); }
  .opts .primary { margin-left: auto; }
  .desk { display: grid; justify-content: center; }

  /* The sheet has its own print scale and stays light in the dark theme, because it is printed as it looks. */
  .paper { --ink: #0f0765; --gold: #ae8600; --text: #1b1a2e; --soft: #53526a; --line: #d3d1e0; box-sizing: border-box; width: 210mm; height: 296.5mm; overflow: hidden; display: flex; flex-direction: column; padding: 9mm 11mm 7mm; background: #fff; color: var(--text); box-shadow: var(--shadow-card); font-size: 7.4pt; line-height: 1.25; font-variant-numeric: tabular-nums; }
  .sheet { flex: 1 0 auto; display: flex; flex-direction: column; }
  header { display: flex; align-items: center; gap: 5mm; padding-bottom: 3mm; border-bottom: 1.6pt solid var(--ink); box-shadow: 0 0.9mm 0 -0.3mm #fff, 0 1.3mm 0 -0.3mm var(--gold); }
  .uni { flex: 1; }
  .name { font-size: 15.5pt; font-weight: 700; white-space: nowrap; letter-spacing: -0.02em; line-height: 1.2; color: var(--ink); }
  .kind { font-size: 14pt; line-height: 1.3; color: var(--ink); font-weight: 600; letter-spacing: 0.02em; }
  header img { flex: none; width: 21mm; height: 21mm; }
  .me { border-radius: 2.5mm; object-fit: cover; }
  .id { display: flex; justify-content: space-between; gap: 8mm; padding: 3.6mm 0 2mm; }
  dl { flex: 1; display: grid; grid-template-columns: 1.4fr 1.1fr 0.5fr; gap: 1.6mm 5mm; margin: 0; }
  .wide { grid-column: span 2; }
  dt { font-size: 7pt; color: var(--soft); }
  dd { margin: 0; font-size: 9pt; font-weight: 600; }
  .sum { display: flex; gap: 7mm; padding-left: 7mm; border-left: 0.6pt solid var(--line); }
  .sum div { display: grid; align-content: center; }
  .sum b { font-size: 20pt; font-weight: 600; letter-spacing: -0.03em; line-height: 1.1; color: var(--ink); }
  .sum span { color: var(--soft); white-space: nowrap; }

  /* one row per academic year: the fall semester beside the spring one */
  .year { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 6mm; align-items: start; padding-top: 1mm; break-inside: avoid; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 1.4mm; break-inside: avoid; }
  th, td { padding: 0.36mm 0; text-align: right; font-weight: 400; vertical-align: top; }
  th { padding-bottom: 0.8mm; border-bottom: 0.8pt solid var(--ink); font-size: 6.8pt; color: var(--soft); vertical-align: bottom; }
  th.t { font-size: 9pt; font-weight: 700; color: var(--ink); }
  .t, .c { text-align: left; }
  .c { width: 13.5mm; color: var(--soft); white-space: nowrap; }
  td.t { padding-right: 1mm; }
  th:not(.t), td:not(.t, .c) { width: 8.6mm; }
  th:nth-child(2) { width: 5mm; }
  .g { font-weight: 600; }
  tbody tr + tr td { border-top: 0.4pt solid #e9e8f0; }
  tfoot td { padding-top: 0.9mm; border-top: 0.8pt solid var(--gold); }
  tfoot div { display: flex; justify-content: space-between; color: var(--soft); }
  tfoot b { color: var(--ink); }
  /* left blank on purpose: the department fills this in by hand */
  .closing { margin-top: auto; padding-top: 2mm; break-inside: avoid; }
  .verify { display: grid; grid-template-columns: minmax(0, 1fr) 46mm; gap: 8mm; }
  .lines { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 8mm; align-content: space-between; }
  .vt { grid-column: 1 / -1; font-size: 9pt; font-weight: 700; color: var(--ink); }
  .lines div { display: flex; align-items: end; height: 8.8mm; border-bottom: 0.6pt solid var(--ink); padding-bottom: 0.6mm; color: var(--soft); }
  .stamp { height: 23mm; display: grid; place-items: end center; padding-bottom: 1mm; border: 0.8pt dashed var(--soft); border-radius: 2mm; color: var(--soft); }
  footer { padding-top: 2mm; display: grid; gap: 0.8mm; font-size: 6.8pt; color: var(--soft); }
  .needs { font-weight: 600; }
  .needs, .scale { color: var(--ink); }
  .scale { display: flex; justify-content: space-between; padding: 1.2mm 0; border-block: 0.6pt solid var(--line); }

  @media (max-width: 640px) { .opts .primary { margin-left: 0; width: 100%; } }
  @page dmc { size: A4; margin: 0; }
  @media print {
    .tools { display: none; }
    .desk { display: block; }
    .paper { page: dmc; zoom: 1 !important; break-inside: avoid; box-shadow: none; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  }
</style>
