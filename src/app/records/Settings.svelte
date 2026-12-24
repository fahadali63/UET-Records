<script lang="ts">
  import Icon from '../Icon.svelte';
  import { ROUGH_SCALE } from '../../core/records/calc';
  import { rec, settings, saveSettings, forget } from './state.svelte';
  import { theme, setTheme, type ThemeChoice } from '../theme.svelte';
  import { makeBackup, restoreBackup, eraseAll } from '../backup';
  import { download } from '../timetable/state.svelte';
  let msg = $state('');
  async function restore(e: Event) { const el = e.target as HTMLInputElement, f = el.files?.[0]; el.value = ''; if (f) msg = (await restoreBackup(f)) ?? ''; }
  const save = () => download(`uet-records-backup-${new Date().toLocaleDateString('en-CA')}.json`, new Blob([makeBackup()], { type: 'application/json' }));
  const THEMES: { id: ThemeChoice; icon: string; label: string }[] = [
    { id: 'light', icon: 'sun', label: 'Light' }, { id: 'dark', icon: 'moon', label: 'Dark' }, { id: 'system', icon: 'monitor', label: 'Match system' }
  ];
</script>

<div class="stack">
  <section class="card group">
    <div class="row">
      <div><b>Appearance</b><p class="muted small">Light, dark, or follow your device.</p></div>
      <div class="choices" role="radiogroup" aria-label="Theme">
        {#each THEMES as t}
          <button class="choice" role="radio" aria-checked={theme.choice === t.id} onclick={() => setTheme(t.id)}><Icon name={t.icon} /> {t.label}</button>
        {/each}
      </div>
    </div>
  </section>

  <section class="card group">
    <div class="row">
      <div><b>Minimum attendance</b><p class="muted small">Used for “classes you can still miss”. UET's minimum is 75%; below it a course can become WF.</p></div>
      <label class="inline"><input class="num" type="number" min="50" max="99" value={settings.attendance} onchange={e => { settings.attendance = +e.currentTarget.value; saveSettings(); e.currentTarget.value = String(settings.attendance); }} aria-label="Minimum attendance percent"> <span class="faint">%</span></label>
    </div>
    <div class="row">
      <div><b>Target grade</b><p class="muted small">Used for “what you need on the rest”. The percentages are a rough guess: UET grades relative to the class.</p></div>
      <select bind:value={settings.target} onchange={saveSettings} aria-label="Target grade">{#each ROUGH_SCALE.slice(0, 9) as [g, p]}<option value={g}>{g} · {p}%+</option>{/each}</select>
    </div>
  </section>

  <section class="card group">
    <div class="row">
      <div><b>Saved records</b>
        <p class="muted small">{rec.store?.updatedAt ? `${rec.store.student.rollNo || 'Your'} records, last saved ${new Date(rec.store.updatedAt).toLocaleString()}. Stored only in this browser.` : 'Nothing saved in this app yet.'}</p>
        {#if rec.store?.warnings.length}<p class="small warn"><Icon name="alert" size={13} /> Not read from the LMS: {rec.store.warnings.join(' ')}</p>{/if}
      </div>
      {#if rec.store?.updatedAt}<button class="btn danger" onclick={() => confirm('Remove the LMS records saved in this app? The extension keeps its own copy, and your scores, logged classes and timetable stay.') && forget()}>Clear records</button>{/if}
    </div>
    <div class="row">
      <div><b>Backup</b><p class="muted small">One file with everything here: records, your scores, logged classes, timetable and exams. Use it to move to another phone or browser.</p>{#if msg}<p class="small warn" role="alert">{msg}</p>{/if}</div>
      <div class="choices"><button class="btn" onclick={save}><Icon name="download" /> Save backup</button>
        <label class="btn"><Icon name="upload" /> Restore<input type="file" accept=".json,application/json" onchange={restore} hidden></label></div>
    </div>
    <div class="row">
      <div><b>Delete everything</b><p class="muted small">Removes all of the above from this browser, including what you typed in. The extension's copy is deleted from its own popup.</p></div>
      <button class="btn danger" onclick={() => confirm('Delete everything this app has saved in this browser? This cannot be undone.') && eraseAll()}>Delete everything</button>
    </div>
  </section>
</div>

<style>
  .stack { display: grid; gap: 14px; max-width: 820px; }
  .group { overflow: hidden; }
  .row { display: flex; align-items: center; justify-content: space-between; gap: 20px; padding: 16px 18px; }
  .row + .row { border-top: 1px solid var(--border); }
  .row > div:first-child { display: grid; gap: 2px; max-width: 520px; }
  .inline { display: flex; align-items: center; gap: 6px; }
  .inline input { width: 76px; }
  .choices { display: flex; gap: 6px; flex-wrap: wrap; }
  .choice { display: inline-flex; align-items: center; gap: 6px; height: 34px; padding: 0 12px; border-radius: var(--r-sm); border: 1px solid var(--border); background: var(--surface); color: var(--text-2); font-weight: 550; }
  .choice[aria-checked='true'] { border-color: var(--accent-ink); background: var(--accent-soft); color: var(--accent-ink); }
  .warn { color: var(--warn); display: flex; align-items: center; gap: 6px; }
  .danger { color: var(--bad); }
  @media (max-width: 640px) { .row { flex-direction: column; align-items: start; } }
</style>
