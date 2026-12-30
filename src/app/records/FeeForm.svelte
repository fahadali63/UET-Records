<script lang="ts">
  import Dialog from '../Dialog.svelte';
  import { ask } from '../ask.svelte';
  import { ui } from '../ui.svelte';
  import { isPaid, type FeeItem } from '../../core/records/fees';
  import { tt } from '../timetable/state.svelte';
  import { removeFee, saveFee } from './state.svelte';

  /** fee: one the student typed in before, or null for a new one. */
  let { fee, onclose }: { fee: FeeItem | null; onclose: () => void } = $props();
  // svelte-ignore state_referenced_locally
  let f = $state({ title: fee?.title ?? 'Semester fee', no: fee?.no ?? '', semester: fee?.semester ?? (ui.semesters[0] ?? tt.semester), amount: fee?.amount == null ? '' : String(fee.amount), dueDate: fee?.dueDate ?? '', paid: fee ? isPaid(fee) : false });
  let error = $state('');

  function save(e: SubmitEvent) {
    e.preventDefault();
    const amount = Number(String(f.amount).replace(/[,\s]/g, ''));
    if (!f.title.trim()) return (error = 'Say what the challan is for.');
    if (!(amount > 0)) return (error = 'Enter the amount in rupees, such as 45000.');
    saveFee({ key: fee?.key ?? 'own,' + Date.now(), title: f.title.trim(), no: f.no.trim(), semester: f.semester.trim(), amount, paid: f.paid ? amount : null, due: f.paid ? 0 : amount, dueDate: f.dueDate, paidDate: f.paid ? fee?.paidDate ?? '' : '', status: f.paid ? 'Paid' : 'Unpaid', parts: fee?.parts ?? [], more: fee?.more ?? [], own: true });
    onclose();
  }
  async function remove() { if (fee && await ask({ title: 'Remove this challan?', body: `${fee.title}${fee.semester ? ', ' + fee.semester : ''}`, action: 'Remove', danger: true })) { removeFee(fee.key); onclose(); } }
</script>

<Dialog title={fee ? 'Edit challan' : 'Add a challan'} {onclose}>
  <form class="form" onsubmit={save} novalidate>
    <div class="fields">
      <label class="w2">What it is for<input bind:value={f.title} maxlength="80"></label>
      <label>Semester<input bind:value={f.semester} maxlength="30"></label>
      <label>Amount (Rs)<input bind:value={f.amount} inputmode="numeric" maxlength="12"></label>
      <label>Due date<input type="date" bind:value={f.dueDate}></label>
      <label>Challan no.<input bind:value={f.no} maxlength="40"></label>
    </div>
    <label class="paid"><input type="checkbox" bind:checked={f.paid}> Already paid</label>
    {#if error}<p class="err small" role="alert">{error}</p>{/if}
    <div class="end">{#if fee}<button type="button" class="btn del" onclick={remove}>Remove</button>{/if}<button class="btn primary">Save</button></div>
  </form>
</Dialog>

<style>
  .paid { display: inline-flex; align-items: center; gap: 8px; min-height: var(--hit); justify-self: start; }
  .form .paid input { width: 18px; height: 18px; min-height: 0; accent-color: var(--accent-mark); }
</style>
