/**
 * Reads the LMS pages that have no documented layout (dues, scholarships, surveys) the way the portal shows them: by
 * menu name, then with the LMS's own field labels. Read-only. A row is kept only when it names this student as its
 * owner; if the LMS gives no way to tell whose rows they are, none are kept.
 */
import type { Rpc } from './uet';

export interface Menu { name: string; action: string } // "ir.actions.act_window,40"
export interface Field { string?: string; type: string; relation?: string; selection?: [string, string][] }
export type Fields = Record<string, Field>;
export type Row = Record<string, any>;
export type Pair = [string, string];
export interface Sheet { menu: string; model: string; fields: Fields; rows: Row[] }
/** How the pages are built: names and types only, never a value. For fixing the reader. */
export interface Shape { menus: string[]; models: { model: string; menu: string; owner: string; rows: number; fields: string[] }[]; notes: string[] }
/** What a row can name to be the student's: ids by the model they belong to. */
export type Owners = Record<string, number[]>;

export const PAGES = {
  challans: /\bchallans?\b|^fees?\b(?!.*(summary|back))/i,
  summary: /\bdues\s+summary\b/i,
  profile: /^student\s+profile$/i,
  scholarships: /\bscholarships?\b/i,
  surveys: /\bsurveys?\b/i,
  requests: /^student\s+requests?$/i
};
export type PageName = keyof typeof PAGES;
const WORDS = ['challan', 'fee', 'dues', 'student profile', 'scholarship', 'survey', 'student request'], SKIP = /covid|vaccin/i;

export const HIDDEN = /^(id|display_name|__last_update|create_uid|create_date|write_uid|write_date|message_.*|website_.*|active|sequence|company_id|currency_id|color)$/;
/** Identity, contact and bank details are never asked for: the app has no use for them. */
export const PRIVATE = /\bcnic\b|\bnic\b|guardian|mother|phone|mobile|\bcell\b|e-?mail|address|birth|\bdob\b|religion|password|token|signature|\biban\b|account\s*(no|number|title)|blood/i;
export const words = (f: Field, name: string) => `${f.string ?? ''} ${name.replace(/_/g, ' ')}`;
export const clean = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').trim();
const why = (e: unknown) => clean(e instanceof Error ? e.message : e).slice(0, 140);
export const NUMBER = new Set(['float', 'monetary', 'integer']);

/** The field that best fits a set of words, looking at both its label and its name. Earlier patterns win. */
export function pick(fields: Fields, types: Iterable<string>, patterns: RegExp[], not = /^$/, taken = new Set<string>()): string {
  const ok = new Set(types), list = Object.entries(fields).filter(([n, f]) => ok.has(f.type) && !taken.has(n) && !HIDDEN.test(n));
  for (const re of patterns) {
    const hit = list.find(([n, f]) => re.test(words(f, n)) && !not.test(words(f, n)));
    if (hit) { taken.add(hit[0]); return hit[0]; }
  }
  return '';
}
/** A value as the LMS shows it. */
export function label(f: Field | undefined, v: any): string {
  if (v === false || v === null || v === undefined || v === '') return f?.type === 'boolean' && v === false ? 'No' : '';
  if (v === true) return 'Yes';
  if (Array.isArray(v)) return v.length === 2 && typeof v[1] === 'string' ? clean(v[1]) : '';
  if (f?.type === 'selection') return clean(f.selection?.find(([k]) => k === v)?.[1] ?? v);
  return clean(v);
}
/** The rest of a row, under the LMS's own labels. */
export function pairs(row: Row, fields: Fields, used: Iterable<string> = [], most = 16): Pair[] {
  const main = new Set(used);
  return Object.entries(fields).flatMap(([n, f]): Pair[] => {
    const name = clean(f.string) || n;
    if (main.has(n) || HIDDEN.test(n) || PRIVATE.test(words(f, n)) || ['one2many', 'many2many', 'binary', 'html', 'reference', 'boolean'].includes(f.type)) return [];
    const v = NUMBER.has(f.type) && !row[n] ? '' : label(f, row[n]);
    return v && v.length <= 120 ? [[name, v]] : [];
  }).slice(0, most);
}

