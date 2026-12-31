<script lang="ts">
  import { ui } from '../ui.svelte';
  import { gpa, sortSemesters } from '../../core/records/calc';
  import { aimFor, degree, pathAhead, planFor, roundUp } from '../../core/records/degree';
  import { rec } from './state.svelte';

  /** The whole degree side by side: a bar for each semester's GPA, a dot for each credit hour, and what is still to come. */
  let { chosen, onchoose }: { chosen: string; onchoose: (semester: string) => void } = $props();
  const store = $derived(rec.store);
  const sems = $derived(sortSemesters(Object.values(store?.transcript ?? {})));
  const d = $derived(degree(rec.rollNo, Object.values(store?.transcript ?? {}), Object.values(store?.marks ?? {}), rec.profile?.hours ?? null));
  const cg = $derived(d.counted ? d.points / d.counted : null);
  const change = $derived(sems.length > 1 && cg !== null && sems[0].cgpa !== null ? cg - sems[0].cgpa : null);
  const target = $derived(aimFor(d, rec.profile?.aim));
  const plan = $derived(planFor(d, target));
  const need = $derived(plan?.state === 'possible' ? plan.need : null);
  const ahead = $derived(pathAhead(d, sems.at(-1)?.semester ?? '', ui.semesters[0] ?? ''));

  interface Col { name: string; gpa: number | null; credits: number; kind: 'past' | 'now' | 'later' }
  const cols = $derived<Col[]>([
    ...sems.map((s): Col => ({ name: s.semester, gpa: s.sgpa ?? gpa(s.courses), credits: s.courses.reduce((t, c) => t + (c.credits ?? 0), 0), kind: 'past' })),
    ...ahead.map((a): Col => ({ name: a.semester, gpa: need, credits: a.credits, kind: a.now ? 'now' : 'later' }))
  ]);
  // bars start a little under the lowest semester, so the differences can be seen; each carries its number
  const low = $derived(Math.max(0, Math.min(...cols.map(c => c.gpa ?? 4)) - 0.5));
  const height = (v: number) => Math.max(5, ((v - low) / (4 - low)) * 100);
  const short = (n: string) => n.replace(/^(Fall|Spring|Summer) \d\d(\d\d)$/, (_, t: string, y: string) => `${t === 'Spring' ? 'Spr' : t === 'Summer' ? 'Sum' : t} ’${y}`);
</script>

