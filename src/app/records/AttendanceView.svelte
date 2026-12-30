<script lang="ts">
  import Icon from '../Icon.svelte';
  import Meter from '../Meter.svelte';
  import { ui } from '../ui.svelte';
  import { attendanceLog, attendanceSummary } from '../../core/records/calc';
  import AttendanceDetail from './AttendanceDetail.svelte';
  import { settings, saveSettings, logClass, undoClass, myClasses } from './state.svelte';
  import { attendanceStatus, fmt } from './status';

  const limit = $derived(settings.attendance);
  const current = $derived(ui.semester === ui.semesters[0]); // classes can only be logged for the newest semester
  const rows = $derived(ui.shown.filter(c => c.attendance || current)
    .map(c => { const s = c.attendance ? attendanceSummary(c.attendance, limit / 100) : null; return { c, log: c.attendance ? attendanceLog(c.attendance) : [], s, st: s && attendanceStatus(s, limit) }; })
    .sort((x, y) => (current ? 0 : (x.s?.percent ?? 101) - (y.s?.percent ?? 101)))); // most at risk first; a fixed order while logging, so rows do not move under the cursor
  const count = (tone: string) => rows.filter(r => r.st?.tone === tone).length;
  const LAST = 16;
  const today = () => new Date().toLocaleDateString('en-CA'); // local yyyy-mm-dd
  let date = $state(today());
  const day = $derived(date && date <= today() ? date : today());
  const dayName = $derived(day === today() ? 'today' : 'on ' + day);
  let open = $state<string[]>(ui.focusCode ? [ui.focusCode] : []);
  const toggle = (code: string) => { open = open.includes(code) ? open.filter(x => x !== code) : [...open, code]; };
</script>

