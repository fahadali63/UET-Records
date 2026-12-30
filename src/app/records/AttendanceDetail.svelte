<script lang="ts">
  import type { AttendanceSummary, ClassRecord } from '../../core/records/calc';
  import type { Presence } from '../../core/records/types';
  import { fmt } from './status';

  /** Every class of one course: date, present or absent, who recorded it, and attendance after it. */
  let { log, summary, title }: { log: ClassRecord[]; summary: AttendanceSummary; title: string } = $props();
  let missedOnly = $state(false);

  const missed = $derived(log.filter(c => c.presence === 'A'));
  const rows = $derived([...(missedOnly ? missed : log)].reverse()); // newest first
  const LABEL: Record<Presence, { tone: string; text: string }> = {
    P: { tone: 'good', text: 'Present' }, A: { tone: 'bad', text: 'Absent' }
  };
  /** Day, date and year apart, so each can have its own place and weight. */
  const parts = (iso: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return { day: '', date: iso || 'No date', year: '' };
    const [y, m, d] = iso.split('-').map(Number);
    const at = new Date(y, m - 1, d);
    return { day: at.toLocaleDateString('en-GB', { weekday: 'short' }), date: `${d} ${at.toLocaleDateString('en-GB', { month: 'short' }).replace('Sept', 'Sep')}`, year: String(y) };
  };
  const mine = $derived(log.filter(c => c.own).length);
</script>

<div class="detail">
  <div class="facts">
    <div><span class="label">Classes attended</span><b class="num">{summary.present}<small>&nbsp;/ {summary.held}</small></b><span class="small muted">{fmt(summary.percent)}%</span></div>
    <div><span class="label">Classes missed</span><b class="num">{missed.length}</b><span class="small muted">{missed.length ? `last on ${parts(missed.at(-1)!.date).date}` : 'none so far'}</span></div>
    <div><span class="label">Recorded by</span><b class="num">{mine}<small>&nbsp;you</small></b><span class="small muted">{log.length - mine} by teachers on the LMS</span></div>
  </div>

  <div class="head">
    <div class="segmented" role="group" aria-label="Which classes to show">
      <button aria-pressed={!missedOnly} onclick={() => (missedOnly = false)}>All {log.length}</button>
      <button aria-pressed={missedOnly} onclick={() => (missedOnly = true)}>Missed {missed.length}</button>
    </div>
  </div>

  <!-- svelte-ignore a11y_no_noninteractive_tabindex (scrollable, so it must be reachable by keyboard) -->
  <div class="scroll" role="region" aria-label="Classes of {title}" tabindex="0">
    <table>
      <thead><tr><th class="no">#</th><th class="day">Day</th><th>Date</th><th>Status</th><th class="by">Recorded by</th><th class="r after">Attendance after</th></tr></thead>
      <tbody>
        {#each rows as c (c.no)}
          {@const l = LABEL[c.presence]}
          {@const d = parts(c.date)}
          <tr class:miss={c.presence === 'A'}>
            <td class="no num">{c.no}</td><td class="day">{d.day}</td><td class="num date">{d.date}{#if d.year}<span class="year">&nbsp;{d.year}</span>{/if}</td>
            <td><span class="state {l.tone}">{l.text}</span></td><td class="by muted">{c.own ? 'You' : 'LMS'}</td>
            <td class="r num after">{fmt(c.percentAfter)}%</td>
          </tr>
        {:else}<tr><td colspan="6" class="muted">You haven't missed a class.</td></tr>{/each}
      </tbody>
    </table>
  </div>
</div>

<style>
  .detail { padding: 16px 18px 18px; background: var(--surface-2); display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
  .facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; }
  .facts div { display: grid; align-content: start; gap: 1px; padding: 12px 14px; border-radius: var(--r); background: var(--surface-2); border: 1px solid var(--border); }
  .facts b { font-size: var(--fs-lg); font-weight: 600; letter-spacing: -0.02em; }
  .facts b small { font-size: var(--fs); font-weight: 400; color: var(--text-2); }
  .scroll { max-height: 420px; overflow-y: auto; border-radius: var(--r); background: var(--surface-2); border: 1px solid var(--border); }
  table { width: 100%; border-collapse: collapse; }
  th { position: sticky; top: 0; background: var(--surface-solid); text-align: left; font-size: var(--fs-sm); font-weight: 500; color: var(--text-2); box-shadow: 0 1px var(--border); z-index: 1; }
  th, td { padding: 9px 14px; }
  tbody tr + tr td { border-top: 1px solid var(--border); }
  .r { text-align: right; } .no { width: 44px; color: var(--text-3); } .date { white-space: nowrap; }
  .day { width: 64px; } td.day { color: var(--text-2); } .date { font-weight: 600; } .year { font-weight: 400; color: var(--text-3); }
  .miss td { background: var(--bad-soft); }
  .miss .no, .miss .day, .miss .year, .miss .date { color: var(--bad); }
  @media (max-width: 560px) { .detail { padding: 12px; } .after, .by { display: none; } th, td { padding: 9px 8px; } .no { width: 30px; } .day { width: 44px; } .year { display: none; } .facts { grid-template-columns: 1fr 1fr; } }
</style>
