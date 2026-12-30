<script lang="ts">
  import { tick } from 'svelte';
  import { question } from './ask.svelte';

  // A click outside does not close it: the student must choose. Escape and Cancel mean no.
  // Cancel has the focus, so pressing Enter by habit never deletes anything.
  let dialog: HTMLDialogElement, cancel = $state<HTMLButtonElement>();
  const q = $derived(question.open);
  $effect(() => {
    if (q && !dialog.open) { dialog.showModal(); tick().then(() => cancel?.focus()); }
  });
  function answer(yes: boolean) {
    const open = question.open;
    question.open = null;
    dialog.close();
    open?.answer(yes);
  }
</script>

<dialog class="glass sheet" bind:this={dialog} aria-labelledby="cf-title" aria-describedby="cf-body" oncancel={e => { e.preventDefault(); answer(false); }}>
  {#if q}
    <h2 id="cf-title">{q.title}</h2>
    <p id="cf-body" class="muted">{q.body}</p>
    <div class="acts">
      <button class="btn" bind:this={cancel} onclick={() => answer(false)}>Cancel</button>
      <button class="btn {q.danger ? 'danger solid' : 'primary'}" onclick={() => answer(true)}>{q.action}</button>
    </div>
  {/if}
</dialog>

<style>
  dialog { width: min(400px, calc(100vw - 32px)); padding: 22px; position: fixed; border: 0; border-radius: var(--r-lg); color: var(--text);  }
  dialog::backdrop { background: rgba(0, 0, 0, 0.4); }
  h2 { font-size: var(--fs-lg); }
  p { margin-top: 8px; }
  .acts { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 8px; margin-top: 20px; }
</style>
