<script lang="ts">
  import Icon from '../Icon.svelte';
  import Meter from '../Meter.svelte';
  import Help from './Help.svelte';
  import { ui } from '../ui.svelte';
  import { rec, settings } from './state.svelte';
  import { attendanceSummary, cgpa, estimateGrade, gpa, marksSummary, sortSemesters } from '../../core/records/calc';
  import { attendanceStatus, fmt, isLab, signed } from './status';

  const store = $derived(rec.store);
  const limit = $derived(settings.attendance);

  const rows = $derived(ui.shown.map(c => {
    const s = c.marks ? marksSummary(c.marks) : null;
    const a = c.attendance ? attendanceSummary(c.attendance, limit / 100) : null;
    return { c, s, a, st: a ? attendanceStatus(a, limit) : null, est: s ? estimateGrade(s) : null, updated: rec.changes.some(ch => ch.startsWith(c.code + ' ')) };
  }));
  const all = $derived(ui.courses.map(c => ({ c, a: c.attendance ? attendanceSummary(c.attendance, limit / 100) : null, s: c.marks ? marksSummary(c.marks) : null })));
  const lowest = $derived(all.filter(r => r.a).sort((x, y) => x.a!.percent - y.a!.percent)[0]);

  const sems = $derived(store ? sortSemesters(Object.values(store.transcript)) : []);
  const cg = $derived(sems.at(-1)?.cgpa ?? cgpa(sems));
  const trend = $derived(sems.map(s => s.sgpa ?? gpa(s.courses)).filter((x): x is number => x !== null));

  // Things worth acting on, most urgent first.
  const attention = $derived.by(() => {
    const out: { tone: 'bad' | 'warn'; icon: string; text: string; code: string; page: 'attendance' | 'marks' }[] = [];
    for (const r of all) if (r.a) {
      const st = attendanceStatus(r.a, limit);
      if (st.tone !== 'good') out.push({ tone: st.tone, icon: st.icon, text: `${r.c.title}: ${st.label.toLowerCase()} (${fmt(r.a.percent, 0)}%). ${st.detail}.`, code: r.c.code, page: 'attendance' });
    }
    for (const r of all) if (r.s && r.s.classAvg !== null && r.s.covered >= 15 && r.s.earned - r.s.classAvg <= -8)
      out.push({ tone: 'warn', icon: 'dn', text: `${r.c.title}: ${fmt(r.s.classAvg - r.s.earned)} marks below the class average.`, code: r.c.code, page: 'marks' });
    return out.sort((x, y) => (x.tone === y.tone ? 0 : x.tone === 'bad' ? -1 : 1));
  });

  // sparkline geometry
  const SW = 96, SH = 30;
  const spark = $derived.by(() => {
    if (trend.length < 2) return null;
    const lo = Math.min(...trend) - 0.15, hi = Math.max(...trend) + 0.15;
    const pts = trend.map((v, i) => [4 + (i / (trend.length - 1)) * (SW - 8), SH - 4 - ((v - lo) / (hi - lo)) * (SH - 8)]);
    return { d: 'M' + pts.map(p => p.map(n => n.toFixed(1)).join(',')).join('L'), last: pts.at(-1)! };
  });
</script>

