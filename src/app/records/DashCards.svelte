<script lang="ts">
  import { ui } from '../ui.svelte';
  import { GRADE_POINTS } from '../../core/records/calc';
  import { isPaid, outstanding, rupees } from '../../core/records/fees';
  import { daysUntil, isoDate, shortDate } from '../../core/timetable/plan';
  import { time } from '../timetable/state.svelte';
  import { allFees, found } from './feeSync.svelte';
  import { rec } from './state.svelte';

  const fees = $derived(allFees());
  const sum = $derived(outstanding(fees));
  const due = $derived([...sum.open].filter(f => f.dueDate).sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0] ?? null);
  // what is still open first, then the newest
  const rows = $derived([...sum.open, ...fees.filter(isPaid)].slice(0, 3));
  const readAt = $derived([found()?.readAt ?? '', rec.fees?.readAt ?? ''].sort().at(-1)!);
  function when(iso: string) { const n = -daysUntil(isoDate(new Date(iso)), time.now); return n <= 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`; }

  /* every grade so far; the most common one is solid */
  const tally = $derived.by(() => { const t: Record<string, number> = {}; for (const s of Object.values(rec.store?.transcript ?? {})) for (const c of s.courses) if (c.grade in GRADE_POINTS) t[c.grade] = (t[c.grade] ?? 0) + 1; return t; });
  const scale = Object.keys(GRADE_POINTS);
  const grades = $derived.by(() => { const got = scale.map(g => !!tally[g]); return scale.slice(Math.max(0, got.indexOf(true)), got.lastIndexOf(true) + 1).map(g => ({ g, n: tally[g] ?? 0 })); });
  const most = $derived(Math.max(1, ...grades.map(x => x.n)));
  const total = $derived(grades.reduce((t, x) => t + x.n, 0));
  const top = $derived((tally['A+'] ?? 0) + (tally.A ?? 0) + (tally['A-'] ?? 0));

  const surveys = $derived(rec.store?.surveys);
  const toFill = $derived((surveys ?? []).filter(s => s.state === 'open'));
  const filled = $derived((surveys ?? []).filter(s => s.state === 'filled').length);
  const closes = $derived(toFill.map(s => s.until).filter(Boolean).sort()[0] ?? '');
  const requests = $derived(rec.store?.dues?.requests);
</script>

<div class="trio">
  <section class="card" aria-labelledby="f-h">
    <h2 id="f-h"><button onclick={() => ui.go('fees')}>Fees</button></h2>
    {#if fees.length}
      <div><b class="say num">{sum.open.length ? `${rupees(sum.total)} to pay` : 'Nothing to pay'}</b><p>{#if due}{@const n = daysUntil(due.dueDate, time.now)}<span class="state {n < 0 ? 'bad' : n <= 7 ? 'warn' : 'neutral'}">{n < 0 ? 'Overdue since' : 'Due'} {shortDate(due.dueDate)}</span>{:else if readAt}Checked {when(readAt)}{/if}</p></div>
      <ul class="foot">{#each rows as f (f.key)}<li><span>{f.semester || f.title}</span><b class="num">{f.amount === null ? '–' : rupees(f.amount)}</b><span class="state {isPaid(f) ? 'good' : 'warn'}">{isPaid(f) ? 'Paid' : 'To pay'}</span></li>{/each}</ul>
    {:else}
      <div><b class="say">{found() || rec.fees ? 'No challans found' : 'See your challans'}</b><p>{found() || rec.fees ? "UET's finance site lists none for you." : 'Enter your CNIC once, and your fees are checked by themselves.'}</p></div>
      <button class="btn foot" onclick={() => ui.go('fees')}>{found() || rec.fees ? 'Open fees' : 'Set up fees'}</button>
    {/if}
  </section>

  <section class="card" aria-labelledby="g-h">
    <div class="head"><h2 id="g-h"><button onclick={() => ui.go('gpa')}>Your grades</button></h2>{#if total}<p>{top} of {total} are in the A range</p>{/if}</div>
    {#if total}
      <div class="grades" style="--n:{grades.length}" role="img" aria-label="Your grades so far: {grades.filter(x => x.n).map(x => `${x.n} ${x.g}`).join(', ')}">
        {#each grades as x}<div class:on={x.n === most}><b class="num">{x.n}</b><span style="height:{Math.max(3, (x.n / most) * 100)}%"></span><small>{x.g}</small></div>{/each}
      </div>
    {:else}<p>Your grades are counted here once the LMS has your first results.</p>{/if}
  </section>

  <section class="card" aria-labelledby="s-h">
    <h2 id="s-h"><button onclick={() => ui.go('surveys')}>Course surveys</button></h2>
    {#if surveys}
      <div><b class="say">{toFill.length ? `${toFill.length} to fill in` : surveys.length ? 'All filled in' : 'None open'}</b><p>{surveys.length ? `${filled} of ${surveys.length} filled` : 'The LMS has none for you now'}{closes ? `. Next one closes ${shortDate(closes)}` : ''}</p></div>
      {#if surveys.length}<div class="boxes" aria-hidden="true">{#each { length: Math.min(24, filled) } as _}<i></i>{/each}{#each { length: Math.min(24, toFill.length) } as _}<i class="open"></i>{/each}</div>{/if}
    {:else}
      <div><b class="say">Not read yet</b><p>Open the LMS and press Save now in the extension.</p></div>
    {/if}
    <ul class="foot two"><li><button onclick={() => ui.go('requests')}>Student requests</button><b>{!requests ? 'Not read yet' : requests.length ? `${requests.length} on the LMS` : 'None filed'}</b></li></ul>
  </section>
</div>

<style>
  .trio { display: grid; gap: 24px; margin-top: 24px; }
  section { display: flex; flex-direction: column; gap: 14px; min-width: 0; padding: var(--pad); }
  h2 { font-size: var(--fs-lg); letter-spacing: -0.02em; }
  h2 button, li button { padding: 0; border: 0; background: none; font: inherit; letter-spacing: inherit; text-align: left; }
  h2 button:hover, li button:hover { text-decoration: underline; text-underline-offset: 3px; }
  p { color: var(--text-2); }
  .say { display: block; font-size: 32px; font-weight: 500; letter-spacing: -0.04em; line-height: 1.2; }
  .head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 4px 12px; }
  .foot { margin-top: auto; }
  .btn.foot { align-self: flex-start; }
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: grid; grid-template-columns: minmax(0, 1fr) auto 48px; gap: 12px; padding: 9px 0; border-top: 1px solid var(--border); }
  li:last-child { padding-bottom: 0; }
  li .state { text-align: right; }
  .two li { grid-template-columns: minmax(0, 1fr) auto; }
  .grades { flex: 1; display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 8px; min-height: 190px; }
  .grades div { display: grid; grid-template-rows: auto minmax(0, 1fr) auto; gap: 4px; text-align: center; }
  .grades span { align-self: end; border-radius: 10px; box-shadow: inset 0 0 0 1px var(--hatch); background: repeating-linear-gradient(135deg, var(--hatch) 0 1px, transparent 1px 7px); }
  .grades .on span { background: var(--text); box-shadow: none; }
  .grades b, .grades small { font-size: var(--fs-sm); font-weight: 600; }
  .grades small { color: var(--text-2); }
  .boxes { display: flex; flex-wrap: wrap; gap: 6px; }
  .boxes i { width: 20px; height: 20px; border-radius: var(--r-xs); background: var(--text); }
  .boxes .open { background: none; box-shadow: inset 0 0 0 2px var(--warn-fill); }
  @media (min-width: 761px) { .trio { grid-template-columns: repeat(2, minmax(0, 1fr)); } section:nth-child(2) { grid-column: 1 / -1; grid-row: 1; } }
  @media (min-width: 1180px) { .trio { grid-template-columns: minmax(0, 1fr) minmax(0, 1.35fr) minmax(0, 1fr); } section { grid-row: 1; } section:nth-child(1) { grid-column: 1; } section:nth-child(2) { grid-column: 2; } section:nth-child(3) { grid-column: 3; } }
  @media (max-width: 760px) { .trio { gap: 16px; margin-top: 16px; } .grades { gap: 5px; min-height: 170px; } }
</style>
