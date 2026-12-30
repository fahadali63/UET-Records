<script lang="ts">
  import Icon from '../Icon.svelte';
  import FeeForm from './FeeForm.svelte';
  import { isPaid, outstanding, rupees, type FeeItem } from '../../core/records/fees';
  import { daysUntil, shortDate } from '../../core/timetable/plan';
  import { time } from '../timetable/state.svelte';
  import { allFees, checkFees, fms, forgetCnic, found } from './feeSync.svelte';
  import { rec, saveFee } from './state.svelte';

  const items = $derived(allFees());
  const sum = $derived(outstanding(items));
  const open = $derived([...sum.open].sort((a, b) => (a.dueDate || '9').localeCompare(b.dueDate || '9')));
  const paid = $derived(items.filter(isPaid));
  const paidTotal = $derived(paid.reduce((t, f) => t + (f.amount ?? f.paid ?? 0), 0));
  const next = $derived(open.find(f => f.dueDate) ?? null);
  const dues = $derived(rec.store?.dues);
  const auto = $derived(found());
  const readAt = $derived([auto?.readAt ?? '', rec.fees?.readAt ?? ''].sort().at(-1)!);
  let cnic = $state(''), wrong = $state(''), changing = $state(false);
  async function start(e: SubmitEvent) {
    e.preventDefault();
    const digits = cnic.replace(/\D/g, '');
    wrong = digits.length === 13 ? '' : 'A CNIC has 13 digits, such as 12345-1234567-1.';
    if (!wrong && await checkFees(digits)) { cnic = ''; changing = false; }
  }
  let shown = $state<string[]>([]), form = $state<FeeItem | 'new' | null>(null);
  const toggle = (k: string) => { shown = shown.includes(k) ? shown.filter(x => x !== k) : [...shown, k]; };

  function due(f: FeeItem): { tone: string; word: string; text: string } {
    if (isPaid(f)) return { tone: 'good', word: 'Paid', text: f.paidDate ? shortDate(f.paidDate) : '' };
    const part = f.paid ? `${rupees(f.paid)} paid so far` : '';
    if (!f.dueDate) return { tone: 'warn', word: 'To pay', text: part || 'No due date given' };
    const n = daysUntil(f.dueDate, time.now), date = shortDate(f.dueDate);
    if (n < 0) return { tone: 'bad', word: 'Overdue', text: `Was due ${date}` };
    return { tone: n <= 7 ? 'warn' : 'neutral', word: n === 0 ? 'Due today' : n === 1 ? 'Due tomorrow' : `Due in ${n} days`, text: [date, part].filter(Boolean).join(' · ') };
  }
</script>

