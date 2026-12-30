<script lang="ts">
  import { ui } from '../ui.svelte';
  import { gpa, sortSemesters } from '../../core/records/calc';
  import { rec } from './state.svelte';

  /** CGPA with a bar for each semester; choosing one shows its results beside it. */
  const sems = $derived(sortSemesters(Object.values(rec.store?.transcript ?? {})));
  let chosen = $state('');
  const cur = $derived(sems.find(s => s.semester === chosen) ?? sems.at(-1));
  const cg = $derived(sems.at(-1)?.cgpa ?? null);
  const change = $derived(sems.length > 1 && cg !== null && sems[0].cgpa !== null ? cg - sems[0].cgpa : null);
  const sg = (s: (typeof sems)[number]) => s.sgpa ?? gpa(s.courses);
  // bars start a little under the lowest semester, so the differences can be seen; each carries its number
  const low = $derived(Math.max(0, Math.floor((Math.min(...sems.map(s => sg(s) ?? 4)) - 0.35) * 4) / 4));
  const height = (v: number | null) => (v === null ? 0 : Math.max(4, ((v - low) / (4 - low)) * 100));
  const results = $derived([...(cur?.courses ?? [])].sort((a, b) => (b.percent ?? -1) - (a.percent ?? -1)));
  const short = (n: string) => n.replace(/^(Fall|Spring|Summer) \d\d(\d\d)$/, (_, t: string, y: string) => `${t === 'Spring' ? 'Spr' : t === 'Summer' ? 'Sum' : t} ’${y}`);
  const twice = $derived(new Set(results.filter((r, i) => results.some((o, k) => k !== i && o.title === r.title)).map(r => r.code)));
</script>

{#if cur}
  <section class="card gpa" aria-label="GPA and results">
    <div class="left">
      <div class="big"><b class="num">{cg?.toFixed(2) ?? '–'}</b><p>CGPA{#if change !== null && Math.abs(change) >= 0.005}<br><b class="state {change > 0 ? 'good' : 'warn'}">{change > 0 ? 'up' : 'down'} {Math.abs(change).toFixed(2)}</b><br>since {sems[0].semester}{/if}</p></div>
      <div class="bars" style="--n:{sems.length}" role="group" aria-label="SGPA by semester. Choose one to see its results.">
        {#each sems as s (s.semester)}
          <button class:on={s === cur} aria-pressed={s === cur} aria-label="{s.semester}: SGPA {sg(s)?.toFixed(2) ?? 'none'}" onclick={() => (chosen = s.semester)}>
            <span class="col"><span class="bar" style="height:{height(sg(s))}%"><b class="num">{sg(s)?.toFixed(2) ?? '–'}</b></span></span><span class="x">{short(s.semester)}</span>
          </button>
        {/each}
      </div>
    </div>
    <div class="right">
      <h2>{cur.semester} <span>{results.length} {results.length === 1 ? 'result' : 'results'}</span></h2>
      <ul>
        {#each results as r (r.code)}
          <li><button onclick={() => { ui.chosenSemester = cur.semester; ui.go('marks', r.code); }}>
            <span class="n">{r.title}{#if twice.has(r.code) && /L$/i.test(r.code)}<span class="faint">&nbsp;lab</span>{/if}</span>
            {#if r.percent !== null}<span class="m" aria-hidden="true"><i style="width:{Math.min(100, r.percent)}%"></i></span><span class="p num">{Math.round(r.percent)}%</span>{:else}<span></span><span></span>{/if}
            <b class="g">{r.grade}</b></button></li>
        {/each}
      </ul>
    </div>
  </section>
{/if}

<style>
  .gpa { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.35fr); gap: 32px; padding: var(--pad); }
  .left { display: flex; flex-direction: column; min-width: 0; }
  .big { display: flex; align-items: flex-end; gap: 12px; color: var(--text-2); line-height: 1.4; }
  .big > b { font-size: 60px; font-weight: 500; letter-spacing: -0.055em; line-height: 0.86; color: var(--text); }
  .bars { flex: 1; display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); min-height: 210px; margin: 14px -5px 0; }
  .bars button { display: flex; flex-direction: column; gap: 6px; min-width: 0; padding: 26px 5px 0; border: 0; border-radius: var(--r); background: none; }
  .col { flex: 1; display: flex; align-items: flex-end; }
  .bar { position: relative; width: 100%; border-radius: var(--r); box-shadow: inset 0 0 0 1px var(--hatch); background: repeating-linear-gradient(135deg, var(--hatch) 0 1px, transparent 1px 7px); }
  button:hover .bar { box-shadow: inset 0 0 0 1.5px var(--text-3); }
  .on .bar, .on:hover .bar { background: var(--text); box-shadow: none; }
  .bar b { position: absolute; left: -6px; right: -6px; bottom: calc(100% + 3px); font-size: var(--fs-sm); text-align: center; }
  .x { font-size: var(--fs-xs); color: var(--text-3); text-align: center; white-space: nowrap; }
  .on .x { color: var(--text); font-weight: 600; }
  h2 { margin-bottom: 8px; font-size: var(--fs-lg); letter-spacing: -0.02em; }
  h2 span { font-weight: 400; color: var(--text-2); }
  ul { list-style: none; margin: 0; padding: 0; }
  li button { display: grid; grid-template-columns: minmax(0, 1fr) 64px 34px 24px; gap: 10px; align-items: center; width: 100%; min-height: 28px; padding: 3px 0; border: 0; background: none; text-align: left; line-height: 1.3; }
  li button:hover .n { text-decoration: underline; text-underline-offset: 3px; }
  .m { height: 7px; border-radius: 99px; background: var(--accent-track); overflow: hidden; }
  .m i { display: block; height: 100%; border-radius: 99px; background: var(--text); }
  .p { font-size: var(--fs-sm); color: var(--text-2); text-align: right; }
  .g { text-align: right; }
  @container (max-width: 640px) { .gpa { grid-template-columns: minmax(0, 1fr); gap: 24px; } }
  @media (pointer: coarse) { li button { min-height: 40px; } }
</style>
