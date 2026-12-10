<script lang="ts">
  import Icon from '../Icon.svelte';
  import { ui } from '../ui.svelte';
  import { ABSOLUTE_SCALE, estimateGrade, marksSummary, neededOnRemaining, round } from '../../core/records/calc';
  import { settings, saveSettings } from './state.svelte';

  let open = $state<Record<string, boolean>>({});
  $effect(() => { if (ui.focusCode) open[ui.focusCode] = true; });

  const rows = $derived(ui.shown.filter(c => c.marks).map(c => {
    const s = marksSummary(c.marks!);
    return { c, m: c.marks!, s, est: estimateGrade(s) };
  }));
  const targetPct = $derived(ABSOLUTE_SCALE.find(([g]) => g === settings.target)?.[1] ?? 78);
  const fmt = (x: number | null) => (x === null ? '–' : String(round(x)));
  const isLab = (code: string, title: string) => /^(CL|EL|DL|SL)/.test(code) || /\blab\b/i.test(title);

  function need(s: ReturnType<typeof marksSummary>): string {
    const n = neededOnRemaining(s, targetPct);
    if (n === null) return 'Everything is graded.';
    if (n <= 0) return `${settings.target} is already secured on the absolute scale.`;
    if (n > 100) return `${settings.target} is out of reach on the absolute scale.`;
    return `Need ${round(n)}% on the remaining ${round(100 - s.covered)} marks for ${settings.target}.`;
  }
</script>

