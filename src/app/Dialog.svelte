<script lang="ts">
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';
  let { title, onclose, children, wide = false }: { title: string; onclose: () => void; children: Snippet; wide?: boolean } = $props();
  let el: HTMLDialogElement;
  $effect(() => { el.showModal(); });
</script>

<dialog bind:this={el} class:wide aria-label={title} {onclose}>
  <header><h2>{title}</h2><button type="button" class="x" aria-label="Close" onclick={() => el.close()}><Icon name="x" /></button></header>
  {@render children()}
</dialog>

<style>
  dialog { width: min(620px, calc(100vw - 24px)); max-height: calc(100dvh - 32px); padding: 20px; border: 1px solid var(--border); border-radius: var(--r-lg); background: var(--surface); color: var(--text); box-shadow: var(--shadow); overflow-y: auto; }
  dialog.wide { width: min(820px, calc(100vw - 24px)); }
  dialog::backdrop { background: rgba(0, 0, 0, 0.5); }
  header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 14px; }
  h2 { font-size: 18px; }
  .x { width: 36px; height: 36px; display: grid; place-items: center; border: 0; border-radius: 50%; background: var(--surface-2); color: var(--text-2); }
</style>
