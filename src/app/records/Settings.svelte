<script lang="ts">
  import Icon from '../Icon.svelte';
  import { ABSOLUTE_SCALE } from '../../core/records/calc';
  import { rec, settings, saveSettings, forget } from './state.svelte';
  import { theme, setTheme, type ThemeChoice } from '../theme.svelte';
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
      <div><b>Minimum attendance</b><p class="muted small">Used for “classes you can still miss”. Check your degree's rule; 80% is assumed.</p></div>
      <label class="inline"><input class="num" type="number" min="50" max="100" bind:value={settings.attendance} onchange={saveSettings} aria-label="Minimum attendance percent"> <span class="faint">%</span></label>
    </div>
    <div class="row">
      <div><b>Target grade</b><p class="muted small">Used for “what you need on the rest”. Absolute cut-offs are an assumption; many courses are graded relative to the class.</p></div>
      <select bind:value={settings.target} onchange={saveSettings} aria-label="Target grade">{#each ABSOLUTE_SCALE.slice(0, 9) as [g, p]}<option value={g}>{g} · {p}%+</option>{/each}</select>
    </div>
  </section>

  <section class="card group">
    <div class="row">
      <div><b>Saved records</b>
        <p class="muted small">{rec.store?.updatedAt ? `${rec.store.student.rollNo || 'Your'} records, last saved ${new Date(rec.store.updatedAt).toLocaleString()}. Stored only in this browser.` : 'Nothing saved in this app yet.'}</p>
        {#if rec.store?.debug.length}<p class="small warn"><Icon name="alert" size={13} /> {rec.store.debug.length} Flex page(s) couldn't be read fully. Use “Export file” in the extension to get the reader fixed.</p>{/if}
      </div>
      {#if rec.store?.updatedAt}<button class="btn danger" onclick={() => confirm('Remove the records saved in this app? The extension keeps its own copy.') && forget()}>Clear records</button>{/if}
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
