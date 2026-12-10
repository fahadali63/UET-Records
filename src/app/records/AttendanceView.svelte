<script lang="ts">
  import Icon from '../Icon.svelte';
  import Meter from '../Meter.svelte';
  import { ui } from '../ui.svelte';
  import { attendanceSummary } from '../../core/records/calc';
  import { settings, saveSettings } from './state.svelte';
  import { attendanceStatus, fmt, isLab } from './status';

  const limit = $derived(settings.attendance);
  const rows = $derived(ui.shown.filter(c => c.attendance)
    .map(c => { const s = attendanceSummary(c.attendance!, limit / 100); return { c, a: c.attendance!, s, st: attendanceStatus(s, limit) }; })
    .sort((x, y) => x.s.percent - y.s.percent)); // most at risk first
  const counts = $derived({ bad: rows.filter(r => r.st.tone === 'bad').length, warn: rows.filter(r => r.st.tone === 'warn').length, good: rows.filter(r => r.st.tone === 'good').length });
  const LAST = 16;
</script>

<div class="bar">
  <label class="field">Minimum attendance
    <input class="num" type="number" min="50" max="100" bind:value={settings.attendance} onchange={saveSettings}> <span class="faint">%</span>
  </label>
  <p class="faint small">Check your degree's rule; 80% is assumed. Counts are per class, so a 3-hour lab counts once.</p>
  {#if rows.length}
    <div class="sum">
      {#if counts.bad}<span class="badge bad"><Icon name="stop" size={13} />{counts.bad} below</span>{/if}
      {#if counts.warn}<span class="badge warn"><Icon name="alert" size={13} />{counts.warn} near the limit</span>{/if}
      <span class="badge good"><Icon name="ok" size={13} />{counts.good} safe</span>
    </div>
  {/if}
</div>

{#if !rows.length}
  <div class="card empty"><b>{ui.query ? `No course matches “${ui.query}”` : 'No attendance saved for this semester'}</b><p class="muted small">Open the Attendance page on Flex with the extension installed.</p></div>
{:else}
  <section class="card table">
    <div class="tr th label"><span>Course</span><span>Attendance</span><span>Status</span><span>Last {LAST} classes</span></div>
    {#each rows as { c, a, s, st } (c.code)}
      <div class="tr" id="c-{c.code}" class:focus={ui.focusCode === c.code}>
        <span class="who">
          <span class="ico" class:lab={isLab(c.code, c.title)}><Icon name={isLab(c.code, c.title) ? 'flask' : 'book'} /></span>
          <span class="nm"><b>{c.title}</b><span class="faint small"><span class="mono">{c.code}</span>{c.section ? ' · ' + c.section : ''}</span></span>
        </span>
        <span class="pc">
          <span class="num big">{fmt(s.percent, 0)}%</span>
          <Meter value={s.percent} limit={limit} tone={st.tone} height={6} label="{fmt(s.percent, 0)}% attended, limit {limit}%" />
          <span class="faint small num">{s.present} of {s.held} attended{a.shownPercent !== null && Math.abs(a.shownPercent - s.percent) > 0.6 ? ` · Flex shows ${a.shownPercent}%` : ''}</span>
        </span>
        <span class="status">
          <span class="badge {st.tone}"><Icon name={st.icon} size={13} />{st.label}</span>
          <span class="small muted">{st.detail}</span>
        </span>
        <span class="dots" role="img" aria-label="Last {Math.min(LAST, a.entries.length)} classes: {a.entries.slice(-LAST).filter(e => e.presence === 'A').length} absent">
          {#each a.entries.slice(-LAST) as e}<i class={e.presence} title="{e.date}: {e.presence === 'P' ? 'present' : e.presence === 'A' ? 'absent' : e.presence === 'L' ? 'leave' : 'unknown'}"></i>{/each}
        </span>
      </div>
    {/each}
  </section>
  <p class="legend faint small" aria-hidden="true"><i class="P"></i>present <i class="A"></i>absent <i class="L"></i>leave</p>
{/if}

<style>
  .bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; margin-bottom: 16px; }
  .bar p { flex: 1; min-width: 240px; }
  .field { display: flex; align-items: center; gap: 8px; font-weight: 550; }
  .field input { width: 72px; }
  .sum { display: flex; gap: 6px; flex-wrap: wrap; }
  .empty { padding: 18px; display: grid; gap: 4px; }
  .table { overflow: hidden; }
  .tr { display: grid; grid-template-columns: minmax(0, 2fr) minmax(150px, 1.3fr) minmax(0, 1.6fr) auto; gap: 20px; align-items: center; padding: 14px 18px; border-top: 1px solid var(--border); scroll-margin-top: 76px; }
  .tr.th { border-top: 0; background: var(--surface-2); padding-top: 9px; padding-bottom: 9px; }
  .tr.focus { background: var(--accent-soft); }
  .who { display: flex; align-items: center; gap: 12px; min-width: 0; }
  .ico { flex: none; width: 34px; height: 34px; border-radius: 9px; display: grid; place-items: center; background: var(--accent-soft); color: var(--accent-ink); }
  .ico.lab { background: var(--surface-2); color: var(--text-2); border: 1px solid var(--border); }
  .nm { display: grid; min-width: 0; line-height: 1.35; }
  .nm b { font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .pc { display: grid; gap: 6px; }
  .big { font-size: 18px; font-weight: 650; letter-spacing: -0.01em; line-height: 1; }
  .status { display: grid; gap: 4px; justify-items: start; }
  .dots { display: grid; grid-template-columns: repeat(8, 9px); gap: 3px; }
  i { display: inline-block; width: 9px; height: 9px; border-radius: 2px; background: var(--surface-3); }
  i.P { background: var(--accent-mark); } i.A { background: var(--bad-fill); } i.L { background: var(--warn-fill); }
  .legend { display: flex; align-items: center; gap: 6px; margin-top: 10px; }
  .legend i + * { margin-right: 6px; }
  @media (max-width: 860px) {
    .tr { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 12px; }
    .tr .who { grid-column: 1 / -1; }
    .tr.th { display: none; }
    .dots { grid-column: 1 / -1; grid-template-columns: repeat(16, 9px); }
  }
</style>
