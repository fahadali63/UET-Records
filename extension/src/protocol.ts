import type { PageCapture, RecordsStore } from '../../src/core/records/types';

/** Messages inside the extension (content scripts / popup -> background). */
export type ExtMsg =
  | { type: 'capture'; cap: PageCapture; html: string; student: { rollNo: string; name: string } }
  | { type: 'getRecords' }
  | { type: 'ackChanges' }
  | { type: 'clear' }
  | { type: 'syncProgress'; done: number; total: number; label: string };

export interface RecordsReply { store: RecordsStore | null; changes: string[] }

/** window.postMessage protocol between the app page and the bridge script. */
export const APP = 'tt-maker-app';
export const EXT = 'tt-maker-ext';
export type AppToExt = { source: typeof APP; type: 'records:get' | 'records:ack' };
export type ExtToApp =
  | { source: typeof EXT; type: 'hello'; version: string }
  | { source: typeof EXT; type: 'records'; store: RecordsStore | null; changes: string[] };
