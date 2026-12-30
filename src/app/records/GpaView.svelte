<script lang="ts">
  import { ui } from '../ui.svelte';
  import { rec } from './state.svelte';
  import { ROUGH_SCALE, cgpa, gradeOf, gpa, marksSummary, sortSemesters } from '../../core/records/calc';
  import Degree from './Degree.svelte';
  import { creditsEarned } from '../../core/records/dmc';
  import { signed } from './status';

  const sems = $derived(rec.store ? sortSemesters(Object.values(rec.store.transcript)) : []);
  const current = $derived(ui.coursesOf(ui.semesters[0] ?? '')); // always the newest semester
  const names = ROUGH_SCALE.map(([g]) => g);
  const nowCgpa = $derived(sems.at(-1)?.cgpa ?? cgpa(sems));
  const earnedCredits = $derived(creditsEarned(sems));
  const f2 = (x: number | null | undefined) => (x == null ? '–' : x.toFixed(2));

  /* ---- what-if ---- */
  const seeded = new Set<string>();
  let plan = $state<Record<string, { grade: string; credits: number }>>({});
  $effect(() => {
    for (const c of current) if (!seeded.has(c.code)) {
      seeded.add(c.code);
      plan[c.code] = { grade: gradeOf(marksSummary(c.marks))?.grade ?? 'B', credits: c.marks.credits ?? 3 };
    }
  });
  const planned = $derived(current.filter(c => plan[c.code]).map(c => ({ code: c.code, ...plan[c.code] })));
  const projSgpa = $derived(gpa(planned));
  const projCgpa = $derived(cgpa(sems, planned));

  /* ---- trend chart: SGPA and CGPA on one 0–4 GPA axis ---- */
  // Drawn at the size it is shown, so its labels stay 11px on a phone instead of shrinking with the picture.
  let pw = $state(0), ph = $state(0);
  const W = $derived(pw || 640), H = $derived(ph || 240);
  const L = 34, R = 16, T = 14, B = 30;
  const pts = $derived(sems.map(s => ({ name: s.semester, sg: s.sgpa ?? gpa(s.courses), cg: s.cgpa })));
  const vals = $derived(pts.flatMap(p => [p.sg, p.cg]).filter((v): v is number => v != null));
  const lo = $derived(Math.max(0, Math.floor((Math.min(...vals, 4) - 0.25) * 2) / 2));
  const hi = $derived(Math.min(4, Math.ceil((Math.max(...vals, 0) + 0.25) * 2) / 2));
  const x = (i: number) => (pts.length < 2 ? L + (W - L - R) / 2 : L + (i / (pts.length - 1)) * (W - L - R));
  const y = (v: number) => T + (1 - (v - lo) / Math.max(0.5, hi - lo)) * (H - T - B);
  const ticks = $derived(Array.from({ length: Math.round((hi - lo) / 0.5) + 1 }, (_, i) => lo + i * 0.5));
  const line = (key: 'sg' | 'cg') => pts.map((p, i) => (p[key] == null ? '' : `${x(i).toFixed(1)},${y(p[key]!).toFixed(1)}`)).filter(Boolean).join(' ');
  /** Room for about one label per 56px; counted back from the latest semester, which matters most. */
  const every = $derived(Math.max(1, Math.ceil((pts.length * 56) / Math.max(1, W - L - R))));
  const short = (name: string) => name.replace(/^(Fall|Spring|Summer) \d{2}(\d{2})$/, (_, t: string, y: string) => `${t === 'Spring' ? 'Spr' : t === 'Summer' ? 'Sum' : 'Fall'} ’${y}`);
  let hover = $state<number | null>(null);
  function move(e: PointerEvent) {
    const svg = e.currentTarget as SVGSVGElement, r = svg.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    let best = 0; pts.forEach((_, i) => { if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i; });
    hover = best;
  }
</script>

