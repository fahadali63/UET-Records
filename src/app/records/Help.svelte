<script lang="ts">
  import Icon from '../Icon.svelte';
  import { ui } from '../ui.svelte';
  import { rec } from './state.svelte';
  import { openFile } from '../backup';
  let msg = $state('');
  // The site's own build carries the extension (made for this address). `npm run dev` does not.
  const zip = import.meta.env.PROD ? '/uet-records-extension.zip' : '';
  async function onFile(e: Event) { const f = (e.target as HTMLInputElement).files?.[0]; if (f) msg = (await openFile(f)) ?? ''; }
</script>

<section class="hero card">
  <h2>Your results, attendance and GPA, always open</h2>
  <p class="muted">The extension saves a copy of your LMS records, so you can open them here without signing in, even when the LMS is down. It reads your dues and course surveys too. The copy stays on your device, and your password is never read.</p>
  <div class="status" class:on={!!rec.extension}>
    {rec.extension ? `Extension connected (v${rec.extension})` : 'Extension not detected in this browser'}
  </div>
</section>

<ol class="steps">
  <li class="card"><span class="n">1</span><div><b>Install the extension</b>
    <p class="muted small">{#if zip}Download and unzip it on your computer. Then open{:else}Run <code>npm run build:ext</code>, open{/if} <code>chrome://extensions</code> (also works in Edge and Brave), turn on Developer mode, click <i>Load unpacked</i> and choose the {#if zip}<code>uet-records-extension</code>{:else}<code>extension/dist</code>{/if} folder.</p>
    {#if zip}<a class="btn primary dl" href={zip} download>Download extension</a>{/if}</div></li>
  <li class="card"><span class="n">2</span><div><b>Sign in to the LMS as usual</b>
    <p class="muted small">Go to <code>lms.uet.edu.pk</code>. Your records save by themselves in a few seconds; the popup’s <i>Save now</i> does it again any time.</p></div></li>
  <li class="card"><span class="n">3</span><div><b>Come back here</b>
    <p class="muted small">Your records appear automatically and stay saved, even offline.</p></div></li>
</ol>

<label class="card import">
  <span class="t"><b>Using a phone?</b><span class="muted small">Chrome on phones can't run extensions. Use <i>Export file</i> in the extension on your laptop, then import it here. A backup from this app works too.</span></span>
  <span class="btn">Import file</span>
  <input type="file" accept=".json,application/json" onchange={onFile} hidden>
</label>
<button class="card import" onclick={() => ui.go('timetable')}>
  <span class="t"><b>Only want a timetable?</b><span class="muted small">The Timetable and Exams pages work without the extension.</span></span><Icon name="chevron" />
</button>
{#if msg}<p class="msg small" role="status">{msg}</p>{/if}

<style>
  .hero { padding: 24px; display: grid; gap: 8px; justify-items: start; margin-bottom: 14px; }
  h2 { font-size: var(--fs-xl); letter-spacing: -0.02em; }
  .hero p { max-width: 620px; }
  .status { display: inline-flex; align-items: center; gap: 8px; margin-top: 6px; font-weight: 500; color: var(--text-2); }
  .status.on { color: var(--good); }
  .steps { list-style: none; margin: 0 0 14px; padding: 0; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
  .steps li { display: flex; gap: 12px; padding: 16px; }
  .steps p { margin-top: 2px; } .dl { margin-top: 10px; text-decoration: none; }
  .n { flex: none; width: 26px; height: 26px; border-radius: 50%; display: grid; place-items: center; background: var(--accent); color: var(--on-accent); font-weight: 700; font-size: var(--fs-sm); }
  .import { width: 100%; text-align: left; color: var(--text); margin-bottom: 14px; display: flex; align-items: center; gap: 14px; padding: 16px; cursor: pointer; }
  .import:hover { border-color: var(--border-strong); }
  .import .t { flex: 1; display: grid; gap: 2px; }
  code { font-size: var(--fs-sm); background: var(--surface-2); border: 1px solid var(--border); padding: 1px 5px; border-radius: var(--r-xs); color: var(--text); }
  .msg { margin-top: 10px; }
  @media (max-width: 860px) { .steps { grid-template-columns: 1fr; } .import { flex-wrap: wrap; } }
</style>
