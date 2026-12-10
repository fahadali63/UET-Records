<script lang="ts">
  import { onMount } from 'svelte';
  import Records from './records/Records.svelte';
  import { connect } from './records/state.svelte';

  type Page = 'timetable' | 'records';
  const fromHash = (): Page => (location.hash === '#timetable' ? 'timetable' : 'records');
  let page = $state<Page>(fromHash());

  onMount(() => {
    connect();
    const on = () => (page = fromHash());
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  });
</script>

<nav>
  <b>TT Maker</b>
  <div>
    <a href="#timetable" aria-current={page === 'timetable'}>Timetable</a>
    <a href="#records" aria-current={page === 'records'}>Records</a>
  </div>
</nav>

{#if page === 'records'}
  <Records />
{:else}
  <section class="soon">
    <h1>Timetable &amp; date sheet</h1>
    <p>Being ported from the prototype next: auto-updating timetable, clash warnings, exams per program and the poster export.</p>
  </section>
{/if}

<style>
  nav { display: flex; justify-content: space-between; align-items: center; padding: 12px 20px; max-width: 760px; margin: 0 auto; }
  nav div { display: flex; gap: 6px; }
  nav a { color: inherit; text-decoration: none; font-weight: 600; padding: 6px 12px; border-radius: 999px; border: 1.5px solid transparent; }
  nav a[aria-current='true'] { border-color: var(--line); background: #fff; }
  .soon { max-width: 760px; margin: 40px auto; padding: 0 20px; }
</style>
