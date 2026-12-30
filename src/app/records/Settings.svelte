<script lang="ts">
  import { ask } from '../ask.svelte';
  import { ROUGH_SCALE } from '../../core/records/calc';
  import { rec, settings, saveSettings, setProfile, setDetails, showStudent, forget } from './state.svelte';
  import Avatar from '../Avatar.svelte';
  import { makeAvatar } from '../avatar';
  import { readRoll } from '../../core/records/person';
  import { look, setLook, strongDevice, BLUR_MAX, SIZES, type Theme } from '../look.svelte';
  import { makeBackup, openFile, eraseAll } from '../backup';
  import { download } from '../timetable/state.svelte';
  let msg = $state('');
  let name = $state(rec.profile?.name ?? ''), roll = $state(rec.rollNo), said = $state(''), wrong = $state('');
  function saveMe(e: SubmitEvent) {
    e.preventDefault();
    const r = readRoll(roll), had = rec.rollNo;
    said = ''; wrong = !name.trim() ? 'Enter your name.' : r ? '' : 'Enter the number as year-department-number, such as 2023-CRP-01.';
    if (wrong) return;
    setProfile(name, r!);
    roll = rec.rollNo;
    said = had === rec.rollNo ? 'Saved.' : rec.store ? `Showing the records of ${rec.rollNo}.` : `Saved. There are no LMS records for ${rec.rollNo} on this device yet.`;
  }
  async function photo(e: Event) {
    const el = e.target as HTMLInputElement, f = el.files?.[0];
    el.value = ''; said = wrong = '';
    if (f) try { setDetails({ photo: await makeAvatar(f) }); said = 'Photo saved.'; } catch { wrong = 'This browser could not open that picture. Try a JPG or PNG.'; }
  }
  function show(r: string) { showStudent(r); name = rec.profile?.name ?? ''; roll = rec.rollNo; said = `Showing the records of ${r}.`; }
  async function restore(e: Event) { const el = e.target as HTMLInputElement, f = el.files?.[0]; el.value = ''; if (f) msg = (await openFile(f)) ?? ''; }
  const save = () => download(`uet-records-backup-${new Date().toLocaleDateString('en-CA')}.json`, new Blob([makeBackup()], { type: 'application/json' }));
  const THEMES: { id: Theme; label: string }[] = [{ id: 'light', label: 'Light' }, { id: 'dark', label: 'Dark' }, { id: 'system', label: 'Match system' }];
  async function clear() { if (await ask({ title: 'Remove the LMS records?', body: 'The extension keeps its own copy, and your scores, logged classes and timetable stay.', action: 'Remove', danger: true })) forget(); }
  async function erase() { if (await ask({ title: 'Delete everything?', body: 'This removes all that the app has saved in this browser, including what you typed in. It cannot be undone.', action: 'Delete everything', danger: true })) eraseAll(); }
</script>

