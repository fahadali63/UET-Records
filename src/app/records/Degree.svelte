<script lang="ts">
  import { ui } from '../ui.svelte';
  import { degree, planFor } from '../../core/records/degree';
  import { rec, setDetails } from './state.svelte';

  /** full: on the GPA page, with the settings and the courses left. */
  let { full = false }: { full?: boolean } = $props();
  const d = $derived(degree(rec.rollNo, Object.values(rec.store?.transcript ?? {}), Object.values(rec.store?.marks ?? {}), rec.profile?.hours ?? null));
  const target = $derived(rec.profile?.aim ?? Math.min(4, Math.max(2, Math.ceil(((d.points / Math.max(1, d.counted)) + 0.001) * 10) / 10)));
  const plan = $derived(planFor(d, target));
  // never more promising than the truth: 3.641 needed is shown as 3.65
  const up = (x: number) => (Math.ceil(x * 100 - 1e-6) / 100).toFixed(2);
  const dots = $derived(d.total === null ? 0 : Math.min(240, Math.max(d.total, d.done + d.now)));
  const num = (e: Event) => Number((e.currentTarget as HTMLInputElement).value);
</script>

<section class="card degree" class:full aria-labelledby="dg-h">
  <div class="top">
    <div class="big"><b class="num" id="dg-h">{d.done}</b><p>{#if d.total !== null}of {d.total} credit hours<br>one dot for each{:else}credit hours<br>done so far{/if}</p></div>
    {#if dots}
      <div class="dots" role="img" aria-label="{d.done} credit hours done, {d.now} this semester, {d.left} left">{#each { length: dots } as _, i}<i class:now={i >= d.done && i < d.done + d.now} class:left={i >= d.done + d.now}></i>{/each}</div>
      <p class="key"><span><i></i>Done</span><span><i class="now"></i>This semester {d.now}</span><span><i class="left"></i>Left {d.left}</span></p>
    {/if}
  </div>
  <div class="foot">
    {#if full}
      <div class="set">
        <label>Finish with a CGPA of<input type="number" min="2" max="4" step="0.05" value={target} onchange={e => { const v = num(e); if (v >= 2 && v <= 4) setDetails({ aim: Math.round(v * 100) / 100 }); else e.currentTarget.value = String(target); }}></label>
        <label>Credit hours in your degree<input type="number" min="30" max="240" value={d.total ?? ''} placeholder="Such as 136" onchange={e => { const v = Math.round(num(e)); setDetails({ hours: v >= 30 && v <= 240 ? v : undefined }); }}></label>
      </div>
    {/if}
    {#if !plan}
      <p>{full ? 'Enter the credit hours in your degree, from your scheme of studies.' : 'Set the credit hours in your degree to plan your CGPA.'}</p>{#if !full}<button class="btn" onclick={() => ui.go('gpa')}>Set it</button>{/if}
    {:else if plan.state === 'done'}<p class="say"><b>All credit hours are done.</b></p>
    {:else}
      {#if !full}<p class="small muted">To graduate with {target.toFixed(2)}</p>{/if}
      <p class="say">{#if plan.state === 'possible'}<b>Average {up(plan.need)}</b> in the {plan.hours} hours left{:else if plan.state === 'reached'}<b class="state good">Already secured.</b> Passing the rest is enough{:else}<b class="state bad">Out of reach.</b> Straight A’s would bring you to {plan.best.toFixed(2)}{/if}</p>
      {#if !full}<button class="btn" onclick={() => ui.go('gpa')}>Change target, see courses left</button>{/if}
    {/if}
    {#if full && d.fromScheme}<p class="small muted">{d.total} comes from your department's published scheme for your session.</p>{/if}
  </div>
  {#if full && (d.toTake.length || d.toRepeat.length)}
    <div class="rest">
      {#if d.toRepeat.length}<h3>To repeat</h3><ul>{#each d.toRepeat as c}<li><span>{c.title}</span><span class="faint small">{c.code}</span><b class="num">{c.credits}</b></li>{/each}</ul>{/if}
      {#if d.toTake.length}<h3>Still to take <span class="muted">{d.toTake.reduce((t, c) => t + c.credits, 0)} credit hours</span></h3><ul>{#each d.toTake as c}<li><span>{c.title}</span><span class="faint small">{c.code}, semester {c.semester}</span><b class="num">{c.credits}</b></li>{/each}</ul>{/if}
    </div>
  {/if}
</section>

<style>
  .degree { display: flex; flex-direction: column; overflow: hidden; }
  .top { flex: 1; display: grid; gap: 20px; align-content: start; padding: var(--pad); }
  .big { display: flex; align-items: flex-end; gap: 12px; color: var(--text-2); line-height: 1.4; }
  .big > b { font-size: 60px; font-weight: 500; letter-spacing: -0.055em; line-height: 0.86; color: var(--text); }
  .dots { display: grid; grid-template-columns: repeat(20, minmax(0, 1fr)); gap: clamp(3px, 1.2cqw, 5px); max-width: 520px; }
  i { display: block; aspect-ratio: 1; border-radius: 50%; background: var(--text-3); }
  i.now { background: var(--accent); box-shadow: inset 0 0 0 1.5px var(--text); }
  i.left { background: none; box-shadow: inset 0 0 0 1.5px var(--hatch); }
  .key { display: flex; flex-wrap: wrap; gap: 4px 16px; font-size: var(--fs-sm); color: var(--text-2); }
  .key span { display: inline-flex; align-items: center; gap: 6px; }
  .key i { width: 11px; }
  .foot { display: grid; justify-items: start; gap: 2px; padding: 14px var(--pad) var(--pad); border-top: 1px solid var(--border); background: var(--surface-2); }
  .foot .btn { margin-top: 10px; }
  .say { font-size: var(--fs-md); }
  .set { display: flex; flex-wrap: wrap; gap: 12px 20px; margin-bottom: 12px; }
  .set label { display: grid; gap: 4px; font-size: var(--fs-sm); color: var(--text-2); }
  .set input { width: 170px; }
  .rest { grid-column: 1 / -1; padding: 6px var(--pad) var(--pad); border-top: 1px solid var(--border); }
  h3 { margin: 12px 0 4px; font-size: var(--fs-md); }
  h3 .muted { font-weight: 400; }
  ul { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 380px), 1fr)); gap: 0 32px; }
  li { display: grid; grid-template-columns: minmax(0, 1fr) auto 24px; gap: 12px; align-items: baseline; padding: 8px 0; border-bottom: 1px solid var(--border); }
  li b { text-align: right; }
  .full { margin-top: 14px; }
  @media (min-width: 900px) { .full { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); } .full .foot { align-content: center; border: 0; border-left: 1px solid var(--border); } }
</style>
