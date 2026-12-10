<script lang="ts">
  import type { CourseMarks, RecordsStore } from '../../core/records/types';
  import { GRADE_POINTS, cgpa, estimateGrade, gpa, marksSummary, round, sortSemesters } from '../../core/records/calc';

  import { nameOf } from './names';
  let { store, current }: { store: RecordsStore; current: CourseMarks[] } = $props();

  const sems = $derived(sortSemesters(Object.values(store.transcript)));
  const done = new Set<string>();
  // What-if: this semester's courses (from the Marks page), each with a guessed grade and credits.
  let plan = $state<Record<string, { grade: string; credits: number }>>({});
  $effect(() => {
    for (const m of current) if (!plan[m.code] && !done.has(m.code)) {
      done.add(m.code);
      plan[m.code] = { grade: estimateGrade(marksSummary(m)).absolute ?? 'B', credits: /^(CL|EL|DL)/.test(m.code) ? 1 : 3 };
    }
  });
  const planned = $derived(current.filter(m => plan[m.code]).map(m => ({ code: m.code, ...plan[m.code] })));
  const projSgpa = $derived(gpa(planned));
  const projCgpa = $derived(cgpa(sems, planned));
  const nowCgpa = $derived(cgpa(sems));
  const grades = Object.keys(GRADE_POINTS);
  const f2 = (x: number | null) => (x === null ? '–' : x.toFixed(2));
</script>

<div class="list">
  <article class="card black">
    <div class="kicker light">CGPA now</div>
    <div class="huge">{f2(sems.at(-1)?.cgpa ?? nowCgpa)}</div>
    {#if sems.length && nowCgpa !== null && sems.at(-1)?.cgpa != null && Math.abs(nowCgpa - sems.at(-1)!.cgpa!) > 0.02}
      <div class="small light">Computed from grades: {f2(nowCgpa)} (Flex may round or count repeats differently)</div>
    {/if}
    {#if !sems.length}<div class="small light">Open the Transcript page on Flex to save your grades.</div>{/if}
  </article>

  {#if current.length}
    <article class="card lime">
      <b>What if: this semester</b>
      <p class="small">Pick the grade you expect in each course. The starting guesses come from your marks so far.</p>
      <table>
        <tbody>
          {#each current as m (m.code)}
            {#if plan[m.code]}
              <tr>
                <td>{nameOf(m).title}</td>
                <td><input type="number" min="0" max="4" bind:value={plan[m.code].credits} aria-label="Credit hours" class="cr"> cr</td>
                <td><select bind:value={plan[m.code].grade} aria-label="Expected grade">{#each grades as g}<option>{g}</option>{/each}</select></td>
              </tr>
            {/if}
          {/each}
        </tbody>
      </table>
      <p class="proj">SGPA <b>{f2(projSgpa)}</b> · CGPA <b>{f2(projCgpa)}</b></p>
    </article>
  {/if}

  {#each [...sems].reverse() as s (s.semester)}
    <article class="card">
      <header><b>{s.semester}</b><span>SGPA <b>{f2(s.sgpa ?? gpa(s.courses))}</b>{#if s.cgpa !== null} · CGPA {f2(s.cgpa)}{/if}</span></header>
      <table>
        <tbody>
          {#each s.courses as c}
            <tr><td class="mute small">{c.code}</td><td>{c.title}</td><td>{c.credits ?? ''}</td><td><b>{c.grade}</b></td></tr>
          {/each}
        </tbody>
      </table>
    </article>
  {/each}
</div>

<style>
  .list { display: grid; gap: 12px; }
  .huge { font-size: 56px; font-weight: 700; letter-spacing: -0.04em; line-height: 1; margin: 4px 0; }
  .light { color: #cfcfcf; }
  header { display: flex; justify-content: space-between; margin-bottom: 6px; }
  table { width: 100%; border-collapse: collapse; font-size: 14px; }
  td { padding: 4px 6px; border-bottom: 1px solid rgba(0, 0, 0, 0.1); }
  .cr { width: 52px; padding: 3px 6px; }
  .proj { font-size: 20px; margin: 10px 0 0; }
</style>
