<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { gsap } from 'gsap';
  import Icon from '../Icon.svelte';
  import DashCards from './DashCards.svelte';
  import DegreePath from './DegreePath.svelte';
  import Help from './Help.svelte';
  import { afterCourse, degree } from '../../core/records/degree';
  import { ui, type Course } from '../ui.svelte';
  import { rec, settings } from './state.svelte';
  import { time, tt } from '../timetable/state.svelte';
  import { pressable } from '../motion';
  import { carousel } from '../carousel';
  import { GRADE_POINTS, ROUGH_SCALE, gradeOf, marksSummary, neededOnRemaining, sortSemesters, workOf, type MarksSummary } from '../../core/records/calc';
  import { clock, nextClass, shortDate, upcoming } from '../../core/timetable/plan';
  import { DAYS } from '../../core/timetable/types';
  import { fmt } from './status';

  const store = $derived(rec.store);
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  /* ── each course: its marks, and the one thing that needs attention ── */
  interface Item { kind: string; no: string; name: string; short: string; got: number; total: number; pct: number }
  interface Note { tone: 'good' | 'warn' | 'bad' | 'new' | 'none'; word: string; text: string }
  interface Row { c: Course; s: MarksSummary; done: boolean; grade: string; items: Item[]; note: Note }

  /** Axis label: Quiz 1 -> Q1, Lab Task 3 -> LT3. The full name is in the tooltip and the label. */
  function short(kind: string, no: string): string {
    if (/^final/i.test(kind)) return 'Final' + no;
    if (/^mid/i.test(kind)) return 'Mid' + no;
    return kind.split(/[\s-]+/).filter(Boolean).map(w => w[0].toUpperCase()).join('') + no;
  }
  /** Items of one kind sit together: every quiz, every assignment. */
  function groupItems(items: Item[]): { kind: string; items: Item[] }[] {
    const by = new Map<string, Item[]>();
    for (const it of items) by.set(it.kind.toLowerCase(), [...(by.get(it.kind.toLowerCase()) ?? []), it]);
    return [...by.values()].map(items => ({ kind: items[0].kind, items }));
  }
  function kindName(kind: string, n: number): string {
    const k = kind[0].toUpperCase() + kind.slice(1).toLowerCase();
    return n < 2 || /s$/i.test(k) ? k : /quiz$/i.test(k) ? k + 'zes' : k + 's';
  }
  const goalAt = $derived(ROUGH_SCALE.find(([g]) => g === settings.target)?.[1] ?? 75);
  /** One line per course: the thing the student should know first. */
  function noteFor(c: Course, s: MarksSummary, fresh: string[]): Note {
    if (fresh.length) return { tone: 'new', word: 'New', text: fresh[0] + (fresh.length > 1 ? `, and ${fresh.length - 1} more` : '') };
    if (s.finalGrade) return { tone: 'none', word: 'Result', text: [c.marks.finalPercent !== null ? `${s.finalGrade} with ${fmt(c.marks.finalPercent)}%` : s.finalGrade, c.marks.status.toLowerCase()].filter(Boolean).join(', ') };
    const n = s.covered ? neededOnRemaining(s, goalAt) : null;
    if (n !== null && n > 100) return { tone: 'bad', word: 'Out of reach', text: `${settings.target} needs more than all the marks left` };
    if (n !== null && n > 85) return { tone: 'warn', word: 'Close', text: `${settings.target} needs ${fmt(n, 0)}% of the marks left` };
    if (s.covered) return { tone: 'good', word: 'On track', text: n !== null && n <= 0 ? `${settings.target} is already secured` : `${settings.target} needs ${fmt(n, 0)}% of the marks left` };
    return { tone: 'none', word: 'No result', text: 'Add your quiz and exam scores as you get them' };
  }
  const current = $derived(ui.semester === ui.semesters[0]);

  const all = $derived(ui.courses.map((c): Row => {
    const s = marksSummary(c.marks);
    const fresh = rec.changes.filter(ch => ch.startsWith(c.code + ' ')).map(ch => ch.slice(c.code.length + 1));
    const items = c.marks.assessments.filter(x => x.obtained !== null && x.total).map((x): Item => {
      const { kind, no } = workOf(x.name);
      return { kind, no, name: x.name, short: short(kind, no), got: x.obtained!, total: x.total!, pct: (x.obtained! / x.total!) * 100 };
    });
    const g = gradeOf(s);
    return { c, s, done: s.finalGrade !== null, grade: g ? (g.final ? '' : '~') + g.grade : '–', items: groupItems(items).flatMap(g => g.items), note: noteFor(c, s, fresh) };
  }));
  const rows = $derived.by(() => { const keep = new Set(ui.shown.map(c => c.code)); return all.filter(r => keep.has(r.c.code)); });

  /* ── the course in focus: the most urgent one first, then wherever the student moves the carousel ── */
  const urgency = (r: Row) => ({ bad: 0, new: 1, warn: 2, good: 3, none: 4 })[r.note.tone];
  const key = $derived(ui.semester + rows.map(r => r.c.code).join(','));
  let at = $derived.by(() => { void key; return untrack(() => rows.reduce((b, r, i) => (urgency(r) < urgency(rows[b]) ? i : b), 0)); });
  const cur = $derived(rows[Math.min(at, rows.length - 1)] ?? null);
  let stage = $state<HTMLElement>();
  let said = $state('');
  // the carousel loops with 4 or more courses (carousel.ts), so the buttons and keys go round with it
  const loops = $derived(rows.length >= 4);
  const move = (i: number) => (loops ? (i + rows.length) % rows.length : Math.max(0, Math.min(rows.length - 1, i)));
  function nudge(d: number) {
    const i = move(at + d);
    if (i === at) return;
    at = i;
    said = `${rows[i].c.title}, ${i + 1} of ${rows.length}`;
  }
  function key_(e: KeyboardEvent, i: number) {
    const k = e.key;
    const to = k === 'ArrowDown' || k === 'ArrowRight' ? i + 1 : k === 'ArrowUp' || k === 'ArrowLeft' ? i - 1 : k === 'Home' ? 0 : k === 'End' ? rows.length - 1 : null;
    if (to === null) return;
    e.preventDefault();
    at = k === 'Home' || k === 'End' ? to : move(to);
    stage?.querySelectorAll<HTMLElement>('[role="option"]')[at]?.focus({ preventScroll: true });
  }

  /* ── marks chart: one hatched bar per graded item; the newest is solid until another is pointed at ── */
  let hover = $state<number | null>(null);
  $effect(() => { void cur?.c.code; hover = null; });
  const pick = $derived.by(() => {
    const items = cur?.items ?? [];
    if (hover !== null && hover < items.length) return hover;
    return items.length - 1;
  });
  const groups = $derived.by(() => {
    let i = 0;
    return groupItems(cur?.items ?? []).map(g => ({ name: kindName(g.kind, g.items.length), items: g.items.map(it => ({ it, i: i++, no: it.no })) }));
  });
  // with many kinds of work the names no longer fit side by side: the bars then carry A1, Q1 and the gaps stay
  const named = $derived(groups.reduce((w, g) => w + Math.max(g.name.length * 6.6, g.items.length * 14) + 18, -18) <= 285);
  // the tooltip keeps to the band above the bars, over its bar and never past the panel's edges
  let tipX = $state(0);
  $effect(() => {
    void groups; void named;
    const i = pick;
    tick().then(() => {
      const bar = plot?.querySelectorAll<HTMLElement>('.bar')[i], bars = bar?.offsetParent as HTMLElement | null;
      if (bar && bars) tipX = ((bar.offsetLeft + bar.offsetWidth / 2) / bars.offsetWidth) * 100;
    });
  });
  function barKey(e: KeyboardEvent, i: number) {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step || !cur) return;
    e.preventDefault();
    const n = (i + step + cur.items.length) % cur.items.length;
    plot?.querySelectorAll<HTMLButtonElement>('.bar')[n]?.focus();
  }
  const goal = $derived.by(() => {
    const s = cur?.s;
    if (!s || cur!.done) return null;
    const need = neededOnRemaining(s, goalAt), label = `${settings.target} needs`;
    if (need === null) return { label: 'Rough grade', value: cur!.grade, sub: '' };
    if (need <= 0) return { label, value: 'Secured', sub: '' };
    if (need > 100) return { label, value: 'Out of reach', sub: '' };
    return { label, value: `${fmt(need, 0)}%`, sub: 'on the rest' };
  });
  /** With no scores inside the course, its result is drawn beside the semester's other results. */
  const results = $derived(rows.flatMap((r, i) => (r.s.percentSoFar === null ? [] : [{ i, code: r.c.code, title: r.c.title, pct: Math.min(100, r.s.percentSoFar), grade: r.grade }])));

  /* ── results of one semester: the one chosen above, else the slider's own, else the latest there is ── */
  let picked = $state('');
  $effect(() => { void ui.semester; picked = ''; });
  const sems = $derived(sortSemesters(Object.values(store?.transcript ?? {})));
  const shownSem = $derived(sems.find(s => s.semester === picked) ?? sems.find(s => s.semester === ui.semester) ?? sems.at(-1) ?? null);
  const list = $derived([...(shownSem?.courses ?? [])].sort((a, b) => (GRADE_POINTS[b.grade] ?? -1) - (GRADE_POINTS[a.grade] ?? -1) || (b.percent ?? 0) - (a.percent ?? 0)));
  const labs = $derived(new Set(list.filter(r => /L$/i.test(r.code) && list.some(o => o !== r && o.title === r.title)).map(r => r.code)));

  /* ── one quiet line for the schedule ── */
  const paper = $derived(upcoming(tt.exams, time.now)[0] ?? null);
  const lesson = $derived(nextClass(tt.courses, time.now));

  /* ── before any score is in: what each grade in this course would do to the CGPA ── */
  const deg = $derived(degree(rec.rollNo, Object.values(store?.transcript ?? {}), Object.values(store?.marks ?? {})));
  const cgNow = $derived(deg.counted ? deg.points / deg.counted : null);
  const impact = $derived.by(() => {
    const cr = cur?.c.marks.credits;
    if (!cur || !current || cur.s.percentSoFar !== null || !cr || cgNow === null) return null;
    const list = afterCourse(deg, cr, ['A', 'A-', 'B+', 'B', 'B-', 'C+']), lo = list.at(-1)!.cgpa, hi = list[0].cgpa;
    return list.map(x => ({ ...x, h: 26 + ((x.cgpa - lo) / Math.max(1e-9, hi - lo)) * 74 }));
  });
  let guess = $state(0);
  $effect(() => { void cur?.c.code; guess = 0; });
  /* ── change: when another course comes into focus, GSAP carries the number and the bars over to it ── */
  const shown = $state({ marks: 0 });
  let plot = $state<HTMLElement>(), board = $state<HTMLElement>();
  let painted = false;
  $effect(() => {
    const r = cur;
    if (!r) return;
    const m = r.s.percentSoFar ?? 0;
    untrack(() => tick().then(() => morph(m)));
  });
  function morph(m: number) {
    const first = !painted;
    painted = true;
    const t = (s: number) => (first || still.matches ? 0 : s); // nothing moves on load
    gsap.to(shown, { marks: m, duration: t(0.5), ease: 'power2.out', overwrite: true });
    if (plot) {
      gsap.to(plot.querySelectorAll('.fill'), { height: (_, el: HTMLElement) => `${Math.max(3, Number(el.dataset.v))}%`, duration: t(0.45), stagger: t(0.03), ease: 'power3.out', overwrite: true });
    }
    if (board) gsap.fromTo(board.querySelectorAll('.who'), { opacity: 0, y: 4 }, { opacity: 1, y: 0, duration: t(0.25), ease: 'power2.out', overwrite: true });
  }

  /* on wide screens the board fills the window below the title, so the carousel has a fixed stage */
  $effect(() => {
    if (!board) return;
    const el = board;
    const fit = () => {
      const z = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--zoom')) || 1;
      el.style.setProperty('--above', `${Math.round((el.getBoundingClientRect().top + scrollY) / z + 40)}px`);
    };
    fit();
    document.fonts.ready.then(fit);
    addEventListener('resize', fit);
    return () => removeEventListener('resize', fit);
  });

  const pct = (x: number | null | undefined) => (x == null ? '–' : fmt(x, 0) + '%');
