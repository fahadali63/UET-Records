<script lang="ts">
  import Icon from '../Icon.svelte';
  import { ui, type Course } from '../ui.svelte';
  import { ROUGH_SCALE, gradeOf, marksSummary, neededOnRemaining, type MarksSummary } from '../../core/records/calc';
  import type { Assessment } from '../../core/records/types';
  import { settings, saveSettings, setScore } from './state.svelte';
  import { fmt } from './status';

  let open = $state<Record<string, boolean>>({});
  $effect(() => { if (ui.focusCode) open[ui.focusCode] = true; });

  const rows = $derived(ui.shown.map(c => { const s = marksSummary(c.marks); return { c, s, grade: gradeOf(s), done: c.marks.finalGrade !== null }; }));
  const targetPct = $derived(ROUGH_SCALE.find(([g]) => g === settings.target)?.[1] ?? 75);

  function need(s: MarksSummary): { text: string; note: string; tone: 'good' | 'warn' | 'bad' | 'neutral' } {
    const n = neededOnRemaining(s, targetPct), left = fmt(100 - s.covered);
    if (n === null) return { text: 'All graded', note: 'nothing left to come', tone: 'neutral' };
    if (n <= 0) return { text: 'Secured', note: `already enough for ${settings.target}`, tone: 'good' };
    if (n > 100) return { text: 'Out of reach', note: `more than all ${left} marks left`, tone: 'bad' };
    return { text: `${fmt(n)}%`, note: `of the ${left} marks still to come`, tone: n > 85 ? 'warn' : 'neutral' };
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
    <select bind:value={settings.target} onchange={saveSettings}>{#each ROUGH_SCALE.slice(0, 8) as [g, p]}<option value={g}>{g} · about {p}%</option>{/each}</select>
  </label>
  <p class="muted small">UET grades relative to the class, so these percentages are only a rough guide. The LMS shows students the final result, not each score; add your own scores below.</p>
</div>

{#if !rows.length}
  <div class="card empty"><b>{ui.query ? `No course matches “${ui.query}”` : 'No courses saved yet'}</b><p class="muted small">{ui.query ? 'Try the course code or part of the name.' : 'Sign in to the LMS with the extension installed.'}</p></div>
{/if}

<div class="list">
  {#if rows.length}<div class="cols label" aria-hidden="true"><span>Course</span><span>Your marks</span><span>Needed for {settings.target}</span><span>Grade</span><span></span></div>{/if}
  {#each rows as { c, s, grade, done } (c.semester + c.code)}
    {@const nd = need(s)}
    <article class="card course" id="c-{c.code}" class:open={open[c.code]}>
      <button class="summary" aria-expanded={!!open[c.code]} onclick={() => (open[c.code] = !open[c.code])}>
        <span class="nm"><b>{c.title}</b><span class="faint small">{c.code}{c.section ? ' · Section ' + c.section : ''}</span></span>
        {#if s.covered}
          <span class="score num"><b>{fmt(s.earned)}</b><span class="faint">&nbsp;/ {fmt(s.covered)}</span></span>
          <span class="want num">{#if done}<span class="faint">{c.marks.status || 'Final result'}</span>{:else}<b class="need {nd.tone}">{nd.text}</b>{#if nd.text.endsWith('%')}<span class="faint small">&nbsp;of the rest</span>{/if}{/if}</span>
          <span class="gr">{#if grade}<span class="grade">{#if !grade.final}<span class="sr">rough guess </span><span aria-hidden="true">~</span>{/if}{grade.grade}</span>{:else}<span class="faint small">–</span>{/if}</span>
        {:else}
          <span class="faint nothing">No result yet</span>
        {/if}
        <span class="chev"><Icon name="down" /></span>
      </button>

      {#if open[c.code]}
        <div class="detail">
          <div class="stats">
            {#if done}
              <div><span class="label">Final marks</span><b class="num">{fmt(c.marks.finalPercent)}</b><span class="faint small">out of 100</span></div>
              <div><span class="label">Grade</span><b>{c.marks.finalGrade}</b><span class="faint small">{c.marks.status || 'On the LMS'}</span></div>
            {:else}
              <div><span class="label">Your average so far</span><b class="num">{s.percentSoFar === null ? '–' : fmt(s.percentSoFar) + '%'}</b><span class="faint small">{s.covered ? `of the ${fmt(s.covered)} marks graded` : 'no scores added yet'}</span></div>
              <div><span class="label">Needed for {settings.target}</span><b class="num need {nd.tone}">{nd.text}</b><span class="faint small">{nd.note}</span></div>
            {/if}
            <div><span class="label">Credit hours</span><b class="num">{c.marks.credits ?? '–'}</b></div>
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
  .bar { gap: 8px 16px; }
  .bar p { flex: 1; min-width: 260px; max-width: 80ch; }
  .field { display: flex; align-items: center; gap: 8px; font-weight: 500; }
  .list { display: grid; gap: 10px; }
  .course { overflow: hidden; }
  .cols, .summary { display: grid; grid-template-columns: minmax(0, 1.7fr) repeat(2, minmax(120px, 1fr)) 56px 20px; gap: 16px; }
  .cols { padding: 0 19px 2px; color: var(--text-2); }
  .summary { align-items: center; width: 100%; padding: 14px 18px; border: 0; background: none; text-align: left; color: var(--text); }
  .summary:hover { background: var(--surface-2); }
  .summary:focus-visible { outline-offset: -4px; border-radius: var(--r-lg); }
  .nm { display: grid; min-width: 0; line-height: 1.35; }
  .nm b { font-size: var(--fs-md); }
  .score { font-size: var(--fs-lg); letter-spacing: -0.02em; }
  .score .faint { font-size: var(--fs); }
  .nothing { grid-column: 2 / 5; }
  .chev { color: var(--text-3); display: grid; place-items: center; transition: transform 0.15s; }
  .open .summary .chev { transform: rotate(180deg); }

  .detail { border-top: 1px solid var(--border); background: var(--surface-2); padding-bottom: 18px; }
  .detail > p { padding: 0 18px 14px; }
  .stats { display: flex; flex-wrap: wrap; gap: 16px 48px; padding: 18px; }
  .stats > div { display: grid; align-content: start; gap: 2px; }
  .stats b { font-size: var(--fs-xl); letter-spacing: -0.02em; line-height: 1.3; }
  .need.good { color: var(--good); } .need.warn { color: var(--warn); } .need.bad { color: var(--bad); }

  .table { border-block: 1px solid var(--border); background: var(--surface); margin-bottom: 14px; }
  .tr { display: grid; grid-template-columns: minmax(0, 1fr) 150px 64px 64px 34px; gap: 14px; align-items: center; min-height: 44px; padding: 5px 18px; border-top: 1px solid var(--border); }
  .tr.th { min-height: 34px; border-top: 0; }
  .r { text-align: right; }
  .sc { display: flex; align-items: center; gap: 6px; }
  .sc input { width: 80px; }
  .x { border: 0; background: none; color: var(--text-3); display: grid; place-items: center; width: var(--hit); height: var(--hit); border-radius: 50%; }
  .x:hover { color: var(--bad); background: var(--surface-2); }
  .add { display: grid; grid-template-columns: minmax(0, 1.6fr) repeat(3, minmax(0, 1fr)) auto; gap: 8px; align-items: end; padding: 0 18px; }
  .add label { display: grid; gap: 3px; font-size: var(--fs-sm); color: var(--text-2); }
  .add input { width: 100%; }
  .detail > .err { padding: 10px 18px 0; }

  @media (max-width: 860px) {
    .cols, .gr { display: none; }
    .summary { grid-template-columns: minmax(0, 1fr) auto 20px; gap: 0 12px; }
    .nm { grid-column: 1; grid-row: 1 / 3; }
    .score { grid-column: 2; grid-row: 1; justify-self: end; }
    .want { grid-column: 2; grid-row: 2; justify-self: end; font-size: var(--fs-sm); }
    .chev { grid-column: 3; grid-row: 1 / 3; }
    .nothing { grid-column: 2; }
    .tr { grid-template-columns: minmax(0, 1fr) 140px 34px; }
    .tr > :nth-child(3), .tr > :nth-child(4) { display: none; }
    .add { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .add label:first-child, .add .btn { grid-column: 1 / -1; }
  }
</style>
