<script lang="ts">
  import Icon from '../Icon.svelte';
  import { ui } from '../ui.svelte';
  import { attendanceSummary, round } from '../../core/records/calc';
  import { settings, saveSettings } from './state.svelte';

  const rows = $derived(ui.shown.filter(c => c.attendance)
    .map(c => ({ c, a: c.attendance!, s: attendanceSummary(c.attendance!, settings.attendance / 100) }))
    .sort((x, y) => x.s.percent - y.s.percent)); // most at risk first
  const isLab = (code: string, title: string) => /^(CL|EL|DL|SL)/.test(code) || /\blab\b/i.test(title);
</script>

<div class="bar-top">
  <label class="small">Minimum attendance
    <input type="number" min="50" max="100" bind:value={settings.attendance} onchange={saveSettings} aria-label="Minimum attendance percent"> %
  </label>
  <span class="mute small">Check your degree's rule; 80% is assumed.</span>
</div>

{#if !rows.length}
  <div class="card"><b>{ui.query ? `No course matches “${ui.query}”` : 'No attendance saved for this semester'}</b><p class="mute small">Open the Attendance page on Flex with the extension installed.</p></div>
{/if}

<div class="grid">
  {#each rows as { c, a, s } (c.code)}
    {@const tone = s.belowThreshold ? 'coral' : s.canMiss < 2 ? 'amber' : 'ok'}
    <article class="card {tone}" id="c-{c.code}">
      <header>
        <span class="thumb" class:lab={isLab(c.code, c.title)}><Icon name={isLab(c.code, c.title) ? 'lab' : 'book'} size={18} /></span>
        <div class="nm"><b>{c.title}</b><span class="mute small">{c.code}{c.section ? ' · ' + c.section : ''}</span></div>
      </header>
      <div class="ring" style="--p:{Math.min(100, s.percent)}">
        <span>{round(s.percent, 0)}%</span>
      </div>
      <p class="msg">
        {#if s.belowThreshold}Below {settings.attendance}%. Attend the next <b>{s.needToAttend}</b> class{s.needToAttend === 1 ? '' : 'es'} in a row.
        {:else if s.canMiss === 0}At the limit. <b>Don't miss the next class.</b>
        {:else}You can miss <b>{s.canMiss}</b> more class{s.canMiss === 1 ? '' : 'es'}.{/if}
      </p>
      <p class="mute small">{s.present} of {s.held} attended{a.shownPercent !== null && Math.abs(a.shownPercent - s.percent) > 0.6 ? ` · Flex shows ${a.shownPercent}%` : ''}</p>
      <div class="dots" aria-label="Attendance by class">
        {#each a.entries as e}<span class="d {e.presence}" title="{e.date}: {e.presence === 'P' ? 'present' : e.presence === 'A' ? 'absent' : e.presence}"></span>{/each}
      </div>
    </article>
  {/each}
</div>

<style>
  .bar-top { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-bottom: 14px; }
  .bar-top label { display: flex; align-items: center; gap: 8px; font-weight: 600; }
  .bar-top input { width: 72px; }
  .grid { display: grid; gap: 14px; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); }
  article { border-radius: 22px; padding: 18px; }
  article.amber { background: linear-gradient(180deg, #fffaf0, #fff); border-color: #f1dfb4; }
  article.coral { background: linear-gradient(180deg, #fff4f1, #fff); border-color: #f5cfc6; }
  header { display: flex; align-items: center; gap: 12px; }
  .thumb { flex: none; width: 40px; height: 40px; border-radius: 12px; display: grid; place-items: center; background: linear-gradient(140deg, #e9f3e4, #cfe4c6); color: var(--green-900); }
  .thumb.lab { background: linear-gradient(140deg, #1d3b29, #3f7350); color: #e7f3e2; }
  .nm { display: grid; min-width: 0; } .nm b { font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .ring { --c: var(--green-700); width: 96px; height: 96px; border-radius: 50%; margin: 16px 0 10px; display: grid; place-items: center;
    background: radial-gradient(closest-side, #fff 78%, transparent 79%), conic-gradient(var(--c) calc(var(--p) * 1%), var(--green-50) 0); }
  .amber .ring { --c: var(--amber); } .coral .ring { --c: var(--coral); }
  .ring span { font-size: 22px; font-weight: 800; letter-spacing: -0.03em; }
  .msg { margin: 0 0 2px; }
  p { margin: 0; }
  .dots { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 12px; }
  .d { width: 11px; height: 11px; border-radius: 4px; background: var(--green-50); border: 1px solid var(--line); }
  .d.P { background: var(--green-700); border-color: var(--green-700); } .d.A { background: var(--coral); border-color: var(--coral); } .d.L { background: var(--amber); border-color: var(--amber); }
</style>
