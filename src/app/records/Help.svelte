<script lang="ts">
  import Icon from '../Icon.svelte';
  import { rec, importFile } from './state.svelte';
  let msg = $state('');
  async function onFile(e: Event) { const f = (e.target as HTMLInputElement).files?.[0]; if (f) msg = await importFile(f); }
</script>

<div class="steps">
  <div class="card step"><span class="n">1</span><div><b>Install the Flex Saver extension</b>
    <p class="mute small">Chrome → <code>chrome://extensions</code> → turn on Developer mode → <i>Load unpacked</i> → choose the <code>extension/dist</code> folder.</p></div></div>
  <div class="card step"><span class="n">2</span><div><b>Log in to Flex as usual</b>
    <p class="mute small">Open Marks, Attendance and Transcript, or press <i>Save all from Flex</i> in the extension. Your password is never read.</p></div></div>
  <div class="card step green"><span class="n">3</span><div><b>Come back here</b>
    <p class="small">Your records appear automatically and stay saved on this device, even when Flex is down.</p></div></div>
</div>

<div class="card status">
  <span class="dot" class:on={!!rec.extension}></span>
  {#if rec.extension}Flex Saver is connected (v{rec.extension}).{:else}Flex Saver isn't detected in this browser.{/if}
</div>

<label class="card import">
  <Icon name="exam" />
  <span><b>On a phone?</b><span class="mute small"> Chrome on phones has no extensions. Use <i>Export file</i> in the extension on your laptop, then tap here to import it.</span></span>
  <input type="file" accept=".json,application/json" onchange={onFile} hidden>
</label>
{#if msg}<p class="small">{msg}</p>{/if}

<style>
  .steps { display: grid; gap: 10px; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); margin-bottom: 12px; }
  .step { display: flex; gap: 12px; align-items: start; }
  .step p { margin: 4px 0 0; }
  .step.green { background: var(--green-100); border-color: var(--green-200); }
  .n { flex: none; width: 28px; height: 28px; border-radius: 50%; display: grid; place-items: center; background: var(--green-900); color: #fff; font-weight: 700; font-size: 13px; }
  .status { display: flex; align-items: center; gap: 8px; margin-bottom: 12px; font-weight: 600; }
  .dot { width: 9px; height: 9px; border-radius: 50%; background: var(--coral); } .dot.on { background: var(--green-500); }
  .import { display: flex; gap: 12px; align-items: center; cursor: pointer; color: var(--green-700); }
  .import span { color: var(--ink); }
  .import:hover { background: var(--green-50); }
  code { font-size: 12px; background: var(--green-50); border: 1px solid var(--line); padding: 1px 5px; border-radius: 6px; color: var(--ink); }
</style>
