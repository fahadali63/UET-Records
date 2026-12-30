<script lang="ts">
  import { ui } from '../ui.svelte';
  import type { Survey, SurveyState } from '../../core/records/surveys';
  import { daysUntil, shortDate } from '../../core/timetable/plan';
  import { time } from '../timetable/state.svelte';
  import { rec } from './state.svelte';

  const list = $derived(rec.store?.surveys);
  const semesters = $derived([...new Set((list ?? []).map(s => s.semester))]);
  const count = (s: SurveyState) => (list ?? []).filter(x => x.state === s).length;
  const LOOK: Record<SurveyState, { tone: string; word: string }> = {
    open: { tone: 'warn', word: 'Open' }, filled: { tone: 'good', word: 'Filled' }, closed: { tone: 'neutral', word: 'Closed' }, unknown: { tone: 'neutral', word: '' }
  };
  function detail(s: Survey): string {
    const says = s.status && s.status.toLowerCase() !== LOOK[s.state].word.toLowerCase() ? `LMS: ${s.status}` : '';
    if (s.state !== 'open' || !s.until) return says;
    const n = daysUntil(s.until, time.now);
    return [n === 0 ? 'closes today' : n === 1 ? 'closes tomorrow' : `closes ${shortDate(s.until)}, in ${n} days`, says].filter(Boolean).join(' · ');
  }
</script>

{#if !list}
  <section class="card how"><h2>Surveys come through the extension</h2>
    <p class="muted">Sign in to the LMS and press Save now in the extension (version 1.1 or newer). It reads the list under Course Surveys, not your answers.</p>
    <button class="btn" onclick={() => ui.go('help')}>Open Help & setup</button></section>
{:else if !list.length}
  <div class="card empty"><b>No surveys on the LMS</b><p class="muted small">When the LMS opens course surveys for you, they are listed here.</p></div>
{:else}
  <div class="bar">
    <p>{#if count('open')}<b class="state warn">{count('open')} still to fill in.</b>{:else}<b class="state good">Nothing left to fill in.</b>{/if} <span class="muted">{count('filled')} of {list.length} filled</span></p>
    <a class="btn" class:primary={count('open')} href="https://lms.uet.edu.pk/web" target="_blank" rel="noopener">Open the LMS</a>
  </div>
  {#each semesters as sem}
    {#if sem}<h2 class="sec">{sem}</h2>{/if}
    <section class="card list">
      {#each list.filter(s => s.semester === sem) as s (s.key)}
        <div class="row">
          <span class="nm"><b>{s.subject}</b><span class="faint small">{[s.code, s.teacher, s.title !== s.subject && s.title].filter(Boolean).join(' · ')}</span></span>
          <span class="st"><b class="state {LOOK[s.state].tone}">{LOOK[s.state].word || s.status || 'Status not given'}</b><span class="small muted">{detail(s)}</span></span>
        </div>
      {/each}
    </section>
  {/each}
{/if}

<style>
  .how { display: grid; justify-items: start; gap: 8px; padding: var(--pad); }
  .how p { max-width: 70ch; margin-bottom: 6px; }
  h2 { font-size: var(--fs-md); }
  .sec { margin: 20px 0 10px; }
  .bar { justify-content: space-between; }
  a.btn { text-decoration: none; }
  .list { overflow: hidden; }
  .row { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); gap: 20px; align-items: center; padding: 14px 18px; }
  .row + .row { border-top: 1px solid var(--border); }
  .nm, .st { display: grid; min-width: 0; line-height: 1.4; }
  .nm b { font-size: var(--fs-md); }
  @media (max-width: 640px) { .row { grid-template-columns: minmax(0, 1fr); gap: 4px; } .st { display: flex; flex-wrap: wrap; gap: 0 8px; } }
</style>
