<script lang="ts">
  import { ui } from '../ui.svelte';
  import { rec } from './state.svelte';
  import { GRADE_POINTS, cgpa, estimateGrade, gpa, marksSummary, sortSemesters } from '../../core/records/calc';

  const sems = $derived(rec.store ? sortSemesters(Object.values(rec.store.transcript)) : []);
  const current = $derived(ui.courses.filter(c => c.marks));
  const done = new Set<string>();
  // What-if: this semester's courses, each with a guessed grade and credits.
  let plan = $state<Record<string, { grade: string; credits: number }>>({});
  $effect(() => {
    for (const c of current) if (!done.has(c.code)) {
      done.add(c.code);
      plan[c.code] = { grade: estimateGrade(marksSummary(c.marks!)).absolute ?? 'B', credits: /^(CL|EL|DL|SL)/.test(c.code) ? 1 : 3 };
    }
  });
  const planned = $derived(current.filter(c => plan[c.code]).map(c => ({ code: c.code, ...plan[c.code] })));
  const projSgpa = $derived(gpa(planned));
  const projCgpa = $derived(cgpa(sems, planned));
  const nowCgpa = $derived(cgpa(sems));
  const shownCgpa = $derived(sems.at(-1)?.cgpa ?? nowCgpa);
  const grades = Object.keys(GRADE_POINTS);
  const f2 = (x: number | null | undefined) => (x == null ? '–' : x.toFixed(2));
</script>

<div class="top">
  <article class="card dark">
    <div class="kicker">CGPA now</div>
    <div class="huge">{f2(shownCgpa)}</div>
    {#if sems.length && nowCgpa !== null && sems.at(-1)?.cgpa != null && Math.abs(nowCgpa - sems.at(-1)!.cgpa!) > 0.02}
      <div class="small soft">Worked out from your grades: {f2(nowCgpa)}. Flex may round or count repeated courses differently.</div>
    {/if}
    {#if !sems.length}<div class="small soft">Open the Transcript page on Flex to save your grades.</div>{/if}
  </article>

  {#if current.length}
    <article class="card whatif">
      <div class="wh"><b>What if: this semester</b><span class="proj">SGPA <b>{f2(projSgpa)}</b> · CGPA <b>{f2(projCgpa)}</b></span></div>
      <p class="small mute">Pick the grade you expect in each course. The starting guesses come from your marks so far.</p>
      <div class="plan">
        {#each current as c (c.code)}
          {#if plan[c.code]}
            <div class="pr">
              <span class="t"><b>{c.title}</b><span class="mute small">{c.code}</span></span>
              <label class="small"><input type="number" min="0" max="4" bind:value={plan[c.code].credits} aria-label="Credit hours for {c.code}"> cr</label>
              <select bind:value={plan[c.code].grade} aria-label="Expected grade for {c.code}">{#each grades as g}<option>{g}</option>{/each}</select>
            </div>
          {/if}
        {/each}
      </div>
    </article>
  {/if}
</div>

<div class="sems">
  {#each [...sems].reverse() as s (s.semester)}
    <article class="card">
      <header><b>{s.semester}</b><span class="small">SGPA <b>{f2(s.sgpa ?? gpa(s.courses))}</b>{#if s.cgpa !== null} · CGPA {f2(s.cgpa)}{/if}</span></header>
      {#each s.courses as c}
        <div class="cr"><span class="mute small">{c.code}</span><span>{c.title}</span><span class="mute small">{c.credits ?? ''} cr</span><span class="g">{c.grade}</span></div>
      {/each}
    </article>
  {/each}
</div>

<style>
  .top { display: grid; gap: 14px; grid-template-columns: minmax(220px, 1fr) minmax(0, 2fr); margin-bottom: 14px; }
  @media (max-width: 800px) { .top { grid-template-columns: 1fr; } }
  article { border-radius: 22px; padding: 18px 20px; }
  .dark { background: linear-gradient(150deg, #1d3b29, #2f5d40); color: #fff; border: 0; }
  .dark .kicker { color: #b9d4bd; }
  .huge { font-size: 60px; font-weight: 800; letter-spacing: -0.05em; line-height: 1; margin: 8px 0; }
  .soft { color: #cfe3d1; }
  .whatif { background: linear-gradient(150deg, #f3f8f0, #e2f0dc); border-color: var(--green-200); }
  .wh { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; align-items: baseline; }
  .proj { font-size: 18px; }
  .whatif p { margin: 4px 0 10px; }
  .plan { display: grid; gap: 6px; }
  .pr { display: grid; grid-template-columns: 1fr auto auto; gap: 10px; align-items: center; background: rgba(255, 255, 255, 0.8); border-radius: 12px; padding: 6px 8px 6px 12px; }
  .pr .t { display: grid; min-width: 0; } .pr .t b { font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .pr input { width: 56px; padding: 4px 8px; }
  .sems { display: grid; gap: 14px; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); }
  header { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 8px; }
  .cr { display: grid; grid-template-columns: 70px 1fr auto 40px; gap: 8px; padding: 7px 0; border-top: 1px solid var(--line); font-size: 14px; align-items: center; }
  .g { justify-self: end; font-weight: 800; background: var(--green-100); color: var(--green-900); border-radius: 999px; padding: 1px 8px; font-size: 13px; }
</style>