{#if !store || !store.updatedAt}
  <Help />
{:else}
  <div class="intro">
    <div>
      <h2>{ui.semester}</h2>
      <p class="muted">Synced from Flex {new Date(store.updatedAt).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}. Saved on this device.</p>
    </div>
    {#if ui.semesters.length > 1}
      <select bind:value={ui.chosenSemester} aria-label="Semester">{#each ui.semesters as s}<option value={s} selected={s === ui.semester}>{s}</option>{/each}</select>
    {/if}
  </div>

  <section class="tiles">
    <button class="card tile" onclick={() => ui.go('gpa')}>
      <span class="label">CGPA</span>
      <span class="value num">{cg !== null ? cg.toFixed(2) : '–'}</span>
      {#if spark}
        <svg class="spark" width={SW} height={SH} viewBox="0 0 {SW} {SH}" role="img" aria-label="SGPA by semester: {trend.map(t => t.toFixed(2)).join(', ')}">
          <path d={spark.d} />
          <circle cx={spark.last[0]} cy={spark.last[1]} r="3.5" />
        </svg>
      {/if}
      <span class="sub faint">{sems.length ? `${sems.length} semesters on transcript` : 'Open Transcript on Flex'}</span>
    </button>
    <button class="card tile" onclick={() => ui.go('marks')}>
      <span class="label">Courses this semester</span>
      <span class="value num">{ui.courses.length}</span>
      <span class="sub faint">{all.filter(r => r.s && r.s.covered > 0).length} with marks posted</span>
    </button>
    <button class="card tile" onclick={() => ui.go('attendance')}>
      <span class="label">Lowest attendance</span>
      {#if lowest}
        {@const st = attendanceStatus(lowest.a!, limit)}
        <span class="value num">{fmt(lowest.a!.percent, 0)}%</span>
        <span class="sub"><span class="badge {st.tone}"><Icon name={st.icon} size={13} />{st.label}</span> <span class="faint ell">{lowest.c.title}</span></span>
      {:else}
        <span class="value">–</span><span class="sub faint">Open Attendance on Flex</span>
      {/if}
    </button>
    <button class="card tile" onclick={() => ui.go('updates')}>
      <span class="label">New on Flex</span>
      <span class="value num">{rec.changes.length}</span>
      <span class="sub faint">{rec.changes.length ? 'marks posted or changed' : "You're up to date"}</span>
    </button>
  </section>

  {#if attention.length}
    <section class="card attention">
      <h3>Needs attention</h3>
      {#each attention as a}
        <button class="att-row" onclick={() => ui.go(a.page, a.code)}>
          <span class="ic {a.tone}"><Icon name={a.icon} size={15} /></span>
          <span>{a.text}</span>
          <Icon name="chevron" />
        </button>
      {/each}
    </section>
  {/if}

  <section class="card table">
    <div class="thead">
      <h3>Courses</h3>
      <span class="faint small">{ui.query ? `${rows.length} of ${ui.courses.length} match “${ui.query}”` : `${ui.courses.length} courses`}</span>
    </div>
    <div class="row head label">
      <span>Course</span><span>Marks so far</span><span>vs class</span><span>Attendance</span><span>Estimate</span>
    </div>
    {#each rows as { c, s, a, st, est, updated } (c.code)}
      <button class="row" onclick={() => ui.go('marks', c.code)}>
        <span class="course">
          <span class="ico" class:lab={isLab(c.code, c.title)}><Icon name={isLab(c.code, c.title) ? 'flask' : 'book'} /></span>
          <span class="nm"><b>{c.title}{#if updated}<span class="badge accent new">New</span>{/if}</b><span class="faint small"><span class="mono">{c.code}</span>{c.section ? ' · ' + c.section : ''}</span></span>
        </span>
        <span class="cell" data-l="Marks so far">
          {#if s && s.covered}
            <span class="num"><b>{fmt(s.earned)}</b><span class="faint">&nbsp;/ {fmt(s.covered)}</span></span>
            <Meter value={s.earned} extent={s.covered} marker={s.classAvg} height={6} label="{fmt(s.earned)} of {fmt(s.covered)} graded marks; class average {fmt(s.classAvg)}" />
          {:else}<span class="faint">Nothing graded</span>{/if}
        </span>
        <span class="cell num" data-l="vs class">
          {#if s && s.classAvg !== null && s.covered}<span class:up={s.earned >= s.classAvg} class:down={s.earned < s.classAvg} class="delta"><Icon name={s.earned >= s.classAvg ? 'up' : 'dn'} size={13} />{signed(s.earned - s.classAvg)}</span>{:else}<span class="faint">–</span>{/if}
        </span>
        <span class="cell" data-l="Attendance">
          {#if a && st}<span class="num att"><b>{fmt(a.percent, 0)}%</b></span><span class="badge {st.tone}"><Icon name={st.icon} size={13} />{st.label}</span>{:else}<span class="faint">–</span>{/if}
        </span>
        <span class="cell" data-l="Estimate">{#if est?.absolute && s && s.covered >= 10}<span class="grade">{est.absolute}</span>{:else}<span class="faint">–</span>{/if}</span>
      </button>
    {:else}
      <p class="empty faint">No course matches “{ui.query}”.</p>
    {/each}
  </section>
{/if}

<style>
  .intro { display: flex; align-items: end; justify-content: space-between; gap: 16px; margin-bottom: 20px; }
  .intro h2 { font-size: 24px; letter-spacing: -0.02em; }
  .intro p { margin-top: 2px; }

  .tiles { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; margin-bottom: 16px; }
  .tile { container-type: inline-size; position: relative; display: grid; gap: 4px; align-content: start; text-align: left; padding: 16px 18px; color: var(--text); }
  .tile:hover { border-color: var(--border-strong); }
  .value { font-size: 30px; font-weight: 650; letter-spacing: -0.025em; line-height: 1.15; }
  .sub { display: flex; align-items: center; gap: 6px; font-size: 12.5px; min-width: 0; }
  .ell { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .spark { position: absolute; right: 16px; top: 34px; fill: none; }
  .spark path { stroke: var(--text-3); stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
  .spark circle { fill: var(--accent); stroke: var(--surface); stroke-width: 2; }
  @container (max-width: 250px) { .spark { display: none; } }

  .attention { padding: 6px 8px 8px; margin-bottom: 16px; }
  .attention h3, .thead h3 { font-size: 14.5px; font-weight: 650; }
  .attention h3 { padding: 10px 10px 6px; }
  .att-row { display: flex; align-items: center; gap: 12px; width: 100%; text-align: left; border: 0; background: none; padding: 9px 10px; border-radius: var(--r-sm); color: var(--text); }
  .att-row:hover { background: var(--surface-2); }
  .att-row > span:nth-child(2) { flex: 1; }
  .att-row > :global(svg:last-child) { color: var(--text-3); }
  .ic { width: 28px; height: 28px; border-radius: 8px; display: grid; place-items: center; flex: none; }
  .ic.bad { background: var(--bad-soft); color: var(--bad); } .ic.warn { background: var(--warn-soft); color: var(--warn); }

  .table { overflow: hidden; }
  .thead { display: flex; align-items: baseline; gap: 10px; padding: 16px 18px 12px; }
  .row { display: grid; grid-template-columns: minmax(0, 2.3fr) minmax(0, 1.4fr) 0.8fr minmax(0, 1.3fr) 0.7fr; gap: 18px; align-items: center; width: 100%; padding: 12px 18px; border: 0; border-top: 1px solid var(--border); background: none; text-align: left; color: var(--text); }
  .row.head { background: var(--surface-2); padding-top: 9px; padding-bottom: 9px; }
  button.row:hover { background: var(--surface-2); }
  .course { display: flex; align-items: center; gap: 12px; min-width: 0; }
  .ico { flex: none; width: 34px; height: 34px; border-radius: 9px; display: grid; place-items: center; background: var(--accent-soft); color: var(--accent); }
  .ico.lab { background: var(--surface-2); color: var(--text-2); border: 1px solid var(--border); }
  .nm { display: grid; min-width: 0; line-height: 1.35; }
  .nm b { font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .new { margin-left: 8px; height: 18px; font-size: 11px; vertical-align: 1px; }
  .cell { display: grid; gap: 6px; justify-items: start; }
  .cell :global(.meter) { max-width: 160px; }
  .att { display: inline; }
  .cell:has(.att) { display: flex; align-items: center; gap: 10px; }
  .delta { display: inline-flex; align-items: center; gap: 2px; font-weight: 600; }
  .delta.up { color: var(--good); } .delta.down { color: var(--bad); }
  .empty { padding: 16px 18px; border-top: 1px solid var(--border); }

  @media (max-width: 1040px) { .tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  @media (max-width: 760px) {
    .row { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 14px; }
    .row .course { grid-column: 1 / -1; }
    .row.head { display: none; }
    .cell[data-l]::before { content: attr(data-l); font-size: 11.5px; color: var(--text-3); font-weight: 550; }
    .cell:has(.att) { display: grid; }
    .intro { flex-direction: column; align-items: start; }
  }
</style>
