<script lang="ts">
  import Icon from '../Icon.svelte';
  import { rec, ackChanges } from './state.svelte';
  import { ui } from '../ui.svelte';
</script>

{#if rec.changes.length}
  <section class="card list">
    <div class="head"><h3>New on the LMS</h3><button class="btn" onclick={ackChanges}><Icon name="ok" /> Mark all as seen</button></div>
    {#each [...rec.changes].reverse() as c}
      <button class="item" onclick={() => ui.go('marks', c.split(' ')[0])}>
        <span class="ic"><Icon name="bell" size={15} /></span><span class="t">{c}</span><Icon name="chevron" />
      </button>
    {/each}
  </section>
{:else}
  <div class="card empty">
    <span class="ic big"><Icon name="ok" size={20} /></span>
    <div><b>You're up to date</b><p class="muted small">New or changed results show up here after the extension reads the LMS.</p></div>
  </div>
{/if}

<style>
  .list { overflow: hidden; }
  .head { display: flex; align-items: center; justify-content: space-between; padding: 12px 12px 12px 18px; }
  h3 { font-size: 14.5px; }
  .item { display: flex; align-items: center; gap: 12px; width: 100%; text-align: left; border: 0; border-top: 1px solid var(--border); background: none; padding: 12px 18px; color: var(--text); }
  .item:hover { background: var(--surface-2); }
  .item .t { flex: 1; }
  .item > :global(svg:last-child) { color: var(--text-3); }
  .ic { width: 30px; height: 30px; border-radius: 8px; display: grid; place-items: center; flex: none; background: var(--accent-soft); color: var(--accent-ink); }
  .empty { display: flex; gap: 14px; align-items: center; padding: 18px; }
  .ic.big { width: 40px; height: 40px; border-radius: 12px; background: var(--good-soft); color: var(--good); }
</style>
