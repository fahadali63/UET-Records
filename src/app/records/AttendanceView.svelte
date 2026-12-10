<script lang="ts">
  import type { CourseAttendance } from '../../core/records/types';
  import { attendanceSummary, round } from '../../core/records/calc';
  import { settings, saveSettings } from './state.svelte';
  import { nameOf } from './names';

  let { attendance }: { attendance: CourseAttendance[] } = $props();

  const rows = $derived(attendance.map(a => ({ a, s: attendanceSummary(a, settings.attendance / 100) }))
    .sort((x, y) => x.s.percent - y.s.percent)); // most at-risk first
</script>

{#if !attendance.length}
  <div class="card black"><b>No attendance saved for this semester</b><br><span class="small">Open the Attendance page on Flex.</span></div>
{:else}
  <p class="small limit">Minimum attendance
    <input type="number" min="50" max="100" bind:value={settings.attendance} onchange={saveSettings} aria-label="Minimum attendance percent">%
    <span class="mute">Check your degree's rule; 80% is assumed.</span>
  </p>
  <div class="list">
    {#each rows as { a, s } (a.code)}
      <article class="card" class:lime={!s.belowThreshold && s.canMiss >= 2} class:warn={!s.belowThreshold && s.canMiss < 2} class:coral={s.belowThreshold}>
        <header>
          <div><b>{nameOf(a).title}</b><div class="small mute">{a.code}{nameOf(a).section ? ' · ' + nameOf(a).section : ''}</div></div>
          <span class="pct">{round(s.percent)}%</span>
        </header>
        <p class="small">
          {#if s.belowThreshold}Below {settings.attendance}%. Attend the next <b>{s.needToAttend}</b> class{s.needToAttend === 1 ? '' : 'es'} in a row to get back.
          {:else if s.canMiss === 0}At the limit: <b>don't miss the next class.</b>
          {:else}You can miss <b>{s.canMiss}</b> more class{s.canMiss === 1 ? '' : 'es'} right now.{/if}
          <span class="mute">{s.present}/{s.held} attended{a.shownPercent !== null && Math.abs(a.shownPercent - s.percent) > 0.6 ? ` · Flex shows ${a.shownPercent}%` : ''}.</span>
        </p>
        <div class="dots" aria-label="Attendance by class">
          {#each a.entries as e}<span class="d {e.presence}" title="{e.date}: {e.presence}"></span>{/each}
        </div>
      </article>
    {/each}
  </div>
{/if}

<style>
  .list { display: grid; gap: 12px; }
  header { display: flex; justify-content: space-between; align-items: start; }
  .pct { font-size: 28px; font-weight: 700; letter-spacing: -0.03em; }
  .warn { background: #fff4d6; border-color: #d69a00; }
  p { margin: 6px 0; }
  .limit { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; margin: 0 0 12px; }
  .limit input { width: 70px; }
  .dots { display: flex; flex-wrap: wrap; gap: 3px; }
  .d { width: 10px; height: 10px; border-radius: 3px; border: 1.5px solid var(--line); background: #fff; }
  .d.A { background: var(--coral); } .d.L { background: var(--amber); } .d.P { background: var(--ink); }
</style>
