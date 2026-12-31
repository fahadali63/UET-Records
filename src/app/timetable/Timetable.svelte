<script lang="ts">
  import CalendarButton from './CalendarButton.svelte';
  import CourseForm from './CourseForm.svelte';
  import ImportSheet from './ImportSheet.svelte';
  import PosterButton from './PosterButton.svelte';
  import { DAYS, DAY_NAMES, type ClassCourse } from '../../core/timetable/types';
  import { classesCsv } from '../../core/timetable/parse';
  import { clock, gaps, nextClass, span, week, weekday } from '../../core/timetable/plan';
  import { isLab } from '../records/status';
  import { download, time, tt } from './state.svelte';

  let form = $state<{ course: Partial<ClassCourse>; editing: boolean } | null>(null);
  let importing = $state(false);

  const days = $derived(week(tt.courses));
  const total = $derived(days.reduce((t, d) => t + d.length, 0));
  const shown = $derived(days.map((list, day) => ({ list, day, free: gaps(list) })).filter(d => d.day < 5 || d.list.length)); // the weekend only when it has classes
  const clashing = $derived(days.flat().filter(m => m.clash).length);
  const next = $derived(nextClass(tt.courses, time.now));
  const when = (d: number) => (d === 0 ? 'today' : d === 1 ? 'tomorrow' : 'on ' + DAY_NAMES[(weekday(time.now) + d) % 7]);
</script>

<div class="bar">
  <button class="btn primary" onclick={() => (form = { course: {}, editing: false })}>Add class</button>
  <button class="btn" onclick={() => (importing = true)}>Import file</button>
  {#if total}
    <CalendarButton />
    <PosterButton kind="week" />
    <button class="btn" onclick={() => download('uet-timetable.csv', classesCsv(tt.courses))} title="Classmates can import this file">CSV</button>
  {/if}
  {#if clashing}<span class="state bad">{clashing} classes clash</span>{/if}
  {#if next}<p class="small muted next">{#if next.now}Now: <b>{next.meeting.course.title}</b>, until {clock(next.meeting.end)}{:else}Next: <b>{next.meeting.course.title}</b> {when(next.inDays)} at {clock(next.meeting.start)}{/if}{next.meeting.room ? ' · ' + next.meeting.room : ''}</p>{/if}
</div>

{#if tt.untimed.length}
  <section class="card todo">
    <div><h2>{tt.untimed.length} course{tt.untimed.length > 1 ? 's' : ''} without class times</h2><p class="muted small">From your {tt.semester} registration. The LMS has no timetable, so add the times or import the department's timetable.</p></div>
    <div class="chips">{#each tt.untimed as c (c.code)}<button class="btn" onclick={() => (form = { course: tt.courses.find(x => x.code === c.code) ?? { code: c.code, title: c.title, section: c.section }, editing: tt.hasCourse(c.code) })}>{c.title}</button>{/each}</div>
  </section>
{/if}

{#if total}
  <section class="week" aria-label="Your week">
    {#each shown as { list, day, free } (day)}
      <div class="day" class:today={day === weekday(time.now)}>
        <h2><abbr title={DAY_NAMES[day]}>{DAYS[day]}</abbr>{#if day === weekday(time.now)}<span class="faint small">today</span>{/if}</h2>
        <div class="cards">
          {#each list as m, i}
            {#if free[i] >= 15}<span class="gapc small">{span(free[i])} free</span>{/if}
            {@const lab = isLab(m.course.code, m.course.title)}
            <button class="cls" class:lab class:clash={m.clash} onclick={() => (form = { course: m.course, editing: true })}>
              <span class="top"><b>{m.course.title}</b><time class="num">{clock(m.start, false)}</time></span>
              <span class="small sub">{[m.course.code === m.course.title ? '' : m.course.code, m.course.section, m.room, m.course.teacher].filter(Boolean).join(' · ')}</span>
              <span class="small sub num">{clock(m.start)} to {clock(m.end)}{#if m.clash}<b class="ct">Clash</b>{/if}</span>
            </button>
          {:else}<div class="off"><b>No classes</b></div>{/each}
        </div>
      </div>
    {/each}
  </section>
  <p class="legend faint small" aria-hidden="true"><span><i></i>lecture</span><span><i class="l"></i>lab</span><span><i class="c"></i>clash</span><span><i class="o"></i>day off</span></p>
{:else if !tt.untimed.length}
  <div class="card empty"><b>No classes yet</b><p class="muted small">Add your classes one by one, or upload the department's timetable: a PDF, a photo, or an Excel or CSV file. After you sync with the LMS, your registered courses are listed here for you.</p></div>
{/if}

{#if form}<CourseForm {...form} onclose={() => (form = null)} />{/if}
{#if importing}<ImportSheet kind="classes" onclose={() => (importing = false)} />{/if}

<style>
  .next { margin-left: auto; }
  .week { display: grid; gap: 12px; }
  .day { display: grid; grid-template-columns: 72px minmax(0, 1fr); gap: 12px; }
  .day h2 { padding-top: 14px; font-size: var(--fs-md); display: grid; align-content: start; }
  abbr { text-decoration: none; }
  .today h2 abbr { justify-self: start; background: var(--accent); color: var(--on-accent); border-radius: var(--r-xs); padding: 0 6px; margin-left: -6px; }
  .cards { display: flex; flex-wrap: wrap; gap: 10px; align-items: stretch; }
  .cls { flex: 1 1 220px; max-width: 420px; display: grid; align-content: start; gap: 2px; min-height: 84px; padding: 12px 14px; text-align: left; border: 1px solid var(--border-strong); border-radius: var(--r); background: var(--surface); color: var(--text); box-shadow: var(--shadow-sm); transition: background-color 0.15s ease-out; }
  .cls:hover { background: var(--surface-2); }
  .top { display: flex; justify-content: space-between; gap: 10px; }
  .top b { font-size: var(--fs-md); line-height: 1.3; }
  time { color: var(--text-2); font-weight: 500; }
  .sub { color: var(--text-2); }
  .cls.lab { background: var(--accent); border-color: transparent; color: var(--on-accent); }
  .cls.lab:hover { background: var(--accent-hover); }
  .lab .sub, .lab time { color: var(--on-accent-2); }
  .cls.clash { background: var(--bad-soft); border-color: var(--bad-fill); color: var(--text); }
  .clash .sub, .clash time { color: var(--text-2); }
  .ct { color: var(--bad); margin-left: 8px; }
  .gapc { align-self: center; padding: 4px 10px; color: var(--text-2); }
  .off { flex: 1; display: grid; align-content: center; min-height: 64px; padding: 12px 14px; border-radius: var(--r); background: var(--surface-3); color: var(--text-2); }
  .legend { display: flex; flex-wrap: wrap; gap: 14px; margin: 14px 0 0 84px; }
  .legend span { display: inline-flex; align-items: center; gap: 6px; }
  .legend i { width: 12px; height: 12px; border-radius: var(--r-xs); border: 1px solid var(--border-strong); background: var(--surface); }
  .legend .l { background: var(--accent); border-color: var(--on-accent-2); }
  .legend .c { background: var(--bad-soft); border-color: var(--bad-fill); }
  .legend .o { background: var(--surface-3); }
  @media (max-width: 640px) { .day { grid-template-columns: 1fr; gap: 6px; } .day h2 { padding: 4px 0 0; display: flex; gap: 8px; align-items: baseline; } .today h2 abbr { margin-left: 0; } .cls { max-width: none; flex-basis: 100%; } .legend { margin-left: 0; } .next { margin-left: 0; } }
</style>
