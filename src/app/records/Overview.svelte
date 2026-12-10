<script lang="ts">
  import Icon from '../Icon.svelte';
  import Help from './Help.svelte';
  import { ui } from '../ui.svelte';
  import { rec, settings } from './state.svelte';
  import { attendanceSummary, cgpa, estimateGrade, marksSummary, round, sortSemesters } from '../../core/records/calc';

  const store = $derived(rec.store);

  // Contour lines for the hero card: wobbly rings around a "peak".
  const rings = Array.from({ length: 9 }, (_, i) => {
    const r = 40 + i * 34, pts: string[] = [];
    for (let k = 0; k <= 64; k++) {
      const t = (k / 64) * Math.PI * 2;
      const w = 1 + 0.13 * Math.sin(3 * t + i * 0.7) + 0.07 * Math.cos(5 * t - i);
      pts.push(`${(540 + Math.cos(t) * r * 1.25 * w).toFixed(1)},${(70 + Math.sin(t) * r * w).toFixed(1)}`);
    }
    return 'M' + pts.join('L') + 'Z';
  });

  const rows = $derived(ui.shown.map(c => {
    const s = c.marks ? marksSummary(c.marks) : null;
    const a = c.attendance ? attendanceSummary(c.attendance, settings.attendance / 100) : null;
    const updated = rec.changes.some(ch => ch.startsWith(c.code + ' '));
    return { c, s, a, est: s ? estimateGrade(s) : null, updated };
  }));
  const lowest = $derived(rows.filter(r => r.a).sort((x, y) => x.a!.percent - y.a!.percent)[0]);
  const atRisk = $derived(rows.filter(r => r.a && (r.a.belowThreshold || r.a.canMiss < 2)).length);
  const cg = $derived(store ? (sortSemesters(Object.values(store.transcript)).at(-1)?.cgpa ?? cgpa(Object.values(store.transcript))) : null);
  const isLab = (code: string, title: string) => /^(CL|EL|DL|SL)/.test(code) || /\blab\b/i.test(title);
</script>

