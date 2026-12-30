<script lang="ts">
  import Dialog from '../Dialog.svelte';
  import { calendarFile, type Due } from '../../core/calendar';
  import { isoDate } from '../../core/timetable/plan';
  import { download, time, tt } from '../timetable/state.svelte';

  let { items, onclose }: { items: Due[]; onclose: () => void } = $props();
  const today = isoDate(time.now);
  // svelte-ignore state_referenced_locally
  const ahead = items.filter(i => i.date >= today), of = (k: Due['kind']) => ahead.filter(i => i.kind === k).length;
  const classes = tt.courses.reduce((t, c) => t + c.slots.length, 0);
  /** Classes stop the day before the first paper; without one, after 16 weeks. */
  function lastDay() { const e = ahead.find(i => i.kind === 'exam'), d = e ? new Date(e.date + 'T12:00') : new Date(time.now); d.setDate(d.getDate() + (e ? -1 : 112)); const iso = isoDate(d); return iso < today ? today : iso; }
  let o = $state({ exams: of('exam') > 0, fees: of('fee') > 0, surveys: of('survey') > 0, classes: classes > 0, alerts: true, until: lastDay() });
  let done = $state(false);
  const any = $derived((o.exams && of('exam')) || (o.fees && of('fee')) || (o.surveys && of('survey')) || (o.classes && classes));
  function save() { download('uet-calendar.ics', new Blob([calendarFile(items, $state.snapshot(tt.courses), $state.snapshot(o), time.now)], { type: 'text/calendar;charset=utf-8' })); done = true; }
</script>

<Dialog title="Add to your calendar" {onclose}>
  <div class="list">
    <label class:none={!of('exam')}><input type="checkbox" bind:checked={o.exams} disabled={!of('exam')}><span><b>Exams</b><small>{of('exam') ? `${of('exam')} ahead. Alerts 1 day and 2 hours before` : 'None ahead'}</small></span></label>
    <label class:none={!of('fee')}><input type="checkbox" bind:checked={o.fees} disabled={!of('fee')}><span><b>Fee deadlines</b><small>{of('fee') ? `${of('fee')} to pay. Alerts 3 days before and on the day` : 'Nothing to pay'}</small></span></label>
    <label class:none={!of('survey')}><input type="checkbox" bind:checked={o.surveys} disabled={!of('survey')}><span><b>Surveys</b><small>{of('survey') ? `${of('survey')} open. Alerts 3 days before and on the day` : 'None open'}</small></span></label>
    <label class:none={!classes}><input type="checkbox" bind:checked={o.classes} disabled={!classes}><span><b>Classes</b><small>{classes ? `${classes} a week. Alerts 15 minutes before` : 'No timetable added yet'}</small></span></label>
    {#if o.classes}<div class="until"><label for="until">Last day of classes</label><input id="until" type="date" min={today} bind:value={o.until}></div>{/if}
    <label><input type="checkbox" bind:checked={o.alerts}><span><b>Alerts</b><small>Your phone or computer reminds you, even when this app is closed</small></span></label>
  </div>
  <p class="muted small">{done ? 'Saved uet-calendar.ics. Open it on your phone or computer to add everything. In Google Calendar on the web: Settings, Import. Google may use its own default alerts for imported events.' : 'You get one file that Google, Apple, Outlook and phone calendars open. If a date changes, save it again: most calendars update the same events.'}</p>
  <div class="end"><button class="btn" onclick={onclose}>{done ? 'Done' : 'Cancel'}</button><button class="btn primary" disabled={!any || (o.classes && !o.until)} onclick={save}>{done ? 'Save again' : 'Save calendar file'}</button></div>
</Dialog>

<style>
  .list { display: grid; margin-bottom: 14px; border-radius: var(--r); background: var(--surface); border: 1px solid var(--border); }
  .list > label { display: flex; align-items: center; gap: 14px; padding: 10px 14px; cursor: pointer; }
  .list > * + * { border-top: 1px solid var(--border); }
  .none { color: var(--text-3); cursor: default; }
  small { display: block; font-size: var(--fs-sm); color: var(--text-2); }
  input[type='checkbox'] { flex: none; width: 18px; height: 18px; min-height: 0; accent-color: var(--accent-mark); }
  .until { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 14px 10px 46px; }
</style>
