<script lang="ts">
  import { onMount } from 'svelte';
  import Icon from './Icon.svelte';
  import { ui, type Page } from './ui.svelte';
  import { rec, connect } from './records/state.svelte';
  import { theme, setTheme, type ThemeChoice } from './theme.svelte';
  import Overview from './records/Overview.svelte';
  import MarksView from './records/MarksView.svelte';
  import AttendanceView from './records/AttendanceView.svelte';
  import GpaView from './records/GpaView.svelte';
  import Timetable from './timetable/Timetable.svelte';
  import Exams from './timetable/Exams.svelte';
  import { tt } from './timetable/state.svelte';
  import Updates from './records/Updates.svelte';
  import Settings from './records/Settings.svelte';
  import Help from './records/Help.svelte';

  let search: HTMLInputElement;
  $effect(() => tt.adopt());
  onMount(() => {
    connect();
    const key = (e: KeyboardEvent) => {
      if (searchable && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); search.focus(); search.select(); }
      if (e.key === 'Escape' && document.activeElement === search) { ui.query = ''; search.blur(); }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  });

  type Item = { id: Page; label: string; icon: string };
  const groups: { title: string; items: Item[] }[] = [
    { title: '', items: [{ id: 'overview', label: 'Overview', icon: 'home' }] },
    { title: 'Records', items: [
      { id: 'marks', label: 'Marks', icon: 'marks' },
      { id: 'attendance', label: 'Attendance', icon: 'calendar' },
      { id: 'gpa', label: 'GPA', icon: 'chart' }
    ] },
    { title: 'Schedule', items: [
      { id: 'timetable', label: 'Timetable', icon: 'week' },
      { id: 'exams', label: 'Exams', icon: 'exam' }
    ] }
  ];
  const TITLE: Record<Page, string> = {
    overview: 'Overview', marks: 'Marks', attendance: 'Attendance', gpa: 'GPA', timetable: 'Timetable', exams: 'Exams',
    updates: 'Updates', settings: 'Settings', help: 'Help & setup'
  };
  const SUB: Record<Page, string> = {
    overview: 'Your semester at a glance', marks: 'Results, assessment weights and what you need',
    attendance: 'How many more classes you can miss', gpa: 'Transcript, trend and a what-if calculator',
    timetable: 'Your week, with clashes and free time', exams: 'Your papers by date, with clashes',
    updates: 'Results posted or changed on the LMS', settings: 'Theme, attendance limit, backup and saved data', help: 'Install the extension and sync your records'
  };
  const THEMES: { id: ThemeChoice; icon: string; label: string }[] = [
    { id: 'light', icon: 'sun', label: 'Light' }, { id: 'system', icon: 'monitor', label: 'System' }, { id: 'dark', icon: 'moon', label: 'Dark' }
  ];
  const searchable = $derived(['overview', 'marks', 'attendance'].includes(ui.page));
</script>

