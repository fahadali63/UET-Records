<script lang="ts">
  import Icon from '../Icon.svelte';
  import Meter from '../Meter.svelte';
  import { ui } from '../ui.svelte';
  import { attendanceSummary } from '../../core/records/calc';
  import { settings, saveSettings, logClass, undoClass, myClasses } from './state.svelte';
  import { attendanceStatus, fmt, isLab } from './status';

  const limit = $derived(settings.attendance);
  const current = $derived(ui.semester === ui.semesters[0]); // classes can only be logged for the newest semester
  const rows = $derived(ui.shown.filter(c => c.attendance || current)
    .map(c => { const s = c.attendance ? attendanceSummary(c.attendance, limit / 100) : null; return { c, entries: c.attendance?.entries ?? [], s, st: s && attendanceStatus(s, limit) }; })
    .sort((x, y) => (current ? 0 : (x.s?.percent ?? 101) - (y.s?.percent ?? 101)))); // most at risk first; a fixed order while logging, so rows do not move under the cursor
  const count = (tone: string) => rows.filter(r => r.st?.tone === tone).length;
  const LAST = 16;
  const today = () => new Date().toLocaleDateString('en-CA'); // local yyyy-mm-dd
  let date = $state(today());
  const day = $derived(date && date <= today() ? date : today());
  const dayName = $derived(day === today() ? 'today' : 'on ' + day);
</script>

<div class="bar">
  <label class="field">Minimum attendance
    <input class="num" type="number" min="50" max="99" value={settings.attendance} onchange={e => { settings.attendance = +e.currentTarget.value; saveSettings(); e.currentTarget.value = String(settings.attendance); }}> <span class="faint">%</span>
  </label>
  <p class="faint small">UET's minimum is 75%; below it a course can become WF. Few teachers post attendance on the LMS, so log your own classes where it is missing. Once a teacher posts a day, the LMS entry replaces yours.</p>
  {#if current && rows.length}<label class="field">Log for<input class="date" type="date" max={today()} bind:value={date}></label>{/if}
  <div class="sum">
    {#if count('bad')}<span class="badge bad"><Icon name="stop" size={13} />{count('bad')} below</span>{/if}
    {#if count('warn')}<span class="badge warn"><Icon name="alert" size={13} />{count('warn')} near the limit</span>{/if}
    {#if count('good')}<span class="badge good"><Icon name="ok" size={13} />{count('good')} safe</span>{/if}
  </div>
</div>

{#if !rows.length}
  <div class="card empty"><b>{ui.query ? `No course matches “${ui.query}”` : `No attendance on the LMS for ${ui.semester || 'you yet'}`}</b><p class="muted small">Pick another semester at the top, or the newest one to log classes yourself.</p></div>
{:else}
  <section class="card table">
    <div class="tr th label"><span>Course</span><span>Attendance</span><span>Status</span><span>Last {LAST} classes</span></div>
    {#each rows as { c, entries, s, st } (c.semester + c.code)}
      <div class="tr" id="c-{c.code}" class:focus={ui.focusCode === c.code}>
        <span class="who">
          <span class="ico" class:lab={isLab(c.code, c.title)}><Icon name={isLab(c.code, c.title) ? 'flask' : 'book'} /></span>
          <span class="nm"><b>{c.title}</b><span class="faint small"><span class="mono">{c.code}</span>{c.section ? ' · Section ' + c.section : ''}</span></span>
        </span>
        {#if s && st}
          <span class="pc">
            <span class="num big">{fmt(s.percent, 0)}%</span>
            <Meter value={s.percent} limit={limit} tone={st.tone} height={6} label="{fmt(s.percent, 0)}% attended, limit {limit}%" />
            <span class="faint small num">{s.present} of {s.held} attended</span>
          </span>
        {:else}<span class="faint small">Nothing recorded</span>{/if}
        <span class="status">
          {#if s && st}
            <span class="badge {st.tone}"><Icon name={st.icon} size={13} />{st.label}</span>
            {#if current}<span class="small muted">{st.detail}</span>{/if}
          {/if}
          {#if current}
            <span class="log">
              <button class="btn" onclick={() => logClass(c, 'P', day)} aria-label="Attended {c.code} {dayName}">Attended</button>
              <button class="btn" onclick={() => logClass(c, 'A', day)} aria-label="Missed {c.code} {dayName}">Missed</button>
              {#if myClasses(c).length}<button class="btn ghost" onclick={() => undoClass(c)} aria-label="Undo the last class logged for {c.code}">Undo</button>{/if}
            </span>
          {/if}
        </span>
        <span class="dots" role="img" aria-label="Last {Math.min(LAST, entries.length)} classes: {entries.slice(-LAST).filter(e => e.presence === 'A').length} absent">
          {#each entries.slice(-LAST) as e}<i class={e.presence} title="{e.date}: {e.presence === 'P' ? 'present' : 'absent'}{e.own ? ' (logged by you)' : ''}"></i>{/each}
        </span>
      </div>
    {/each}
  </section>
  <p class="legend faint small" aria-hidden="true"><i class="P"></i>present <i class="A"></i>absent</p>
{/if}

<style>
  .bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; margin-bottom: 16px; }
  .bar p { flex: 1; min-width: 240px; }
  .field { display: flex; align-items: center; gap: 8px; font-weight: 550; }
  .field input { width: 72px; } .field .date { width: 150px; }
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
  i.P { background: var(--accent-mark); } i.A { background: var(--bad-fill); }
  .legend { display: flex; align-items: center; gap: 6px; margin-top: 10px; }
  .log { display: flex; gap: 6px; flex-wrap: wrap; }
  .log .btn { height: 30px; padding: 0 11px; font-size: 12.5px; }

  @media (max-width: 860px) {
    .tr { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 12px; }
    .tr .who { grid-column: 1 / -1; }
    .tr.th { display: none; }
    .dots { grid-column: 1 / -1; grid-template-columns: repeat(16, 9px); }
  }
</style>
