<script lang="ts">
  import { ui } from '../ui.svelte';
  import type { Pair } from '../../core/records/portal';
  import { rec } from './state.svelte';
  const list = $derived(rec.store?.dues?.requests);
  const at = (r: Pair[], re: RegExp) => r.find(([k]) => re.test(k))?.[1] ?? '';
  const rows = $derived((list ?? []).map(r => ({ status: at(r, /\b(status|state|stage)\b/i), title: at(r, /\b(type|service|request|subject|title|name|purpose)\b/i) || r[0]?.[1] || 'Request', rest: r })));
  const tone = (s: string) => (/\b(approved?|completed?|done|issued|closed|ready|delivered)\b/i.test(s) && !/\bnot\b/i.test(s) ? 'good' : /\b(reject\w*|refus\w*|cancel\w*|declin\w*)\b/i.test(s) ? 'bad' : 'warn');
</script>

{#if !list}
  <section class="card how"><h2>Requests come through the extension</h2>
    <p class="muted">Sign in to the LMS and press Save now in the extension (version 1.2 or newer). It reads Student Request, under Student Services.</p>
    <button class="btn" onclick={() => ui.go('help')}>Open Help & setup</button></section>
{:else if !rows.length}
  <div class="card empty"><b>No requests on the LMS</b><p class="muted small">Requests you file under Student Services, such as for a certificate, are listed here with their status.</p></div>
{:else}
  <section class="card list">
    {#each rows as r}
      <article><header><b>{r.title}</b>{#if r.status}<b class="state {tone(r.status)}">{r.status}</b>{/if}</header>
        <dl>{#each r.rest.filter(([, v]) => v !== r.title && v !== r.status) as [k, v]}<div><dt>{k}</dt><dd>{v}</dd></div>{/each}</dl></article>
    {/each}
  </section>
{/if}

<style>
  .how { display: grid; justify-items: start; gap: 8px; padding: var(--pad); }
  .how p { max-width: 70ch; margin-bottom: 6px; }
  h2 { font-size: var(--fs-md); }
  article { padding: 16px 18px; }
  article + article { border-top: 1px solid var(--border); }
  header { display: flex; justify-content: space-between; gap: 16px; font-size: var(--fs-md); }
  dl { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 10px 20px; margin: 10px 0 0; }
  dt { font-size: var(--fs-sm); color: var(--text-3); }
  dd { margin: 0; overflow-wrap: anywhere; }
</style>
