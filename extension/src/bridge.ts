/// <reference types="chrome" />
/**
 * Runs only on the UET Records app's own origins (set at build time, see build.mjs).
 * Hands the saved records to the app page when it asks, and again whenever they change.
 */
import { APP, EXT, type AppToExt, type ExtToApp, type RecordsReply } from './protocol';

const post = (m: ExtToApp) => window.postMessage(m, location.origin);
const sendRecords = () => chrome.runtime.sendMessage({ type: 'getRecords' }, (r: RecordsReply) => post({ source: EXT, type: 'records', store: r?.store ?? null, changes: r?.changes ?? [] }));

window.addEventListener('message', (e: MessageEvent<AppToExt>) => {
  if (e.source !== window || e.origin !== location.origin || e.data?.source !== APP) return;
  if (e.data.type === 'records:get') sendRecords();
  if (e.data.type === 'exams:set') chrome.runtime.sendMessage({ type: 'exams', items: e.data.items });
  if (e.data.type === 'records:ack') chrome.runtime.sendMessage({ type: 'ackChanges' });
});
chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch.records) sendRecords(); });
const hello = () => post({ source: EXT, type: 'hello', version: chrome.runtime.getManifest().version });
hello();
document.addEventListener('DOMContentLoaded', hello);
