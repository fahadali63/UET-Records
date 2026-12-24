<script lang="ts">
  import Icon from '../Icon.svelte';
  import { download, tt } from './state.svelte';
  import { SIZES, drawPoster, type PosterKind, type PosterSize } from './poster';
  let { kind }: { kind: PosterKind } = $props();
  let error = $state('');
  async function make(e: Event) {
    const el = e.currentTarget as HTMLSelectElement, size = el.value as PosterSize;
    el.value = '';
    error = '';
    try { download(`uet-${kind}-${size}.png`, await drawPoster(kind, size, $state.snapshot(tt.plan), tt.semester)); }
    catch { error = 'Could not make the image. Try again.'; }
  }
</script>

<label class="btn pic"><Icon name="image" /> Save as image
  <select onchange={make} aria-label="Save as image: choose a size"><option value="" selected hidden></option>{#each Object.entries(SIZES) as [id, s]}<option value={id}>{s.label}</option>{/each}</select></label>
{#if error}<span class="small" role="alert">{error}</span>{/if}

<style>
  .pic { position: relative; } .pic:focus-within { outline: 2px solid var(--accent-mark); outline-offset: 2px; }
  select { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
</style>