<div class="app">
  {#if ui.menuOpen}<button class="scrim" aria-label="Close menu" onclick={() => (ui.menuOpen = false)}></button>{/if}

  <aside class="side" class:open={ui.menuOpen} aria-label="Main navigation">
    <button class="tile brand" onclick={() => ui.go('overview')}>uetrecords<i aria-hidden="true"></i></button>

    <nav class="tile nav">
      {#each groups as g, gi}
        {#if gi}<span class="gap"></span>{/if}
        {#each g.items as it}
          <button class="item" aria-current={ui.page === it.id ? 'page' : undefined} onclick={() => ui.go(it.id)}>
            <Icon name={it.icon} size={17} /> <span>{it.label}</span>
          </button>
        {/each}
      {/each}
      <span class="gap"></span>
      <button class="item" aria-current={ui.page === 'help' ? 'page' : undefined} onclick={() => ui.go('help')}><Icon name="help" size={17} /> <span>Help & setup</span></button>
    </nav>

    <div class="tile nav foot">
      <button class="item" aria-current={ui.page === 'updates' ? 'page' : undefined} onclick={() => ui.go('updates')}>
        <Icon name="bell" size={17} /> <span>Updates</span>
        {#if rec.changes.length}<span class="count num">{String(rec.changes.length).padStart(2, '0')}</span>{/if}
      </button>
      <button class="item" aria-current={ui.page === 'settings' ? 'page' : undefined} onclick={() => ui.go('settings')}><Icon name="settings" size={17} /> <span>Settings</span></button>
      <div class="me">
        <span class="avatar" aria-hidden="true">{(rec.store?.student.rollNo || '··').split('-').at(-1)}</span>
        <span class="who"><b class="num">{rec.store?.student.rollNo || 'Not synced yet'}</b>
          <span class="small" class:ok={!!rec.extension}><i class="dot"></i>{rec.extension ? 'Extension on' : 'Offline copy'}</span></span>
      </div>
    </div>
  </aside>

  <div class="main">
    <header class="top">
      <button class="tile iconbtn menu" aria-label="Open menu" onclick={() => (ui.menuOpen = true)}><Icon name="menu" size={18} /></button>
      <div class="title"><h1>{TITLE[ui.page]}</h1><p class="faint">{SUB[ui.page]}</p></div>
      <label class="tile search" class:hidden={!searchable}>
        <Icon name="search" />
        <input bind:this={search} bind:value={ui.query} placeholder="Search courses" aria-label="Search courses by code, name or section" />
        {#if ui.query}<button class="clear" aria-label="Clear search" onclick={() => (ui.query = '')}><Icon name="x" size={14} /></button>{:else}<kbd>⌘K</kbd>{/if}
      </label>
      {#if searchable && ui.semesters.length > 1}
        <select class="tile sem" aria-label="Semester" value={ui.semester} onchange={e => (ui.chosenSemester = e.currentTarget.value)}>
          {#each ui.semesters as s}<option value={s}>{s}</option>{/each}
        </select>
      {/if}
      <div class="tile seg" role="radiogroup" aria-label="Theme">
        {#each THEMES as t}
          <button role="radio" aria-checked={theme.choice === t.id} title={t.label} aria-label="{t.label} theme" onclick={() => setTheme(t.id)}><Icon name={t.icon} size={15} /></button>
        {/each}
      </div>
    </header>

    {#if rec.full}<p class="card full" role="alert"><Icon name="alert" /> This browser would not save your last change: its storage is full or blocked. Make a backup in Settings before you close this page.</p>{/if}
    <main class="content">
      {#if ui.page === 'overview'}<Overview />
      {:else if ui.page === 'marks'}<MarksView />
      {:else if ui.page === 'attendance'}<AttendanceView />
      {:else if ui.page === 'gpa'}<GpaView />
      {:else if ui.page === 'timetable'}<Timetable />
      {:else if ui.page === 'exams'}<Exams />
      {:else if ui.page === 'updates'}<Updates />
      {:else if ui.page === 'settings'}<Settings />
      {:else if ui.page === 'help'}<Help />
      {/if}
    </main>
  </div>
</div>

<style>
  .app { display: grid; grid-template-columns: 232px minmax(0, 1fr); gap: 20px; max-width: 1440px; margin: 0 auto; padding: 24px 28px 48px 64px; min-height: 100vh; }
  .tile { background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-lg); box-shadow: var(--shadow); color: var(--text); }

  /* sidebar: a column of floating tiles */
  .side { position: sticky; top: 24px; align-self: start; display: grid; gap: 14px; max-height: calc(100vh - 48px); }
  .brand { display: flex; align-items: center; gap: 6px; height: 56px; padding: 0 22px; font: 600 19px Poppins, system-ui; letter-spacing: -0.02em; text-align: left; }
  .brand i { width: 7px; height: 7px; border-radius: 50%; background: var(--accent); margin-top: 6px; }
  .nav { display: grid; gap: 2px; padding: 14px 10px; overflow: visible; }
  .gap { height: 12px; }
  .item { position: relative; display: flex; align-items: center; gap: 14px; height: 40px; padding: 0 14px; border: 0; border-radius: 12px; background: none; color: var(--text-2); font-weight: 500; text-align: left; }
  .item:hover { color: var(--text); background: var(--surface-2); }
  .item[aria-current='page'] { color: var(--text); background: var(--surface-2); }
  .item[aria-current='page'] :global(svg) { color: var(--accent-ink); }
  .item[aria-current='page']::before { content: ''; position: absolute; left: -58px; top: 50%; width: 40px; height: 3px; margin-top: -1.5px; border-radius: 3px; background: var(--accent); box-shadow: 0 0 12px color-mix(in srgb, var(--accent) 60%, transparent); }
  .item span:first-of-type { flex: 1; }
  .count { height: 19px; padding: 0 7px; border-radius: 999px; background: var(--bad-fill); color: #fff; font-size: 11px; font-weight: 600; display: grid; place-items: center; }
  .foot { padding: 10px; }
  .me { display: flex; align-items: center; gap: 10px; margin-top: 6px; padding: 10px 6px 2px; border-top: 1px solid var(--border); }
  .avatar { width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; background: var(--accent); color: var(--on-accent); font-size: 11px; font-weight: 600; flex: none; }
  .who { display: grid; line-height: 1.3; min-width: 0; }
  .who b { font-weight: 600; font-size: 13px; }
  .who span { color: var(--text-3); display: flex; align-items: center; gap: 6px; }
  .dot { width: 6px; height: 6px; border-radius: 50%; background: var(--text-3); }
  .ok .dot { background: var(--accent-mark); }

  /* header */
  .main { min-width: 0; display: flex; flex-direction: column; gap: 20px; }
  .top { display: flex; align-items: center; gap: 12px; min-height: 56px; }
  .title { margin-right: auto; min-width: 0; }
  .title h1 { font-size: 22px; font-weight: 600; letter-spacing: -0.02em; line-height: 1.2; }
  .title p { font-size: 12.5px; }
  .search { display: flex; align-items: center; gap: 8px; width: min(320px, 34vw); height: 44px; padding: 0 10px 0 16px; border-radius: 999px; color: var(--text-3); }
  .search:focus-within { border-color: var(--accent-mark); }
  .search.hidden { visibility: hidden; }
  .search input { flex: 1; min-width: 0; border: 0; height: 100%; padding: 0; background: none; outline: none; border-radius: 0; }
  kbd { font: 500 11px Poppins, system-ui; color: var(--text-2); border-radius: 999px; padding: 3px 8px; background: var(--surface-2); }
  .clear { border: 0; background: none; color: var(--text-3); display: grid; place-items: center; padding: 2px; }
  .sem { height: 44px; padding: 0 14px; border-radius: 999px; font-weight: 500; }
  .seg { display: flex; padding: 4px; gap: 2px; border-radius: 999px; height: 44px; align-items: center; }
  .seg button { width: 34px; height: 34px; display: grid; place-items: center; border: 0; border-radius: 50%; background: none; color: var(--text-3); }
  .seg button:hover { color: var(--text); }
  .seg button[aria-checked='true'] { background: var(--accent); color: var(--on-accent); }
  .iconbtn { width: 44px; height: 44px; display: grid; place-items: center; border-radius: 50%; }
  .menu { display: none; }

  .content { min-width: 0; }
  .full { display: flex; align-items: center; gap: 8px; padding: 12px 16px; color: var(--bad); }
  .scrim { position: fixed; inset: 0; z-index: 30; border: 0; background: rgba(0, 0, 0, 0.45); }

  @media (max-width: 1100px) { .app { padding-left: 28px; } .item[aria-current='page']::before { display: none; } }
  @media (max-width: 960px) {
    .app { grid-template-columns: 1fr; padding: 12px 12px 40px; gap: 14px; }
    .side { position: fixed; z-index: 40; left: 0; top: 0; width: 264px; height: 100vh; max-height: none; padding: 12px; align-content: start; overflow-y: auto; background: var(--bg); transform: translateX(-100%); visibility: hidden; transition: transform 0.2s ease, visibility 0.2s; }
    .side.open { transform: none; visibility: visible; }
    .menu { display: grid; }
    .top { flex-wrap: wrap; gap: 10px; }
    .title { order: 1; flex: 1; }
    .search { order: 3; flex: 1 1 180px; width: auto; }
    .sem { order: 4; }
    .search.hidden { display: none; }
    .seg { order: 2; }
    .menu { order: 0; }
    kbd { display: none; }
  }
</style>
