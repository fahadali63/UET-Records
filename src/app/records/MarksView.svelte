<script lang="ts">
  import Icon from '../Icon.svelte';
  import Meter from '../Meter.svelte';
  import { ui } from '../ui.svelte';
  import { ABSOLUTE_SCALE, estimateGrade, marksSummary, neededOnRemaining } from '../../core/records/calc';
  import type { Assessment } from '../../core/records/types';
  import { settings, saveSettings } from './state.svelte';
  import { fmt, isLab, signed } from './status';

  let open = $state<Record<string, boolean>>({});
  $effect(() => { if (ui.focusCode) open[ui.focusCode] = true; });

  const rows = $derived(ui.shown.filter(c => c.marks).map(c => {
    const s = marksSummary(c.marks!);
    // group assessments by category, keeping Flex's order
    const groups = new Map<string, { items: Assessment[]; total: Assessment | null }>();
    for (const a of c.marks!.assessments) {
      const g = groups.get(a.category) ?? { items: [], total: null };
      if (a.isTotal) g.total = a; else g.items.push(a);
      groups.set(a.category, g);
    }
    return { c, s, est: estimateGrade(s), groups: [...groups.entries()] };
  }));
  const targetPct = $derived(ABSOLUTE_SCALE.find(([g]) => g === settings.target)?.[1] ?? 78);

  function need(s: ReturnType<typeof marksSummary>): { text: string; tone: 'good' | 'warn' | 'bad' | 'neutral' } {
    const n = neededOnRemaining(s, targetPct);
    if (n === null) return { text: 'All graded', tone: 'neutral' };
    if (n <= 0) return { text: 'Secured', tone: 'good' };
    if (n > 100) return { text: 'Out of reach', tone: 'bad' };
    return { text: `${fmt(n)}% of the rest`, tone: n > 85 ? 'warn' : 'neutral' };
  }
  const pos = (v: number | null, t: number | null) => (v === null || !t ? null : Math.max(0, Math.min(100, (v / t) * 100)));
  const earnedOf = (a: Assessment) => (a.obtained !== null && a.total && a.weightage !== null ? (a.obtained / a.total) * a.weightage : null);
</script>

