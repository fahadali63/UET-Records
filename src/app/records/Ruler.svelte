<script lang="ts">
  import { ui, type Page } from '../ui.svelte';
  import CalendarDialog from './CalendarDialog.svelte';
  import { dues, reminders, type Due } from '../../core/calendar';
  import { isFor } from '../../core/timetable/match';
  import { clock, daysUntil, isoDate, shortDate } from '../../core/timetable/plan';
  import { time, tt } from '../timetable/state.svelte';
  import { allFees } from './feeSync.svelte';
  import { rec } from './state.svelte';

  /** The course in focus on the slider: its paper stands taller. */
  let { course }: { course: { code: string; title: string } | null } = $props();
  let wide = $state(0), saving = $state(false);
  const length = $derived(wide && wide < 640 ? 18 : 28);
  const all = $derived(dues(tt.exams, allFees(), rec.store?.surveys ?? []));
  const days = $derived(Array.from({ length }, (_, i) => {
    const d = new Date(time.now); d.setDate(d.getDate() + i);
    const iso = isoDate(d), on = all.filter(x => x.date === iso);
    return { iso, d, on, exam: on.some(x => x.kind === 'exam'), mine: !!course && on.some(x => x.kind === 'exam' && isFor({ code: x.code, title: x.title }, course)) };
  }));
  const next = $derived(reminders(all, time.now, 400)[0]?.due ?? null);
  const n = $derived(next ? daysUntil(next.date, time.now) : 0);
  const PAGE: Record<Due['kind'], Page> = { exam: 'exams', fee: 'fees', survey: 'surveys' };
  const WHAT: Record<Due['kind'], string> = { exam: 'paper', fee: 'fee deadline', survey: 'survey to close' };
  const papers = $derived(days.flatMap((d, i) => (d.exam ? [i] : [])));
  const count = $derived(days.reduce((t, d) => t + d.on.filter(x => x.kind === 'exam').length, 0));
  const same = $derived.by(() => { const l = days.flatMap(d => d.on).filter(x => x.kind === 'exam'); return l.length > 1 && l.every(x => x.start === l[0].start && x.place === l[0].place) ? [clock(l[0].start!), l[0].place].filter(Boolean).join(', ') : ''; });
  const label = (d: Date, i: number) => (i === 0 || d.getDate() === 1 ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : String(d.getDate()));
  const say = (x: Due) => `${shortDate(x.date)}: ${x.title}${x.start !== null ? `, ${clock(x.start)}` : ''}${x.place ? `, ${x.place}` : ''}`;
</script>

