<script lang="ts">
  import CalendarDialog from '../records/CalendarDialog.svelte';
  import { dues } from '../../core/calendar';
  import { allFees } from '../records/feeSync.svelte';
  import { rec } from '../records/state.svelte';
  import { tt } from './state.svelte';
  let open = $state(false);
</script>

<button class="btn" onclick={() => (open = true)}>Add to calendar</button>
{#if open}<CalendarDialog items={dues(tt.exams, allFees(), rec.store?.surveys ?? [])} onclose={() => (open = false)} />{/if}
