<script lang="ts">
  import Icon from '../Icon.svelte';
  import Meter from '../Meter.svelte';
  import { ui, type Course } from '../ui.svelte';
  import { ROUGH_SCALE, gradeOf, marksSummary, neededOnRemaining, type MarksSummary } from '../../core/records/calc';
  import type { Assessment } from '../../core/records/types';
  import { settings, saveSettings, setScore } from './state.svelte';
  import { fmt, isLab } from './status';

  let open = $state<Record<string, boolean>>({});
  $effect(() => { if (ui.focusCode) open[ui.focusCode] = true; });

  const rows = $derived(ui.shown.map(c => { const s = marksSummary(c.marks); return { c, s, grade: gradeOf(s), done: c.marks.finalGrade !== null }; }));
  const targetPct = $derived(ROUGH_SCALE.find(([g]) => g === settings.target)?.[1] ?? 75);

  function need(s: MarksSummary): { text: string; tone: 'good' | 'warn' | 'bad' | 'neutral' } {
    const n = neededOnRemaining(s, targetPct);
    if (n === null) return { text: 'All graded', tone: 'neutral' };
    if (n <= 0) return { text: 'Secured', tone: 'good' };
    if (n > 100) return { text: 'Out of reach', tone: 'bad' };
    return { text: `${fmt(n)}% of the rest`, tone: n > 85 ? 'warn' : 'neutral' };
  }
  const earnedOf = (a: Assessment) => (a.obtained !== null && a.total && a.weightage !== null ? (a.obtained / a.total) * a.weightage : null);

  let error = $state<Record<string, string>>({});
  function score(c: Course, a: Assessment, el: HTMLInputElement) {
    const v = el.value.trim() === '' ? null : Number(el.value);
    if (v !== null && (!Number.isFinite(v) || v < 0 || (a.total !== null && v > a.total))) {
      error[c.code] = `${a.name}: enter a score ${a.total === null ? 'of 0 or more' : `from 0 to ${a.total}`}.`;
      el.value = a.obtained === null ? '' : String(a.obtained);
      return;
    }
    error[c.code] = '';
    setScore(c, a.name, v === null && !a.own ? null : { ...a, obtained: v });
  }
  function add(c: Course, e: SubmitEvent) {
    e.preventDefault();
    const form = e.currentTarget as HTMLFormElement, d = new FormData(form);
    const name = String(d.get('name')).trim(), total = Number(d.get('total')), weightage = Number(d.get('weight')), obtained = Number(d.get('got'));
    const used = c.marks.assessments.reduce((t, a) => t + (a.weightage ?? 0), 0);
    error[c.code] = !name ? 'Give it a name.'
      : c.marks.assessments.some(a => a.name.toLowerCase() === name.toLowerCase()) ? `“${name}” is already in the list.`
      : !(total > 0) || !(weightage > 0) ? 'Total and weight must be more than 0.'
      : obtained < 0 || obtained > total ? `Enter a score from 0 to ${total}.`
      : used + weightage > 100.001 ? `Weights would add up to ${fmt(used + weightage)}; only ${fmt(100 - used)} is left.` : '';
    if (error[c.code]) return;
    setScore(c, name, { name, total, weightage, obtained, own: true });
    form.reset();
  }
</script>

