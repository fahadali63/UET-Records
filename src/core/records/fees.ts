/**
 * Fees and dues: challans from the LMS's Dues Management pages, and their payment status from UET's finance site
 * (fms.uet.edu.pk), which finds a student's challans by CNIC. Read-only, and only ever for the signed-in student.
 */
import { parseDate } from '../timetable/parse';
import { NUMBER, caller, clean, label, pairs, pick, words, type Fields, type Pair, type Row, type Sheet } from './portal';
import type { Rpc } from './uet';

export interface FeeItem {
  /** Stable name for this charge, to tell what is new. */
  key: string;
  title: string;
  no: string;
  semester: string;
  amount: number | null;
  paid: number | null;
  /** What is still to pay. null when the LMS does not say. */
  due: number | null;
  dueDate: string; // ISO, or ''
  paidDate: string;
  status: string;
  /** The heads inside one challan: tuition fee, library, ... */
  parts: { title: string; amount: number | null }[];
  /** Everything else the LMS shows for it, under the LMS's own labels. */
  more: Pair[];
  /** The challan itself on the finance site, to print. */
  link?: string;
  /** Typed in by the student. */
  own?: boolean;
}
export interface Fees { readAt: string; items: FeeItem[] }

const DATE = new Set(['date', 'datetime']);
const VOID = /\b(cancel\w*|void\w*)\b/i;
export const isPaid = (f: Pick<FeeItem, 'status' | 'due'>) => f.due === 0 || (f.due === null && /\b(paid|cleared|received|done|deposited)\b/i.test(f.status) && !/\b(un|not|partial)/i.test(f.status));
/** What is still to pay in all, and whether any charge leaves it unsaid. */
export function outstanding(items: FeeItem[]) {
  const open = items.filter(f => !isPaid(f) && !VOID.test(f.status));
  return { open, total: open.reduce((t, f) => t + (f.due ?? f.amount ?? 0), 0), unsure: open.some(f => f.due === null && f.amount === null) };
}
export const rupees = (n: number) => 'Rs ' + Math.round(n).toLocaleString('en-US');

