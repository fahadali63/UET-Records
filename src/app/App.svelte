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
  import Updates from './records/Updates.svelte';
  import Settings from './records/Settings.svelte';
  import Help from './records/Help.svelte';

  let search: HTMLInputElement;
  onMount(() => {
    connect();
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); search.focus(); search.select(); }
      if (e.key === 'Escape' && document.activeElement === search) { ui.query = ''; search.blur(); }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  });

  type Item = { id: Page; label: string; icon: string; soon?: boolean };
  const groups: { title: string; items: Item[] }[] = [
    { title: '', items: [{ id: 'overview', label: 'Overview', icon: 'home' }] },
    { title: 'Records', items: [
      { id: 'marks', label: 'Marks', icon: 'marks' },
      { id: 'attendance', label: 'Attendance', icon: 'calendar' },
      { id: 'gpa', label: 'GPA', icon: 'chart' }
    ] },
    { title: 'Schedule', items: [
      { id: 'timetable', label: 'Timetable', icon: 'clock', soon: true },
      { id: 'exams', label: 'Date sheet', icon: 'sheet', soon: true }
    ] }
  ];
  const TITLE: Record<Page, string> = {
    overview: 'Overview', marks: 'Marks', attendance: 'Attendance', gpa: 'GPA', timetable: 'Timetable',
    exams: 'Date sheet', updates: 'Updates', settings: 'Settings', help: 'Help & setup'
  };
  const THEMES: { id: ThemeChoice; icon: string; label: string }[] = [
    { id: 'light', icon: 'sun', label: 'Light' }, { id: 'system', icon: 'monitor', label: 'System' }, { id: 'dark', icon: 'moon', label: 'Dark' }
  ];
  const searchable = $derived(['overview', 'marks', 'attendance'].includes(ui.page));
</script>

