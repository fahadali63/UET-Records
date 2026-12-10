<script lang="ts">
  import type { CourseMarks } from '../../core/records/types';
  import { ABSOLUTE_SCALE, estimateGrade, marksSummary, neededOnRemaining, round } from '../../core/records/calc';
  import { settings, saveSettings } from './state.svelte';

  let { marks }: { marks: CourseMarks[] } = $props();
  let open = $state<Record<string, boolean>>({});

  const rows = $derived(marks.map(m => {
    const s = marksSummary(m);
    return { m, s, est: estimateGrade(s) };
  }).sort((a, b) => a.m.code.localeCompare(b.m.code)));

  const targetPct = $derived(ABSOLUTE_SCALE.find(([g]) => g === settings.target)?.[1] ?? 78);
  const fmt = (x: number | null) => (x === null ? '–' : String(round(x)));

  function need(s: ReturnType<typeof marksSummary>): string {
    const n = neededOnRemaining(s, targetPct);
    if (n === null) return 'All graded.';
    if (n <= 0) return `${settings.target} already secured on the absolute scale.`;
    if (n > 100) return `${settings.target} is out of reach on the absolute scale.`;
    return `Need ${round(n)}% on the remaining ${round(100 - s.covered)}% for ${settings.target}.`;
  }
</script>

{#if !marks.length}
  <div class="card black"><b>No marks saved for this semester</b><br><span class="small">Open the Marks page on Flex.</span></div>
{:else}
  <p class="small target">Target grade
    <select bind:value={settings.target} onchange={saveSettings}>{#each ABSOLUTE_SCALE.slice(0, 9) as [g, p]}<option value={g}>{g} ({p}%+)</option>{/each}</select>
    <span class="mute">Absolute cut-offs are an assumption; many courses grade relative to the class.</span>
  </p>
  <div class="list">
    {#each rows as { m, s, est } (m.code)}
      <article class="card">
        <header>
          <div><b>{m.title || m.code}</b><div class="small mute">{m.code}</div></div>
          {#if est.absolute && s.covered >= 10}<span class="pill">{est.absolute}</span>{/if}
        </header>

        {#if s.percentSoFar !== null}
          <div class="big">{round(s.percentSoFar)}% <span class="small mute">of {round(s.covered)}% graded · {fmt(s.earned)} / {fmt(s.covered)}</span></div>
          <div class="bar" aria-hidden="true">
            <span class="you" style="width:{Math.min(100, s.percentSoFar)}%"></span>
            {#if s.classPercentSoFar !== null}<span class="avg" style="left:{Math.min(100, s.classPercentSoFar)}%"></span>{/if}
          </div>
          <p class="small">
            {#if est.vsClass !== null}Class average {round(s.classPercentSoFar!)}% · you <b>{est.vsClass >= 0 ? '+' : ''}{round(est.vsClass)}</b>. {/if}
            {need(s)}
          </p>
          <p class="small mute">{est.note}</p>
        {:else}
          <p class="small mute">Nothing graded yet.</p>
        {/if}

        <button class="small" onclick={() => (open[m.code] = !open[m.code])}>{open[m.code] ? 'Hide' : 'Show'} every assessment</button>
        {#if open[m.code]}
          <table>
            <thead><tr><th>Item</th><th>Weight</th><th>Marks</th><th>Avg</th><th>Min–Max</th></tr></thead>
            <tbody>
              {#each m.assessments as a}
                <tr class:total={a.isTotal}>
                  <td>{a.category}{a.name && !a.isTotal ? ' ' + a.name : a.isTotal ? ' total' : ''}</td>
                  <td>{fmt(a.weightage)}</td>
                  <td><b>{fmt(a.obtained)}</b> / {fmt(a.total)}</td>
                  <td>{fmt(a.average)}</td>
                  <td>{a.min !== null || a.max !== null ? `${fmt(a.min)}–${fmt(a.max)}` : '–'}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        {/if}
      </article>
    {/each}
  </div>
{/if}

<style>
  .list { display: grid; gap: 12px; }
  header { display: flex; justify-content: space-between; align-items: start; gap: 8px; }
  .pill { background: var(--lime); border: 1.5px solid var(--line); border-radius: 999px; padding: 2px 10px; font-weight: 700; }
  .big { font-size: 30px; font-weight: 700; letter-spacing: -0.03em; margin-top: 6px; }
  .bar { position: relative; height: 10px; border: 1.5px solid var(--line); border-radius: 999px; overflow: visible; margin: 6px 0 8px; background: #fff; }
  .you { position: absolute; inset: 0 auto 0 0; background: var(--lime); border-radius: 999px; }
  .avg { position: absolute; top: -5px; bottom: -5px; width: 2px; background: var(--ink); }
  p { margin: 4px 0; }
  .target { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin: 0 0 12px; }
  table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 14px; }
  th, td { text-align: left; padding: 5px 6px; border-bottom: 1px solid #e2e2dd; }
  th { font-size: 12px; color: var(--mute); font-weight: 600; }
  tr.total td { font-weight: 700; background: #f4f4f0; }
  button.small { margin-top: 6px; padding: 4px 10px; }
</style>
