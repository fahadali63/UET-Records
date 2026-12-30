<script lang="ts">
  /**
   * A thin bar on a 0–max scale.
   * value: the filled part. extent: an optional lighter band (e.g. how much is graded so far).
   * marker: an optional tick (class average). limit: an optional dashed tick (attendance minimum).
   * tone: accent (default) or a status fill. Track is a lighter step of the same hue.
   */
  let { value, max = 100, extent = null, marker = null, limit = null, tone = 'accent', label = '', height = 8 }:
    { value: number; max?: number; extent?: number | null; marker?: number | null; limit?: number | null; tone?: 'accent' | 'good' | 'warn' | 'bad'; label?: string; height?: number } = $props();
  const pct = (x: number) => `${Math.max(0, Math.min(100, (x / max) * 100))}%`;
</script>

<div class="meter {tone}" style="height:{height}px" role="img" aria-label={label}>
  {#if extent !== null}<span class="extent" style="width:{pct(extent)}"></span>{/if}
  <span class="fill" style="width:{pct(value)}"></span>
  {#if limit !== null}<span class="limit" style="left:{pct(limit)}"></span>{/if}
  {#if marker !== null}<span class="marker" style="left:{pct(marker)}"></span>{/if}
</div>

<style>
  .meter { position: relative; width: 100%; border-radius: 999px; background: var(--accent-track); }
  .meter.good { background: var(--good-soft); } .meter.warn { background: var(--warn-soft); } .meter.bad { background: var(--bad-soft); }
  .extent { position: absolute; inset: 0 auto 0 0; border-radius: 999px; background: color-mix(in srgb, var(--text-3) 38%, var(--accent-track)); }
  .fill { position: absolute; inset: 0 auto 0 0; border-radius: 999px; background: var(--accent-mark); min-width: 2px; }
  .good .fill { background: var(--good-fill); } .warn .fill { background: var(--warn-fill); } .bad .fill { background: var(--bad-fill); }
  .marker { position: absolute; top: -4px; bottom: -4px; width: 3px; margin-left: -1.5px; border-radius: 2px; background: var(--text); box-shadow: 0 0 0 2px var(--surface-solid); }
  .limit { position: absolute; top: -3px; bottom: -3px; width: 0; margin-left: -1px; border-left: 2px dotted var(--text-3); }
</style>