{#snippet inside(c: Col)}
  <span class="col">{#if c.gpa !== null}<span class="pole" style="height:{height(c.gpa)}%"><b class="num">{c.kind === 'past' ? c.gpa.toFixed(2) : roundUp(c.gpa)}</b></span>{/if}</span>
  <span class="nm">{short(c.name)}</span>
  <span class="dots" aria-hidden="true">{#each { length: Math.min(30, c.credits) } as _}<i></i>{/each}</span>
{/snippet}

<section class="path" aria-label="Your degree">
  <div class="cg">
    <div>{#if cg === null}<p><strong>No CGPA yet.</strong> It shows here after your first results.</p>{:else}<b class="num">{cg.toFixed(2)}</b>
      <p>CGPA{#if change !== null && Math.abs(change) >= 0.005}, <span class="state {change > 0 ? 'good' : 'warn'}">{change > 0 ? 'up' : 'down'} {Math.abs(change).toFixed(2)}</span> since your first semester{/if}</p>{/if}</div>
    <p class="hours"><strong>{d.done}{d.total !== null ? ` of ${d.total}` : ''}</strong> credit hours done.{' '}<br>One dot for each.</p>
  </div>
  <div class="sems" class:many={cols.length > 8} style="--n:{cols.length}" role="group" aria-label="Your semesters. Choose one to see its results.">
    {#each cols as c (c.name)}
      {#if c.kind === 'past'}
        <button class="s" class:on={c.name === chosen} aria-pressed={c.name === chosen} aria-label="{c.name}: GPA {c.gpa?.toFixed(2) ?? 'none'}, {c.credits} credit hours" onclick={() => onchoose(c.name)}>{@render inside(c)}</button>
      {:else}
        <div class="s {c.kind}"><span class="sr">{c.name}, {c.kind === 'now' ? 'running' : 'still to come'}: {c.credits} credit hours{c.gpa !== null ? `, ${roundUp(c.gpa)} needed for your target` : ''}</span>{@render inside(c)}</div>
      {/if}
    {/each}
  </div>
  <div class="goal">
    {#if !plan}<p>Set the credit hours in your degree, and this shows what you need to finish with the CGPA you want.</p>
    {:else if plan.state === 'done'}<p><strong>All {d.total} credit hours are done.</strong></p>
    {:else}
      <div><p>To graduate with</p><b class="num">{target.toFixed(2)}</b></div>
      <p>{#if plan.state === 'possible'}Average <strong>{roundUp(plan.need)}</strong> in the {plan.hours} credit hours left{:else if plan.state === 'reached'}<span class="state good">Already secured.</span> Passing the rest is enough{:else}<span class="state bad">Out of reach.</span> Straight A’s would bring you to {plan.best.toFixed(2)}{/if}</p>
    {/if}
    <button class="btn" onclick={() => ui.go('gpa')}>{plan ? 'Change target' : 'Set it'}</button>
  </div>
</section>

<style>
  .path { display: grid; padding-top: 4px; grid-template-columns: 200px minmax(0, 1fr) 180px; gap: 32px; margin: 0 4px 26px; }
  p { color: var(--text-2); }
  strong { color: var(--text); }
  .cg { display: flex; flex-direction: column; justify-content: space-between; gap: 14px; }
  .cg b { display: block; margin-left: -0.05em; font-size: 100px; font-weight: 500; letter-spacing: -0.065em; line-height: 0.8; }
  .cg div p { margin-top: 16px; font-size: var(--fs-md); line-height: 1.4; }
  .sems { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); grid-template-rows: minmax(120px, 1fr) auto auto; gap: 7px 10px; }
  /* the three rows are shared, so every bar stands on one line */
  .s { display: grid; grid-row: span 3; grid-template-rows: subgrid; min-width: 0; padding: 0; border: 0; border-radius: var(--r); background: none; }
  .col { display: flex; align-items: flex-end; padding-top: 22px; border-bottom: 1.5px solid var(--text); }
  .pole { position: relative; width: 100%; border-radius: var(--r) var(--r) 0 0; box-shadow: inset 0 0 0 1px var(--hatch); background: repeating-linear-gradient(135deg, var(--hatch) 0 1px, transparent 1px 7px); transition: background-color 0.15s ease-out; }
  .pole b { position: absolute; left: -6px; right: -6px; bottom: calc(100% + 2px); text-align: center; font-size: var(--fs); }
  button.s:hover .pole { box-shadow: inset 0 0 0 1.5px var(--text-3); }
  .on .pole, button.on:hover .pole { background: var(--text); box-shadow: none; }
  /* not earned yet: only outlined */
  .now .pole, .later .pole { background: none; box-shadow: none; border: 1.5px dashed var(--text-3); border-bottom: 0; }
  .now .pole b, .later .pole b { font-weight: 500; color: var(--text-2); }
  .nm { text-align: center; font-size: var(--fs-sm); color: var(--text-2); white-space: nowrap; }
  .many .nm { white-space: normal; line-height: 1.2; }
  .many .pole b { font-size: var(--fs-xs); }
  .on .nm { color: var(--text); font-weight: 600; }
  .dots { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); align-content: start; align-self: start; gap: 4px; width: 100%; max-width: 96px; margin: 0 auto; }
  i { aspect-ratio: 1; border-radius: 50%; background: var(--text-3); }
  .now i { background: var(--accent); box-shadow: inset 0 0 0 1.5px var(--text); }
  .later i { background: none; box-shadow: inset 0 0 0 1.5px var(--hatch); }
  .goal { display: flex; flex-direction: column; justify-content: space-between; align-items: flex-start; gap: 12px; padding-left: 24px; border-left: 1px solid var(--border-strong); }
  .goal b { display: block; font-size: 44px; font-weight: 500; letter-spacing: -0.05em; line-height: 1.05; }
  @media (max-width: 1180px) and (min-width: 761px) { .path { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); } .sems { grid-column: 1 / -1; grid-row: 1; } }
  @media (max-width: 760px) {
    .path { grid-template-columns: minmax(0, 1fr); gap: 20px; margin-inline: 4px; }
    .cg { gap: 4px; } .cg b { font-size: 88px; } .hours br { display: none; }
    .sems { grid-template-rows: 116px auto auto; column-gap: 5px; }
    .pole { border-radius: 7px 7px 0 0; } .pole b { font-size: var(--fs-xs); }
    .nm { font-size: 10px; letter-spacing: -0.02em; }
    .dots { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 2.5px; }
    .goal { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 4px 20px; padding: 0; border: 0; }
    .goal > :first-child:not(p) { grid-row: 1 / 3; }
    .goal > p:first-child { grid-column: 1 / -1; }
    .goal .btn { justify-self: start; }
    .path { padding-top: 6px; }
  }
</style>
