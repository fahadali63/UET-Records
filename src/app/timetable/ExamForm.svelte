<script lang="ts">
  import Dialog from '../Dialog.svelte';
  import { ask } from '../ask.svelte';
  import { codeKey, examKey, type Exam } from '../../core/timetable/types';
  import { fromInput, hhmm } from '../../core/timetable/parse';
  import { tt } from './state.svelte';

  let { exam, editing, onclose }: { exam: Partial<Exam>; editing: boolean; onclose: () => void } = $props();
  // svelte-ignore state_referenced_locally
  const was = editing ? (exam as Exam) : null;
  // svelte-ignore state_referenced_locally
  let f = $state({ code: exam.code ?? '', title: exam.title ?? '', section: exam.section ?? '', kind: exam.kind ?? 'Final', date: exam.date ?? '', start: hhmm(exam.start ?? 540), end: hhmm(exam.end ?? 720), room: exam.room ?? '' });
  let error = $state('');

  function save(e: SubmitEvent) {
    e.preventDefault();
    const start = fromInput(f.start) ?? -1, end = fromInput(f.end) ?? -1, code = f.code.trim();
    if (!codeKey(code)) return (error = 'Enter the course code, such as MA-101.');
    if (start < 0 || end <= start) return (error = 'The exam must end after it starts.');
    const next: Exam = { code, title: f.title.trim() || code, section: f.section.trim(), kind: f.kind.trim(), date: f.date, start, end, room: f.room.trim() };
    if ((!was || examKey(was) !== examKey(next)) && tt.hasExam(next)) return (error = `${code} already has a ${next.kind || 'similar'} exam in your list.`);
    tt.saveExam(next, was);
    onclose();
  }
  async function remove() { if (was && await ask({ title: 'Remove this exam?', body: `${was.title || was.code}${was.kind ? ', ' + was.kind : ''}`, action: 'Remove', danger: true })) { tt.removeExam(was); onclose(); } }
</script>

<Dialog title={editing ? 'Edit exam' : 'Add exam'} {onclose}>
  <form class="form" onsubmit={save}>
    <div class="fields">
      <label>Course code<input bind:value={f.code} placeholder="MA-101" maxlength="100" required></label>
      <label class="w2">Title<input bind:value={f.title} maxlength="100"></label>
      <label>Exam<input bind:value={f.kind} list="kinds" maxlength="30"></label>
      <label>Date<input type="date" bind:value={f.date} required></label>
      <label>Room<input bind:value={f.room} maxlength="40"></label>
      <label>Starts<input type="time" bind:value={f.start} required></label>
      <label>Ends<input type="time" bind:value={f.end} required></label>
    </div>
    <datalist id="kinds"><option value="Mid"></option><option value="Final"></option><option value="Quiz"></option><option value="Lab"></option></datalist>
    {#if error}<p class="err small" role="alert">{error}</p>{/if}
    <div class="end">{#if editing}<button type="button" class="btn del" onclick={remove}>Remove</button>{/if}<button class="btn primary">Save</button></div>
  </form>
</Dialog>
