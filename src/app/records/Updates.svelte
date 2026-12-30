<script lang="ts">
  import Icon from '../Icon.svelte';
  import { rec, ackChanges } from './state.svelte';
  import { ui } from '../ui.svelte';
</script>

{#if rec.changes.length}
  <section class="card list">
    <div class="head"><h2>New since you last looked</h2><button class="btn" onclick={ackChanges}>Mark all as seen</button></div>
    {#each [...rec.changes].reverse() as c}
      <button class="item" onclick={() => c.startsWith('Fees:') ? ui.go('fees') : c.startsWith('Survey open:') ? ui.go('surveys') : ui.go('marks', c.split(' ')[0])}>
        <span class="t">{c}</span><Icon name="chevron" />
      </button>
    {/each}
  </section>
{:else}
  <div class="card empty">
    <div><b>You're up to date</b><p class="muted small">New or changed results and challans show up here after the extension reads them.</p></div>
  </div>
{/if}

<style>
  .list { overflow: hidden; }
  .head { display: flex; align-items: center; justify-content: space-between; padding: 12px 12px 12px 18px; }
  h2 { font-size: var(--fs-md); }
  .item { display: flex; align-items: center; gap: 12px; width: 100%; text-align: left; border: 0; border-top: 1px solid var(--border); background: none; padding: 12px 18px; color: var(--text); }
  .item:hover { background: var(--surface-2); }
  .item .t { flex: 1; }
  .item > :global(svg:last-child) { color: var(--text-3); }
  .empty { display: flex; gap: 14px; align-items: center; padding: 18px; }
</style>
