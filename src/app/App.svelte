<script lang="ts">
  import { onMount } from 'svelte';
  import Icon from './Icon.svelte';
  import { ui, type Page } from './ui.svelte';
  import { rec, connect } from './records/state.svelte';
  import { attendanceSummary, round } from '../core/records/calc';
  import { settings } from './records/state.svelte';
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
    const key = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); search.focus(); } };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  });

  const nav: { group: string; items: { id: Page; label: string; icon: string; soon?: boolean }[] }[] = [
    { group: 'Workspace', items: [
      { id: 'overview', label: 'Overview', icon: 'grid' },
      { id: 'marks', label: 'Marks', icon: 'marks' },
      { id: 'attendance', label: 'Attendance', icon: 'check' },
      { id: 'gpa', label: 'GPA', icon: 'chart' }
    ] },
    { group: 'Schedule', items: [
      { id: 'timetable', label: 'Timetable', icon: 'clock', soon: true },
      { id: 'exams', label: 'Date sheet', icon: 'exam', soon: true }
    ] }
  ];

  const HEAD: Record<Page, [string, string]> = {
    overview: ['Semester Overview', 'Marks, attendance and grades from Flex in one place. Saved on this device, open even when Flex is down.'],
    marks: ['Marks', 'Every assessment, the class average, and what you need for your target grade.'],
    attendance: ['Attendance', 'How many more classes you can miss, course by course.'],
    gpa: ['GPA', 'Your transcript, and a what-if calculator for this semester.'],
    timetable: ['Timetable', 'Your weekly classes with clash warnings, updated automatically.'],
    exams: ['Date sheet', 'Your exam dates, matched to your program.'],
    updates: ['Updates', 'Marks posted or changed on Flex since you last looked.'],
    settings: ['Settings', 'Attendance limit, target grade and your saved data.'],
    help: ['Help', 'How to install the Flex Saver extension and use the app on your phone.']
  };

  const initials = $derived((rec.store?.student.rollNo || 'Me').replace('-', '').slice(0, 3));
  const isLab = (code: string, title: string) => /^(CL|EL|DL|SL)/.test(code) || /\blab\b/i.test(title);
</script>

