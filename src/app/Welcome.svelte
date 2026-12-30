<script lang="ts">
  import { onMount } from 'svelte';
  import { rec, setProfile } from './records/state.svelte';
  import { openFile } from './backup';
  import { readRoll } from '../core/records/person';

  // svelte-ignore state_referenced_locally
  let name = $state(''), roll = $state(rec.rollNo), touched = false;
  let wrong = $state<{ name?: string; roll?: string }>({}), msg = $state('');
  let nameBox: HTMLInputElement, rollBox: HTMLInputElement;
  onMount(() => nameBox.focus());
  // records that arrive from the extension, or from a file, already say whose they are
  $effect(() => { if (rec.rollNo && !touched) roll = rec.rollNo; });

  function start(e: SubmitEvent) {
    e.preventDefault();
    const r = readRoll(roll);
    wrong = { name: name.trim() ? undefined : 'Enter your name.', roll: r ? undefined : 'Enter it as year-department-number, such as 2023-CRP-01.' };
    if (wrong.name) return nameBox.focus();
    if (!r) return rollBox.focus();
    setProfile(name, r);
  }
  async function file(e: Event) { const el = e.target as HTMLInputElement, f = el.files?.[0]; el.value = ''; if (f) msg = (await openFile(f)) ?? ''; }
</script>

<main>
  <div class="brand" aria-hidden="true">uetrecords<i></i></div>
  <form class="card" onsubmit={start} novalidate>
    <h1>Who is this for?</h1>
    <p class="muted">Your registration number sets your semester and department, and opens what is saved under it on this device.</p>
    <label for="w-name">Name</label>
    <input id="w-name" bind:this={nameBox} bind:value={name} autocomplete="name" maxlength="60" aria-invalid={!!wrong.name} aria-describedby={wrong.name ? 'w-name-err' : undefined}>
    {#if wrong.name}<p class="err small" id="w-name-err">{wrong.name}</p>{/if}
    <label for="w-roll">Registration number</label>
    <input id="w-roll" bind:this={rollBox} bind:value={roll} oninput={() => (touched = true)} placeholder="2023-CRP-01" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="30" aria-invalid={!!wrong.roll} aria-describedby={wrong.roll ? 'w-roll-err' : undefined}>
    {#if wrong.roll}<p class="err small" id="w-roll-err">{wrong.roll}</p>{/if}
    <button class="btn primary">Open my records</button>
  </form>
  <div class="file">
    <p class="muted small">New phone or browser? Open the backup you saved, or the file from the extension.</p>
    <label class="btn">Open a file<input type="file" accept=".json,application/json" onchange={file}></label>
  </div>
  {#if msg}<p class="small" role="status">{msg}</p>{/if}
  <p class="muted small">Your name, number and records stay on this device. They are not sent anywhere.</p>
</main>

<style>
  main { display: grid; align-content: center; justify-content: center; grid-template-columns: minmax(0, 440px); gap: 16px; min-height: calc(100dvh / var(--zoom, 1)); padding: 24px 16px; }
  .brand { display: flex; align-items: center; gap: 6px; padding-left: 4px; font-size: var(--fs-xl); font-weight: 700; letter-spacing: -0.03em; }
  .brand i { width: 8px; height: 8px; margin-top: 7px; border-radius: 50%; background: var(--accent); box-shadow: 0 0 0 1.5px var(--text); }
  form { display: grid; gap: 6px; padding: 24px; }
  h1 { font-size: var(--fs-2xl); font-weight: 700; letter-spacing: -0.03em; }
  form p.muted { margin-bottom: 6px; }
  form label { margin-top: 8px; font-weight: 500; }
  form input { min-height: 44px; padding: 0 16px; font-size: 16px; }
  form .btn { min-height: 44px; margin-top: 16px; }
  .file { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
  .file .btn { position: relative; flex: none; }
  .file input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
  .file .btn:focus-within { outline: 2px solid var(--text); outline-offset: 2px; }
</style>
