<script lang="ts">
  import Icon from '../Icon.svelte';
  import { rec, ackChanges } from './state.svelte';
  import { ui } from '../ui.svelte';
</script>

{#if rec.changes.length}
  <div class="card list">
    {#each [...rec.changes].reverse() as c}
      <button class="item" onclick={() => ui.go('marks', c.split(' ')[0])}>
        <span class="ic"><Icon name="bell" size={16} /></span><span>{c}</span>
      </button>
    {/each}
  </div>
  <button class="primary" onclick={ackChanges}>Mark all as seen</button>
{:else}
  <div class="card empty"><b>You're up to date</b><p class="mute small">New or changed marks show up here after the extension saves a Flex page.</p></div>
{/if}

<style>
  .list { padding: 6px; margin-bottom: 14px; }
  .item { display: flex; align-items: center; gap: 12px; width: 100%; text-align: left; border: 0; border-radius: 12px; background: none; font-weight: 500; padding: 10px; }
  .item + .item { border-top: 1px solid var(--line); border-radius: 0; }
  .ic { flex: none; width: 32px; height: 32px; border-radius: 50%; display: grid; place-items: center; background: var(--green-100); color: var(--green-900); }
  .empty p { margin: 4px 0 0; }
</style>