<div class="bar">
  <label class="field">Target grade
    <select bind:value={settings.target} onchange={saveSettings}>{#each ROUGH_SCALE.slice(0, 9) as [g, p]}<option value={g}>{g} · about {p}%</option>{/each}</select>
  </label>
  <p class="faint small">UET grades relative to the class, so these percentages are only a rough guide. The LMS shows students the final result, not each score; add your own scores below.</p>
</div>

{#if !rows.length}
  <div class="card empty"><b>{ui.query ? `No course matches “${ui.query}”` : 'No courses saved yet'}</b><p class="muted small">{ui.query ? 'Try the course code or part of the name.' : 'Sign in to the LMS with the extension installed.'}</p></div>
{/if}

<div class="list">
  {#each rows as { c, s, grade, done } (c.semester + c.code)}
    {@const nd = need(s)}
    <article class="card course" id="c-{c.code}" class:open={open[c.code]} class:focus={ui.focusCode === c.code}>
      <button class="summary" aria-expanded={!!open[c.code]} onclick={() => (open[c.code] = !open[c.code])}>
        <span class="who">
          <span class="ico" class:lab={isLab(c.code, c.title)}><Icon name={isLab(c.code, c.title) ? 'flask' : 'book'} /></span>
          <span class="nm"><b>{c.title}</b><span class="faint small"><span class="mono">{c.code}</span>{c.section ? ' · Section ' + c.section : ''}</span></span>
        </span>
        {#if s.covered}
          <span class="score num"><b>{fmt(s.earned)}</b><span class="faint">&nbsp;/ {fmt(s.covered)}</span></span>
          <span class="meterwrap"><Meter value={s.earned} extent={s.covered} label="{fmt(s.earned)} marks of {fmt(s.covered)} graded, out of 100" /></span>
          <span class="gr">{#if grade}<span class="grade" title={grade.final ? 'Grade on the LMS' : 'Rough guess from your scores'}>{grade.final ? '' : '~'}{grade.grade}</span>{:else}<span class="faint small">–</span>{/if}</span>
        {:else}
          <span class="faint nothing">No result yet</span>
        {/if}
        <span class="chev"><Icon name="down" /></span>
      </button>

      {#if open[c.code]}
        <div class="detail">
          <div class="stats">
            {#if done}
              <div><span class="label">Final marks</span><b class="num">{fmt(c.marks.finalPercent)} <span class="faint">/ 100</span></b></div>
              <div><span class="label">Grade</span><b>{c.marks.finalGrade}</b></div>
              <div><span class="label">Result</span><b>{c.marks.status || '–'}</b></div>
              <div><span class="label">Credit hours</span><b class="num">{c.marks.credits ?? '–'}</b></div>
            {:else}
              <div><span class="label">Marks so far</span><b class="num">{fmt(s.earned)} <span class="faint">/ {fmt(s.covered)}</span></b></div>
              <div><span class="label">Your % of graded work</span><b class="num">{s.percentSoFar === null ? '–' : fmt(s.percentSoFar) + '%'}</b></div>
              <div><span class="label">Needed for {settings.target}</span><b class="num need {nd.tone}">{nd.text}</b><span class="faint small">{fmt(100 - s.covered)} marks still to come</span></div>
              <div><span class="label">Credit hours</span><b class="num">{c.marks.credits ?? '–'}</b></div>
            {/if}
          </div>

          {#if c.marks.assessments.length}
            <div class="table">
              <div class="tr th label"><span>Assessment</span><span>{done ? 'Out of' : 'Your score'}</span><span class="r">Weight</span><span class="r">{done ? '' : 'Earned'}</span><span></span></div>
              {#each c.marks.assessments as a (a.name)}
                <div class="tr">
                  <span>{a.name}</span>
                  <span class="sc num">{#if !done}<input type="number" min="0" max={a.total} step="any" value={a.obtained} onchange={e => score(c, a, e.currentTarget)} aria-label="Your score in {a.name}, out of {a.total}"><span class="faint">/ {fmt(a.total)}</span>{:else}{fmt(a.total)}{/if}</span>
                  <span class="r num faint">{fmt(a.weightage)}</span>
                  <span class="r num">{done ? '' : fmt(earnedOf(a))}</span>
                  <span>{#if a.own && !done}<button class="x" aria-label="Remove {a.name}" onclick={() => setScore(c, a.name, null)}><Icon name="x" size={13} /></button>{/if}</span>
                </div>
              {/each}
            </div>
          {:else if done}<p class="faint small">The LMS lists no assessments for this course.</p>{/if}

          {#if !done}
            {#if !c.marks.assessments.length}<p class="muted small">The teacher has not set up assessments on the LMS yet. Add your quizzes and exams as you get them back.</p>{/if}
            <form class="add" onsubmit={e => add(c, e)}>
              <label>Assessment<input name="name" placeholder="Quiz 1" required maxlength="60"></label>
              <label>Your score<input name="got" type="number" min="0" step="any" required></label>
              <label>Out of<input name="total" type="number" min="0" step="any" required></label>
              <label>Weight (of 100)<input name="weight" type="number" min="0" max="100" step="any" required></label>
              <button class="btn primary">Add</button>
            </form>
          {/if}
          {#if error[c.code]}<p class="err small" role="alert">{error[c.code]}</p>{/if}
        </div>
      {/if}
    </article>
  {/each}
</div>

<style>
  .bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; margin-bottom: 16px; }
  .bar p { flex: 1; min-width: 260px; }
  .field { display: flex; align-items: center; gap: 8px; font-weight: 550; }
  .empty { padding: 18px; display: grid; gap: 4px; }
  .list { display: grid; gap: 10px; }
  .course { overflow: hidden; scroll-margin-top: 76px; }
  .course.focus { border-color: var(--accent-ink); box-shadow: 0 0 0 3px var(--accent-soft); }

  .summary { display: grid; grid-template-columns: minmax(0, 2.2fr) 110px minmax(120px, 1.6fr) 44px 20px; gap: 16px; align-items: center; width: 100%; padding: 14px 18px; border: 0; background: none; text-align: left; color: var(--text); }
  .summary:hover { background: var(--surface-2); }
  .who { display: flex; align-items: center; gap: 12px; min-width: 0; }
  .ico { flex: none; width: 36px; height: 36px; border-radius: 10px; display: grid; place-items: center; background: var(--accent-soft); color: var(--accent-ink); }
  .ico.lab { background: var(--surface-2); color: var(--text-2); border: 1px solid var(--border); }
  .nm { display: grid; min-width: 0; line-height: 1.35; }
  .nm b { font-weight: 600; font-size: 14.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .score { font-size: 18px; letter-spacing: -0.02em; }
  .score b { font-weight: 650; }
  .score .faint { font-size: 14px; }
  .nothing { grid-column: 2 / 5; }
  .chev { color: var(--text-3); display: grid; place-items: center; transition: transform 0.15s; }
  .open .chev { transform: rotate(180deg); }

  .detail { border-top: 1px solid var(--border); padding: 16px 18px 18px; display: grid; gap: 12px; background: color-mix(in srgb, var(--surface-2) 45%, var(--surface)); }
  .stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
  .stats > div { display: grid; gap: 2px; padding: 12px 14px; border: 1px solid var(--border); border-radius: var(--r); background: var(--surface); }
  .stats b { font-size: 18px; font-weight: 650; letter-spacing: -0.01em; }
  .stats b .faint { font-size: 14px; font-weight: 500; }
  .need.good { color: var(--good); } .need.warn { color: var(--warn); } .need.bad { color: var(--bad); }
  .note { margin-top: -2px; }

  .table { border: 1px solid var(--border); border-radius: var(--r); overflow: hidden; background: var(--surface); }
  .tr { display: grid; grid-template-columns: minmax(0, 1fr) 150px 64px 64px 28px; gap: 14px; align-items: center; padding: 9px 14px; border-top: 1px solid var(--border); }
  .tr.th { border-top: 0; background: var(--surface-2); }
  .r { text-align: right; }

  .sc { display: flex; align-items: center; gap: 6px; }
  .sc input { width: 72px; height: 30px; padding: 0 10px; }
  .x { border: 0; background: none; color: var(--text-3); display: grid; place-items: center; width: 28px; height: 28px; border-radius: 50%; }
  .x:hover { color: var(--bad); background: var(--surface-2); }
  .add { display: grid; grid-template-columns: minmax(0, 1.6fr) repeat(3, minmax(0, 1fr)) auto; gap: 8px; align-items: end; }
  .add label { display: grid; gap: 3px; font-size: 12px; color: var(--text-2); }
  .add input { width: 100%; }
  .err { color: var(--bad); }

  @media (max-width: 860px) {
    .summary { grid-template-columns: minmax(0, 1fr) auto 20px; row-gap: 10px; }
    .summary .who { grid-column: 1 / 2; }
    .score { grid-column: 2; grid-row: 1; }
    .chev { grid-column: 3; grid-row: 1; }
    .meterwrap { grid-column: 1 / -1; }
    .gr { display: none; }
    .nothing { grid-column: 1 / -1; }
    .stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .tr { grid-template-columns: minmax(0, 1fr) 80px 56px; }
    .tr > :nth-child(3), .tr > :nth-child(4) { display: none; }
  }
</style>
