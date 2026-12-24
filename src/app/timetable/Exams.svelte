<script lang="ts">
  import Icon from '../Icon.svelte';
  import ExamForm from './ExamForm.svelte';
  import ImportSheet from './ImportSheet.svelte';
  import PosterButton from './PosterButton.svelte';
  import type { Exam } from '../../core/timetable/types';
  import { examsCsv } from '../../core/timetable/parse';
  import { clock, daysUntil, examDays, localDate, span, upcoming } from '../../core/timetable/plan';
  import { download, time, tt } from './state.svelte';

  let form = $state<{ exam: Partial<Exam>; editing: boolean } | null>(null);
  let importing = $state(false);

  const days = $derived(examDays(tt.exams));
  const next = $derived(upcoming(tt.exams, time.now)[0]);
  const clashing = $derived(days.flatMap(d => d.exams).filter(e => e.clash).length);
  const inDays = (iso: string) => { const n = daysUntil(iso, time.now); return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n > 0 ? `in ${n} days` : 'done'; };
</script>

<div class="bar">
  <button class="btn primary" onclick={() => (form = { exam: {}, editing: false })}><Icon name="plus" /> Add exam</button>
  <button class="btn" onclick={() => (importing = true)}><Icon name="upload" /> Import date sheet</button>
  {#if tt.exams.length}
    <PosterButton kind="exams" />
    <button class="btn" onclick={() => download('uet-exams.csv', examsCsv(tt.exams))} title="Classmates can import this file"><Icon name="download" /> CSV</button>
  {/if}
  {#if clashing}<span class="badge bad"><Icon name="stop" size={13} />{clashing} exams at the same time</span>{/if}
</div>

{#if next}
  <section class="card nextup"><span class="label">Next exam</span><h2>{next.title || next.code} <mark>{inDays(next.date)}</mark></h2>
    <p class="muted">{localDate(next.date).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}, {clock(next.start)} to {clock(next.end)}{next.room ? ' · ' + next.room : ''}</p></section>
{/if}

{#if days.length}
  <section class="list">
    {#each days as d (d.date)}
      <div class="day" class:past={daysUntil(d.date, time.now) < 0}>
        <div class="date"><b>{localDate(d.date).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}</b><span class="faint small">{inDays(d.date)}</span></div>
        <div class="cards">
          {#if d.exams.length > 1 && !d.exams.some(e => e.clash)}<p class="small warn"><Icon name="alert" size={13} /> {d.exams.length} papers on one day</p>{/if}
          {#each d.exams as e}
            <button class="ex" class:clash={e.clash} onclick={() => { const { clash: _, ...exam } = e; form = { exam, editing: true }; }}>
              <span class="top"><b>{e.title || e.code}</b><time class="num">{clock(e.start)}</time></span>
              <span class="small muted">{[e.code, e.kind, span(e.end - e.start), e.room].filter(Boolean).join(' · ')}{#if e.clash}<b class="ct"><Icon name="stop" size={12} /> Same time as another exam</b>{/if}</span>
            </button>
          {/each}
        </div>
      </div>
    {/each}
  </section>
{:else}
  <div class="card empty"><b>No exams yet</b><p class="muted small">Add each paper when the date sheet is out, or upload it as a PDF, Excel or CSV file.</p></div>
{/if}

{#if tt.unexamined.length}
  <section class="card todo"><div><h3>No exam added for</h3><p class="muted small">Some courses, such as labs, may not have one.</p></div>
    <div class="chips">{#each tt.unexamined as c (c.code)}<button class="btn" onclick={() => (form = { exam: { code: c.code, title: c.title, section: c.section }, editing: false })}><Icon name="plus" size={14} /> {c.title}</button>{/each}</div></section>
{/if}

{#if form}<ExamForm {...form} onclose={() => (form = null)} />{/if}
{#if importing}<ImportSheet kind="exams" onclose={() => (importing = false)} />{/if}

<style>
  .nextup { padding: 20px 22px; margin-bottom: 16px; display: grid; gap: 4px; } .nextup h2 { font-size: 24px; } mark { background: var(--accent); color: var(--on-accent); border-radius: 8px; padding: 0 8px; }
  .list { display: grid; gap: 12px; margin-bottom: 16px; }
  .day { display: grid; grid-template-columns: 110px minmax(0, 1fr); gap: 12px; } .past { opacity: 0.6; }
  .date { padding-top: 12px; display: grid; align-content: start; } .cards { display: grid; gap: 8px; }
  .ex { display: grid; gap: 2px; padding: 12px 16px; text-align: left; border: 1.5px solid var(--text); border-radius: var(--r); background: var(--surface); color: var(--text); } .ex:hover { background: var(--surface-2); }
  .ex.clash { border-color: var(--bad-fill); background: var(--bad-soft); } .ct { color: var(--bad); margin-left: 8px; }
  .top { display: flex; justify-content: space-between; gap: 10px; } .top b { font-weight: 600; font-size: 14.5px; } time { white-space: nowrap; }
  .warn { color: var(--warn); display: flex; align-items: center; gap: 5px; }
  @media (max-width: 640px) { .day { grid-template-columns: 1fr; gap: 6px; } .date { padding: 0; display: flex; gap: 8px; align-items: baseline; } }
</style>
