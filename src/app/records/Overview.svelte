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

  const all = $derived(ui.courses.map(c => {
    const s = c.marks ? marksSummary(c.marks) : null;
    const a = c.attendance ? attendanceSummary(c.attendance, limit / 100) : null;
    return { c, s, a, st: a ? attendanceStatus(a, limit) : null, est: s ? estimateGrade(s) : null, updated: rec.changes.some(ch => ch.startsWith(c.code + ' ')) };
  }));
  const shown = $derived.by(() => { const keep = new Set(ui.shown.map(c => c.code)); return all.filter(r => keep.has(r.c.code)); });

  /* GPA */
  const sems = $derived(store ? sortSemesters(Object.values(store.transcript)) : []);
  const cg = $derived(sems.at(-1)?.cgpa ?? cgpa(sems));
  const trend = $derived(sems.map(s => ({ name: s.semester, sg: s.sgpa ?? gpa(s.courses), cg: s.cgpa })));

  /* semester progress: average share of each course graded so far */
  const graded = $derived.by(() => {
    const xs = all.filter(r => r.s).map(r => r.s!.covered);
    return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
  });

  /* attention list */
  const attention = $derived.by(() => {
    const out: { tone: 'bad' | 'warn'; icon: string; title: string; text: string; code: string; page: 'attendance' | 'marks' }[] = [];
    for (const r of all) if (r.a && r.st && r.st.tone !== 'good') out.push({ tone: r.st.tone, icon: r.st.icon, title: r.c.title, text: `${r.st.label} · ${fmt(r.a.percent, 0)}%`, code: r.c.code, page: 'attendance' });
    for (const r of all) if (r.s && r.s.classAvg !== null && r.s.covered >= 15 && r.s.earned - r.s.classAvg <= -8)
      out.push({ tone: 'warn', icon: 'dn', title: r.c.title, text: `${fmt(r.s.classAvg - r.s.earned)} marks below class avg`, code: r.c.code, page: 'marks' });
    return out.sort((x, y) => (x.tone === y.tone ? 0 : x.tone === 'bad' ? -1 : 1));
  });

  /* week strip */
  const today = new Date();
  const week = Array.from({ length: 7 }, (_, i) => { const d = new Date(today); d.setDate(today.getDate() - today.getDay() + i); return d; });

  /* "Marks by course" bars: your % of graded work, with the class average as a tick */
  const bars = $derived(all.filter(r => r.s && r.s.covered > 0).map(r => ({ code: r.c.code, title: r.c.title, you: r.s!.percentSoFar!, avg: r.s!.classPercentSoFar, earned: r.s!.earned, covered: r.s!.covered })));
  let hoverBar = $state<number | null>(null);
  const focusBar = $derived(hoverBar ?? (bars.length ? bars.reduce((best, b, i) => (b.you - (b.avg ?? b.you) > bars[best].you - (bars[best].avg ?? bars[best].you) ? i : best), 0) : 0));
  const avgGap = $derived.by(() => { const xs = bars.filter(b => b.avg !== null); return xs.length ? xs.reduce((t, b) => t + b.you - b.avg!, 0) / xs.length : null; });

  /* "classes you can still miss" bars */
  const miss = $derived(all.filter(r => r.a).map(r => ({ code: r.c.code, title: r.c.title, n: r.a!.belowThreshold ? 0 : r.a!.canMiss, st: r.st! })));
  const missMax = $derived(Math.max(4, ...miss.map(m => m.n)));

  /* small GPA line */
  const PW = 260, PH = 110;
  const gp = $derived.by(() => {
    const vals = trend.flatMap(t => [t.sg, t.cg]).filter((v): v is number => v != null);
    if (trend.length < 2 || !vals.length) return null;
    const lo = Math.min(...vals) - 0.2, hi = Math.max(...vals) + 0.2;
    const X = (i: number) => 8 + (i / (trend.length - 1)) * (PW - 16), Y = (v: number) => 8 + (1 - (v - lo) / (hi - lo)) * (PH - 16);
    const path = (k: 'sg' | 'cg') => trend.map((t, i) => (t[k] == null ? '' : `${X(i).toFixed(1)},${Y(t[k]!).toFixed(1)}`)).filter(Boolean).join(' ');
    return { sg: path('sg'), cg: path('cg'), last: [X(trend.length - 1), Y(trend.at(-1)!.sg ?? lo)] };
  });
  const firstSg = $derived(trend.find(t => t.sg != null)?.sg ?? null);
  const lastSg = $derived(trend.at(-1)?.sg ?? null);
  const ring = $derived(cg !== null ? Math.max(0, Math.min(1, cg / 4)) : 0);
