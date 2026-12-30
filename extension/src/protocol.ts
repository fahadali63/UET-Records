import type { Due } from '../../src/core/calendar';
import type { Shape } from '../../src/core/records/portal';
import type { RecordsStore } from '../../src/core/records/types';

/** Messages inside the extension (content scripts / popup -> background). */
export type ExtMsg =
  | { type: 'save'; store: RecordsStore; shape: Shape | null }
  /** Asks the finance site for the challans of one CNIC. Only the LMS page may send it, with the CNIC of the student signed in there. */
  | { type: 'fms'; cnic: string }
  /** Where a read has got to, for the popup. */
  | { type: 'progress'; step: number; of: number; label: string }
  | { type: 'getRecords' }
  | { type: 'ackChanges' }
  /** The exams in the app, so the extension can remind about them too. Only from the app's own page. */
  | { type: 'exams'; items: Due[] }
  | { type: 'quiet'; on: boolean }
  | { type: 'clear' };

export type SaveReply = { ok: true; newChanges: string[] } | { ok: false }
export interface RecordsReply { store: RecordsStore | null; changes: string[]; shape?: Shape | null; quiet?: boolean }
export interface FmsReply { html?: string; error?: string }
/** Popup -> LMS page ("syncNow"). */
export type SyncReply = { ok: true; courses: number; fees: number | null; surveys: number | null } | { ok: false; error: string };

/** window.postMessage protocol between the app page and the bridge script. */
export const APP = 'uet-records-app';
export const EXT = 'uet-records-ext';
export type AppToExt = { source: typeof APP; type: 'records:get' | 'records:ack' } | { source: typeof APP; type: 'exams:set'; items: Due[] };
export type ExtToApp =
  | { source: typeof EXT; type: 'hello'; version: string }
  | { source: typeof EXT; type: 'records'; store: RecordsStore | null; changes: string[] };