{#if !sems.length && !current.length}
  <div class="card empty"><b>No transcript saved yet</b><p class="muted small">Sign in to the LMS with the extension installed.</p></div>
{:else}
  <section class="tiles">
    <div class="card tile"><span class="label">CGPA</span><span class="value num">{f2(nowCgpa)}</span>
      <span class="faint small">Worked out from your grades</span></div>
    <div class="card tile"><span class="label">Last SGPA</span><span class="value num">{f2(pts.at(-1)?.sg)}</span><span class="faint small">{pts.at(-1)?.name ?? '–'}</span></div>
    <div class="card tile"><span class="label">Credits earned</span><span class="value num">{earnedCredits || '–'}</span><span class="faint small">{sems.length} semester{sems.length === 1 ? '' : 's'}</span></div>
    <div class="card tile accent"><span class="label">Projected CGPA</span><span class="value num">{f2(projCgpa)}</span>
      <span class="small">{#if projCgpa !== null && nowCgpa !== null}<span class:up={projCgpa >= nowCgpa} class:down={projCgpa < nowCgpa} class="delta">{signed(projCgpa - nowCgpa, 2)}</span> with the what-if below{:else}<span class="faint">Set grades below</span>{/if}</span></div>
  </section>

  <div class="two">
    {#if pts.length}
      <section class="card chart">
        <div class="head"><h2>GPA by semester</h2>
          <span class="key faint small" aria-hidden="true"><span><i class="k sg"></i>SGPA</span><span><i class="k cg"></i>CGPA</span></span></div>
        <div class="plot" bind:clientWidth={pw} bind:clientHeight={ph}>
          <svg viewBox="0 0 {W} {H}" width={W} height={H} role="img" aria-label="GPA by semester. {pts.map(p => `${p.name}: SGPA ${f2(p.sg)}, CGPA ${f2(p.cg)}`).join('; ')}"
            onpointermove={move} onpointerleave={() => (hover = null)}>
            {#each ticks as t}
              <line class="grid" x1={L} x2={W - R} y1={y(t)} y2={y(t)} />
              <text class="tick" x={L - 8} y={y(t) + 4} text-anchor="end">{t.toFixed(1)}</text>
            {/each}
            {#each pts as p, i}{#if (pts.length - 1 - i) % every === 0}<text class="tick" x={x(i)} y={H - 8} text-anchor={pts.length > 1 && i === 0 ? 'start' : pts.length > 1 && i === pts.length - 1 ? 'end' : 'middle'}>{short(p.name)}</text>{/if}{/each}
            {#if hover !== null}<line class="cross" x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} />{/if}
            <polyline class="cg" points={line('cg')} />
            <polyline class="sg" points={line('sg')} />
            {#each pts as p, i}
              {#if p.cg != null}<circle class="cgp" cx={x(i)} cy={y(p.cg)} r={hover === i ? 5 : 4} />{/if}
              {#if p.sg != null}<circle class="sgp" cx={x(i)} cy={y(p.sg)} r={hover === i ? 5.5 : 4.5} />{/if}
            {/each}
            {#if pts.at(-1)?.sg != null && hover === null}
              <text class="direct" x={x(pts.length - 1) - 10} y={y(pts.at(-1)!.sg!) - 10} text-anchor="end">{f2(pts.at(-1)!.sg)}</text>
            {/if}
          </svg>
          {#if hover !== null}
            <div class="tip" style="left:{Math.min(82, Math.max(18, (x(hover) / W) * 100))}%">
              <b>{pts[hover].name}</b>
              <span><i class="k sg"></i>SGPA <b class="num">{f2(pts[hover].sg)}</b></span>
              <span><i class="k cg"></i>CGPA <b class="num">{f2(pts[hover].cg)}</b></span>
            </div>
          {/if}
        </div>
      </section>
    {/if}

    {#if current.length}
      <section class="card whatif">
        <div class="head"><h2>What if: {ui.semesters[0]}</h2></div>
        <p class="faint small">Pick the grade you expect. Courses start at B unless you have entered scores in Marks.</p>
        <div class="plan">
          {#each current as c (c.code)}
            {#if plan[c.code]}
              <div class="pr">
                <span class="nm"><b>{c.title}</b><span class="faint small mono">{c.code}</span></span>
                <label class="cr"><input class="num" type="number" min="0" max="12" bind:value={plan[c.code].credits} aria-label="Credit hours for {c.code}"><span class="faint small">cr</span></label>
                <select bind:value={plan[c.code].grade} aria-label="Expected grade for {c.code}">{#each names as g}<option>{g}</option>{/each}{#if !names.includes(plan[c.code].grade)}<option>{plan[c.code].grade}</option>{/if}</select>
              </div>
            {/if}
          {/each}
        </div>
        <div class="result">
          <div><span class="label">Projected SGPA</span><b class="num">{f2(projSgpa)}</b></div>
          <div><span class="label">Projected CGPA</span><b class="num">{f2(projCgpa)}</b></div>
        </div>
      </section>
    {/if}
  </div>

  {#if sems.length}
    <Degree full />
    <div class="sec"><h2>Transcript</h2><button class="btn" onclick={() => ui.go('dmc')}>Print DMC</button></div>
    <div class="sems">
      {#each [...sems].reverse() as s (s.semester)}
        <section class="card sem">
          <div class="semh"><b>{s.semester}</b><span class="small faint num">SGPA <b class="fig">{f2(s.sgpa ?? gpa(s.courses))}</b>{#if s.cgpa !== null}<span class="dot" aria-hidden="true">·</span>CGPA <b class="fig">{f2(s.cgpa)}</b>{/if}</span></div>
          {#each s.courses as c}
            <div class="cr-row"><span class="t">{c.title}<span class="faint small id">{c.code}</span>{#if c.status === 'Provisional'}<span class="faint small"> · provisional</span>{/if}</span><span class="faint small num">{c.percent !== null ? c.percent + '%' : ''}</span><span class="faint small num">{c.credits ?? ''} cr</span><span class="grade">{c.grade}</span></div>
          {/each}
        </section>
      {/each}
    </div>
  {/if}
{/if}

<style>
  .empty { padding: 18px; display: grid; gap: 4px; }
  .tiles { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; margin-bottom: 16px; }
  .tile { display: grid; gap: 4px; padding: 16px 18px; }
  .tile.accent { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
  .tile.accent .label, .tile.accent .faint { color: color-mix(in srgb, var(--on-accent) 70%, transparent); }
  .tile.accent .delta.up, .tile.accent .delta.down { color: var(--on-accent); }
  .value { font-size: var(--fs-2xl); font-weight: 600; letter-spacing: -0.025em; line-height: 1.15; }
  .delta { display: inline-flex; align-items: center; gap: 2px; font-weight: 600; }
  .delta.up { color: var(--good); } .delta.down { color: var(--bad); }

  /* the chart grows to the height of the what-if card beside it, so neither leaves an empty gap */
  .two { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: 14px; align-items: stretch; }
  .head { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 8px; }
  h2 { font-size: var(--fs-md); font-weight: 600; }
  .chart, .whatif { padding: 16px 18px; }
  .chart { display: flex; flex-direction: column; }
  .key { display: flex; gap: 14px; }
  .key span, .tip span { display: inline-flex; align-items: center; gap: 6px; }
  .k { display: inline-block; width: 14px; height: 0; border-top: 2px solid var(--accent-mark); }
  .k.cg { border-top: 2px dashed var(--text-2); }
  .plot { position: relative; flex: 1; min-height: 240px; }
  svg { position: absolute; inset: 0; width: 100%; height: 100%; display: block; overflow: visible; touch-action: pan-y; }
  .grid { stroke: var(--border); stroke-width: 1; }
  .tick { fill: var(--text-3); font-size: var(--fs-xs); font-variant-numeric: tabular-nums; }
  .cross { stroke: var(--border-strong); stroke-width: 1; }
  .sg { fill: none; stroke: var(--accent-mark); stroke-width: 2; stroke-linejoin: round; }
  .cg { fill: none; stroke: var(--text-2); stroke-width: 2; stroke-dasharray: 5 4; stroke-linejoin: round; }
  .sgp { fill: var(--accent-mark); stroke: var(--surface-solid); stroke-width: 2; }
  .cgp { fill: var(--surface-solid); stroke: var(--text-2); stroke-width: 2; }
  .direct { fill: var(--text); font-size: var(--fs-sm); font-weight: 600; font-variant-numeric: tabular-nums; }
  .tip { position: absolute; top: -6px; transform: translateX(-50%); display: grid; gap: 2px; padding: 8px 10px; border-radius: var(--r); background: var(--paper); border: 1px solid var(--border); box-shadow: var(--shadow); font-size: var(--fs-sm); pointer-events: none; white-space: nowrap; }

  .whatif p { margin-bottom: 10px; }
  .plan { display: grid; gap: 6px; }
  .pr { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 8px; align-items: center; padding: 6px 6px 6px 10px; border: 1px solid var(--border); border-radius: var(--r); }
  .pr .nm { display: grid; min-width: 0; line-height: 1.3; }
  .pr .nm b { font-weight: 500; }
  .cr { display: flex; align-items: center; gap: 4px; }
  .cr input { width: 52px; padding: 0 8px; text-align: center; }
  .result { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 12px; }
  .result div { display: grid; gap: 2px; padding: 10px 12px; border-radius: var(--r); background: var(--accent-soft); }
  .result .label { color: var(--text-2); }
  .result b { font-size: var(--fs-xl); font-weight: 600; color: var(--accent-ink); }

  .sec { display: flex; align-items: center; justify-content: space-between; margin: 24px 0 12px; }
  .sems { display: grid; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); gap: 14px; }
  .sem { padding: 6px 16px 10px; }
  .semh { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 2px 12px; padding: 10px 0; }
  .cr-row { display: grid; grid-template-columns: minmax(0, 1fr) 44px 34px 30px; gap: 10px; align-items: center; padding: 7px 0; border-top: 1px solid var(--border); }
  .fig { color: var(--text); }
  .cr-row .t { line-height: 1.35; }
  .id { display: block; }
  .dot { margin: 0 6px; }
  .cr-row .grade { justify-self: end; }

  @media (max-width: 1040px) { .tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); } .two { grid-template-columns: 1fr; } }
</style>