<div class="bar">
  <label class="field">Minimum attendance
    <input class="num" type="number" min="50" max="99" value={settings.attendance} onchange={e => { settings.attendance = +e.currentTarget.value; saveSettings(); e.currentTarget.value = String(settings.attendance); }}> <span class="faint">%</span>
  </label>
  {#if current && rows.length}<label class="field">Log classes for<input class="date" type="date" max={today()} bind:value={date}></label>{/if}
  <div class="sum">
    {#if count('bad')}<span class="state bad">{count('bad')} below</span>{/if}
    {#if count('warn')}<span class="state warn">{count('warn')} near the limit</span>{/if}
    {#if count('good')}<span class="state good">{count('good')} safe</span>{/if}
  </div>
  <p class="muted small">UET's minimum is 75%; below it a course can become WF. Few teachers post attendance on the LMS, so log your own classes where it is missing. Once a teacher posts a day, the LMS entry replaces yours.</p>
</div>

{#if !rows.length}
  <div class="card empty"><b>{ui.query ? `No course matches “${ui.query}”` : `No attendance on the LMS for ${ui.semester || 'you yet'}`}</b><p class="muted small">Pick another semester at the top, or the newest one to log classes yourself.</p></div>
{:else}
  <section class="card table">
    <div class="tr th label"><span>Course</span><span>Attendance</span><span>Status</span><span>Last {LAST} classes</span></div>
    {#each rows as { c, log, s, st } (c.semester + c.code)}
      {@const last = log.slice(-LAST)}
      <div class="tr" id="c-{c.code}">
        {#if s}
          <button class="who" aria-expanded={open.includes(c.code)} aria-controls="d-{c.code}" onclick={() => toggle(c.code)}>
            <span class="nm"><b>{c.title}</b><span class="faint small">{c.code}{c.section ? ' · Section ' + c.section : ''}</span></span>
            <span class="chev" class:up={open.includes(c.code)}><Icon name="down" size={14} /></span>
          </button>
        {:else}<span class="nm"><b>{c.title}</b><span class="faint small">{c.code}{c.section ? ' · Section ' + c.section : ''}</span></span>{/if}
        {#if s && st}
          <span class="pc">
            <span class="num big">{fmt(s.percent, 0)}%</span>
            <Meter value={s.percent} limit={limit} tone={st.tone} height={6} label="{fmt(s.percent, 0)}% attended, limit {limit}%" />
            <span class="faint small num">{s.present} of {s.held} attended</span>
          </span>
        {:else}<span class="faint small">Nothing recorded</span>{/if}
        <span class="status">
          {#if s && st}<span><b class="state {st.tone}">{st.label}{current ? '.' : ''}</b>{#if current}&nbsp;<span class="small muted">{st.detail}</span>{/if}</span>{/if}
          {#if current}
            <span class="log">
              <button class="btn" onclick={() => logClass(c, 'P', day)} aria-label="Attended {c.code} {dayName}">Attended</button>
              <button class="btn" onclick={() => logClass(c, 'A', day)} aria-label="Missed {c.code} {dayName}">Missed</button>
              {#if myClasses(c).length}<button class="btn ghost" onclick={() => undoClass(c)} aria-label="Undo the last class logged for {c.code}">Undo</button>{/if}
            </span>
          {/if}
        </span>
        <span class="dots" role="img" aria-label="Last {last.length} classes: {last.filter(e => e.presence === 'A').length} absent">
          {#each last as e}<i class={e.presence} title="{e.date}: {e.presence === 'P' ? 'present' : 'absent'}{e.own ? ' (logged by you)' : ''}"></i>{/each}
        </span>
      </div>
      {#if s && open.includes(c.code)}<div id="d-{c.code}"><AttendanceDetail {log} summary={s} title={c.title} /></div>{/if}
    {/each}
  </section>
  <p class="legend muted small" aria-hidden="true"><span><i class="P"></i>present</span><span><i class="A"></i>absent</span></p>
{/if}

<style>
  .bar { gap: 8px 20px; }
  .bar p { flex-basis: 100%; max-width: 90ch; }
  .field { display: flex; align-items: center; gap: 8px; font-weight: 500; }
  .field input { width: 72px; }
  .field .date { width: 160px; }
  .sum { display: flex; gap: 4px 16px; flex-wrap: wrap; }
  .table { overflow: hidden; }
  .tr { display: grid; grid-template-columns: minmax(0, 1.8fr) minmax(130px, 1fr) minmax(0, 1.7fr) 93px; gap: 20px; align-items: center; padding: 14px 18px; border-top: 1px solid var(--border); }
  .tr.th { border-top: 0; background: var(--surface-2); padding-block: 9px; }
  .who { display: flex; align-items: center; gap: 10px; min-width: 0; min-height: var(--hit); margin: -8px; padding: 8px; border: 0; border-radius: var(--r); background: none; text-align: left; }
  .who:hover { background: var(--surface-2); }
  .chev { color: var(--text-3); display: grid; transition: transform 0.15s; }
  .chev.up { transform: rotate(180deg); }
  .nm { display: grid; min-width: 0; line-height: 1.35; }
  .pc { display: grid; gap: 6px; }
  .big { font-size: var(--fs-lg); font-weight: 600; letter-spacing: -0.01em; line-height: 1; }
  .status { display: grid; gap: 8px; justify-items: start; }
  .dots { display: grid; grid-template-columns: repeat(8, 9px); gap: 3px; }
  i { display: inline-block; width: 9px; height: 9px; border-radius: 2px; background: var(--surface-3); }
  i.P { background: var(--accent-mark); }
  i.A { background: var(--bad-fill); }
  .legend { display: flex; justify-content: flex-end; gap: 14px; margin-top: 10px; padding-right: 18px; }
  .legend span { display: inline-flex; align-items: center; gap: 6px; }
  .log { display: flex; gap: 8px; flex-wrap: wrap; }

  @media (max-width: 860px) {
    .tr { grid-template-columns: minmax(0, 1fr) minmax(0, 1.3fr); gap: 12px; }
    .tr > :first-child { grid-column: 1 / -1; }
    .who { justify-content: space-between; }
    .tr.th { display: none; }
    .dots { grid-column: 1 / -1; grid-template-columns: repeat(16, 9px); }
    .legend { justify-content: flex-start; padding: 0; }
  }
</style>