{#if !store || !store.updatedAt}
  <Help />
{:else}
  <section class="hero">
    <svg class="topo" viewBox="0 0 900 340" preserveAspectRatio="xMaxYMin slice" aria-hidden="true">
      {#each rings as d}<path {d} />{/each}
      <circle cx="540" cy="70" r="7" fill="#fff" stroke="none" />
    </svg>
    <div class="live">
      <span class="ico"><Icon name="book" size={16} /></span><span class="ico"><Icon name="pulse" size={16} /></span>
      <b>{rec.extension ? 'Live from Flex' : 'Saved copy'}</b>
    </div>
    {#if lowest}
      <button class="chip pin" onclick={() => ui.go('attendance')}>
        <Icon name="check" size={15} /> Lowest attendance: {lowest.c.title} <span class="mute">{round(lowest.a!.percent, 0)}%</span>
      </button>
    {/if}
    <h2>Your semester in<br>{ui.courses.length} courses</h2>
    <p>
      {ui.semester} · saved {new Date(store.updatedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}.
      {#if rec.changes.length}<b>{rec.changes.length} new update{rec.changes.length > 1 ? 's' : ''}</b> on Flex.{/if}
      {#if atRisk}{atRisk} course{atRisk > 1 ? 's' : ''} near the attendance limit.{:else}Attendance is safe everywhere.{/if}
    </p>
    <div class="stats">
      {#if cg !== null}<span class="chip"><span>CGPA <b>{cg.toFixed(2)}</b></span></span>{/if}
      {#if rec.changes.length}<button class="chip" onclick={() => ui.go('updates')}><Icon name="bell" size={15} /> See updates</button>{/if}
      {#if ui.semesters.length > 1}
        <select class="chip" bind:value={ui.chosenSemester} aria-label="Semester">{#each ui.semesters as s}<option value={s} selected={s === ui.semester}>{s}</option>{/each}</select>
      {/if}
    </div>
  </section>

  <section class="table card">
    <div class="th">
      <span class="ticon"><Icon name="grid" size={17} /></span>
      <div><h3>This semester</h3><span class="mute small">{ui.courses.length} courses{rec.changes.length ? `, ${rec.changes.length} with new marks` : ''}{ui.query ? ` · ${rows.length} match “${ui.query}”` : ''}</span></div>
    </div>
    <div class="row head mute small"><span>Course</span><span>Marks so far</span><span>Attendance</span><span>Estimate</span></div>
    {#each rows as { c, s, a, est, updated } (c.code)}
      <button class="row" class:sel={updated} onclick={() => ui.go('marks', c.code)}>
        <span class="course">
          <span class="thumb" class:lab={isLab(c.code, c.title)}><Icon name={isLab(c.code, c.title) ? 'lab' : 'book'} size={18} /></span>
          <span class="nm"><b>{c.title}</b><span class="mute small">{c.code}{c.section ? ' · ' + c.section : ''}</span></span>
        </span>
        <span data-l="Marks">{#if s && s.covered}<b>{round(s.earned)}</b><span class="mute">&nbsp;/ {round(s.covered)}</span>{:else}<span class="mute">–</span>{/if}</span>
        <span data-l="Attendance">{#if a}<span class="att" class:coral={a.belowThreshold} class:amber={!a.belowThreshold && a.canMiss < 2}>{round(a.percent, 0)}%</span>{:else}<span class="mute">–</span>{/if}</span>
        <span data-l="Estimate">{#if est?.absolute && s && s.covered >= 10}<span class="grade">{est.absolute}</span>{:else}<span class="mute">–</span>{/if}{#if updated}<span class="new">new</span>{/if}</span>
      </button>
    {:else}
      <p class="mute small pad">No course matches “{ui.query}”.</p>
    {/each}
  </section>
{/if}

<style>
  .hero {
    position: relative; overflow: hidden; border-radius: 24px; padding: 24px 28px 26px; margin-bottom: 18px;
    background:
      radial-gradient(90% 120% at 95% 0%, rgba(255, 255, 255, 0.75), rgba(255, 255, 255, 0) 55%),
      linear-gradient(115deg, #eef6e8 0%, #d6ebcd 45%, #a9d39d 80%, #6fae73 100%);
    border: 1px solid rgba(255, 255, 255, 0.8);
  }
  .topo { position: absolute; inset: 0; width: 100%; height: 100%; fill: none; stroke: rgba(255, 255, 255, 0.75); stroke-width: 1.2; pointer-events: none; }
  .live { position: relative; display: flex; align-items: center; gap: 4px; font-size: 14px; }
  .live b { margin-left: 8px; font-weight: 600; }
  .ico { width: 32px; height: 32px; border-radius: 50%; display: grid; place-items: center; background: var(--green-900); color: #fff; }
  .ico + .ico { margin-left: -6px; box-shadow: 0 0 0 2px #e7f3e2; }
  .pin { position: absolute; right: 24px; top: 22px; border: 1px solid #fff; }
  .pin:hover { background: #fff; }
  h2 { position: relative; font-size: clamp(32px, 5vw, 52px); line-height: 1.02; letter-spacing: -0.035em; margin: 44px 0 12px; color: var(--ink); }
  .hero p { position: relative; max-width: 560px; margin: 0; color: #2c4434; }
  .stats { position: relative; display: flex; flex-wrap: wrap; gap: 8px; margin-top: 16px; }
  .stats .chip { border-color: #fff; }
  select.chip { padding: 5px 10px; }

  .table { padding: 8px 10px 10px; border-radius: 24px; }
  .th { display: flex; align-items: center; gap: 12px; padding: 12px 10px 14px; }
  .th h3 { font-size: 19px; }
  .ticon { width: 38px; height: 38px; border-radius: 12px; border: 1px solid var(--line); display: grid; place-items: center; color: var(--green-700); }
  .row { display: grid; grid-template-columns: minmax(0, 2.4fr) 1fr 1fr 1fr; align-items: center; gap: 12px; width: 100%; text-align: left; background: none; border: 0; border-top: 1px solid var(--line); border-radius: 0; padding: 12px 12px; font-weight: 400; }
  .row.head { background: var(--green-50); border: 0; border-radius: 12px; padding: 9px 12px; font-weight: 600; }
  button.row:hover { background: var(--green-50); }
  .row.sel { background: var(--green-100); border-radius: 14px; border-top-color: transparent; }
  .course { display: flex; align-items: center; gap: 12px; min-width: 0; }
  .thumb { flex: none; width: 44px; height: 44px; border-radius: 13px; display: grid; place-items: center; background: linear-gradient(140deg, #e9f3e4, #cfe4c6); color: var(--green-900); }
  .thumb.lab { background: linear-gradient(140deg, #1d3b29, #3f7350); color: #e7f3e2; }
  .nm { display: grid; min-width: 0; } .nm b { font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .att { font-weight: 700; color: var(--green-700); } .att.amber { color: var(--amber); } .att.coral { color: var(--coral); }
  .grade { display: inline-grid; place-items: center; min-width: 34px; height: 26px; border-radius: 999px; background: var(--green-100); color: var(--green-900); font-weight: 700; font-size: 13px; padding: 0 8px; }
  .new { margin-left: 6px; font-size: 11px; font-weight: 700; color: #fff; background: var(--green-700); border-radius: 999px; padding: 2px 7px; }
  .pad { padding: 10px 12px; }
  @media (max-width: 700px) {
    .pin { position: relative; right: auto; top: auto; margin-top: 14px; text-align: left; font-size: 12.5px; }
    h2 { margin-top: 18px; }
    .row { grid-template-columns: 1fr 1fr 1fr; }
    .row .course { grid-column: 1 / -1; }
    .row.head { display: none; }
    .row > span[data-l]::before { content: attr(data-l); display: block; font-size: 11px; color: var(--mute); }
  }
</style>