<div class="bar-top">
  <label class="small">Target grade
    <select bind:value={settings.target} onchange={saveSettings}>{#each ABSOLUTE_SCALE.slice(0, 9) as [g, p]}<option value={g}>{g} ({p}%+)</option>{/each}</select>
  </label>
  <span class="mute small">Absolute cut-offs are an assumption; many courses grade relative to the class.</span>
</div>

{#if !rows.length}
  <div class="card"><b>{ui.query ? `No course matches “${ui.query}”` : 'No marks saved for this semester'}</b><p class="mute small">Open the Marks page on Flex with the extension installed.</p></div>
{/if}

<div class="list">
  {#each rows as { c, m, s, est } (c.code)}
    <article class="card" id="c-{c.code}" class:focus={ui.focusCode === c.code}>
      <header>
        <span class="thumb" class:lab={isLab(c.code, c.title)}><Icon name={isLab(c.code, c.title) ? 'lab' : 'book'} size={18} /></span>
        <div class="nm"><b>{c.title}</b><span class="mute small">{c.code}{c.section ? ' · ' + c.section : ''}</span></div>
        {#if est.absolute && s.covered >= 10}<span class="grade" title="Grade if your current percentage holds (absolute scale)">{est.absolute}</span>{/if}
      </header>

      {#if s.percentSoFar !== null}
        <div class="score">
          <div class="big">{fmt(s.earned)}<span class="of">&nbsp;/ {fmt(s.covered)}</span></div>
          <div class="mute small">marks you have so far · {fmt(s.covered)} of 100 graded</div>
        </div>
        <div class="meter" aria-hidden="true">
          <span class="graded" style="width:{Math.min(100, s.covered)}%"></span>
          <span class="you" style="width:{Math.min(100, s.earned)}%"></span>
          {#if s.classAvg !== null}<span class="avg" style="left:{Math.min(100, s.classAvg)}%"></span>{/if}
        </div>
        <div class="legend small mute"><span><i class="k you"></i>you</span>{#if s.classAvg !== null}<span><i class="k avg"></i>class average</span>{/if}<span><i class="k graded"></i>graded</span><span><i class="k"></i>still to come</span></div>
        <div class="facts">
          {#if s.classAvg !== null}<span class="chip"><span>Class avg <b>{fmt(s.classAvg)}</b> / {fmt(s.covered)}</span></span>
            <span class="chip" class:down={s.earned < s.classAvg}>You {s.earned - s.classAvg >= 0 ? '+' : ''}{fmt(s.earned - s.classAvg)} marks</span>{/if}
          <span class="chip">{round(s.percentSoFar)}% of graded work</span>
        </div>
        <p class="small">{need(s)}</p>
        <p class="small mute">{est.note}</p>
      {:else}
        <p class="small mute">Nothing graded yet.</p>
      {/if}

      <button class="toggle" onclick={() => (open[c.code] = !open[c.code])}>{open[c.code] ? 'Hide' : 'Show'} every assessment</button>
      {#if open[c.code]}
        <div class="tbl">
          <div class="tr th"><span>Item</span><span>Weight</span><span>Marks</span><span>Avg</span><span>Min–Max</span></div>
          {#each m.assessments as a}
            <div class="tr" class:total={a.isTotal}>
              <span>{a.category}{a.name && !a.isTotal ? ' ' + a.name : a.isTotal ? ' total' : ''}</span>
              <span>{fmt(a.weightage)}</span>
              <span><b>{fmt(a.obtained)}</b> / {fmt(a.total)}</span>
              <span>{fmt(a.average)}</span>
              <span>{a.min !== null || a.max !== null ? `${fmt(a.min)}–${fmt(a.max)}` : '–'}</span>
            </div>
          {/each}
        </div>
      {/if}
    </article>
  {/each}
</div>

<style>
  .bar-top { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-bottom: 14px; }
  .bar-top label { display: flex; align-items: center; gap: 8px; font-weight: 600; }
  .list { display: grid; gap: 14px; }
  article { border-radius: 22px; padding: 18px 20px; scroll-margin-top: 20px; }
  article.focus { border-color: var(--green-200); box-shadow: 0 0 0 4px var(--green-50); }
  header { display: flex; align-items: center; gap: 12px; }
  .thumb { flex: none; width: 44px; height: 44px; border-radius: 13px; display: grid; place-items: center; background: linear-gradient(140deg, #e9f3e4, #cfe4c6); color: var(--green-900); }
  .thumb.lab { background: linear-gradient(140deg, #1d3b29, #3f7350); color: #e7f3e2; }
  .nm { display: grid; min-width: 0; flex: 1; } .nm b { font-weight: 700; font-size: 16px; }
  .grade { min-width: 40px; height: 30px; display: grid; place-items: center; border-radius: 999px; background: var(--green-100); color: var(--green-900); font-weight: 800; padding: 0 10px; }
  .score { margin-top: 14px; }
  .big { font-size: 38px; font-weight: 800; letter-spacing: -0.04em; line-height: 1; }
  .of { font-size: 20px; color: var(--mute); font-weight: 600; letter-spacing: -0.02em; }
  .meter { position: relative; height: 12px; border-radius: 999px; background: var(--green-50); border: 1px solid var(--line); margin: 12px 0 6px; }
  .meter .graded { position: absolute; inset: 0 auto 0 0; background: #dfe7da; border-radius: 999px; }
  .meter .you { position: absolute; inset: 0 auto 0 0; background: linear-gradient(90deg, #5c9a6c, #2f5d40); border-radius: 999px; }
  .meter .avg { position: absolute; top: -5px; bottom: -5px; width: 2px; background: var(--ink); border-radius: 2px; }
  .legend { display: flex; flex-wrap: wrap; gap: 12px; }
  .k { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 5px; vertical-align: -1px; background: var(--green-50); border: 1px solid var(--line); }
  .k.you { background: var(--green-700); border-color: var(--green-700); } .k.graded { background: #dfe7da; } .k.avg { width: 2px; background: var(--ink); border: 0; }
  .facts { display: flex; flex-wrap: wrap; gap: 6px; margin: 12px 0 4px; }
  .facts .chip { background: var(--green-50); border-color: var(--line); box-shadow: none; font-weight: 500; }
  .facts .chip.down { background: var(--coral-50); border-color: #f5cfc6; }
  p { margin: 6px 0 0; }
  .toggle { margin-top: 12px; font-size: 13px; padding: 6px 12px; }
  .tbl { margin-top: 12px; border: 1px solid var(--line); border-radius: 14px; overflow: hidden; font-size: 14px; }
  .tr { display: grid; grid-template-columns: 2fr 0.8fr 1fr 0.8fr 1fr; gap: 8px; padding: 9px 12px; border-top: 1px solid var(--line); }
  .tr.th { border-top: 0; background: var(--green-50); color: var(--mute); font-size: 12px; font-weight: 600; }
  .tr.total { background: #f7faf5; font-weight: 700; }
</style>
