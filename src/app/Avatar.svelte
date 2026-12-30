<script lang="ts">
  import { rec } from './records/state.svelte';
  /** The student's photo, or their initials until they add one. Fills the round box it is put in. */
  const initials = $derived.by(() => { const n = (rec.profile?.name ?? '').split(/\s+/).filter(Boolean); return n.length ? ([...n[0]][0] + (n.length > 1 ? [...n.at(-1)!][0] : '')).toUpperCase() : rec.rollNo.split('-').at(-1); });
</script>

{#if rec.profile?.photo}<img src={rec.profile.photo} alt="">{:else}{initials}{/if}

<style>
  img { display: block; width: 100%; height: 100%; border-radius: 50%; object-fit: cover; }
</style>