export interface FeeMap { title: string; no: string; semester: string; amount: string; paid: string; due: string; dueDate: string; paidDate: string; status: string }
export function mapFields(fields: Fields): FeeMap {
  const used = new Set<string>();
  const due = pick(fields, NUMBER, [/\b(balance|outstanding|remaining|unpaid|arrears?|pending)\b/i, /\b(dues?|payable now)\b/i], /\b(date|day|days|fine)\b/i, used);
  const paid = pick(fields, NUMBER, [/\b(paid|received|deposited)\b/i], /\b(un|not|to be)\s*paid\b/i, used);
  const amount = pick(fields, NUMBER, [/\b(net|grand)?\s*(total|payable)\b/i, /\bamount\b/i, /\bfees?\b/i], /\b(fine|discount|credit hours?|tax|scholarship|concession|count|no|number)\b/i, used);
  const dueDate = pick(fields, DATE, [/\b(due|last|expiry|valid)\b/i], /^$/, used);
  const paidDate = pick(fields, DATE, [/\b(paid|payment|deposit|received)\b/i], /^$/, used);
  const status = pick(fields, ['selection', 'char'], [/\b(payment|paid|fee)\s*(status|state)\b/i, /\b(status|state)\b/i], /^$/, used) || pick(fields, ['boolean'], [/\bpaid\b/i], /^$/, used);
  const semester = pick(fields, ['many2one', 'char', 'selection'], [/\bsemester\b/i, /\b(term|session)\b/i], /^$/, used);
  const no = pick(fields, ['char', 'integer'], [/\b(challan|voucher|invoice|receipt)\s*(no|number|#|id)?\b/i, /\b(ref|reference|serial)\b/i], /\b(type|status|date)\b/i, used);
  const title = pick(fields, ['many2one', 'char', 'selection', 'text'], [/\b(fee|challan|voucher)\s*(type|category|head|title|name)\b/i, /\b(description|particulars?|title|purpose)\b/i, /\bname\b/i, /\btype\b/i], /\b(student|bank|father|user)\b/i, used);
  return { title, no, semester, amount, paid, due, dueDate, paidDate, status };
}

/** One LMS row as a charge. */
export function toItem(row: Row, fields: Fields, map: FeeMap, parts: FeeItem['parts'] = [], fallback = 'Fee'): FeeItem {
  const num = (k: string) => (k && typeof row[k] === 'number' ? row[k] as number : null);
  const text = (k: string) => (k ? label(fields[k], row[k]) : '');
  const date = (k: string) => text(k).match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? '';
  const flag = map.status && fields[map.status].type === 'boolean' ? (row[map.status] ? 'Paid' : 'Unpaid') : '';
  const status = flag || text(map.status), paid = num(map.paid);
  let amount = num(map.amount), due = num(map.due);
  if (amount === null && parts.length) amount = parts.reduce((t, p) => t + (p.amount ?? 0), 0) || null;
  if (due === null && amount !== null) {
    if (paid) due = Math.max(0, amount - paid);
    else if (isPaid({ status, due: null })) due = 0;
    else if (paid === 0 || /\b(un|not )\s*-?paid|pending|due|open|issued|generated\b/i.test(status)) due = amount;
  }
  const more = pairs(row, fields, Object.values(map)).filter(([k]) => !/\b(student|father)\b/i.test(k));
  return { key: String(row.id), title: text(map.title) || fallback, no: text(map.no), semester: text(map.semester), amount, paid, due, dueDate: date(map.dueDate), paidDate: date(map.paidDate), status, parts, more };
}

/** The challans on the LMS's own pages. */
export async function challansFrom(rpc: Rpc, sheets: Sheet[]): Promise<FeeItem[]> {
  const out: FeeItem[] = [];
  for (const s of sheets) {
    const map = mapFields(s.fields), parts = await readParts(rpc, s).catch(() => new Map<number, FeeItem['parts']>()); // the challan is still worth having without its heads
    out.push(...s.rows.map(r => { const it = toItem(r, s.fields, map, parts.get(r.id), s.menu.replace(/s$/, '')); return { ...it, key: `${s.model},${it.key}` }; }));
  }
  return out;
}

/** The heads inside each challan, when the model has a list of them. Only lines of rows already known to be the student's. */
async function readParts(rpc: Rpc, { fields, rows }: Sheet) {
  const call = caller(rpc), out = new Map<number, FeeItem['parts']>();
  const line = Object.entries(fields).find(([n, f]) => f.type === 'one2many' && f.relation && /\b(lines?|details?|heads?|particulars?|items?)\b/i.test(words(f, n)));
  const ids = line ? rows.flatMap(r => (Array.isArray(r[line[0]]) ? r[line[0]] as number[] : [])).slice(0, 800) : [];
  if (!line || !ids.length) return out;
  const sub: Fields = await call(line[1].relation!, 'fields_get', []), map = mapFields(sub);
  if (!map.amount || !map.title) return out;
  const got: Row[] = await call(line[1].relation!, 'read', [ids, [map.title, map.amount]]), by = new Map(got.map(g => [g.id, g]));
  for (const r of rows) out.set(r.id, ((r[line[0]] as number[]) || []).flatMap(i => { const g = by.get(i); return g ? [{ title: label(sub[map.title], g[map.title]) || 'Fee', amount: typeof g[map.amount] === 'number' ? g[map.amount] : null }] : []; }).slice(0, 40));
  return out;
}

/* ---------- the finance site ---------- */

export const FMS = 'https://fms.uet.edu.pk/';
export const isChallanLink = (s: unknown): s is string => typeof s === 'string' && s.startsWith(FMS) && s.length < 400;

/** The finance site numbers semesters 1 to 8; 0 is a challan that belongs to none. 7 for a 2023 student is Fall 2026. */
function termName(n: string, rollNo: string): string {
  const no = /^\d{1,2}$/.test(n) ? +n : NaN, entry = +(rollNo.match(/^(20\d\d)\b/)?.[1] ?? 0);
  if (Number.isNaN(no)) return n;
  if (!no) return '';
  return entry ? (no % 2 ? `Fall ${entry + (no - 1) / 2}` : `Spring ${entry + no / 2}`) : `Semester ${no}`;
}

/** Reads the result table of the finance site's "Search Challan Status". null when the page is not that table. */
export function parseFms(doc: Document, rollNo = ''): FeeItem[] | null {
  const table = doc.querySelector('#onlineusergrid') ?? [...doc.querySelectorAll('table')].find(t => /challan/i.test(t.tHead?.textContent ?? ''));
  const heads = [...(table?.querySelector('thead tr')?.querySelectorAll('td, th') ?? [])].map(c => clean(c.textContent).toLowerCase());
  const at = (re: RegExp) => heads.findIndex(h => re.test(h));
  const col = { no: at(/^challan/), status: at(/^status/), program: at(/^program/), term: at(/semester|month/), amount: at(/^amount/), from: at(/^from/), to: at(/^to$/), until: at(/exp|due/) };
  if (!table || col.no < 0 || col.amount < 0) return null;
  return [...table.querySelectorAll('tbody tr')].flatMap((tr): FeeItem[] => {
    const cells = [...tr.querySelectorAll('td')], text = (i: number) => (i < 0 ? '' : clean(cells[i]?.textContent));
    const no = text(col.no), amount = parseFloat(text(col.amount).replace(/[^\d.]/g, ''));
    if (!no || cells.length < heads.length - 2) return []; // "no data" fills one wide cell
    const semester = termName(text(col.term), rollNo);
    const status = text(col.status), date = (i: number) => parseDate(text(i).slice(0, 11).trim()) ?? parseDate(text(i)) ?? '';
    const paid = isPaid({ status, due: null }), link = [...tr.querySelectorAll('a')].map(a => { try { return new URL(a.getAttribute('href') ?? '', FMS).href; } catch { return ''; } }).find(isChallanLink);
    const known = Number.isFinite(amount) ? amount : null;
    return [{ key: 'fms,' + no, title: semester ? 'Semester fee' : 'Miscellaneous challan', no, semester, amount: known, paid: paid ? known : null, due: paid ? 0 : known, dueDate: date(col.until), paidDate: '', status, parts: [],
      more: ([['Program', text(col.program)], ['From', text(col.from)], ['To', text(col.to)]] as Pair[]).filter(([, v]) => v), ...(link && { link }) }];
  });
}

/** The same challan on both sites is one challan: details from the LMS, payment status from the finance site. */
export function joinFees(lms: FeeItem[], fms: FeeItem[]): FeeItem[] {
  const id = (f: FeeItem) => f.no.replace(/\D/g, '').replace(/^0+/, ''), rest = [...fms];
  const both = lms.map(f => {
    const i = id(f) ? rest.findIndex(x => id(x) === id(f)) : -1;
    if (i < 0) return f;
    const [x] = rest.splice(i, 1);
    return { ...f, semester: f.semester || x.semester, amount: f.amount ?? x.amount, paid: isPaid(x) ? x.paid : f.paid, due: x.status ? x.due : f.due, status: x.status || f.status, dueDate: f.dueDate || x.dueDate, link: x.link, more: [...f.more, ...x.more.filter(([k]) => !f.more.some(([o]) => o === k))] };
  });
  return [...both, ...rest].sort((a, b) => (b.dueDate || b.paidDate).localeCompare(a.dueDate || a.paidDate));
}
