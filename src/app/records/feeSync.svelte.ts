/** Checks UET's finance site for the student's challans, by themselves every few hours and whenever they ask. */
import { joinFees, parseFms, type FeeItem } from '../../core/records/fees';
import { isFee } from '../../core/validate';
import { onRename, ownFees, read, rec, write } from './state.svelte';

const KEY = 'uet.finance', EVERY = 6 * 3_600_000;
interface Found { cnic: string; readAt: string; items: FeeItem[] }
const ok = (v: any): v is Record<string, Found> => !!v && typeof v === 'object' && Object.values(v).every((x: any) => /^\d{13}$/.test(x?.cnic) && typeof x.readAt === 'string' && Array.isArray(x.items) && x.items.every(isFee));
/** By registration number. On this device only: the CNIC is left out of backups. */
const all = $state<Record<string, Found>>(read(KEY, ok) ?? {});
const save = () => { if (Object.keys(all).length) write(KEY, $state.snapshot(all)); else localStorage.removeItem(KEY); };
onRename.push((from, to) => { if (all[from]) { all[to] ??= all[from]; delete all[from]; save(); } });

export const fms = $state({ busy: false, error: '' });
export const found = (): Found | undefined => all[rec.rollNo];
export const eraseFinance = () => localStorage.removeItem(KEY);
/** Everything known: from the extension, from the finance site, then what the student typed in. */
export function allFees(): FeeItem[] {
  const got = joinFees(rec.fees?.items ?? [], found()?.items ?? []), nos = new Set(got.map(f => f.no).filter(Boolean));
  return [...got, ...ownFees().filter(f => !f.no || !nos.has(f.no))]; // the official one replaces a typed copy
}
export function forgetCnic() { delete all[rec.rollNo]; fms.error = ''; save(); }

/** cnic: only the first time, or to change it. */
export async function checkFees(cnic = found()?.cnic ?? ''): Promise<boolean> {
  const roll = rec.rollNo;
  if (!cnic || !roll || fms.busy) return false;
  fms.busy = true; fms.error = '';
  try {
    const r = await fetch('/api/fees', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cnic }) });
    const b = await r.json().catch(() => ({}));
    if (!r.ok || typeof b.table !== 'string') throw new Error(b.error || 'The fees could not be checked. Try again later.');
    const items = parseFms(new DOMParser().parseFromString(b.table, 'text/html'), roll);
    if (!items) throw new Error("UET's finance site has changed its page, so it could not be read.");
    all[roll] = { cnic, readAt: new Date().toISOString(), items };
    save();
    return true;
  } catch (e) {
    fms.error = navigator.onLine === false || e instanceof TypeError ? 'You are offline. The last saved fees are shown.' : (e as Error).message;
    return false;
  } finally { fms.busy = false; }
}
export function autoCheck() {
  const f = found();
  if (f && navigator.onLine && Date.now() - Date.parse(f.readAt || '0') > EVERY) checkFees();
}