{#snippet list(rows: FeeItem[])}
  <section class="card list">
    {#each rows as f (f.key)}
      {@const d = due(f)}
      <article>
        <button class="row" aria-expanded={shown.includes(f.key)} onclick={() => toggle(f.key)}>
          <span class="nm"><b>{f.title}</b><span class="faint small">{[f.semester, f.no && `No. ${f.no}`, f.own && 'added by you'].filter(Boolean).join(' · ')}</span></span>
          <span class="st"><b class="state {d.tone}">{d.word}</b><span class="small muted">{d.text}</span></span>
          <span class="amt num"><b>{f.amount === null && f.due === null ? '–' : rupees((isPaid(f) ? f.amount : f.due ?? f.amount) ?? 0)}</b>{#if !isPaid(f) && f.due !== null && f.amount !== null && f.due !== f.amount}<span class="faint small">of {rupees(f.amount)}</span>{/if}</span>
          <span class="chev" class:up={shown.includes(f.key)}><Icon name="down" size={14} /></span>
        </button>
        {#if shown.includes(f.key)}
          <div class="more">
            {#if f.parts.length}<table><tbody>{#each f.parts as p}<tr><td>{p.title}</td><td class="num">{p.amount === null ? '–' : rupees(p.amount)}</td></tr>{/each}</tbody></table>{/if}
            <dl>
              {#if f.dueDate}<div><dt>Due date</dt><dd>{shortDate(f.dueDate)} {f.dueDate.slice(0, 4)}</dd></div>{/if}
              {#if f.paidDate}<div><dt>Paid on</dt><dd>{shortDate(f.paidDate)} {f.paidDate.slice(0, 4)}</dd></div>{/if}
              {#if f.status}<div><dt>Status</dt><dd>{f.status}</dd></div>{/if}
              {#each f.more as [k, v]}<div><dt>{k}</dt><dd>{v}</dd></div>{/each}
            </dl>
            {#if f.link}<div class="acts"><a class="btn" href={f.link} target="_blank" rel="noopener noreferrer">Open the challan to print</a></div>{/if}
            {#if f.own}<div class="acts"><button class="btn" onclick={() => (form = f)}>Edit</button>
              {#if !isPaid(f)}<button class="btn" onclick={() => saveFee({ ...f, due: 0, paid: f.amount, status: 'Paid', paidDate: new Date().toLocaleDateString('en-CA') })}>Mark as paid</button>{/if}</div>{/if}
          </div>
        {/if}
      </article>
    {/each}
  </section>
{/snippet}

{#if items.length}
  <section class="card sum">
    <div class="big"><b class="num">{rupees(sum.total)}</b><p>{open.length ? `to pay on ${open.length} ${open.length === 1 ? 'challan' : 'challans'}` : 'to pay. All your fees are cleared.'}{sum.unsure ? ' Some have no amount yet.' : ''}</p></div>
    <dl class="cells">
      {#if next}<div><dt>Next due</dt><dd>{shortDate(next.dueDate)}</dd></div>{/if}
      <div><dt>Paid so far</dt><dd class="num">{rupees(paidTotal)}</dd></div>
      <div><dt>Challans</dt><dd class="num">{items.length}</dd></div>
    </dl>
  </section>
{/if}

{#if !auto || changing}
  <form class="card how" onsubmit={start} novalidate>
    <h2>{auto ? 'Change your CNIC' : 'Get your fees automatically'}</h2>
    <p class="muted">Enter your CNIC once. The app then checks UET's finance site for your challans by itself. Your CNIC is saved only on this device; each check passes it through this site to UET's finance site, and it is not stored on the way.</p>
    <div class="ask"><label for="cnic">CNIC</label><input id="cnic" bind:value={cnic} inputmode="numeric" autocomplete="off" maxlength="17" placeholder="12345-1234567-1" aria-invalid={!!wrong} aria-describedby={wrong ? 'cnic-err' : undefined}>
      <button class="btn primary" disabled={fms.busy}>{fms.busy ? 'Checking…' : 'Check my fees'}</button>{#if auto}<button type="button" class="btn" onclick={() => (changing = false)}>Cancel</button>{/if}</div>
    {#if wrong}<p class="err small" id="cnic-err" role="alert">{wrong}</p>{:else if fms.error}<p class="err small" role="alert">{fms.error}</p>{/if}
  </form>
{/if}

<div class="bar">
  {#if auto && !changing}<button class="btn" disabled={fms.busy} onclick={() => checkFees()}>{fms.busy ? 'Checking…' : 'Check now'}</button>{/if}
  <button class="btn" onclick={() => (form = 'new')}>Add a challan</button>
  {#if auto && !changing}<button class="btn ghost" onclick={() => (changing = true)}>Change CNIC</button><button class="btn ghost" onclick={forgetCnic}>Stop checking</button>{/if}
  {#if readAt}<p class="muted small" role="status">{#if auto && fms.error && !changing}<span class="err">{fms.error}</span> {/if}Last checked {new Date(readAt).toLocaleString('en-GB', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' })}. Payments at a bank show the next working day.</p>{/if}
</div>
{#if auto && !items.length}<div class="card empty"><b>No challans found</b><p class="muted small">UET's finance site lists none for your CNIC. If that looks wrong, check the CNIC.</p></div>{/if}

{#if open.length}<h2 class="sec">To pay</h2>{@render list(open)}{/if}
{#if paid.length}<h2 class="sec">Paid</h2>{@render list(paid)}{/if}

{#snippet sheet(title: string, rows: [string, string][][])}
  <h2 class="sec">{title}</h2>
  <section class="card list">{#each rows as r}<dl class="facts">{#each r as [k, v]}<div><dt>{k}</dt><dd>{v}</dd></div>{/each}</dl>{/each}</section>
{/snippet}
{#if dues?.summary?.length}{@render sheet('Dues summary', dues.summary)}{/if}
{#if dues?.scholarships}
  {#if dues.scholarships.length}{@render sheet('Scholarships', dues.scholarships)}
  {:else}<h2 class="sec">Scholarships</h2><div class="card empty"><p class="muted">You have no scholarship applications on the LMS. Apply there, under Dues Management.</p></div>{/if}
{/if}
{#if dues?.profile?.length}{@render sheet('Student profile', [dues.profile])}{/if}

{#if form}<FeeForm fee={form === 'new' ? null : form} onclose={() => (form = null)} />{/if}

<style>
  .sum { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 16px 40px; padding: var(--pad); margin-bottom: 16px; }
  .big b { display: block; font-size: clamp(38px, 11cqw, 56px); font-weight: 500; letter-spacing: -0.045em; line-height: 1; margin-left: -0.03em; }
  .big p { margin-top: 8px; color: var(--text-2); }
  .cells { display: flex; margin: 0; }
  .cells div { padding: 0 16px; border-left: 1px solid var(--border); }
  .cells div:first-child { padding-left: 0; border: 0; }
  .cells div:last-child { padding-right: 0; }
  dt { font-size: var(--fs-sm); color: var(--text-3); white-space: nowrap; }
  dd { margin: 0; font-weight: 600; }
  .cells dd { font-size: var(--fs-md); white-space: nowrap; }
  .bar { margin-top: 16px; }
  .bar p { flex: 1; min-width: 220px; }
  .how { display: grid; justify-items: start; gap: 8px; padding: var(--pad); }
  .how p { max-width: 70ch; margin-bottom: 6px; }
  h2 { font-size: var(--fs-md); }
  .sec { margin: 20px 0 10px; }
  .list { overflow: hidden; }
  article + article { border-top: 1px solid var(--border); }
  .row { display: grid; grid-template-columns: minmax(0, 1.6fr) minmax(0, 1.2fr) minmax(110px, auto) 16px; gap: 20px; align-items: center; width: 100%; padding: 14px 18px; border: 0; background: none; text-align: left; }
  .row:hover { background: var(--surface-2); }
  .row:focus-visible { outline-offset: -3px; }
  .nm, .st, .amt { display: grid; min-width: 0; line-height: 1.4; }
  .nm b { font-size: var(--fs-md); }
  .amt { text-align: right; }
  .amt b { font-size: var(--fs-md); }
  .chev { display: grid; color: var(--text-3); transition: transform 0.15s; }
  .chev.up { transform: rotate(180deg); }
  .more { display: grid; gap: 14px; padding: 16px 18px 18px; border-top: 1px solid var(--border); background: var(--surface-2); }
  .more table { width: 100%; max-width: 560px; border-collapse: collapse; }
  .more td { padding: 7px 0; }
  .more tr + tr td { border-top: 1px solid var(--border); }
  .more td:last-child { text-align: right; font-weight: 600; }
  .more dl { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 12px 20px; margin: 0; }
  .more dd { overflow-wrap: anywhere; }
  .acts { display: flex; gap: 8px; }
  .acts a { text-decoration: none; }
  .facts { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 12px 20px; margin: 0; padding: 16px 18px; }
  .facts + .facts { border-top: 1px solid var(--border); }
  .facts dd { overflow-wrap: anywhere; }
  .ask { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .ask label { font-weight: 500; }
  .ask input { width: 220px; }
  @media (max-width: 640px) {
    .row { grid-template-columns: minmax(0, 1fr) auto 16px; gap: 2px 12px; }
    .nm { grid-column: 1; grid-row: 1; } .st { grid-column: 1; grid-row: 2; } .amt { grid-column: 2; grid-row: 1 / 3; } .chev { grid-column: 3; grid-row: 1 / 3; }
  }
</style>