<div class="page"><div class="stage">
  {#if ui.menuOpen}<button class="scrim" aria-label="Close menu" onclick={() => (ui.menuOpen = false)}></button>{/if}
  <aside class="side" class:open={ui.menuOpen}>
    <button class="brand" onclick={() => ui.go('overview')}>
      <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h9M8.5 5v14M12 11h8M16 11v8" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" fill="none" /></svg>
      TT Maker
    </button>

    {#each nav as g}
      <div class="group">{g.group}</div>
      {#each g.items as it}
        <button class="nav" aria-current={ui.page === it.id ? 'page' : undefined} onclick={() => ui.go(it.id)}>
          <Icon name={it.icon} /> {it.label} {#if it.soon}<span class="soon">soon</span>{/if}
        </button>
      {/each}
      <hr />
    {/each}

    {#if ui.courses.length}
      <div class="group">Courses</div>
      <div class="courses">
        {#each ui.courses as c (c.code)}
          {@const a = c.attendance ? attendanceSummary(c.attendance, settings.attendance / 100) : null}
          <button class="course" title="{c.title} ({c.code})" onclick={() => ui.go('marks', c.code)}>
            <span class="tile" class:lab={isLab(c.code, c.title)}><Icon name={isLab(c.code, c.title) ? 'lab' : 'book'} size={14} /></span>
            <span class="cn">{c.title}</span>
            {#if a}<span class="pct" class:amber={!a.belowThreshold && a.canMiss < 2} class:coral={a.belowThreshold}>{round(a.percent, 0)}%</span>{/if}
          </button>
        {/each}
      </div>
      <hr />
    {/if}

    <div class="group">Desk</div>
    <button class="nav" aria-current={ui.page === 'updates' ? 'page' : undefined} onclick={() => ui.go('updates')}>
      <Icon name="bell" /> Updates {#if rec.changes.length}<span class="badge">{rec.changes.length}</span>{/if}
    </button>
    <div class="group">Account</div>
    <button class="nav" aria-current={ui.page === 'settings' ? 'page' : undefined} onclick={() => ui.go('settings')}><Icon name="settings" /> Settings</button>
    <button class="nav" aria-current={ui.page === 'help' ? 'page' : undefined} onclick={() => ui.go('help')}><Icon name="help" /> Help</button>

    <button class="me" onclick={() => ui.go('settings')}>
      <span class="avatar">{initials}</span>
      <span class="ct"><b>{rec.store?.student.rollNo || 'Your records'}</b><span class="mute small">{rec.extension ? 'Flex Saver connected' : 'Saved on this device'}</span></span>
      <Icon name="chevrons" size={16} />
    </button>
  </aside>

  <main class="panel">
    <div class="top">
      <button class="menu" aria-label="Open menu" onclick={() => (ui.menuOpen = true)}><Icon name="menu" /></button>
      <label class="search">
        <Icon name="search" />
        <input bind:this={search} bind:value={ui.query} placeholder="Search courses by code, name or section" aria-label="Search courses" />
        <kbd>⌘K</kbd>
      </label>
    </div>

    <header class="head">
      <h1>{HEAD[ui.page][0]}</h1>
      <p class="mute">{HEAD[ui.page][1]}</p>
    </header>

    {#if ui.page === 'overview'}<Overview />
    {:else if ui.page === 'marks'}<MarksView />
    {:else if ui.page === 'attendance'}<AttendanceView />
    {:else if ui.page === 'gpa'}<GpaView />
    {:else if ui.page === 'updates'}<Updates />
    {:else if ui.page === 'settings'}<Settings />
    {:else if ui.page === 'help'}<Help />
    {:else}
      <div class="card soonCard">
        <b>Coming next</b>
        <p class="mute">The timetable and date sheet from the prototype are being moved here: they'll update automatically from the official files, warn about clashes, and match lab exams to your program.</p>
      </div>
    {/if}
  </main>
</div></div>

<style>
  /* One glass frame holds both columns; the white panel sits inset inside it. */
  .page { padding: 28px; min-height: 100vh; }
  .stage {
    display: grid; grid-template-columns: 264px minmax(0, 1fr); align-items: start;
    max-width: 1360px; margin: 0 auto; padding: 12px; min-height: calc(100vh - 56px);
    background: var(--side); backdrop-filter: blur(18px); -webkit-backdrop-filter: blur(18px);
    border: 1px solid rgba(255, 255, 255, 0.75); border-radius: 34px;
    box-shadow: 0 20px 60px rgba(22, 39, 28, 0.12);
  }
  .side {
    padding: 14px 10px 6px 6px; display: flex; flex-direction: column; gap: 2px;
    position: sticky; top: 40px; max-height: calc(100vh - 80px); overflow-y: auto; scrollbar-width: thin; scrollbar-color: rgba(22, 39, 28, 0.15) transparent;
  }
  .brand { display: flex; align-items: center; gap: 8px; border: 0; background: none; font-size: 21px; font-weight: 700; letter-spacing: -0.03em; padding: 4px 8px 14px; color: var(--green-900); }
  .brand:hover { background: none; }
  .group { font-size: 12.5px; font-weight: 600; color: var(--mute); padding: 8px 10px 3px; }
  hr { border: 0; border-top: 1px solid rgba(22, 39, 28, 0.08); margin: 8px 8px; width: auto; }
  .nav { display: flex; align-items: center; gap: 12px; width: 100%; text-align: left; border: 1px solid transparent; background: none; border-radius: 14px; padding: 8px 12px; font-weight: 600; color: #34463a; }
  .nav:hover { background: rgba(255, 255, 255, 0.55); border-color: transparent; }
  .nav[aria-current='page'] { background: #fff; color: var(--ink); box-shadow: 0 2px 10px rgba(22, 39, 28, 0.08); }
  .nav :global(svg) { color: var(--green-700); flex: none; }
  .nav .badge { margin-left: auto; }
  .soon { margin-left: auto; font-size: 11px; color: var(--mute); background: rgba(255, 255, 255, 0.7); border-radius: 999px; padding: 1px 8px; }
  .courses { display: grid; grid-template-columns: minmax(0, 1fr); gap: 2px; }
  .course { display: flex; align-items: center; gap: 10px; width: 100%; text-align: left; background: none; border: 1px solid transparent; border-radius: 12px; padding: 5px 8px; font-weight: 500; font-size: 14px; }
  .cn { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .pct { font-size: 12px; font-weight: 700; color: var(--green-700); }
  .pct.amber { color: var(--amber); } .pct.coral { color: var(--coral); }
  .course:hover { background: rgba(255, 255, 255, 0.55); border-color: transparent; }
  .tile { flex: none; width: 28px; height: 28px; display: grid; place-items: center; border-radius: 9px; background: #fff; color: var(--green-700); box-shadow: 0 1px 4px rgba(22, 39, 28, 0.08); }
  .tile.lab { background: var(--green-100); }
  .ct { display: grid; min-width: 0; }
  .ct b { font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size: 14px; }
  .me { margin-top: 12px; display: flex; align-items: center; gap: 10px; width: 100%; text-align: left; background: rgba(255, 255, 255, 0.75); border: 1px solid rgba(255, 255, 255, 0.9); border-radius: 18px; padding: 10px 12px; }
  .me :global(svg) { margin-left: auto; color: var(--mute); }
  .avatar { flex: none; width: 38px; height: 38px; border-radius: 50%; display: grid; place-items: center; background: var(--green-100); color: var(--green-900); font-weight: 700; font-size: 13px; }

  .panel { background: var(--panel); border: 1px solid rgba(255, 255, 255, 0.9); border-radius: 26px; box-shadow: var(--shadow); padding: 22px 30px 36px; min-width: 0; min-height: calc(100vh - 82px); }
  .top { display: flex; gap: 10px; align-items: center; }
  .menu { display: none; border-radius: 14px; padding: 9px; }
  .search { flex: 1; display: flex; align-items: center; gap: 10px; background: #fff; border: 1px solid var(--line); border-radius: 999px; padding: 4px 6px 4px 16px; color: var(--mute); box-shadow: 0 1px 2px rgba(22, 39, 28, 0.04); }
  .search input { flex: 1; border: 0; outline: 0; padding: 8px 0; background: none; min-width: 0; }
  kbd { font: 600 12px 'Manrope Variable', system-ui; background: var(--green-50); border: 1px solid var(--line); border-radius: 999px; padding: 5px 10px; color: var(--ink); }
  .head { margin: 26px 0 20px; }
  .head h1 { font-size: clamp(28px, 3.4vw, 38px); line-height: 1.05; }
  .head p { margin: 6px 0 0; }
  .soonCard p { margin: 6px 0 0; }

  @media (max-width: 900px) {
    .page { padding: 8px; }
    .stage { grid-template-columns: 1fr; padding: 6px; border-radius: 26px; }
    .panel { padding: 14px 16px 28px; border-radius: 22px; min-height: 0; }
    .menu { display: inline-grid; place-items: center; }
    kbd { display: none; }
    .side { position: fixed; z-index: 20; left: 0; top: 0; height: 100vh; max-height: none; width: 284px; padding: 18px 14px; border-radius: 0 22px 22px 0; transform: translateX(-105%); transition: transform .2s; background: rgba(236, 242, 233, 0.97); }
    .side.open { transform: none; }
    .scrim { position: fixed; inset: 0; z-index: 15; background: rgba(22, 39, 28, 0.25); border: 0; border-radius: 0; }
  }
</style>
