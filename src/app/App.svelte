<script lang="ts">
  import { onMount, tick } from 'svelte';
  import Avatar from './Avatar.svelte';
  import Welcome from './Welcome.svelte';
  import { currentSemester } from '../core/timetable/pdf';
  import { dues } from '../core/calendar';
  import { departmentOf } from '../core/records/person';
  import Icon, { type IconName } from './Icon.svelte';
  import Confirm from './Confirm.svelte';
  import { ui, type Page } from './ui.svelte';
  import { rec, connect, tellExams } from './records/state.svelte';
  import { tt } from './timetable/state.svelte';
  import { liquid } from './liquid.svelte';
  import { dark, setLook } from './look.svelte';
  import { glide, pressable } from './motion';
  import Overview from './records/Overview.svelte';
  import MarksView from './records/MarksView.svelte';
  import AttendanceView from './records/AttendanceView.svelte';
  import GpaView from './records/GpaView.svelte';
  import Fees from './records/Fees.svelte';
  import { autoCheck } from './records/feeSync.svelte';
  import Requests from './records/Requests.svelte';
  import Surveys from './records/Surveys.svelte';
  import Dmc from './records/Dmc.svelte';
  import Updates from './records/Updates.svelte';
  import Settings from './records/Settings.svelte';
  import Help from './records/Help.svelte';
  import Timetable from './timetable/Timetable.svelte';
  import Exams from './timetable/Exams.svelte';

  let search = $state<HTMLInputElement>(), phoneSearch = $state<HTMLInputElement>(), moreButton = $state<HTMLButtonElement>(), sheet = $state<HTMLElement>(), title = $state<HTMLElement>();

  /* phones: bottom tab bar and a "More" sheet; at 961px and up: the sidebar */
  const narrowQuery = matchMedia('(max-width: 960px)');
  let narrow = $state(narrowQuery.matches);
  narrowQuery.addEventListener('change', e => { narrow = e.matches; if (!e.matches) ui.menuOpen = false; });
  let wasOpen = false;
  $effect(() => {
    const open = ui.menuOpen;
    if (open) tick().then(() => sheet?.querySelector<HTMLElement>('[aria-current="page"], .item')?.focus());
    else if (wasOpen) moreButton?.focus(); // back to where the student was
    wasOpen = open;
  });

  /* the large title scrolls away under the header; the header then shows a small title (as on iOS) */
  let scrolled = $state(false);
  $effect(() => {
    if (!title) return;
    // the header's bottom edge: 16 + 64 on desktop, 8 + 52 on phones
    const io = new IntersectionObserver(([e]) => { scrolled = !e.isIntersecting && e.boundingClientRect.top < 120; }, { rootMargin: `-${narrow ? 60 : 80}px 0px 0px 0px` });
    io.observe(title);
    return () => io.disconnect();
  });

  const openSurveys = $derived((rec.store?.surveys ?? []).filter(s => s.state === 'open').length);
  const unseen = $derived(rec.changes.length);
  $effect(() => tt.adopt());
  $effect(() => { if (rec.profile) autoCheck(); });
  $effect(() => { if (rec.profile && rec.extension) tellExams(dues($state.snapshot(tt.exams), [], [])); });
  onMount(() => {
    connect();
    const key = (e: KeyboardEvent) => {
      const field = narrow ? phoneSearch : search;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && field) { e.preventDefault(); field.focus(); field.select(); }
      if (e.key === 'Escape' && ui.menuOpen) { ui.menuOpen = false; return; }
      if (e.key === 'Escape' && document.activeElement === field) { ui.query = ''; field?.blur(); }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  });

  type Item = { id: Page; label: string; icon: IconName };
  const MAIN: Item[] = [
    { id: 'overview', label: 'Overview', icon: 'home' }, { id: 'marks', label: 'Marks', icon: 'marks' }, { id: 'gpa', label: 'GPA', icon: 'gpa' },
    { id: 'fees', label: 'Fees', icon: 'fees' }, { id: 'surveys', label: 'Surveys', icon: 'surveys' }, { id: 'requests', label: 'Requests', icon: 'requests' }
  ];
  /** Secondary: smaller and quieter, under the rest. */
  const LESS: Item[] = [{ id: 'timetable', label: 'Timetable', icon: 'timetable' }, { id: 'exams', label: 'Exams', icon: 'sheet' }, { id: 'attendance', label: 'Attendance', icon: 'calendar' }];
  const TABS = MAIN.slice(0, 4);
  const MORE: Item[] = [...MAIN.slice(4), { id: 'updates', label: 'Updates', icon: 'bell' }, { id: 'settings', label: 'Settings', icon: 'settings' }, { id: 'help', label: 'Help & setup', icon: 'help' }];
  const tabIndex = $derived(TABS.findIndex(t => t.id === ui.page));
  const TITLE: Record<Page, string> = {
    overview: 'Overview', marks: 'Marks', attendance: 'Attendance', gpa: 'GPA', dmc: 'Print DMC', fees: 'Fees and dues', surveys: 'Course surveys', requests: 'Student requests', timetable: 'Timetable',
    exams: 'Exams', updates: 'Updates', settings: 'Settings', help: 'Help & setup'
  };
  const SUB: Record<Page, string> = {
    overview: '', marks: 'Results, assessment weights and what you need',
    attendance: 'How many more classes you can miss', gpa: 'Transcript, trend and a what-if calculator', dmc: 'Your results on one page, for your department to sign and stamp', fees: 'What you have paid, and what is still to pay', surveys: 'Which ones are open, and which you have filled in', requests: 'What you asked for on the LMS, and where it stands',
    timetable: 'Your week, with clashes and free time', exams: 'Your papers by date, with clashes',
    updates: 'What is coming up, and what is new', settings: 'Your details, theme, attendance limit and backup', help: 'Install the extension and sync your records'
  };
  /* the selected nav item and tab, for the gliding highlight */
  let side = $state<HTMLElement>(), tabs = $state<HTMLElement>();
  const sideOn = $derived.by(() => { void ui.page; return side?.querySelector<HTMLElement>(`[data-id="${ui.page === 'dmc' ? 'gpa' : ui.page}"]`) ?? null; });
  const tabOn = $derived.by(() => { void ui.page; void ui.menuOpen; return tabs?.querySelector<HTMLElement>(tabIndex >= 0 ? `[data-id="${ui.page}"]` : '[data-id="more"]') ?? null; });
  const searchable = $derived(['overview', 'marks', 'attendance'].includes(ui.page));

  const hour = new Date().getHours();
  const greeting = $derived(`Good ${hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'}${rec.profile?.name ? ', ' + rec.profile.name.split(/\s+/)[0] : ''}`);
  /* "Semester 7, CRP", from the registration number */
  const place = $derived([currentSemester(rec.rollNo, tt.semester), departmentOf(rec.rollNo)].map((x, i) => (x && !i ? `Semester ${x}` : x)).filter(Boolean).join(', '));
  const heading = $derived(ui.page === 'overview' ? greeting : TITLE[ui.page]);
  const sub = $derived(ui.page === 'overview' ? [new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }), place].filter(Boolean).join(' · ') : SUB[ui.page]);
  const source = $derived(rec.extension ? 'Extension on' : rec.store ? 'Saved copy' : 'No LMS records yet');