</script>

{#if !store || !store.updatedAt}
  <Help />
{:else}
  <div class="bento">
    <!-- hero -->
    <section class="card hero">
      <div class="hero-main">
        <span class="chip"><i></i>{rec.extension ? 'Live from Flex' : 'Saved copy'}</span>
        <h2>{ui.semester}</h2>
        <p class="muted">{ui.courses.length} courses · synced {new Date(store.updatedAt).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })}</p>
        <div class="hero-stats">
          <div><span class="label">Graded so far</span><b class="num">{fmt(graded, 0)}%</b></div>
          <div><span class="label">vs class avg</span><b class="num">{avgGap !== null ? signed(avgGap) + ' pts' : '–'}</b></div>
          <div><span class="label">Updates</span><b class="num">{rec.changes.length}</b></div>
        </div>
      </div>
      <div class="rail">
        <div class="ring" style="--p:{ring}" role="img" aria-label="CGPA {cg !== null ? cg.toFixed(2) : 'unknown'} out of 4">
          <span class="num">{cg !== null ? cg.toFixed(2) : '–'}</span><small>CGPA</small>
        </div>
        <button class="railbtn" title="Marks" aria-label="Marks" onclick={() => ui.go('marks')}><Icon name="marks" /></button>
        <button class="railbtn" title="Attendance" aria-label="Attendance" onclick={() => ui.go('attendance')}><Icon name="calendar" /></button>
        <button class="railbtn" title="GPA" aria-label="GPA" onclick={() => ui.go('gpa')}><Icon name="chart" /></button>
      </div>
    </section>

    <!-- classes you can still miss -->
    <section class="card miss">
      <span class="roundico"><Icon name="calendar" /></span>
      <h3>Classes you can miss</h3>
      {#if miss.length}
        {@const risky = miss.filter(m => m.st.tone !== 'good').length}
        <p class="small" class:warnt={risky > 0} class:okt={risky === 0}><Icon name={risky ? 'alert' : 'ok'} size={13} /> {risky ? `${risky} at the limit` : 'All safe'}</p>
        <div class="mbars" role="img" aria-label={miss.map(m => `${m.code}: ${m.n}`).join(', ')}>
          {#each miss as m}
            <div class="mb" title="{m.title}: you can miss {m.n} more ({m.st.label})">
              <span class="val num">{m.n}</span>
              <span class="cap {m.st.tone}" style="height:{Math.max(6, (m.n / missMax) * 100)}%"></span>
              <span class="lbl">{m.code.replace(/\d+$/, '')}<br>{m.code.replace(/^[A-Z]+/, '')}</span>
            </div>
          {/each}
        </div>
      {:else}<p class="faint small">Open Attendance on Flex.</p>{/if}
    </section>

    <!-- week + latest -->
    <div class="side">
    <section class="card cal">
      <div class="days">
        {#each week as d}
          <span class="dl">{d.toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 2)}</span>
        {/each}
        {#each week as d}
          <span class="dn num" class:today={d.toDateString() === today.toDateString()}>{d.getDate()}</span>
        {/each}
      </div>
      <p class="faint small center">{today.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
    </section>
    <button class="card latest" onclick={() => ui.go('updates')}>
      <span class="bar-accent"></span>
      <span class="lt"><b>{rec.changes.at(-1) ?? 'No new marks'}</b><span class="faint small">{rec.changes.length ? 'Latest from Flex' : "You're up to date"}</span></span>
      <Icon name="chevron" />
    </button>
    </div>

    <!-- semester progress strip -->
    <section class="card strip">
      <span class="play"><Icon name="chart" size={15} /></span>
      <div class="track" role="img" aria-label="{fmt(graded, 0)}% of the semester graded on average">
        <span class="fill" style="width:{graded}%"></span>
        <span class="pill num" style="left:{Math.min(94, Math.max(6, graded))}%">{fmt(graded, 0)}%</span>
      </div>
      <span class="num small"><b>{fmt(graded, 0)}</b><span class="faint">&nbsp;/ 100 graded</span></span>
    </section>

    <!-- marks by course -->
    <section class="card chart">
      <div class="ch-head">
        <div><h3>Marks by course</h3>
          <p class="small">{#if avgGap !== null}<span class="delta" class:up={avgGap >= 0} class:down={avgGap < 0}><Icon name={avgGap >= 0 ? 'up' : 'dn'} size={13} />{signed(avgGap)}</span> <span class="faint">points vs class average</span>{:else}<span class="faint">Your % of graded work</span>{/if}</p>
        </div>
        {#if ui.semesters.length > 1}
          <select bind:value={ui.chosenSemester} aria-label="Semester">{#each ui.semesters as s}<option value={s} selected={s === ui.semester}>{s}</option>{/each}</select>
        {:else}<span class="pillsel">{ui.semester}</span>{/if}
      </div>
      {#if bars.length}
        <div class="plot" role="img" aria-label="Your percentage of graded work by course: {bars.map(b => `${b.code} ${fmt(b.you, 0)}% (class ${fmt(b.avg, 0)}%)`).join(', ')}">
          {#each [100, 75, 50, 25, 0] as g}
            <div class="gl" style="bottom:{g}%"><span class="num">{g}%</span></div>
          {/each}
          <div class="cols" style="--n:{bars.length}">
            {#each bars as b, i}
              <button class="col" class:on={i === focusBar} onpointerenter={() => (hoverBar = i)} onpointerleave={() => (hoverBar = null)} onfocus={() => (hoverBar = i)} onblur={() => (hoverBar = null)} onclick={() => ui.go('marks', b.code)} aria-label="{b.title}: {fmt(b.you, 0)}% of graded work, class {fmt(b.avg, 0)}%">
                <span class="stick" style="height:{b.you}%"></span>
                {#if b.avg !== null}<span class="avgtick" style="bottom:{b.avg}%"></span>{/if}
                {#if i === focusBar}
                  <span class="tip" style="bottom:calc({Math.max(b.you, b.avg ?? 0)}% + 12px)">
                    <b class="num">{fmt(b.you, 0)}% · {fmt(b.earned)}&nbsp;/ {fmt(b.covered)}</b>
                    <span>{b.title}</span>
                  </span>
                {/if}
                <span class="x">{b.code}</span>
              </button>
            {/each}
          </div>
        </div>
        <p class="legend faint small"><span><i class="lg you"></i>you (% of graded work)</span><span><i class="lg avg"></i>class average</span></p>
      {:else}<p class="faint small">No marks posted yet.</p>{/if}
    </section>

    <!-- needs attention -->
    <section class="card attention">
      <div class="ah"><h3>Needs attention</h3><span class="faint small">({attention.length})</span></div>
      {#each attention.slice(0, 4) as a}
        <button class="arow" onclick={() => ui.go(a.page, a.code)}>
          <span class="aic {a.tone}"><Icon name={a.icon} size={15} /></span>
          <span class="at"><b>{a.title}</b><span class="faint small">{a.text}</span></span>
        </button>
      {:else}
        <p class="faint small">Nothing urgent. Attendance is safe and no course is far below the class average.</p>
      {/each}
      {#if attention.length > 4}<p class="faint small more">+{attention.length - 4} more</p>{/if}
    </section>

    <!-- performance -->
    <section class="card perf">
      <span class="roundico"><Icon name="pulse" /></span>
      <h3>Performance</h3>
      {#if firstSg !== null && lastSg !== null && trend.length > 1}
        <p class="small"><span class="delta" class:up={lastSg >= firstSg} class:down={lastSg < firstSg}><Icon name={lastSg >= firstSg ? 'up' : 'dn'} size={13} />{signed(lastSg - firstSg, 2)}</span> <span class="faint">SGPA since {trend[0].name}</span></p>
      {:else}<p class="faint small">SGPA by semester</p>{/if}
      {#if gp}
        <svg viewBox="0 0 {PW} {PH}" class="line" role="img" aria-label="SGPA by semester: {trend.map(t => `${t.name} ${t.sg?.toFixed(2)}`).join(', ')}">
          <polyline class="cgl" points={gp.cg} />
          <polyline class="sgl" points={gp.sg} />
          <circle cx={gp.last[0]} cy={gp.last[1]} r="4.5" />
        </svg>
        <p class="legend faint small"><span><i class="lg you"></i>SGPA</span><span><i class="lg cgk"></i>CGPA</span></p>
      {:else}<p class="faint small">Needs two semesters on the transcript.</p>{/if}
    </section>

    <!-- course list -->
    <section class="card list">
      <div class="ah"><h3>Courses</h3><span class="faint small">{ui.query ? `${shown.length} of ${all.length} match “${ui.query}”` : `(${all.length})`}</span></div>
      <div class="cgrid">
        {#each shown as { c, s, a, st, est, updated } (c.code)}
          <button class="crow" onclick={() => ui.go('marks', c.code)}>
            <span class="ico" class:lab={isLab(c.code, c.title)}><Icon name={isLab(c.code, c.title) ? 'flask' : 'book'} /></span>
            <span class="ct">
              <span class="t1"><b>{c.title}</b>{#if est?.absolute && s && s.covered >= 10}<span class="gstar">{est.absolute}</span>{/if}</span>
              <span class="faint small sub">{c.code}{c.section ? ' · ' + c.section : ''}{updated ? ' · new marks' : ''}</span>
              {#if s && s.covered}<Meter value={s.earned} extent={s.covered} marker={s.classAvg} height={5} label="{fmt(s.earned)} of {fmt(s.covered)} graded" />{/if}
              <span class="meta small">
                {#if s && s.covered}<span class="num"><b>{fmt(s.earned)}</b><span class="faint">&nbsp;/ {fmt(s.covered)}</span></span>{:else}<span class="faint">Nothing graded</span>{/if}
                {#if a && st}<span class="badge {st.tone}"><Icon name={st.icon} size={12} />{fmt(a.percent, 0)}%</span>{/if}
              </span>
            </span>
          </button>
        {:else}
          <p class="faint small">No course matches “{ui.query}”.</p>
        {/each}
      </div>
    </section>
  </div>
{/if}

<style>
  .bento { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 18px; }
  .card { padding: 20px; }
  h3 { font-size: 14.5px; font-weight: 600; }
  .roundico { width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; background: var(--surface-2); color: var(--text); margin-bottom: 12px; }
  .delta { display: inline-flex; align-items: center; gap: 2px; font-weight: 600; }
  .delta.up { color: var(--good); } .delta.down { color: var(--bad); }
  .legend { display: flex; flex-wrap: wrap; gap: 14px; margin-top: 10px; }
  .legend span { display: inline-flex; align-items: center; gap: 6px; }
  .lg { display: inline-block; width: 10px; height: 10px; border-radius: 3px; }
  .lg.you { background: var(--accent-mark); } .lg.avg { width: 12px; height: 3px; background: var(--text); } .lg.cgk { background: var(--bar); }

  /* hero */
  .hero { grid-column: 1 / 7; display: flex; gap: 18px; padding: 22px; background:
    radial-gradient(120% 120% at 0% 0%, color-mix(in srgb, var(--accent) 22%, transparent), transparent 55%), var(--surface); }
  .hero-main { flex: 1; display: grid; align-content: start; gap: 6px; min-width: 0; }
  .chip { justify-self: start; display: inline-flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 500; padding: 4px 10px; border-radius: 999px; background: var(--surface-2); color: var(--text-2); }
  .chip i { width: 6px; height: 6px; border-radius: 50%; background: var(--accent-mark); }
  .hero h2 { font-size: 30px; font-weight: 600; letter-spacing: -0.03em; margin-top: 8px; }
  .hero-stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; margin-top: 16px; }
  .hero-stats div { display: grid; gap: 2px; padding: 12px 14px; border-radius: var(--r); background: var(--surface-2); }
  .hero-stats b { font-size: 20px; font-weight: 600; letter-spacing: -0.02em; }
  .rail { display: grid; gap: 10px; justify-items: center; align-content: start; }
  .ring { width: 74px; height: 74px; border-radius: 50%; display: grid; place-items: center; align-content: center;
    background: radial-gradient(closest-side, var(--surface) 80%, transparent 81%), conic-gradient(var(--accent-mark) calc(var(--p) * 360deg), var(--accent-track) 0); }
  .ring span { font-size: 16px; font-weight: 600; line-height: 1; }
  .ring small { font-size: 10px; color: var(--text-3); }
  .railbtn { width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; border: 1px solid var(--border-strong); background: var(--surface); color: var(--text-2); }
  .railbtn:hover { color: var(--on-accent); background: var(--accent); border-color: var(--accent); }

  /* can-miss bars */
  .miss { grid-column: 7 / 10; display: flex; flex-direction: column; }
  .miss p { display: flex; align-items: center; gap: 4px; margin: 2px 0 10px; }
  .warnt { color: var(--warn); } .okt { color: var(--good); }
  .mbars { flex: 1; min-height: 110px; display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 4px; align-items: end; }
  .mb { height: 100%; display: grid; grid-template-rows: auto 1fr auto; justify-items: center; align-items: end; gap: 4px; }
  .mb .val { font-size: 11px; font-weight: 600; color: var(--text-2); }
  .cap { width: 8px; border-radius: 99px; background: var(--accent-mark); align-self: end; }
  .cap.warn { background: var(--warn-fill); } .cap.bad { background: var(--bad-fill); }
  .lbl { font-size: 9.5px; line-height: 1.15; color: var(--text-3); text-align: center; }

  /* calendar + latest */
  .side { grid-column: 10 / 13; display: grid; grid-template-rows: auto 1fr; gap: 18px; }
  .cal { padding: 16px; }
  .days { display: grid; grid-template-columns: repeat(7, 1fr); row-gap: 10px; text-align: center; }
  .dl { font-size: 11px; color: var(--text-3); }
  .dn { justify-self: center; width: 30px; height: 30px; display: grid; place-items: center; border-radius: 50%; font-size: 12.5px; font-weight: 500; }
  .dn.today { background: var(--accent); color: var(--on-accent); font-weight: 600; }
  .center { text-align: center; margin-top: 12px; }
  .latest { display: flex; align-items: center; gap: 12px; padding: 16px; text-align: left; color: var(--text); }
  .latest:hover { border-color: var(--border-strong); }
  .bar-accent { width: 3px; align-self: stretch; border-radius: 2px; background: var(--accent-mark); }
  .lt { flex: 1; display: grid; min-width: 0; }
  .lt b { font-weight: 500; font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .latest > :global(svg) { color: var(--text-3); }

  /* progress strip */
  .strip { grid-column: 1 / 7; display: flex; align-items: center; gap: 14px; padding: 14px 18px; }
  .play { width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; background: var(--surface-2); flex: none; }
  .track { position: relative; flex: 1; height: 6px; border-radius: 99px; background: var(--accent-track); }
  .track .fill { position: absolute; inset: 0 auto 0 0; border-radius: 99px; background: var(--accent-mark); }
  .track .pill { position: absolute; bottom: 14px; transform: translateX(-50%); padding: 3px 9px; border-radius: 999px; background: var(--tip-bg); color: var(--tip-text); font-size: 11.5px; font-weight: 600; box-shadow: var(--shadow); white-space: nowrap; }

  /* marks chart */
  .chart { grid-column: 7 / 13; grid-row: span 2; display: flex; flex-direction: column; }
  .ch-head { display: flex; justify-content: space-between; align-items: start; gap: 10px; }
  .ch-head p { margin-top: 4px; display: flex; align-items: center; gap: 6px; }
  .pillsel { font-size: 12px; font-weight: 500; padding: 5px 12px; border-radius: 999px; border: 1px solid var(--border-strong); color: var(--text-2); }
  .plot { position: relative; flex: 1; min-height: 230px; margin: 40px 0 24px 36px; }
  .gl { position: absolute; left: 0; right: 0; border-top: 1px solid var(--border); }
  .gl span { position: absolute; left: -38px; top: -8px; width: 32px; text-align: right; font-size: 10.5px; color: var(--text-3); }
  .cols { position: absolute; inset: 0; display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); }
  .col { position: relative; border: 0; background: none; padding: 0; cursor: pointer; height: 100%; }
  .stick { position: absolute; bottom: 0; left: 50%; width: 9px; margin-left: -4.5px; border-radius: 99px; background: var(--bar); transition: background 0.15s; }
  .col.on .stick { background: var(--accent-mark); }
  .avgtick { position: absolute; left: 50%; width: 18px; margin-left: -9px; height: 3px; border-radius: 2px; background: var(--text); box-shadow: 0 0 0 2px var(--surface); }
  .tip { position: absolute; left: 50%; transform: translateX(-50%); display: grid; padding: 6px 10px; border-radius: 10px; background: var(--tip-bg); color: var(--tip-text); font-size: 11.5px; text-align: left; white-space: nowrap; box-shadow: var(--shadow); z-index: 2; pointer-events: none; }
  .tip span { opacity: 0.75; max-width: 170px; overflow: hidden; text-overflow: ellipsis; }
  .col:first-child .tip { left: 0; transform: none; }
  .col:last-child .tip { left: auto; right: 0; transform: none; }
  .x { position: absolute; bottom: -22px; left: 0; right: 0; text-align: center; font-size: 10.5px; color: var(--text-3); }
  .col.on .x { color: var(--text); font-weight: 600; }

  /* attention */
  .attention { grid-column: 1 / 4; }
  .ah { display: flex; align-items: baseline; gap: 6px; margin-bottom: 10px; }
  .arow { display: flex; align-items: center; gap: 10px; width: 100%; border: 0; background: none; text-align: left; padding: 7px 0; color: var(--text); }
  .arow:hover b { text-decoration: underline; }
  .aic { width: 32px; height: 32px; border-radius: 50%; display: grid; place-items: center; flex: none; }
  .aic.bad { background: var(--bad-soft); color: var(--bad); } .aic.warn { background: var(--warn-soft); color: var(--warn); }
  .at { display: grid; min-width: 0; line-height: 1.35; }
  .at b { font-weight: 500; font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .more { margin-top: 4px; }

  /* performance */
  .perf { grid-column: 4 / 7; }
  .perf p { display: flex; align-items: center; gap: 6px; margin-top: 2px; }
  .line { width: 100%; height: auto; margin-top: 12px; overflow: visible; }
  .sgl { fill: none; stroke: var(--accent-mark); stroke-width: 2.5; stroke-linejoin: round; stroke-linecap: round; }
  .cgl { fill: none; stroke: var(--bar); stroke-width: 2.5; stroke-linejoin: round; stroke-linecap: round; }
  .line circle { fill: var(--accent-mark); stroke: var(--surface); stroke-width: 2; }

  /* course list */
  .list { grid-column: 1 / 13; }
  .cgrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 12px; }
  .crow { display: flex; gap: 12px; align-items: start; text-align: left; padding: 14px; border-radius: var(--r); border: 1px solid var(--border); background: var(--surface-2); color: var(--text); }
  .crow:hover { border-color: var(--border-strong); }
  .ico { flex: none; width: 38px; height: 38px; border-radius: 12px; display: grid; place-items: center; background: var(--accent); color: var(--on-accent); }
  .ico.lab { background: var(--surface); color: var(--text); border: 1px solid var(--border-strong); }
  .ct { flex: 1; display: grid; gap: 6px; min-width: 0; }
  .t1 { display: flex; justify-content: space-between; gap: 8px; }
  .t1 b { min-width: 0; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .gstar { font-size: 12px; font-weight: 600; color: var(--text-2); flex: none; }
  .sub { margin-top: -6px; }
  .meta { display: flex; justify-content: space-between; align-items: center; }

  @media (max-width: 1200px) {
    .hero { grid-column: 1 / 9; } .miss { grid-column: 9 / 13; }
    .side { grid-column: 1 / 13; grid-template-columns: 1fr 1fr; grid-template-rows: auto; } .strip { grid-column: 1 / 13; }
    .chart { grid-column: 1 / 13; grid-row: auto; }
    .attention, .perf { grid-column: span 6; }
  }
  @media (max-width: 760px) {
    .bento { grid-template-columns: minmax(0, 1fr); gap: 12px; }
    .hero, .miss, .side, .strip, .chart, .attention, .perf, .list { grid-column: 1 / -1; }
    .hero { flex-direction: column-reverse; }
    .rail { grid-auto-flow: column; justify-content: start; align-items: center; }
    .ring { width: 60px; height: 60px; }
    .hero-stats b { font-size: 17px; }
    .hero-stats div { padding: 10px; }
    .hero-main { width: 100%; }
    .card { padding: 16px; }
    .cgrid { grid-template-columns: minmax(0, 1fr); }
    .side { grid-template-columns: minmax(0, 1fr); }
  }
</style>
