/**
 * Finds the LMS course a sheet means when it gives only a title. Department sheets shorten titles ("Transportation Plg"),
 * write "&" or "n" for "and", and scans add a wrong letter here and there. Numbers must agree: Master Planning-I is not II.
 */
import { codeKey } from './types';

export interface Known { code: string; title: string; section: string }

const SHORT: Record<string, string> = { plg: 'planning', pig: 'planning', pign: 'planning', plng: 'planning', intro: 'introduction', mgmt: 'management', mgt: 'management', engg: 'engineering', engr: 'engineering', env: 'environmental', tech: 'technology', dev: 'development' };
const SMALL = new Set(['and', 'n', 'of', 'the', 'to', 'for', 'in', 'a', 'an', 'on', 'with']);
const NUMBERS: Record<string, string> = { i: '1', ii: '2', iii: '3', iv: '4', v: '5', vi: '6', '1': '1', '2': '2', '3': '3', '4': '4' };

export interface Parts { words: string[]; no: string }
export function titleParts(t: string): Parts {
  const words: string[] = [];
  let no = '';
  for (const raw of t.toLowerCase().replace(/['’]/g, '').split(/[^a-z0-9|!]+/)) {
    // a scan reads the Roman numeral II as ll, 11 or |l
    const w = /^[il1|!]{1,3}$/.test(raw) ? 'i'.repeat(raw.length) : raw.replace(/[|!]/g, '');
    if (!w || SMALL.has(w)) continue;
    if (NUMBERS[w]) { if (words.length) no = NUMBERS[w]; } else words.push(SHORT[w] ?? w);
  }
  return { words, no };
}

/** How many letters must change to turn a into b, giving up above max. */
function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
const alike = (a: string, b: string) => {
  if (a === b) return true;
  const [s, l] = a.length < b.length ? [a, b] : [b, a];
  if (s.length >= 3 && l.startsWith(s)) return true; // Pak. for Pakistan
  const max = s.length >= 9 ? 2 : s.length >= 5 ? 1 : 0;
  return max > 0 && distance(a, b, max) <= max;
};

/** 0 (not the same course) to 1 (the same words). */
export function likeness(a: string, b: string): number {
  const x = titleParts(a), y = titleParts(b);
  if (!x.words.length || !y.words.length || (x.no && y.no && x.no !== y.no)) return 0;
  const size = (ws: string[]) => ws.reduce((t, w) => t + w.length, 0);
  const left = [...y.words], hit: string[] = [], met: string[] = [];
  for (const w of x.words) { const i = left.findIndex(o => alike(w, o)); if (i >= 0) { hit.push(w); met.push(...left.splice(i, 1)); } }
  const score = (size(hit) + size(met)) / (size(x.words) + size(y.words));
  return score - (x.no === y.no ? 0 : 0.1);
}

/** A scan's spelling of a title, put right when it is clearly one of the known ones ("Bullding Construction Technology"). */
export function mendTitle(title: string, known: { title: string }[]): string {
  const part = title.match(/ \(Pr\)$/)?.[0] ?? '', bare = title.slice(0, title.length - part.length);
  let best = '', score = 0;
  for (const k of known) { const s = likeness(bare, k.title); if (s > score) { score = s; best = k.title; } }
  return score >= 0.85 ? best + part : title;
}

/** Is this class or exam for that LMS course? Ones imported before the LMS records may be saved under their title alone. */
export const isFor = (x: { code: string; title: string }, c: { code: string; title: string }) =>
  codeKey(x.code) === codeKey(c.code) || (x.code === x.title && !/L$/i.test(c.code) && likeness(x.title, c.title) > 0.95);

/** The one known course with this title, or null when none or several fit. lab: which of a course and its lab is meant. */
export function byTitle(title: string, known: Known[], lab: boolean): Known | null {
  const scored = known.map(k => ({ k, s: likeness(title, k.title) })).filter(x => x.s >= 0.8);
  const top = Math.max(0, ...scored.map(x => x.s));
  let best = scored.filter(x => x.s > top - 0.02).map(x => x.k);
  if (best.length > 1) best = best.filter(k => /L$/i.test(k.code) === lab); // UET gives a course and its lab the same title
  return best.length === 1 ? best[0] : null;
}