<section class="ruler" aria-label="The next {length} days" bind:clientWidth={wide}>
  <div class="head">
    {#if next}
      <button class="count" onclick={() => ui.go(PAGE[next.kind])}><b class="num">{n}</b><span>{n === 1 ? 'day' : 'days'} to your next {WHAT[next.kind]}<br><strong>{next.title}</strong></span></button>
    {:else}
      <p class="count none"><span><strong>Nothing coming up</strong><br>Add your date sheet and your papers stand here.</span></p>
    {/if}
    {#if all.length || tt.courses.length}<button class="btn" onclick={() => (saving = true)}>Add to calendar</button>
    {:else}<button class="btn" onclick={() => ui.go('exams')}>Add date sheet</button>{/if}
  </div>
  <div class="track" class:near={days.slice(0, 11).some(d => d.on.length)} style="--n:{length}">
    {#if papers.length > 2}<p class="span" style="left:calc(100% / {length} * {papers[0]})"><b>{count} papers</b>{same ? ` · ${same}` : ''}</p>{/if}
    {#each days as d, i (d.iso)}
      <div class="day" class:today={i === 0} class:mon={d.d.getDay() === 1} class:off={d.d.getDay() % 6 === 0}>
        {#each d.on.slice(0, 3) as x, k (x.id)}
          <button class="mark {x.kind}" class:mine={d.mine && x.kind === 'exam'} style="--k:{k}" title={say(x)} aria-label={say(x)} onclick={() => ui.go(PAGE[x.kind])}></button>
        {/each}
        <span class="num" aria-hidden="true">{label(d.d, i)}</span>
      </div>
    {/each}
  </div>
  {#if days.some(d => d.on.some(x => x.kind !== 'exam'))}<p class="key" aria-hidden="true"><span><i class="exam"></i>Paper</span><span><i class="fee"></i>Fee deadline</span><span><i class="survey"></i>Survey closes</span></p>{/if}
</section>
{#if saving}<CalendarDialog items={all} onclose={() => (saving = false)} />{/if}

<style>
  .ruler { position: relative; margin: 0 4px; padding-bottom: 42px; }
  .head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
  .count { position: relative; z-index: 2; display: flex; align-items: flex-end; gap: 12px; margin: 0; padding: 0; border: 0; background: none; text-align: left; line-height: 1.4; color: var(--text-2); }
  .count b { font-size: 58px; font-weight: 500; letter-spacing: -0.055em; line-height: 0.82; color: var(--text); }
  .count strong { color: var(--text); }
  button.count:hover strong { text-decoration: underline; text-underline-offset: 3px; }
  .track { position: relative; display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); height: 92px; margin-top: -18px; border-bottom: 1.5px solid var(--text); }
  .track.near { margin-top: 6px; } /* something under the countdown */
  .day { position: relative; }
  /* one tick a day, a longer one each Monday */
  .day::after { content: ''; position: absolute; left: 50%; bottom: 0; width: 1px; height: 7px; background: var(--text-3); pointer-events: none; }
  .mon::after { height: 12px; background: var(--text); }
  .today::after { width: 3px; height: 30px; margin-left: -1px; border-radius: 3px; background: var(--accent-mark); }
  .day > span { position: absolute; left: -10px; right: -10px; top: calc(100% + 5px); text-align: center; font-size: var(--fs-xs); color: var(--text-2); white-space: nowrap; }
  .day.off > span { color: var(--text-3); font-weight: 400; }
  .day.today > span { color: var(--text); font-weight: 600; }
  .mark { position: absolute; left: 3px; right: 3px; bottom: 0; padding: 0; border: 0; cursor: pointer; }
  .mark.exam { height: 56px; border-radius: 9px 9px 0 0; box-shadow: inset 0 0 0 1px var(--hatch); background: repeating-linear-gradient(135deg, var(--hatch) 0 1px, transparent 1px 7px); transition: height 0.25s ease-out, background-color 0.15s ease-out; }
  .mark.exam:hover { box-shadow: inset 0 0 0 1.5px var(--text-3); }
  .mark.exam.mine { height: 74px; background: var(--text); box-shadow: none; }
  .mark.fee, .mark.survey { left: 50%; right: auto; width: 14px; height: 14px; margin-left: -7px; bottom: calc(14px + var(--k) * 18px); }
  .mark.fee::after, .mark.survey::after { content: ''; position: absolute; inset: -6px; }
  .fee { border-radius: 50%; background: var(--warn-fill); }
  .survey { border-radius: 3px; background: none; box-shadow: inset 0 0 0 2.5px var(--text); }
  .span { position: absolute; bottom: 80px; margin: 0; white-space: nowrap; font-size: var(--fs-sm); color: var(--text-2); }
  .span b { color: var(--text); }
  .key { display: flex; gap: 16px; margin: 30px 0 -18px; font-size: var(--fs-sm); color: var(--text-2); }
  .key span { display: inline-flex; align-items: center; gap: 6px; }
  .key i { width: 11px; height: 11px; }
  .key i.exam { border-radius: 3px 3px 0 0; background: var(--text); }
  @media (max-width: 760px) {
    .ruler { margin-inline: 0; }
    .count { gap: 10px; } .count b { font-size: 50px; }
    .head { flex-wrap: wrap; }
    .track { margin-top: 0; height: 80px; }
    .mark { left: 1px; right: 1px; } .mark.exam { border-radius: 5px 5px 0 0; height: 46px; } .mark.exam.mine { height: 62px; }
    .day:not(.today) > span { font-size: 10px; }
    .day.today + .day > span { visibility: hidden; }
    .span { display: none; }
  }
</style>
