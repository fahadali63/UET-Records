import type { RecordsStore } from '../../src/core/records/types';

/** Messages inside the extension (content scripts / popup -> background). */
export type ExtMsg =
  | { type: 'save'; store: RecordsStore }
  | { type: 'getRecords' }
  | { type: 'ackChanges' }
  | { type: 'clear' };

export type SaveReply = { ok: true; newChanges: string[] } | { ok: false }
export interface RecordsReply { store: RecordsStore | null; changes: string[] }
/** Popup -> LMS page ("syncNow"). */
export type SyncReply = { ok: true; courses: number } | { ok: false; error: string };

/** window.postMessage protocol between the app page and the bridge script. */
export const APP = 'uet-records-app';
export const EXT = 'uet-records-ext';
export type AppToExt = { source: typeof APP; type: 'records:get' | 'records:ack' };
export type ExtToApp =
  | { source: typeof EXT; type: 'hello'; version: string }
  | { source: typeof EXT; type: 'records'; store: RecordsStore | null; changes: string[] };
