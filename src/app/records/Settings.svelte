<script lang="ts">
  import { ABSOLUTE_SCALE } from '../../core/records/calc';
  import { rec, settings, saveSettings, forget } from './state.svelte';
</script>

<div class="grid">
  <label class="card set">
    <b>Minimum attendance</b>
    <span class="mute small">Used for “classes you can still miss”. Check your degree's rule; 80% is assumed.</span>
    <span><input type="number" min="50" max="100" bind:value={settings.attendance} onchange={saveSettings}> %</span>
  </label>
  <label class="card set">
    <b>Target grade</b>
    <span class="mute small">Used for “what you need on the rest”. The absolute cut-offs are an assumption; many courses are graded relative to the class.</span>
    <select bind:value={settings.target} onchange={saveSettings}>{#each ABSOLUTE_SCALE.slice(0, 9) as [g, p]}<option value={g}>{g} ({p}%+)</option>{/each}</select>
  </label>
  <div class="card set">
    <b>Saved data</b>
    <span class="mute small">{rec.store?.updatedAt ? `Records for ${rec.store.student.rollNo || 'you'}, saved ${new Date(rec.store.updatedAt).toLocaleString()}. Stored only in this browser.` : 'Nothing saved in this app yet.'}</span>
    {#if rec.store?.updatedAt}<button onclick={() => confirm('Remove the records saved in this app? The extension keeps its own copy.') && forget()}>Clear records from this app</button>{/if}
  </div>
</div>
{#if rec.store?.debug.length}
  <p class="small mute">{rec.store.debug.length} Flex page(s) couldn't be read fully. Use <i>Export file</i> in the extension to get the reader fixed.</p>
{/if}

<style>
  .grid { display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); }
  .set { display: grid; gap: 8px; align-content: start; }
  .set input { width: 80px; }
  .set button { justify-self: start; }
</style>