<div class="bar">
  <label class="field">Target grade
    <select bind:value={settings.target} onchange={saveSettings}>{#each ABSOLUTE_SCALE.slice(0, 9) as [g, p]}<option value={g}>{g} · {p}%+</option>{/each}</select>
  </label>
  <p class="faint small">Uses absolute cut-offs, which are an assumption. Many courses are graded relative to the class, so compare with the class average too.</p>
</div>

{#if !rows.length}
  <div class="card empty"><b>{ui.query ? `No course matches “${ui.query}”` : 'No marks saved for this semester'}</b><p class="muted small">Open the Marks page on Flex with the extension installed.</p></div>
{/if}

<div class="list">
  {#each rows as { c, s, est, groups } (c.code)}
    {@const nd = need(s)}
    <article class="card course" id="c-{c.code}" class:open={open[c.code]} class:focus={ui.focusCode === c.code}>
      <button class="summary" aria-expanded={!!open[c.code]} onclick={() => (open[c.code] = !open[c.code])}>
        <span class="who">
          <span class="ico" class:lab={isLab(c.code, c.title)}><Icon name={isLab(c.code, c.title) ? 'flask' : 'book'} /></span>
          <span class="nm"><b>{c.title}</b><span class="faint small"><span class="mono">{c.code}</span>{c.section ? ' · ' + c.section : ''}</span></span>
        </span>
        {#if s.covered}
          <span class="score num"><b>{fmt(s.earned)}</b><span class="faint">&nbsp;/ {fmt(s.covered)}</span></span>
          <span class="meterwrap"><Meter value={s.earned} extent={s.covered} marker={s.classAvg} label="{fmt(s.earned)} marks of {fmt(s.covered)} graded, out of 100; class average {fmt(s.classAvg)}" /></span>
          <span class="num delta" class:up={s.classAvg !== null && s.earned >= s.classAvg} class:down={s.classAvg !== null && s.earned < s.classAvg}>
            {#if s.classAvg !== null}<Icon name={s.earned >= s.classAvg ? 'up' : 'dn'} size={13} />{signed(s.earned - s.classAvg)}{:else}–{/if}
          </span>
          <span class="gr">{#if est.absolute && s.covered >= 10}<span class="grade">{est.absolute}</span>{:else}<span class="faint small">–</span>{/if}</span>
        {:else}
          <span class="faint nothing">Nothing graded yet</span>
        {/if}
        <span class="chev"><Icon name="down" /></span>
      </button>

      {#if open[c.code]}
        <div class="detail">
          <div class="stats">
            <div><span class="label">Marks so far</span><b class="num">{fmt(s.earned)} <span class="faint">/ {fmt(s.covered)}</span></b><span class="faint small">{fmt(s.covered)} of 100 graded</span></div>
            <div><span class="label">Your % of graded work</span><b class="num">{fmt(s.percentSoFar)}%</b>{#if s.classPercentSoFar !== null}<span class="faint small">Class {fmt(s.classPercentSoFar)}%</span>{/if}</div>
            <div><span class="label">Class average</span><b class="num">{fmt(s.classAvg)}</b><span class="faint small">{s.classAvg !== null ? `you ${signed(s.earned - s.classAvg)} marks` : 'not shown on Flex'}</span></div>
            <div><span class="label">Needed for {settings.target}</span><b class="num need {nd.tone}">{nd.text}</b><span class="faint small">{fmt(100 - s.covered)} marks still to come</span></div>
          </div>
          <p class="note faint small">{est.note}</p>

          <div class="legend faint small" aria-hidden="true">
            <span><i class="lg range"></i>class min–max</span><span><i class="lg avg"></i>class average</span><span><i class="lg you"></i>you</span>
          </div>
          <div class="table">
            <div class="tr th label"><span>Assessment</span><span>Marks</span><span class="rangeh">Where you stand</span><span class="r">Weight</span><span class="r">Earned</span></div>
            {#each groups as [cat, g]}
              {#if groups.length > 1 || g.items.length > 1}
                <div class="tr cat">
                  <span>{cat || 'Other'}</span><span></span><span></span>
                  <span class="r num faint">{fmt(g.items.reduce((t, a) => t + (a.weightage ?? 0), 0))}</span>
                  <span class="r num">{fmt(g.items.reduce((t, a) => t + (earnedOf(a) ?? 0), 0))}</span>
                </div>
              {/if}
              {#each g.items as a}
                {@const you = pos(a.obtained, a.total)}
                {@const lo = pos(a.min, a.total)}
                {@const hi = pos(a.max, a.total)}
                {@const av = pos(a.average, a.total)}
                <div class="tr item">
                  <span class="nmc">{a.name && /^\d+$/.test(a.name) ? `${cat} ${a.name}` : a.name || cat}</span>
                  <span class="num">{#if a.obtained !== null}<b>{fmt(a.obtained)}</b>{:else}<span class="faint">–</span>{/if}<span class="faint">&nbsp;/ {fmt(a.total)}</span></span>
                  <span class="range" title="Min {fmt(a.min)} · avg {fmt(a.average)} · max {fmt(a.max)} · you {fmt(a.obtained)} (out of {fmt(a.total)})">
                    <span class="track"></span>
                    {#if lo !== null && hi !== null}<span class="band" style="left:{lo}%;width:{Math.max(1, hi - lo)}%"></span>{/if}
                    {#if av !== null}<span class="avg" style="left:{av}%"></span>{/if}
                    {#if you !== null}<span class="you" style="left:{you}%"></span>{/if}
                  </span>
                  <span class="r num faint">{fmt(a.weightage)}</span>
                  <span class="r num">{fmt(earnedOf(a))}</span>
                </div>
              {/each}
            {/each}
          </div>
        </div>
      {/if}
    </article>
  {/each}
</div>

<style>
  .bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; margin-bottom: 16px; }
  .bar p { flex: 1; min-width: 260px; }
  .field { display: flex; align-items: center; gap: 8px; font-weight: 550; }
  .empty { padding: 18px; display: grid; gap: 4px; }
  .list { display: grid; gap: 10px; }
  .course { overflow: hidden; scroll-margin-top: 76px; }
  .course.focus { border-color: var(--accent-ink); box-shadow: 0 0 0 3px var(--accent-soft); }

  .summary { display: grid; grid-template-columns: minmax(0, 2.2fr) 110px minmax(120px, 1.6fr) 72px 44px 20px; gap: 16px; align-items: center; width: 100%; padding: 14px 18px; border: 0; background: none; text-align: left; color: var(--text); }
  .summary:hover { background: var(--surface-2); }
  .who { display: flex; align-items: center; gap: 12px; min-width: 0; }
  .ico { flex: none; width: 36px; height: 36px; border-radius: 10px; display: grid; place-items: center; background: var(--accent-soft); color: var(--accent-ink); }
  .ico.lab { background: var(--surface-2); color: var(--text-2); border: 1px solid var(--border); }
  .nm { display: grid; min-width: 0; line-height: 1.35; }
  .nm b { font-weight: 600; font-size: 14.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .score { font-size: 18px; letter-spacing: -0.02em; }
  .score b { font-weight: 650; }
  .score .faint { font-size: 14px; }
  .delta { display: inline-flex; align-items: center; gap: 2px; font-weight: 600; color: var(--text-3); }
  .delta.up { color: var(--good); } .delta.down { color: var(--bad); }
  .nothing { grid-column: 2 / 6; }
  .chev { color: var(--text-3); display: grid; place-items: center; transition: transform 0.15s; }
  .open .chev { transform: rotate(180deg); }

  .detail { border-top: 1px solid var(--border); padding: 16px 18px 18px; display: grid; gap: 12px; background: color-mix(in srgb, var(--surface-2) 45%, var(--surface)); }
  .stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
  .stats > div { display: grid; gap: 2px; padding: 12px 14px; border: 1px solid var(--border); border-radius: var(--r); background: var(--surface); }
  .stats b { font-size: 18px; font-weight: 650; letter-spacing: -0.01em; }
  .stats b .faint { font-size: 14px; font-weight: 500; }
  .need.good { color: var(--good); } .need.warn { color: var(--warn); } .need.bad { color: var(--bad); }
  .note { margin-top: -2px; }

  .legend { display: flex; gap: 14px; flex-wrap: wrap; }
  .legend span { display: inline-flex; align-items: center; gap: 6px; }
  .lg { display: inline-block; }
  .lg.range { width: 18px; height: 6px; border-radius: 3px; background: var(--accent-track); }
  .lg.avg { width: 2px; height: 12px; background: var(--text-2); }
  .lg.you { width: 10px; height: 10px; border-radius: 50%; background: var(--accent-mark); }

  .table { border: 1px solid var(--border); border-radius: var(--r); overflow: hidden; background: var(--surface); }
  .tr { display: grid; grid-template-columns: minmax(0, 1.6fr) 100px minmax(120px, 2fr) 64px 64px; gap: 14px; align-items: center; padding: 9px 14px; border-top: 1px solid var(--border); }
  .tr.th { border-top: 0; background: var(--surface-2); }
  .tr.cat { background: var(--surface-2); font-weight: 600; font-size: 13px; padding-top: 7px; padding-bottom: 7px; }
  .tr.item .nmc { padding-left: 2px; }
  .r { text-align: right; }

  .range { position: relative; height: 16px; }
  .range .track { position: absolute; left: 0; right: 0; top: 7px; height: 2px; border-radius: 1px; background: var(--border); }
  .range .band { position: absolute; top: 5px; height: 6px; border-radius: 3px; background: var(--accent-track); }
  .range .avg { position: absolute; top: 2px; height: 12px; width: 2px; margin-left: -1px; background: var(--text-2); border-radius: 1px; }
  .range .you { position: absolute; top: 3px; width: 10px; height: 10px; margin-left: -5px; border-radius: 50%; background: var(--accent-mark); box-shadow: 0 0 0 2px var(--surface); }

  @media (max-width: 860px) {
    .summary { grid-template-columns: minmax(0, 1fr) auto 20px; row-gap: 10px; }
    .summary .who { grid-column: 1 / 2; }
    .score { grid-column: 2; grid-row: 1; }
    .chev { grid-column: 3; grid-row: 1; }
    .meterwrap { grid-column: 1 / -1; }
    .delta, .gr { display: none; }
    .nothing { grid-column: 1 / -1; }
    .stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .tr { grid-template-columns: minmax(0, 1fr) 80px 56px; }
    .tr > :nth-child(3), .tr > :nth-child(4) { display: none; }
  }
</style>