export const caller = (rpc: Rpc) => (model: string, method: string, args: unknown[], kwargs = {}) => rpc('/web/dataset/call_kw', { model, method, args, kwargs });

/** Every page the student has, by what it is. seen: the menus already on the LMS page, which saves asking for them. */
export async function readPages(rpc: Rpc, owners: Owners, seen: Menu[] = []): Promise<{ sheets: Partial<Record<PageName, Sheet[]>>; shape: Shape }> {
  const call = caller(rpc), shape: Shape = { menus: [], models: [], notes: [] }, sheets: Partial<Record<PageName, Sheet[]>> = {};
  const wanted = (m: Menu) => !SKIP.test(m.name) && Object.values(PAGES).some(re => re.test(clean(m.name)));
  let menus = seen.filter(wanted);
  if (!menus.length) {
    const found: Row[] = await call('ir.ui.menu', 'search_read', [[...Array(WORDS.length - 1).fill('|'), ...WORDS.map(w => ['name', 'ilike', w])], ['name', 'action']], { limit: 60 });
    menus = found.map(m => ({ name: clean(m.name), action: String(m.action || '') })).filter(wanted);
  }
  shape.menus = menus.map(m => m.name);
  const done = new Set<string>();
  for (const m of menus) {
    const page = (Object.keys(PAGES) as PageName[]).find(k => PAGES[k].test(clean(m.name)))!, [kind, id] = m.action.split(',');
    if (!id || done.has(m.action)) continue;
    done.add(m.action);
    if (kind !== 'ir.actions.act_window') { shape.notes.push(`${m.name} opens a ${kind || 'page'}, which cannot be read as a list`); continue; }
    try {
      const model: string = (await rpc('/web/action/load', { action_id: +id }))?.res_model ?? '';
      if (!model) { shape.notes.push(`${m.name} has no list behind it`); continue; }
      const fields: Fields = await call(model, 'fields_get', []);
      // The page can be the student's own record, or rows that point at it.
      const by: [string, number[]][] = owners[model] ? [['id', owners[model]]] : Object.entries(fields).flatMap(([n, f]): [string, number[]][] => (f.type === 'many2one' && !HIDDEN.test(n) && f.relation && owners[f.relation]?.length ? [[n, owners[f.relation]]] : []));
      const order = Object.keys(owners), rank = (n: string) => (n === 'id' ? -1 : order.indexOf(fields[n].relation!));
      const [owner, ids] = by.sort((a, b) => rank(a[0]) - rank(b[0]))[0] ?? ['', []];
      const info = { model, menu: m.name, owner, rows: 0, fields: Object.entries(fields).filter(([n]) => !HIDDEN.test(n)).map(([n, f]) => `${n}: ${f.type}${f.relation ? ' ' + f.relation : ''} "${clean(f.string)}"`) };
      shape.models.push(info);
      if (!owner) { shape.notes.push(`${m.name}: the LMS does not say whose rows they are, so none were kept`); continue; }
      const ask = Object.keys(fields).filter(n => !['binary', 'html'].includes(fields[n].type) && !PRIVATE.test(words(fields[n], n)) && !/^message_/.test(n));
      const got: Row[] = await call(model, 'search_read', [[[owner, 'in', ids]], ask], { limit: 200, order: 'id desc' });
      // The LMS ignores filters on computed fields and then returns everyone's rows, so each row is checked here too.
      const rows = got.filter(r => ids.includes(owner === 'id' ? r.id : Array.isArray(r[owner]) ? r[owner][0] : NaN));
      if (rows.length < got.length) shape.notes.push(`${m.name}: ${got.length - rows.length} rows of other students were dropped`);
      info.rows = rows.length;
      (sheets[page] ??= []).push({ menu: m.name, model, fields, rows });
    } catch (e) { shape.notes.push(`${m.name}: ${why(e)}`); }
  }
  if (!menus.length) shape.notes.push('No menus for dues or surveys');
  return { sheets, shape };
}