<div class="app">
  {#if ui.menuOpen}<button class="scrim" aria-label="Close menu" onclick={() => (ui.menuOpen = false)}></button>{/if}

  <aside class="side" class:open={ui.menuOpen} aria-label="Main navigation">
    <div class="brand">
      <span class="logo" aria-hidden="true">TT</span>
      <div><b>TT Maker</b><span class="faint small">FAST Lahore</span></div>
    </div>

    <nav>
      {#each groups as g}
        {#if g.title}<div class="group">{g.title}</div>{/if}
        {#each g.items as it}
          <button class="item" aria-current={ui.page === it.id ? 'page' : undefined} onclick={() => ui.go(it.id)}>
            <Icon name={it.icon} /> <span>{it.label}</span>
            {#if it.soon}<span class="soon">Soon</span>{/if}
          </button>
        {/each}
      {/each}
      <div class="group">More</div>
      <button class="item" aria-current={ui.page === 'updates' ? 'page' : undefined} onclick={() => ui.go('updates')}>
        <Icon name="bell" /> <span>Updates</span>
        {#if rec.changes.length}<span class="count num">{rec.changes.length}</span>{/if}
      </button>
      <button class="item" aria-current={ui.page === 'settings' ? 'page' : undefined} onclick={() => ui.go('settings')}><Icon name="settings" /> <span>Settings</span></button>
      <button class="item" aria-current={ui.page === 'help' ? 'page' : undefined} onclick={() => ui.go('help')}><Icon name="help" /> <span>Help & setup</span></button>
    </nav>

    <div class="me">
      <span class="avatar" aria-hidden="true">{(rec.store?.student.rollNo || '··').slice(0, 3)}</span>
      <div class="who">
        <b class="num">{rec.store?.student.rollNo || 'Not synced yet'}</b>
        <span class="small" class:ok={!!rec.extension}><i class="dot"></i>{rec.extension ? 'Flex Saver connected' : 'Offline copy'}</span>
      </div>
    </div>
  </aside>

  <div class="main">
    <header class="top">
      <button class="btn ghost iconbtn menu" aria-label="Open menu" onclick={() => (ui.menuOpen = true)}><Icon name="menu" size={18} /></button>
      <h1>{TITLE[ui.page]}</h1>
      <label class="search" class:hidden={!searchable}>
        <Icon name="search" />
        <input bind:this={search} bind:value={ui.query} placeholder="Search courses" aria-label="Search courses by code, name or section" />
        {#if ui.query}<button class="clear" aria-label="Clear search" onclick={() => (ui.query = '')}><Icon name="x" size={14} /></button>{:else}<kbd>⌘K</kbd>{/if}
      </label>
      <div class="seg" role="radiogroup" aria-label="Theme">
        {#each THEMES as t}
          <button role="radio" aria-checked={theme.choice === t.id} title={t.label} aria-label="{t.label} theme" onclick={() => setTheme(t.id)}><Icon name={t.icon} size={15} /></button>
        {/each}
      </div>
    </header>

    <main class="content">
      {#if ui.page === 'overview'}<Overview />
      {:else if ui.page === 'marks'}<MarksView />
      {:else if ui.page === 'attendance'}<AttendanceView />
      {:else if ui.page === 'gpa'}<GpaView />
      {:else if ui.page === 'updates'}<Updates />
      {:else if ui.page === 'settings'}<Settings />
      {:else if ui.page === 'help'}<Help />
      {:else}
        <div class="card soon-card">
          <span class="badge accent">Coming next</span>
          <h2>{TITLE[ui.page]}</h2>
          <p class="muted">The timetable and date sheet from the prototype are moving here. They'll update automatically from the official files, warn about clashes and match lab exams to your program.</p>
        </div>
      {/if}
    </main>
  </div>
</div>

<style>
  .app { display: grid; grid-template-columns: 248px minmax(0, 1fr); min-height: 100vh; }

  /* sidebar */
  .side { position: sticky; top: 0; height: 100vh; display: flex; flex-direction: column; background: var(--surface); border-right: 1px solid var(--border); padding: 16px 12px; overflow-y: auto; }
  .brand { display: flex; align-items: center; gap: 10px; padding: 4px 8px 18px; }
  .brand div { display: grid; line-height: 1.25; }
  .brand b { font-size: 15px; font-weight: 650; letter-spacing: -0.01em; }
  .logo { width: 32px; height: 32px; border-radius: 9px; display: grid; place-items: center; background: var(--accent); color: var(--on-accent); font-weight: 750; font-size: 12.5px; letter-spacing: 0.02em; }
  nav { display: grid; gap: 1px; }
  .group { font-size: 11.5px; font-weight: 600; color: var(--text-3); text-transform: uppercase; letter-spacing: 0.06em; padding: 16px 10px 6px; }
  .item { display: flex; align-items: center; gap: 10px; height: 36px; padding: 0 10px; border: 0; border-radius: var(--r-sm); background: none; color: var(--text-2); font-weight: 520; text-align: left; }
  .item:hover { background: var(--surface-2); color: var(--text); }
  .item[aria-current='page'] { background: var(--accent-soft); color: var(--accent); font-weight: 600; }
  .item span:first-of-type { flex: 1; }
  .soon { font-size: 11px; font-weight: 550; color: var(--text-3); border: 1px solid var(--border); border-radius: 999px; padding: 0 7px; line-height: 18px; }
  .count { min-width: 20px; height: 20px; padding: 0 6px; border-radius: 999px; background: var(--accent); color: var(--on-accent); font-size: 11.5px; font-weight: 700; display: grid; place-items: center; }
  .me { margin-top: auto; display: flex; align-items: center; gap: 10px; padding: 12px 8px 4px; border-top: 1px solid var(--border); }
  .avatar { width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; background: var(--surface-2); border: 1px solid var(--border); font-size: 11.5px; font-weight: 700; color: var(--text-2); }
  .who { display: grid; line-height: 1.3; min-width: 0; }
  .who b { font-weight: 600; font-size: 13.5px; }
  .who span { color: var(--text-3); display: flex; align-items: center; gap: 6px; }
  .dot { width: 7px; height: 7px; border-radius: 50%; background: var(--text-3); }
  .ok .dot { background: var(--good-fill); }

  /* top bar */
  .main { min-width: 0; display: flex; flex-direction: column; }
  .top { position: sticky; top: 0; z-index: 5; display: flex; align-items: center; gap: 12px; height: 60px; padding: 0 28px; background: var(--topbar); backdrop-filter: saturate(1.4) blur(12px); -webkit-backdrop-filter: saturate(1.4) blur(12px); border-bottom: 1px solid var(--border); }
  .top h1 { font-size: 17px; font-weight: 650; margin-right: auto; }
  .search { display: flex; align-items: center; gap: 8px; width: min(340px, 40vw); height: 36px; padding: 0 8px 0 11px; border: 1px solid var(--border); border-radius: var(--r-sm); background: var(--surface); color: var(--text-3); box-shadow: var(--shadow-sm); }
  .search:focus-within { border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-soft); }
  .search.hidden { visibility: hidden; }
  .search input { flex: 1; min-width: 0; border: 0; height: 100%; padding: 0; background: none; outline: none; }
  kbd { font: 600 11px Inter, system-ui; color: var(--text-3); border: 1px solid var(--border); border-radius: 5px; padding: 2px 5px; background: var(--surface-2); }
  .clear { border: 0; background: none; color: var(--text-3); display: grid; place-items: center; padding: 2px; border-radius: 4px; }
  .seg { display: flex; padding: 2px; gap: 2px; border: 1px solid var(--border); border-radius: var(--r-sm); background: var(--surface-2); }
  .seg button { width: 30px; height: 28px; display: grid; place-items: center; border: 0; border-radius: 6px; background: none; color: var(--text-3); }
  .seg button:hover { color: var(--text); }
  .seg button[aria-checked='true'] { background: var(--surface); color: var(--text); box-shadow: var(--shadow-sm); }
  .iconbtn { width: 36px; padding: 0; justify-content: center; }
  .menu { display: none; }

  .content { width: 100%; max-width: 1160px; margin: 0 auto; padding: 28px 28px 64px; }
  .soon-card { padding: 28px; display: grid; gap: 10px; justify-items: start; max-width: 640px; }
  .soon-card h2 { font-size: 20px; }

  .scrim { position: fixed; inset: 0; z-index: 30; border: 0; background: rgba(0, 0, 0, 0.4); }

  @media (max-width: 960px) {
    .app { grid-template-columns: 1fr; }
    .side { position: fixed; z-index: 40; left: 0; top: 0; width: 272px; transform: translateX(-100%); transition: transform 0.2s ease; box-shadow: var(--shadow); }
    .side.open { transform: none; }
    .menu { display: inline-flex; }
    .top { padding: 0 14px; gap: 8px; }
    .top h1 { font-size: 16px; }
    .search { width: auto; flex: 1; }
    .search.hidden { display: none; }
    kbd { display: none; }
    .content { padding: 18px 14px 48px; }
  }
  @media (max-width: 520px) { .top h1 { display: none; } .search.hidden + .seg { margin-left: auto; } }
</style>
