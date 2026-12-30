<script lang="ts">
  import Dialog from '../Dialog.svelte';
  import { ask } from '../ask.svelte';
  import Icon from '../Icon.svelte';
  import { DAY_NAMES, codeKey, type ClassCourse } from '../../core/timetable/types';
  import { fromInput, hhmm } from '../../core/timetable/parse';
  import { sortSlots } from '../../core/timetable/plan';
  import { isLab } from '../records/status';
  import { tt } from './state.svelte';

  /** course: what to start from. editing: it is already in the timetable. */
  let { course, editing, onclose }: { course: Partial<ClassCourse>; editing: boolean; onclose: () => void } = $props();
  type Row = { day: number; start: string; end: string; room: string };
  // The form starts from the course it was opened with and is then the student's own draft.
  // svelte-ignore state_referenced_locally
  const was = editing ? course.code! : '', lab = isLab(course.code ?? '', course.title ?? '');
  const blank = (day = 0): Row => ({ day, start: lab ? '14:00' : '08:00', end: lab ? '17:00' : '09:30', room: '' });
  // svelte-ignore state_referenced_locally
  let f = $state({ code: course.code ?? '', title: course.title ?? '', section: course.section ?? '', teacher: course.teacher ?? '' });
  // svelte-ignore state_referenced_locally
  let rows = $state<Row[]>(course.slots?.length ? course.slots.map(s => ({ day: s.day, start: hhmm(s.start), end: hhmm(s.end), room: s.room })) : [blank()]);
  let error = $state('');

  function save(e: SubmitEvent) {
    e.preventDefault();
    const code = f.code.trim();
    if (!codeKey(code)) return (error = 'Enter the course code, such as MA-101.');
    if (codeKey(code) !== codeKey(was) && tt.hasCourse(code)) return (error = `${code} is already in your timetable. Close this and open it there to change it.`);
    const slots = rows.map(r => ({ day: r.day, start: fromInput(r.start) ?? -1, end: fromInput(r.end) ?? -1, room: r.room.trim() }));
    if (!slots.length) return (error = 'Add at least one class time.');
    if (slots.some(s => s.start < 0 || s.end <= s.start)) return (error = 'Each class must end after it starts.');
    if (slots.some((s, i) => slots.some((o, j) => j > i && o.day === s.day && s.start < o.end && o.start < s.end))) return (error = 'Two of these times overlap on the same day.');
    tt.saveCourse({ code, title: f.title.trim() || code, section: f.section.trim(), teacher: f.teacher.trim(), slots: sortSlots(slots) }, was);
    onclose();
  }
  async function remove() { if (await ask({ title: `Remove ${was}?`, body: 'It leaves your timetable. Your marks and attendance stay.', action: 'Remove', danger: true })) { tt.removeCourse(was); onclose(); } }
</script>

<Dialog title={editing ? 'Edit class' : 'Add class'} {onclose}>
  <form class="form" onsubmit={save}>
    <div class="fields">
      <label>Course code<input bind:value={f.code} placeholder="MA-101" maxlength="100" required></label>
      <label class="w2">Title<input bind:value={f.title} placeholder="Calculus" maxlength="100"></label>
      <label>Section<input bind:value={f.section} placeholder="A" maxlength="12"></label>
      <label class="w2">Teacher<input bind:value={f.teacher} maxlength="80"></label>
    </div>
    <fieldset>
      <legend class="label">Class times</legend>
      {#each rows as r, i}
        <div class="slot">
          <select bind:value={r.day} aria-label="Day">{#each DAY_NAMES as d, n}<option value={n}>{d}</option>{/each}</select>
          <input type="time" bind:value={r.start} aria-label="Starts" required>
          <input type="time" bind:value={r.end} aria-label="Ends" required>
          <input bind:value={r.room} placeholder="Room" aria-label="Room" maxlength="40">
          <button type="button" class="btn ghost" aria-label="Remove this time" disabled={rows.length < 2} onclick={() => rows.splice(i, 1)}><Icon name="x" /></button>
        </div>
      {/each}
      <button type="button" class="btn" onclick={() => rows.push({ ...rows.at(-1)!, day: Math.min(6, rows.at(-1)!.day + 2) })}>Add another day</button>
    </fieldset>
    {#if error}<p class="err small" role="alert">{error}</p>{/if}
    <div class="end">{#if editing}<button type="button" class="btn del" onclick={remove}>Remove</button>{/if}<button class="btn primary">Save</button></div>
  </form>
</Dialog>