</script>

{#if !rec.profile}
  <Welcome />
{:else}
<div class="app">
  <!-- desktop: navigation sits straight on the canvas; a charcoal pill glides to the page you are on -->
  {#snippet link(it: Item, size: number)}
    <button class="item" data-id={it.id} aria-current={ui.page === it.id || (it.id === 'gpa' && ui.page === 'dmc') ? 'page' : undefined} onclick={() => ui.go(it.id)} use:pressable={0.97}>
      <Icon name={it.icon} {size} /> <span>{it.label}</span>
      {#if it.id === 'surveys' && openSurveys}<span class="todo-n num">{openSurveys}<span class="sr"> open</span></span>{/if}
    </button>
  {/snippet}
  <aside class="side" aria-label="Main navigation" bind:this={side}>
    <button class="brand" onclick={() => ui.go('overview')} use:pressable>uetrecords<i aria-hidden="true"></i></button>
    <span class="hl" aria-hidden="true" use:glide={sideOn}></span>
    <nav class="nav">
      {#each MAIN as it}{@render link(it, 18)}{/each}
      <span class="group">Schedule and attendance</span>
      <div class="less">{#each LESS as it}{@render link(it, 15)}{/each}</div>
    </nav>
    <div class="nav foot">
      <button class="item" data-id="updates" aria-current={ui.page === 'updates' ? 'page' : undefined} onclick={() => ui.go('updates')} use:pressable={0.97}>
        <Icon name="bell" size={18} /> <span>Updates</span>
        {#if unseen}<span class="count num">{unseen}<span class="sr"> new</span></span>{/if}
      </button>
      <button class="item" data-id="settings" aria-current={ui.page === 'settings' ? 'page' : undefined} onclick={() => ui.go('settings')} use:pressable={0.97}><Icon name="settings" size={18} /> <span>Settings</span></button>
      <button class="item" data-id="help" aria-current={ui.page === 'help' ? 'page' : undefined} onclick={() => ui.go('help')} use:pressable={0.97}><Icon name="help" size={18} /> <span>Help & setup</span></button>
      <div class="me">
        <span class="avatar" aria-hidden="true"><Avatar /></span>
        <span class="who"><b class="num">{rec.rollNo}</b>
          <span class="small"><i class="dot" class:ok={!!rec.extension}></i>{source}</span></span>
      </div>
    </div>
  </aside>

  <div class="main" inert={narrow && ui.menuOpen}>
    <!-- sticky glass header: the page scrolls under it -->
    <header class="bar liquid-bar" class:scrolled use:liquid={{ bar: true }}>
      <span class="ctitle" aria-hidden="true">{heading}</span>
      {#if searchable}
        <label class="search">
          <Icon name="search" />
          <input bind:this={search} bind:value={ui.query} placeholder="Search courses" aria-label="Search courses by code, name or section" />
          {#if ui.query}<button class="clear" aria-label="Clear search" onclick={() => (ui.query = '')}><Icon name="x" size={14} /></button>{:else}<kbd>⌘K</kbd>{/if}
        </label>
      {/if}
      <button class="round" use:pressable onclick={() => setLook({ theme: dark() ? 'light' : 'dark' })} aria-pressed={dark()} aria-label="Dark mode">
        <Icon name={dark() ? 'sun' : 'moon'} size={18} />
      </button>
      <button class="round" use:pressable onclick={() => ui.go('updates')} aria-label={unseen ? `Updates, ${unseen} new` : 'Updates'}>
        <Icon name="bell" size={18} />{#if unseen}<span class="pip num" aria-hidden="true">{unseen}</span>{/if}
      </button>
      <button class="round who-btn" use:pressable onclick={() => ui.go('settings')} aria-label="Settings for {rec.rollNo}"><Avatar /></button>
    </header>

    <main class="content">
      <div class="intro">
        <h1 bind:this={title}>{heading}</h1>
        {#if sub}<p class="lede">{sub}</p>{/if}
        {#if searchable}
          <label class="search phone">
            <Icon name="search" />
            <input bind:this={phoneSearch} bind:value={ui.query} placeholder="Search courses" aria-label="Search courses by code, name or section" />
            {#if ui.query}<button class="clear" aria-label="Clear search" onclick={() => (ui.query = '')}><Icon name="x" size={14} /></button>{/if}
          </label>
        {/if}
        {#if (ui.page === 'marks' || ui.page === 'attendance') && ui.semesters.length > 1}
          <select class="sem" aria-label="Semester" value={ui.semester} onchange={e => (ui.chosenSemester = e.currentTarget.value)}>
            {#each ui.semesters as s}<option value={s}>{s}</option>{/each}
          </select>
        {/if}
      </div>
      {#if rec.full}<p class="card full" role="alert"><b class="state bad">Not saved.</b> This browser's storage is full or blocked, so your last change was not kept. Make a backup in Settings before you close this page.</p>{/if}
      {#if ui.page === 'overview'}<Overview />
      {:else if ui.page === 'marks'}<MarksView />
      {:else if ui.page === 'attendance'}<AttendanceView />
      {:else if ui.page === 'gpa'}<GpaView />
      {:else if ui.page === 'dmc'}<Dmc />
      {:else if ui.page === 'fees'}<Fees />
      {:else if ui.page === 'surveys'}<Surveys />
      {:else if ui.page === 'requests'}<Requests />
      {:else if ui.page === 'updates'}<Updates />
      {:else if ui.page === 'settings'}<Settings />
      {:else if ui.page === 'help'}<Help />
      {:else if ui.page === 'timetable'}<Timetable />
      {:else if ui.page === 'exams'}<Exams />
      {/if}
    </main>
  </div>

  <!-- phones: floating glass tab bar; a liquid lens glides to the tab you are on -->
  <nav class="tabs liquid-bar" aria-label="Main navigation" inert={ui.menuOpen} bind:this={tabs} use:liquid={{ bar: true }}>
    <span class="pill" aria-hidden="true" use:glide={narrow ? tabOn : null}></span>
    {#each TABS as t}
      <button class="tab" data-id={t.id} aria-current={ui.page === t.id ? 'page' : undefined} onclick={() => ui.go(t.id)} use:pressable={0.92}><Icon name={t.icon} size={20} /><span>{t.label}</span></button>
    {/each}
    <button class="tab" data-id="more" class:on={tabIndex < 0} aria-haspopup="dialog" aria-expanded={ui.menuOpen} bind:this={moreButton} onclick={() => (ui.menuOpen = true)} use:pressable={0.92}>
      <Icon name="more" size={20} /><span>More</span>
      {#if unseen}<span class="badge-dot num" aria-label="{unseen} new">{unseen}</span>{/if}
    </button>
  </nav>

  {#if ui.menuOpen}
    <button class="scrim" aria-label="Close menu" onclick={() => (ui.menuOpen = false)}></button>
    <div class="sheet glass" role="dialog" aria-modal="true" aria-label="More" bind:this={sheet}>
      <div class="sheet-head"><b>More</b><button class="x" aria-label="Close" onclick={() => (ui.menuOpen = false)}><Icon name="x" size={18} /></button></div>
      {#each MORE as it}
        <button class="item" aria-current={ui.page === it.id ? 'page' : undefined} onclick={() => ui.go(it.id)}>
          <Icon name={it.icon} size={18} /> <span>{it.label}</span>
          {#if it.id === 'updates' && unseen}<span class="count num">{unseen}<span class="sr"> new</span></span>{/if}
        </button>
      {/each}
      <span class="group">Schedule and attendance</span>
      <div class="less pair">{#each LESS as it}<button class="item" aria-current={ui.page === it.id ? 'page' : undefined} onclick={() => ui.go(it.id)}><Icon name={it.icon} size={15} /> <span>{it.label}</span></button>{/each}</div>
      <div class="me">
        <span class="avatar" aria-hidden="true"><Avatar /></span>
        <span class="who"><b class="num">{rec.rollNo}</b>
          <span class="small"><i class="dot" class:ok={!!rec.extension}></i>{source}</span></span>
      </div>
    </div>
  {/if}
</div>
{/if}
<Confirm />

<style>
  /* fills the window: sidebar plus a fluid main column */
  .app { display: grid; grid-template-columns: 224px minmax(0, 1fr); gap: 28px; padding: 16px var(--gutter) 0;
    /* side margins: 24px at 1280, wider as the window grows */
    --gutter: clamp(20px, calc((100vw / var(--zoom, 1) - 1280px) * 0.15 + 24px), 64px); max-width: 1640px; margin-inline: auto; min-height: calc(100vh / var(--zoom, 1)); }

  /* ── sidebar ── */
  .side { position: sticky; top: 16px; align-self: start; height: calc(100dvh / var(--zoom, 1) - 32px); display: flex; flex-direction: column; gap: 6px; padding: 10px; border: 1px solid var(--border); border-radius: var(--r-lg); background: var(--surface); box-shadow: var(--shadow-card); }
  .brand { display: flex; align-items: center; gap: 6px; align-self: start; min-height: 44px; padding: 0 12px; border: 0; background: none; color: var(--text); font: 700 21px Poppins, system-ui; letter-spacing: -0.03em; }
  .brand i { width: 8px; height: 8px; border-radius: 50%; background: var(--accent); box-shadow: 0 0 0 1.5px var(--text); margin-top: 7px; }
  .hl { position: absolute; top: 0; left: 0; z-index: 0; border-radius: 999px; background: var(--ink); box-shadow: var(--shadow); pointer-events: none; opacity: 0; }
  .nav { position: relative; z-index: 1; display: grid; gap: 2px; }
  .side .nav:not(.foot) { flex: 1; align-content: start; overflow-y: auto; margin-top: 12px; }
  .group { margin-top: 10px; border-top: 1px solid var(--border); padding: 12px 14px 4px; font-size: var(--fs-xs); font-weight: 500; color: var(--text-3); }
  .item { position: relative; display: flex; align-items: center; gap: 12px; min-height: max(42px, var(--hit)); padding: 0 14px; border: 0; border-radius: 999px; background: none; color: var(--text-2); font-weight: 500; text-align: left; transition: background-color 0.15s ease-out, color 0.15s ease-out; }
  .item:hover { color: var(--text); background: var(--surface-2); }
  .side .item[aria-current='page'] { color: var(--on-ink); background: none; }
  .side .item[aria-current='page'] :global(svg) { color: var(--accent); }
  .item span:first-of-type { flex: 1; }
  .count { min-width: 22px; height: 20px; padding: 0 7px; border-radius: 999px; background: var(--alert-bg); color: var(--on-alert); font-size: var(--fs-xs); font-weight: 600; display: grid; place-items: center; }
  .todo-n { font-size: var(--fs-sm); font-weight: 600; }
  .less { display: grid; }
  .less .item { min-height: max(34px, var(--hit)); font-size: var(--fs-sm); color: var(--text-3); }
  .less .item:hover { color: var(--text); }
  .less .item[aria-current='page'] { color: inherit; }
  .side .less .item[aria-current='page'] { color: var(--on-ink); }
  .less.pair { grid-template-columns: repeat(3, auto); justify-content: space-between; }
  .less.pair .item { padding: 0 10px; gap: 8px; }
  /* short laptop screens: the whole menu fits without scrolling */
  @media (max-height: 800px) and (pointer: fine) {
    .side .nav { gap: 0; } .side .nav:not(.foot) { margin-top: 4px; }
    .side .item { min-height: 36px; } .side .less .item { min-height: 30px; }
    .side .group { margin-top: 6px; padding-top: 8px; }
  }
  .foot { padding-top: 8px; border-top: 1px solid var(--border); }
  .me { display: flex; align-items: center; gap: 10px; margin-top: 6px; padding: 12px 8px 4px; border-top: 1px solid var(--border); }
  .avatar { width: 36px; height: 36px; border-radius: 50%; display: grid; place-items: center; background: var(--accent); color: var(--on-accent); box-shadow: inset 0 0 0 1.5px var(--text); font-size: var(--fs-sm); font-weight: 600; flex: none; }
  .who { display: grid; line-height: 1.3; min-width: 0; }
  .who b { font-size: var(--fs); }
  .who span { color: var(--text-3); display: flex; align-items: center; gap: 6px; }
  .dot { width: 6px; height: 6px; border-radius: 50%; background: var(--text-3); }
  .dot.ok { background: var(--good-fill); }

  /* ── header bar ── */
  /* the bottom padding belongs to the page column: under the full-height sticky sidebar it would make every page scroll */
  .main { min-width: 0; display: flex; flex-direction: column; padding-bottom: 40px; }
  .bar { position: sticky; top: 16px; z-index: 20; display: flex; align-items: center; gap: 10px; height: 60px; padding: 0 8px 0 22px; border-radius: 999px; }
  .ctitle { margin-right: auto; font-size: var(--fs-md); font-weight: 600; letter-spacing: -0.01em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; opacity: 0; transform: translateY(4px); transition: opacity 0.2s ease-out, transform 0.2s var(--ease); }
  .scrolled .ctitle { opacity: 1; transform: none; }
  .search { display: flex; align-items: center; gap: 8px; width: min(360px, 32vw); height: 44px; padding: 0 8px 0 16px; border-radius: 999px; background: var(--surface); border: 1px solid var(--border); color: var(--text-3); transition: border-color 0.15s ease-out, box-shadow 0.15s ease-out; }
  .search:focus-within { border-color: var(--text); box-shadow: 0 0 0 3px var(--accent-soft); }
  .search input { flex: 1; min-width: 0; border: 0; height: 100%; padding: 0; background: none; outline: none; border-radius: 0; }
  kbd { font: 500 11px Poppins, system-ui; color: var(--text-2); border-radius: 999px; padding: 4px 9px; background: var(--surface-2); border: 1px solid var(--border); }
  .clear { border: 0; background: none; color: var(--text-3); display: grid; place-items: center; width: 30px; height: 30px; border-radius: 50%; }
  .clear:hover { background: var(--surface-2); color: var(--text); }
  .round { position: relative; flex: none; width: 44px; height: 44px; display: grid; place-items: center; border: 1px solid var(--border); border-radius: 50%; background: var(--surface); color: var(--text); transition: background-color 0.15s ease-out; }
  .round:hover { background: var(--surface-2); }
  .pip { position: absolute; top: -2px; right: -2px; min-width: 18px; height: 18px; padding: 0 5px; border-radius: 999px; background: var(--alert-bg); color: var(--on-alert); font-size: var(--fs-xs); font-weight: 600; display: grid; place-items: center; box-shadow: 0 0 0 2px var(--surface); }
  .who-btn { overflow: hidden; padding: 0; background: var(--accent); color: var(--on-accent); font-size: var(--fs-sm); font-weight: 600; box-shadow: inset 0 0 0 1.5px var(--text); }

  /* ── large title ── */
  .intro { padding: 26px 6px 20px; display: grid; gap: 2px; }
  .intro h1 { font-size: var(--fs-3xl); font-weight: 700; letter-spacing: -0.035em; line-height: 1.12; }
  .lede { color: var(--text-2); font-size: var(--fs-md); }
  .search.phone { display: none; }
  .sem { justify-self: start; margin-top: 12px; }
  .content { min-width: 0; }
  .full { padding: 12px 18px; margin-bottom: 16px; }

  /* ── phone tab bar and sheet ── */
  .tabs { display: none; }
  .scrim { position: fixed; inset: 0; z-index: 40; border: 0; background: var(--scrim); }
  .sheet { position: fixed; z-index: 41; left: 8px; right: 8px; bottom: calc(8px + env(safe-area-inset-bottom)); display: grid; gap: 2px; padding: 8px 12px 12px; max-height: calc(100dvh - 80px); overflow-y: auto; }
  .sheet .item[aria-current='page'] { color: var(--text); background: var(--surface-3); }
  .sheet-head { display: flex; align-items: center; justify-content: space-between; padding: 4px 4px 8px 12px; font-size: var(--fs-md); }
  .x { width: 44px; height: 44px; display: grid; place-items: center; border: 0; border-radius: 50%; background: var(--surface-2); color: var(--text-2); }
  .x:hover { color: var(--text); }

  @media (max-width: 960px) {
    .app { grid-template-columns: minmax(0, 1fr); padding: 0 12px calc(104px + env(safe-area-inset-bottom)); gap: 0; }
    .side { display: none; }
    .main { padding-bottom: 0; }
    /* the header appears only once the large title has scrolled away */
    .bar { top: 8px; height: 52px; margin-top: 8px; padding: 0 16px; justify-content: center; opacity: 0; pointer-events: none; transition: opacity 0.2s ease-out; }
    .bar.scrolled { opacity: 1; pointer-events: auto; }
    .bar .search, .bar .round { display: none; }
    .ctitle { margin: 0; }
    .intro { padding: 12px 4px 18px; }
    .intro h1 { font-size: var(--fs-2xl); }
    .search.phone { display: flex; width: auto; margin-top: 12px; }
    .tabs { position: fixed; z-index: 30; left: 12px; right: 12px; bottom: calc(12px + env(safe-area-inset-bottom)); display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); height: 66px; padding: 5px; border-radius: 999px; }
    .tab { position: relative; z-index: 1; display: grid; place-items: center; align-content: center; gap: 2px; border: 0; border-radius: 999px; background: none; color: var(--text-2); font-size: var(--fs-xs); font-weight: 500; }
    .tab[aria-current='page'], .tab.on { color: var(--on-ink); font-weight: 600; }
    .tab[aria-current='page'] :global(svg), .tab.on :global(svg) { color: var(--accent); }
    .pill { position: absolute; top: 0; left: 0; z-index: 0; border-radius: 999px; opacity: 0; background: var(--ink); box-shadow: var(--shadow); }
    .badge-dot { position: absolute; top: 4px; left: calc(50% + 6px); min-width: 18px; height: 18px; padding: 0 5px; border-radius: 999px; background: var(--alert-bg); color: var(--on-alert); font-size: var(--fs-xs); font-weight: 600; display: grid; place-items: center; }
  }

  @media print { .side, .bar, .tabs, .intro, .full { display: none !important; } .app, .main { display: block; padding: 0; min-height: 0; } }
</style>