</script>

{#if !store || !store.updatedAt}
  <Help />
{:else}
  <DegreePath chosen={shownSem?.semester ?? ''} onchoose={n => (picked = n)} />
  <div class="ov" bind:this={board}>
    <div class="grid">
      <!-- the course that glides into the middle is the one both side panels show -->
      <section class="mid" aria-labelledby="cs-h">
        <header class="mhead">
          <h2 id="cs-h">Courses</h2>
          {#if ui.semesters.length > 1}
            <select value={ui.semester} onchange={e => (ui.chosenSemester = e.currentTarget.value)} aria-label="Semester">{#each ui.semesters as s}<option value={s}>{s}</option>{/each}</select>
          {:else}<span class="sem">{ui.semester}</span>{/if}
          {#if rows.length > 1}
            <span class="pos num" aria-hidden="true">{Math.min(at, rows.length - 1) + 1} of {rows.length}</span>
            <button class="round" use:pressable aria-label="Previous course" aria-disabled={!loops && at === 0} onclick={() => nudge(-1)}><span class="turn"><Icon name="up" size={17} /></span></button>
            <button class="round" use:pressable aria-label="Next course" aria-disabled={!loops && at >= rows.length - 1} onclick={() => nudge(1)}><span class="turn"><Icon name="dn" size={17} /></span></button>
          {/if}
          <span class="sr" aria-live="polite">{said}</span>
        </header>
        {#if rows.length}
          <div class="viewport">
            <div class="stage" role="listbox" aria-labelledby="cs-h" bind:this={stage}
              use:carousel={{ at, key, onpick: (i: number) => (at = i) }}>
              {#each rows as r, i (r.c.code)}
                <div class="course" data-slide role="option" aria-selected={i === at} tabindex={i === at ? 0 : -1}
                  aria-label="{r.c.title}, {r.c.code}. Marks {pct(r.s.percentSoFar)}, {r.c.marks.credits ?? 'unknown'} credit hours. {r.note.word}: {r.note.text}"
                  onclick={() => (at = i)} onkeydown={e => key_(e, i)}>
                  <div class="ctop">
                    <span class="code">{r.c.code}</span>
                    {#if r.c.section}<span class="sec">Section {r.c.section}</span>{/if}
                  </div>
                  <h3>{r.c.title}</h3>
                  <dl class="cells">
                    <div><dt>Marks</dt><dd class="num">{pct(r.s.percentSoFar)}</dd></div>
                    <div><dt>Credit hours</dt><dd class="num">{r.c.marks.credits ?? '–'}</dd></div>
                    {#if r.done}<div><dt>Grade</dt><dd>{r.grade}</dd></div>{:else}<div><dt>Graded</dt><dd class="num">{fmt(r.s.covered, 0)} of 100</dd></div>{/if}
                  </dl>
                  <p class="note"><b class="state {r.note.tone}">{r.note.word}.</b> {r.note.text}</p>
                </div>
              {/each}
            </div>
          </div>
        {:else}
          <p class="empty">{ui.query ? `No course matches “${ui.query}”.` : `No courses for ${ui.semester || 'this semester'} yet. Sign in to the LMS with the extension and they appear here.`}</p>
        {/if}
      </section>

      {#if cur}
        <!-- marks for the course in focus -->
        <section class="panel marks" aria-labelledby="mk-h">
          <header class="phead">
            <h2 id="mk-h">{impact ? 'If you get' : 'Marks'}</h2>
            <p class="who">{cur.c.code}</p>
            <button class="round" use:pressable onclick={() => ui.go('marks', cur.c.code)} aria-label="Open {cur.c.title} marks"><Icon name="open" size={17} /></button>
          </header>
          {#if cur.items.length}
            <div class="plot" bind:this={plot} role="group" aria-label="Your score on each graded item of {cur.c.title}. Use the arrow keys to move between items.">
              <div class="bars" class:named>
                {#each groups as g}
                  <div class="kind" style="--n:{g.items.length}" role="group" aria-label={g.name}>
                    <div class="set">
                      {#each g.items as { it, i, no }}
                        <button class="bar" class:on={i === pick} tabindex={i === pick ? 0 : -1} use:pressable={0.96}
                          onpointerenter={() => (hover = i)} onpointerleave={() => (hover = null)} onfocus={() => (hover = i)} onblur={() => (hover = null)}
                          onkeydown={e => barKey(e, i)} onclick={() => ui.go('marks', cur.c.code)}
                          aria-label="{it.name}: {fmt(it.got)} of {fmt(it.total)}. Open marks.">
                          <span class="fill" data-v={it.pct}></span>
                          <span class="x">{named ? no : it.short}</span>
                        </button>
                      {/each}
                    </div>
                    {#if named}<span class="kname" aria-hidden="true">{g.name}</span>{/if}
                  </div>
                {/each}
              </div>
              {#if cur.items[pick]}
                {@const it = cur.items[pick]}
                <p class="tip" style="left:{tipX}%; transform:translateX(-{tipX}%)" aria-hidden="true">
                  <b>{it.name}</b>
                  <span class="num">{fmt(it.got)} / {fmt(it.total)}</span>
                </p>
              {/if}
            </div>
          {:else if cur.s.percentSoFar !== null}
            <div class="plot" bind:this={plot} role="group" aria-label="Results in {ui.semester}. Choose a bar to see that course.">
              <div class="bars"><div class="kind all" style="--n:{results.length}"><div class="set">
                {#each results as r}
                  <button class="bar" class:on={r.i === at} aria-pressed={r.i === at} use:pressable={0.96} onclick={() => (at = r.i)} aria-label="{r.title}: {fmt(r.pct)}%, grade {r.grade}">
                    <span class="fill" data-v={r.pct}></span><span class="x">{r.code.split('-').at(-1)}</span>
                  </button>
                {/each}
              </div></div></div>
              <p class="tip plain">{ui.semester} results</p>
            </div>
          {/if}
          {#if cur.s.percentSoFar !== null}
            <div class="big">
              <b class="num">{fmt(shown.marks, 0)}%</b>
              {#if cur.done}<p class="than"><b class="state">Grade {cur.grade}</b>{cur.c.marks.status || 'on the LMS'}</p>
              {:else}<p class="than">of the work<br>graded so far</p>{/if}
            </div>
            <div class="base">
            <dl class="cells">
              {#if cur.done}<div><dt>Credit hours</dt><dd class="num">{cur.c.marks.credits ?? '–'}</dd></div><div><dt>Result</dt><dd>{cur.c.marks.status || 'Final'}</dd></div>
              {:else}<div><dt>Your marks</dt><dd class="num">{fmt(cur.s.earned)} of {fmt(cur.s.covered, 0)}</dd></div>
              {#if goal}<div><dt>{goal.label}</dt><dd class="num">{goal.value}{#if goal.sub}<span class="sub">{goal.sub}</span>{/if}</dd></div>{/if}{/if}
            </dl>
            </div>
          {:else if impact}
            <div class="ifs" role="radiogroup" aria-label="Your CGPA after {cur.c.title}, for each grade">
              {#each impact as x, i}
                <button role="radio" aria-checked={i === guess} tabindex={i === guess ? 0 : -1} aria-label="{x.grade}: CGPA {x.cgpa.toFixed(3)}" onclick={() => (guess = i)} onpointerenter={() => (guess = i)}
                  onkeydown={e => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { e.preventDefault(); guess = (i + d + impact.length) % impact.length; (e.currentTarget.parentElement?.children[guess] as HTMLElement)?.focus(); } }}>
                  <span class="col"><span class="if" style="height:{x.h}%"><b class="num">{x.cgpa.toFixed(3)}</b></span></span><span class="gr">{x.grade}</span>
                </button>
              {/each}
            </div>
            <p class="than"><span><b class="state">{impact[guess].grade}</b> takes your CGPA from {cgNow!.toFixed(3)} to <b class="state num">{impact[guess].cgpa.toFixed(3)}</b></span></p>
            <div class="base"><p class="small muted">Add your quiz and exam scores, and this shows your marks and what you need in the final.</p><button class="btn act" onclick={() => ui.go('marks', cur.c.code)}>Add scores</button></div>
          {:else}
            <p class="empty">No result for {cur.c.code} yet. The LMS shows students only the final result, so add your quiz and exam scores yourself to see where you stand.</p>
            <button class="btn act" onclick={() => ui.go('marks', cur.c.code)}>Add scores</button>
          {/if}
        </section>

        <!-- a semester's results; the course in focus is picked out when it is one of them -->
        <section class="panel res" aria-labelledby="rs-h">
          <header class="phead"><h2 id="rs-h">Results</h2><p>{shownSem?.semester ?? ''}</p>
            {#if shownSem}<button class="round" use:pressable onclick={() => { ui.chosenSemester = shownSem.semester; ui.go('marks'); }} aria-label="Open {shownSem.semester} marks"><Icon name="open" size={17} /></button>{/if}</header>
          {#if shownSem}
            <ul class:few={list.length < 9}>
              {#each list as r (r.code)}
                <li class:on={shownSem.semester === ui.semester && r.code === cur.c.code}><span>{r.title}{#if labs.has(r.code)}<small>&nbsp;lab</small>{/if}</span><span class="num p">{r.percent === null ? '' : Math.round(r.percent) + '%'}</span><b>{r.grade}</b></li>
              {/each}
            </ul>
          {:else}<p class="empty">Your results are listed here once the LMS has them.</p>{/if}
        </section>
      {/if}
    </div>
  </div>

  <DashCards />

  <p class="quiet">
    <button onclick={() => ui.go('exams')}>Next paper <b>{paper ? `${shortDate(paper.date)}, ${paper.title || paper.code}` : 'add your date sheet'}</b></button>
    <button onclick={() => ui.go('timetable')}>Next class <b>{lesson ? `${lesson.now ? `now, until ${clock(lesson.meeting.end)}` : `${lesson.inDays === 0 ? 'today' : lesson.inDays === 1 ? 'tomorrow' : DAYS[lesson.meeting.day]}, ${clock(lesson.meeting.start)}`}, ${lesson.meeting.course.title}` : 'add your timetable'}</b></button>
  </p>
{/if}

<style>
  /* ── layout: phones stack the carousel (a row you swipe) over the two panels; wide screens put it between them ── */
  .ov { container-type: inline-size; --fold: clamp(520px, calc(100dvh / var(--zoom, 1) - var(--above, 220px)), 600px); }
  .grid { display: grid; gap: 16px; grid-template-columns: minmax(0, 1fr); grid-template-areas: 'mid' 'marks' 'res'; }
  .mid { grid-area: mid; display: flex; flex-direction: column; gap: 4px; min-width: 0; }
  .marks { grid-area: marks; } .res { grid-area: res; }
  h2 { font-size: var(--fs-lg); font-weight: 600; letter-spacing: -0.02em; }
  .empty { color: var(--text-2); padding: 8px 4px; }
  .round { flex: none; width: max(40px, var(--hit)); height: max(40px, var(--hit)); display: grid; place-items: center; border: 1px solid var(--border); border-radius: 50%; background: var(--btn-bg); color: var(--text); transition: background-color 0.15s ease-out; }
  .round:hover { background: var(--btn-hover); }
  .round[aria-disabled='true'] { opacity: 0.4; cursor: default; }
  .round[aria-disabled='true']:hover { background: var(--btn-bg); }

  /* figures in a row, split by hairlines rather than boxed */
  .cells { display: flex; margin: 0; }
  .cells > div { flex: 1 1 auto; display: grid; align-content: start; gap: 2px; min-width: 0; padding: 0 14px; }
  .cells > div:first-child { padding-left: 0; }
  .cells > div + div { border-left: 1px solid var(--border); }
  .cells dt { font-size: var(--fs-sm); color: var(--text-3); white-space: nowrap; }
  .cells .sub { display: block; font-size: var(--fs-sm); font-weight: 400; letter-spacing: 0; color: var(--text-3); }
  .cells dd { margin: 0; font-size: var(--fs-md); font-weight: 600; letter-spacing: -0.01em; line-height: 1.35; white-space: nowrap; }

  /* before any score: a bar for each grade. They start partway up, so the small differences can be seen */
  .ifs { flex: 1; display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); min-height: 170px; margin-inline: -4px; }
  .ifs button { display: flex; flex-direction: column; gap: 6px; min-width: 0; padding: 24px 4px 0; border: 0; border-radius: var(--r); background: none; }
  .col { flex: 1; display: flex; align-items: flex-end; }
  .if { position: relative; width: 100%; border-radius: var(--r); box-shadow: inset 0 0 0 1px var(--hatch); background: repeating-linear-gradient(135deg, var(--hatch) 0 1px, transparent 1px 7px); transition: height 0.3s ease-out; }
  [aria-checked='true'] .if { background: var(--text); box-shadow: none; }
  .if b { position: absolute; left: -8px; right: -8px; bottom: calc(100% + 3px); font-size: var(--fs-sm); text-align: center; letter-spacing: -0.02em; }
  .gr { font-weight: 600; text-align: center; color: var(--text-2); }
  [aria-checked='true'] .gr { color: var(--text); }
  .base .act { margin-top: 10px; }
  /* a semester's results */
  .res .phead p { margin-right: auto; color: var(--text-2); font-size: var(--fs-md); }
  .res ul { flex: 1; display: flex; flex-direction: column; justify-content: space-between; list-style: none; margin: -4px -10px -8px; padding: 0; }
  .res .few { justify-content: flex-start; gap: 8px; }
  .res li { display: grid; grid-template-columns: minmax(0, 1fr) auto 24px; gap: 10px; align-items: baseline; padding: 4px 10px; border-radius: var(--r-xs); line-height: 1.3; }
  .res li.on { background: var(--text); color: var(--surface); }
  .res small { font-size: inherit; color: var(--text-3); }
  .res .p { font-size: var(--fs-sm); color: var(--text-2); }
  .res .on :is(small, .p) { color: inherit; }
  .res li b { text-align: right; }
  .quiet { display: flex; flex-wrap: wrap; gap: 4px 32px; margin: 22px 4px 0; padding-top: 10px; border-top: 1px solid var(--border-strong); }
  .quiet button { min-height: var(--hit); padding: 0; border: 0; background: none; color: var(--text-2); text-align: left; }
  .quiet b { font-weight: 500; color: var(--text); }
  .quiet button:hover b { text-decoration: underline; text-underline-offset: 3px; }
  .act { align-self: start; }

  /* ── carousel ── */
  .mhead { display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 4px; }
  .sem { color: var(--text-2); margin-right: auto; padding-left: 4px; }
  .mhead select { margin-right: auto; }
  .pos { color: var(--text-3); font-size: var(--fs-sm); margin-right: 4px; white-space: nowrap; }
  @media (max-width: 480px) { .pos { display: none; } }
  @container (min-width: 960px) and (max-width: 1040px) { .pos { display: none; } }
  /* the arrows point the way the cards travel: sideways in a row, up and down in a column */
  .turn { display: grid; transform: rotate(-90deg); }
  .stage { --axis: x; --gap: 12px; position: relative; overflow: hidden; }
  .course { position: absolute; top: 12px; left: 50%; width: 84%; display: grid; gap: 14px; padding: var(--pad); border-radius: var(--r-lg); background: var(--surface); border: 1px solid var(--border); box-shadow: var(--shadow-sm); user-select: none; -webkit-user-select: none;
    transition: box-shadow 0.25s ease-out, border-color 0.25s ease-out, background-color 0.25s ease-out, color 0.25s ease-out; }
  .course[aria-selected='true'] { background: var(--inv); border-color: transparent; color: var(--inv-text); box-shadow: var(--shadow-card);
    --text: var(--inv-text); --text-2: var(--inv-text-2); --text-3: var(--inv-text-2); --border: var(--inv-line); --good: var(--inv-good); --warn: var(--inv-warn); --bad: var(--inv-bad); }
  /* the card in focus points at what it controls: down to the panels on a phone, out to both sides on a wide screen */
  .course::before, .course::after { content: ''; position: absolute; z-index: -1; width: 24px; height: 24px; border-radius: calc(var(--r-xs) / 2); background: var(--inv); rotate: 45deg; opacity: 0; transition: opacity 0.2s ease-out; }
  .course::after { left: calc(50% - 12px); bottom: -10px; }
  .course::before { display: none; }
  .course[aria-selected='true']::before, .course[aria-selected='true']::after { opacity: 1; }
  .course:not([aria-selected='true']):hover { border-color: var(--border-strong); }
  .course:focus-visible { outline-offset: 3px; }
  .ctop { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .code { font-size: var(--fs-md); font-weight: 600; }
  .sec { font-size: var(--fs-sm); color: var(--text-3); white-space: nowrap; }
  .course h3 { font-size: var(--fs-lg); font-weight: 600; letter-spacing: -0.02em; line-height: 1.3; }
  .note { padding-top: 14px; border-top: 1px solid var(--border); color: var(--text-2); line-height: 1.4; }
  .note .state.new { color: var(--text); }

  /* ── side panels ── */
  .panel { display: flex; flex-direction: column; gap: 14px; min-width: 0; padding: var(--pad); border-radius: var(--r-lg); background: var(--surface); border: 1px solid var(--border); box-shadow: var(--shadow-card); }
  /* the panel's name, then the course it shows (the code on the card in focus), then the way to the full page */
  .phead { display: flex; align-items: center; gap: 12px; min-height: 40px; }
  .who { margin: 0 auto 0 0; color: var(--text-2); font-size: var(--fs-md); }
  /* the figures behind the big number: a recessed foot across the panel, so the chart and the number are read first */
  .base { margin: 2px calc(var(--pad) * -1) calc(var(--pad) * -1); padding: 14px var(--pad) var(--pad); border-top: 1px solid var(--border); border-radius: 0 0 calc(var(--r-lg) - 1px) calc(var(--r-lg) - 1px); background: var(--surface-2); }
  /* with no chart or number above it, the foot still sits at the bottom of the panel */
  .panel > :not(.big) + .base { margin-top: auto; }
  .panel .cells > div { padding-inline: 10px; }
  .panel .cells > div:first-child { padding-left: 0; }
  .panel .cells > div:last-child { padding-right: 0; }
  .big { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 4px 12px; }
  .panel .big { margin-top: auto; }
  /* the one number a panel is about: big and close-set, as in the reference */
  .big > b { font-size: var(--fs-display); font-weight: 500; letter-spacing: -0.055em; line-height: 0.92; margin-left: -0.04em; }
  .than { display: grid; margin: 0; padding-bottom: 3px; line-height: 1.35; color: var(--text-2); }


  /* marks chart: hatched bars with rounded ends; the chosen one turns solid */
  .plot { position: relative; flex: 1 1 auto; min-height: 128px; }
  /* one group per kind of work: its bars stand on one line with its name under it, and a clear gap parts it from the next */
  .bars { position: absolute; inset: 34px 0 0; display: flex; gap: 24px; }
  .kind { flex: var(--n) 1 0; min-width: min-content; max-width: calc(var(--n) * 58px); display: flex; flex-direction: column; }
  .set { flex: 1; min-height: 0; display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 6px; padding-bottom: 20px; }
  .named .set { border-bottom: 1px solid var(--border-strong); }
  .kname { padding-top: 2px; font-size: var(--fs-xs); font-weight: 500; line-height: 16px; text-align: center; white-space: nowrap; color: var(--text-2); }
  .bar { position: relative; height: 100%; padding: 0; border: 0; border-radius: var(--r); background: none; cursor: pointer; }
  .bar::after { content: ''; position: absolute; inset: 0 -3px; }
  .bar:focus-visible { outline-offset: 3px; }
  .fill { position: absolute; left: 0; right: 0; bottom: 0; height: 0; border-radius: var(--r); box-shadow: inset 0 0 0 1px var(--hatch);
    background: repeating-linear-gradient(135deg, var(--hatch) 0 1px, transparent 1px 7px); transition: background-color 0.15s ease-out; }
  .bar:not(.on):hover .fill { box-shadow: inset 0 0 0 1.5px var(--text-3); }
  .bar.on .fill { background: var(--text); box-shadow: none; }
  .x { position: absolute; top: calc(100% + 2px); left: 50%; transform: translateX(-50%); font-size: var(--fs-xs); line-height: 16px; color: var(--text-3); white-space: nowrap; }
  .bar.on .x { color: var(--text); font-weight: 600; }
  .tip { position: absolute; z-index: 3; margin: 0; padding: 4px 10px; border-radius: var(--r); background: var(--tip-bg); color: var(--tip-text); font-size: var(--fs-xs); line-height: 1.5; text-align: left; white-space: nowrap; box-shadow: var(--shadow); pointer-events: none; }
  .plot > .tip { top: 0; display: flex; align-items: center; gap: 6px; }
  .tip b { font-weight: 600; }
  .tip span { color: var(--tip-text-2); }
  .plot > .tip.plain { left: 0; padding: 0; background: none; box-shadow: none; color: var(--text-2); font-size: var(--fs-sm); }

  @container (max-width: 639px) {
    .plot { flex: none; height: 220px; }
  }
  @container (min-width: 640px) {
    .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); grid-template-areas: 'mid mid' 'marks res'; }
    .course { width: min(56%, 440px); }
  }
  @container (min-width: 960px) {
    .grid { column-gap: 24px; grid-template-columns: minmax(0, 1fr) minmax(0, 1.04fr) minmax(0, 0.96fr); grid-template-areas: 'marks mid res'; grid-template-rows: var(--fold); }
    /* the chart gives way, so moving between courses never changes the board's height */
    .panel { min-height: 0; overflow-y: auto; }
    .marks .cells { min-height: 62px; }
    .mid { padding-top: calc(var(--pad) - 4px); }
    /* the cards melt into the page at the top and bottom of the scroll area: they fade out, and a light blur grows
       toward the edge. The fade ends before the card in focus */
    .viewport { --edge: min(84px, 17%); position: relative; flex: 1; min-height: 0; margin-inline: -20px; /* room for the pointers and the shadow */
      -webkit-mask-image: linear-gradient(transparent, #000 var(--edge), #000 calc(100% - var(--edge)), transparent);
      mask-image: linear-gradient(transparent, #000 var(--edge), #000 calc(100% - var(--edge)), transparent); }
    :global([data-glass='on']) .viewport::before, :global([data-glass='on']) .viewport::after { content: ''; position: absolute; z-index: 30; left: 0; right: 0; height: var(--edge); pointer-events: none;
      --soft: blur(min(calc(var(--glass-blur) * 0.35), 8px)); -webkit-backdrop-filter: var(--soft); backdrop-filter: var(--soft); }
    .viewport::before { top: 0; -webkit-mask-image: linear-gradient(#000 25%, transparent); mask-image: linear-gradient(#000 25%, transparent); }
    .viewport::after { bottom: 0; -webkit-mask-image: linear-gradient(transparent, #000 75%); mask-image: linear-gradient(transparent, #000 75%); }
    .stage { --axis: y; position: absolute; inset: 0; }
    .course { top: 50%; left: 22px; right: 22px; width: auto; }
    .course[aria-selected='true'] { box-shadow: var(--shadow-lift); }
    .course::before, .course::after { display: block; top: calc(50% - 12px); bottom: auto; }
    .course::before { left: -10px; } .course::after { left: auto; right: -10px; }
    .turn { transform: none; }
  }
  /* small laptops: the big number leaves room for what it is measured against */
  @container (min-width: 960px) and (max-width: 1040px) { .big { --fs-display: 64px; column-gap: 8px; } }
</style>
