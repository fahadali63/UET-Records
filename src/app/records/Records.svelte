<script lang="ts">
  import { rec, ackChanges, importFile, forget } from './state.svelte';
  import { sortSemesters } from '../../core/records/calc';
  import MarksView from './MarksView.svelte';
  import AttendanceView from './AttendanceView.svelte';
  import GpaView from './GpaView.svelte';

  let view = $state<'marks' | 'attendance' | 'gpa'>('marks');
  let msg = $state('');

  const store = $derived(rec.store);
  // semesters that have marks or attendance, newest first
  const semesters = $derived.by(() => {
    if (!store) return [];
    const names = new Set([...Object.values(store.marks), ...Object.values(store.attendance)].map(x => x.semester));
    return sortSemesters([...names].map(semester => ({ semester }))).reverse().map(x => x.semester);
  });
  let chosen = $state('');
  const semester = $derived(semesters.includes(chosen) ? chosen : semesters[0] ?? '');
  const marks = $derived(store ? Object.values(store.marks).filter(m => m.semester === semester) : []);
  const attendance = $derived(store ? Object.values(store.attendance).filter(a => a.semester === semester) : []);
  const courseCount = $derived(new Set([...marks, ...attendance].map(x => x.code)).size);

  async function onFile(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (f) msg = await importFile(f);
  }
</script>

<section class="poster">
  <div class="top"><span class="kicker">flex records</span><span class="kicker">{store?.student.rollNo || 'saved on this device'}</span></div>

  {#if !store || !store.updatedAt}
    <h1>Your marks, <mark>always open</mark></h1>
    <p class="sub">No login timeouts. Works when Flex is down.</p>
    <div class="steps">
      <div class="card"><b>1. Install the Flex Saver extension</b><br>
        <span class="mute small">Chrome → Extensions → turn on Developer mode → <i>Load unpacked</i> → pick the <code>extension/dist</code> folder.</span></div>
      <div class="card"><b>2. Log in to Flex as usual</b><br>
        <span class="mute small">Open Marks, Attendance and Transcript, or press <i>Save all from Flex</i> in the extension.</span></div>
      <div class="card lime"><b>3. Come back here</b><br>
        <span class="small">Your records show up automatically and stay saved.</span></div>
    </div>
    <p class="small">
      {#if rec.extension}<span class="dot on"></span> Extension connected (v{rec.extension}). Nothing saved yet.
      {:else}<span class="dot"></span> Extension not detected in this browser.{/if}
    </p>
    <label class="small file">On a phone? Export a file from the extension on your laptop and <u>import it here</u>
      <input type="file" accept=".json,application/json" onchange={onFile} hidden></label>
    {#if msg}<p class="small">{msg}</p>{/if}
  {:else}
    <h1>Your semester in <mark>{courseCount} courses</mark></h1>
    <p class="sub">
      {#if semesters.length > 1}
        <select bind:value={chosen} aria-label="Semester">{#each semesters as s}<option value={s} selected={s === semester}>{s}</option>{/each}</select>
      {:else}{semester}{/if}
      · saved {new Date(store.updatedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
    </p>

    {#if rec.changes.length}
      <div class="card lime changes">
        <b>New on Flex since you last looked</b>
        <ul>{#each rec.changes.slice(-10) as c}<li>{c}</li>{/each}</ul>
        <button onclick={ackChanges}>Got it</button>
      </div>
    {/if}

    <div class="tabs" role="tablist">
      <button role="tab" aria-selected={view === 'marks'} onclick={() => (view = 'marks')}>Marks</button>
      <button role="tab" aria-selected={view === 'attendance'} onclick={() => (view = 'attendance')}>Attendance</button>
      <button role="tab" aria-selected={view === 'gpa'} onclick={() => (view = 'gpa')}>GPA</button>
    </div>

    {#if view === 'marks'}<MarksView {marks} />
    {:else if view === 'attendance'}<AttendanceView {attendance} />
    {:else}<GpaView {store} current={marks} />{/if}

    {#if store.debug.length}
      <p class="small mute">{store.debug.length} Flex page(s) could not be read fully. Use <i>Export file</i> in the extension and send it to the developer to fix the reader.</p>
    {/if}
  {/if}

  <footer>
    <div><b>{rec.extension ? 'Flex Saver connected' : 'Saved on this device'}</b><br>
      <span class="small">Nothing leaves your device. Your Flex password is never stored.</span></div>
    {#if store?.updatedAt}<button class="ghost" onclick={() => confirm('Remove the records saved in this app? (The extension keeps its own copy.)') && forget()}>Clear</button>{/if}
  </footer>
</section>

<style>
  .poster { max-width: 760px; margin: 0 auto; padding: 24px 20px 0; }
  .top { display: flex; justify-content: space-between; margin-bottom: 18px; }
  h1 { font-size: clamp(34px, 7vw, 56px); line-height: 1.02; font-weight: 700; }
  .sub { font-size: 18px; margin: 10px 0 20px; }
  .sub select { font-size: 16px; }
  .steps { display: grid; gap: 10px; margin-bottom: 14px; }
  .changes { margin-bottom: 16px; } .changes ul { margin: 6px 0 10px; padding-left: 20px; }
  .tabs { display: flex; gap: 8px; margin-bottom: 16px; }
  .dot { display: inline-block; width: 9px; height: 9px; border-radius: 50%; background: var(--coral); margin-right: 4px; }
  .dot.on { background: #4caf50; }
  .file { cursor: pointer; display: block; margin-top: 8px; }
  footer { margin: 28px -20px 0; padding: 20px; background: var(--ink); color: #fff; display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  footer .small { color: #bdbdbd; }
  .ghost { background: transparent; color: #fff; border-color: #fff; }
  code { font-size: 12px; background: #e6e6e1; padding: 1px 4px; border-radius: 4px; }
</style>
