<script lang="ts">
  import Icon from '../Icon.svelte';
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
  <button class="btn primary" onclick={() => (form = { course: {}, editing: false })}><Icon name="plus" /> Add class</button>
  <button class="btn" onclick={() => (importing = true)}><Icon name="upload" /> Import file</button>
  {#if total}
    <PosterButton kind="week" />
    <button class="btn" onclick={() => download('uet-timetable.csv', classesCsv(tt.courses))} title="Classmates can import this file"><Icon name="download" /> CSV</button>
  {/if}
  {#if clashing}<span class="badge bad"><Icon name="stop" size={13} />{clashing} classes clash</span>{/if}
  {#if next}<p class="small muted next"><Icon name="clock" size={14} /> {#if next.now}Now: <b>{next.meeting.course.title}</b>, until {clock(next.meeting.end)}{:else}Next: <b>{next.meeting.course.title}</b> {when(next.inDays)} at {clock(next.meeting.start)}{/if}{next.meeting.room ? ' · ' + next.meeting.room : ''}</p>{/if}
</div>

{#if tt.untimed.length}
  <section class="card todo">
    <div><h3>{tt.untimed.length} course{tt.untimed.length > 1 ? 's' : ''} without class times</h3><p class="muted small">From your {tt.semester} registration. The LMS has no timetable, so add the times or import a file.</p></div>
    <div class="chips">{#each tt.untimed as c (c.code)}<button class="btn" onclick={() => (form = { course: tt.courses.find(x => x.code === c.code) ?? { code: c.code, title: c.title, section: c.section }, editing: tt.hasCourse(c.code) })}><Icon name="plus" size={14} /> {c.title}</button>{/each}</div>
  </section>
{/if}

{#if total}
  <section class="week" aria-label="Your week">
    {#each shown as { list, day, free } (day)}
      <div class="day" class:today={day === weekday(time.now)}>
        <h3><abbr title={DAY_NAMES[day]}>{DAYS[day]}</abbr>{#if day === weekday(time.now)}<span class="faint small">today</span>{/if}</h3>
        <div class="cards">
          {#each list as m, i}
            {#if free[i] >= 15}<span class="gapc small">{span(free[i])} free</span>{/if}
            {@const lab = isLab(m.course.code, m.course.title)}
            <button class="cls" class:lab class:clash={m.clash} onclick={() => (form = { course: m.course, editing: true })}>
              <span class="top"><b>{m.course.title}</b><time class="num">{clock(m.start, false)}</time></span>
              <span class="small sub">{[m.course.code + (m.course.section ? ' · ' + m.course.section : ''), m.room, m.course.teacher].filter(Boolean).join(' · ')}</span>
              <span class="small sub num">{clock(m.start)} to {clock(m.end)}{#if m.clash}<b class="ct"><Icon name="stop" size={12} /> Clash</b>{/if}</span>
            </button>
          {:else}<div class="off"><b>No classes</b><span class="small">you earned it</span></div>{/each}
        </div>
      </div>
    {/each}
  </section>
  <p class="legend faint small" aria-hidden="true"><span><i></i>lecture</span><span><i class="l"></i>lab</span><span><i class="c"></i>clash</span><span><i class="o"></i>day off</span></p>
{:else if !tt.untimed.length}
  <div class="card empty"><b>No classes yet</b><p class="muted small">Add your classes one by one, or upload the timetable as a PDF, Excel or CSV file. After you sync with the LMS, your registered courses are listed here for you.</p></div>
{/if}

{#if form}<CourseForm {...form} onclose={() => (form = null)} />{/if}
{#if importing}<ImportSheet kind="classes" onclose={() => (importing = false)} />{/if}

<style>
  .next { margin-left: auto; display: flex; align-items: center; gap: 5px; flex-wrap: wrap; }
  .week { display: grid; gap: 12px; }
  .day { display: grid; grid-template-columns: 72px minmax(0, 1fr); gap: 12px; }
  .day h3 { padding-top: 14px; font-size: 16px; display: grid; align-content: start; } abbr { text-decoration: none; }
  .today h3 abbr { justify-self: start; background: var(--accent); color: var(--on-accent); border-radius: 6px; padding: 0 6px; margin-left: -6px; }
  .cards { display: flex; flex-wrap: wrap; gap: 10px; align-items: stretch; }
  .cls { flex: 1 1 220px; max-width: 420px; display: grid; align-content: start; gap: 2px; min-height: 84px; padding: 12px 14px; text-align: left; border: 1.5px solid var(--text); border-radius: var(--r); background: var(--surface); color: var(--text); }
  .cls:hover { transform: translateY(-1px); box-shadow: var(--shadow); }
  .top { display: flex; justify-content: space-between; gap: 10px; } .top b { font-weight: 600; font-size: 14.5px; line-height: 1.3; }
  time { color: var(--text-2); font-weight: 500; } .sub { color: var(--text-2); }
  .cls.lab { background: var(--accent); border-color: var(--accent); color: var(--on-accent); } .lab .sub, .lab time { color: #3a4413; }
  .cls.clash { background: var(--bad-soft); border-color: var(--bad-fill); color: var(--text); } .clash .sub, .clash time { color: var(--text-2); }
  .ct { color: var(--bad); margin-left: 8px; display: inline-flex; align-items: center; gap: 3px; vertical-align: -1px; }
  .gapc { align-self: center; padding: 4px 10px; border: 1px dashed var(--text-3); border-radius: 999px; color: var(--text-2); }
  .off { flex: 1; display: grid; align-content: center; min-height: 64px; padding: 12px 14px; border-radius: var(--r); background: #141517; color: #fff; border: 1px solid var(--border-strong); } .off span { color: #a9abb1; }
  .legend { display: flex; flex-wrap: wrap; gap: 14px; margin: 14px 0 0 84px; } .legend span { display: inline-flex; align-items: center; gap: 6px; }
  .legend i { width: 12px; height: 12px; border-radius: 4px; border: 1.5px solid var(--text); background: var(--surface); }
  .legend .l { background: var(--accent); border-color: var(--accent); } .legend .c { background: var(--bad-soft); border-color: var(--bad-fill); } .legend .o { background: #141517; border-color: var(--border-strong); }
  @media (max-width: 640px) { .day { grid-template-columns: 1fr; gap: 6px; } .day h3 { padding: 4px 0 0; display: flex; gap: 8px; align-items: baseline; } .today h3 abbr { margin-left: 0; } .cls { max-width: none; flex-basis: 100%; } .legend { margin-left: 0; } .next { margin-left: 0; } }
</style>