<div class="stack">
  <section class="card group me" aria-labelledby="me-h">
    <form class="row" onsubmit={saveMe} novalidate>
      <div><h2 id="me-h">You</h2><p class="muted small">Your number sets your semester and department. Marks, classes, timetable and exams are kept separately for each number.</p>
        {#if wrong}<p class="small err" role="alert">{wrong}</p>{:else if said}<p class="small" role="status">{said}</p>{/if}</div>
      <div class="who">
        <label>Name<input bind:value={name} autocomplete="name" maxlength="60"></label>
        <label>Registration number<input bind:value={roll} autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="30"></label>
        <button class="btn">Save</button>
      </div>
    </form>
    <div class="row photo">
      <div class="face"><span class="avatar" aria-hidden="true"><Avatar /></span><div><b>Photo</b><p class="muted small">Shown instead of your initials. It stays on this device and in your backups.</p></div></div>
      <div class="choices"><label class="btn">{rec.profile?.photo ? 'Change photo' : 'Add photo'}<input type="file" accept="image/*" onchange={photo}></label>
        {#if rec.profile?.photo}<button class="btn" onclick={() => { setDetails({ photo: undefined }); said = 'Photo removed.'; }}>Remove photo</button>{/if}</div>
    </div>
    {#each Object.entries(rec.others) as [r, o] (r)}
      <div class="row"><div><b>{o.name || r}</b><p class="muted small">{o.name ? r + '. ' : ''}{o.records ? 'Also saved on this device.' : 'No LMS records yet.'}</p></div><button class="btn" onclick={() => show(r)}>Show</button></div>
    {/each}
  </section>

  <section class="card group appearance" aria-labelledby="look-h">
    <div class="row">
      <div><h2 id="look-h">Appearance</h2></div>
    </div>
    <div class="row">
      <div><b id="theme-l">Theme</b></div>
      <div class="segmented" role="group" aria-labelledby="theme-l">
        {#each THEMES as t}<button aria-pressed={look.theme === t.id} onclick={() => setLook({ theme: t.id })}>{t.label}</button>{/each}
      </div>
    </div>
    <div class="row">
      <div><b id="size-l">Size</b><p class="muted small">How big text and buttons are.</p></div>
      <div class="segmented" role="group" aria-labelledby="size-l">
        {#each SIZES as z}<button aria-pressed={look.size === z.id} onclick={() => setLook({ size: z.id })}>{z.label}</button>{/each}
      </div>
    </div>
    <div class="row">
      <div><b>Glass blur</b><p class="muted small">{look.solid ? 'Off while Reduce transparency is on.' : 'How much the glass header and tab bar soften the page under them.'}</p></div>
      <div class="slider">
        <input type="range" min="0" max={BLUR_MAX} step="1" value={look.blur} disabled={look.solid} style="--fill:{(look.blur / BLUR_MAX) * 100}%"
          oninput={e => setLook({ blur: +e.currentTarget.value })} aria-label="Glass blur" aria-valuetext="{look.blur} pixels" />
        <output class="num">{look.blur} px</output>
      </div>
    </div>
    {#if strongDevice}
      <label class="row">
        <div><b>Bend light at the edges</b><p class="muted small">The edges of the header and tab bar bend the page under them. Turn off to save battery.</p></div>
        <input type="checkbox" role="switch" class="switch" checked={look.refraction} disabled={look.solid} onchange={e => setLook({ refraction: e.currentTarget.checked })} aria-label="Bend light at the edges" />
      </label>
    {/if}
    <label class="row">
      <div><b>Reduce transparency</b><p class="muted small">Makes the glass surfaces solid, so text is easier to read.</p></div>
      <input type="checkbox" role="switch" class="switch" checked={look.solid} onchange={e => setLook({ solid: e.currentTarget.checked })} aria-label="Reduce transparency" />
    </label>
  </section>

  <section class="card group">
    <div class="row">
      <div><b>Minimum attendance</b><p class="muted small">Used for “classes you can still miss”. UET's minimum is 75%; below it a course can become WF.</p></div>
      <label class="inline"><input class="num" type="number" min="50" max="99" value={settings.attendance} onchange={e => { settings.attendance = +e.currentTarget.value; saveSettings(); e.currentTarget.value = String(settings.attendance); }} aria-label="Minimum attendance percent"> <span class="faint">%</span></label>
    </div>
    <div class="row">
      <div><b>Target grade</b><p class="muted small">Used for “what you need on the rest”. The percentages are a rough guess: UET grades relative to the class.</p></div>
      <select bind:value={settings.target} onchange={saveSettings} aria-label="Target grade">{#each ROUGH_SCALE.slice(0, 8) as [g, p]}<option value={g}>{g} · {p}%+</option>{/each}</select>
    </div>
  </section>

  <section class="card group">
    <div class="row">
      <div><b>Saved records</b>
        <p class="muted small">{rec.store?.updatedAt ? `${rec.store.student.rollNo || 'Your'} records, last saved ${new Date(rec.store.updatedAt).toLocaleString()}. Stored only in this browser.` : 'Nothing saved in this app yet.'}</p>
        {#if rec.store?.warnings.length}<p class="small warn">Not read from the LMS: {rec.store.warnings.join(' ')}</p>{/if}
      </div>
      {#if rec.store?.updatedAt}<button class="btn danger" onclick={clear}>Clear records</button>{/if}
    </div>
    <div class="row">
      <div><b>Backup</b><p class="muted small">One file with everything here: records, your scores, logged classes, timetable and exams. Use it to move to another phone or browser.</p>{#if msg}<p class="small warn" role="alert">{msg}</p>{/if}</div>
      <div class="choices"><button class="btn" onclick={save}>Save backup</button>
        <label class="btn">Restore<input type="file" accept=".json,application/json" onchange={restore} hidden></label></div>
    </div>
    <div class="row">
      <div><b>Delete everything</b><p class="muted small">Removes all of the above from this browser, including what you typed in. The extension's copy is deleted from its own popup.</p></div>
      <button class="btn danger" onclick={erase}>Delete everything</button>
    </div>
  </section>
</div>

<style>
  /* two columns on wide screens, so the page is used edge to edge */
  .stack { display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 460px), 1fr)); align-items: start; }
  .row.photo > .face:first-child { display: flex; align-items: center; gap: 14px; }
  .avatar { flex: none; width: 56px; height: 56px; display: grid; place-items: center; border-radius: 50%; background: var(--accent); color: var(--on-accent); box-shadow: inset 0 0 0 1.5px var(--text); font-size: var(--fs-lg); font-weight: 600; }
  .photo .btn { position: relative; }
  .photo input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
  .photo .btn:focus-within { outline: 2px solid var(--text); outline-offset: 2px; }
  .appearance, .me { grid-column: 1 / -1; }
  .who { display: flex; flex-wrap: wrap; align-items: end; gap: 8px; }
  .who label { display: grid; gap: 4px; flex: 1 1 180px; font-size: var(--fs-sm); color: var(--text-2); }
  h2 { font-size: var(--fs-md); font-weight: 600; }
  .slider { display: flex; align-items: center; gap: 12px; flex: 0 1 260px; }
  .slider input { flex: 1; min-width: 120px; }
  .slider output { min-width: 44px; text-align: right; color: var(--text-2); }
  .group { overflow: hidden; }
  .row { display: flex; align-items: center; justify-content: space-between; gap: 20px; padding: 16px 18px; }
  .row + .row { border-top: 1px solid var(--border); }
  label.row { cursor: pointer; }
  .row > div:first-child { display: grid; gap: 2px; max-width: 520px; }
  .inline { display: flex; align-items: center; gap: 6px; }
  .inline input { width: 76px; }
  .choices { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .warn { color: var(--warn); display: flex; align-items: center; gap: 6px; }
  /* phones stack a row's text over its control; a switch stays at the right edge, as on iOS */
  @media (max-width: 640px) {
    .row:not(label) { flex-direction: column; align-items: start; }
    .row:not(label) .slider { flex: none; align-self: stretch; }
    label.row { gap: 16px; }
  }
</style>
