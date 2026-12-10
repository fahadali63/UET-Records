/**
 * My FAST Timetable: auto-update backend (Google Apps Script).
 *
 * Runs in YOUR FAST Google account. When the app opens, it looks through your
 * Gmail (attachments and Google Sheets links) and your Drive for the newest
 * timetable and date sheet, and hands those files to the app. No one has to
 * update anything by hand.
 *
 * Setup steps are in SETUP.md.
 */

const CONFIG = {
  // How far back to look in Gmail.
  NEWER_THAN: '150d',
  // Optional: only trust mail from these senders, e.g. 'from:(@lhr.nu.edu.pk)'.
  // Leave '' to accept any sender (the file must still look like a timetable/date sheet).
  FROM: '',
  // How a file name or email subject is recognised.
  DATESHEET: /date[\s_-]*sheet|exam\s*schedule/i,
  TIMETABLE: /time[\s_-]*table|(^|[^a-z])tt([^a-z]|$)/i,
  // Ignore files whose name contains any of these (e.g. other campuses).
  IGNORE: /(^|[^a-z])(isb|islamabad|khi|karachi|psh|peshawar|cfd|chiniot|multan)([^a-z]|$)/i,
  MAX_THREADS: 60
};

/** Serves the app. */
function doGet() {
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle('My FAST Timetable')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/** Called by the app: returns the newest timetable and date sheet as base64 .xlsx. */
function getLatest() {
  const all = findCandidates_();
  const out = {};
  ['tt', 'ds'].forEach(function (kind) {
    const list = all.filter(function (c) { return c.kind === kind; });
    for (let i = 0; i < list.length && i < 4; i++) {          // fall back to the next one if a download fails
      try {
        const bytes = download_(list[i]);
        out[kind] = { name: list[i].name, date: list[i].date.toISOString(), source: list[i].source, b64: Utilities.base64Encode(bytes) };
        break;
      } catch (e) {
        if (i === list.length - 1 || i === 3) out[kind] = { name: list[i].name, error: String(e.message || e) };
      }
    }
  });
  return out;
}

/** Newest first. Each candidate: {kind, name, date, source, ref}. */
function findCandidates_() {
  const found = [];
  const seen = {};
  const add = function (c) {
    if (CONFIG.IGNORE.test(c.name)) return;
    const k = c.ref.id || (c.ref.msgId + ':' + c.ref.idx);
    if (seen[k] && seen[k].date >= c.date) return;
    seen[k] = c;
  };
  const kindOf = function (name, subject) {
    const s = name + ' ' + (subject || '');
    if (CONFIG.DATESHEET.test(name) || (!CONFIG.TIMETABLE.test(name) && CONFIG.DATESHEET.test(s))) return 'ds';
    if (CONFIG.TIMETABLE.test(s)) return 'tt';
    return '';
  };

  // 1) Gmail: .xlsx attachments and Google Sheets links
  const q = ['newer_than:' + CONFIG.NEWER_THAN, CONFIG.FROM,
    '(filename:xlsx OR filename:xls OR "docs.google.com/spreadsheets")'].filter(String).join(' ');
  GmailApp.search(q, 0, CONFIG.MAX_THREADS).forEach(function (thread) {
    thread.getMessages().forEach(function (msg) {
      const subject = msg.getSubject() || '';
      msg.getAttachments({ includeInlineImages: false }).forEach(function (a, idx) {
        const name = a.getName() || '';
        if (!/\.xlsx?$/i.test(name)) return;
        const kind = kindOf(name, subject);
        if (kind) add({ kind: kind, name: name, date: msg.getDate(), source: 'email attachment', ref: { type: 'att', msgId: msg.getId(), idx: idx } });
      });
      const ids = {};
      (msg.getBody().match(/docs\.google\.com\/spreadsheets\/d\/([\w-]{25,})/g) || []).forEach(function (m) { ids[m.split('/d/')[1]] = 1; });
      Object.keys(ids).forEach(function (id) {
        try {
          const f = DriveApp.getFileById(id);
          const kind = kindOf(f.getName(), subject);
          // A linked Google Sheet is live: its own last-edit time is what counts.
          if (kind) add({ kind: kind, name: f.getName(), date: f.getLastUpdated(), source: 'Google Sheet linked in email', ref: { type: 'drive', id: id, sheet: true } });
        } catch (e) { /* no access to that sheet */ }
      });
    });
  });

  // 2) Drive: files shared with you or saved by you
  const since = new Date(Date.now() - 150 * 864e5).toISOString();
  const dq = "modifiedDate > '" + since + "' and trashed = false and (" +
    "title contains 'TT' or title contains 'Time Table' or title contains 'Timetable' or title contains 'date sheet' or title contains 'date_sheet' or title contains 'Datesheet')";
  const it = DriveApp.searchFiles(dq);
  let n = 0;
  while (it.hasNext() && n++ < 40) {
    const f = it.next(), mime = f.getMimeType(), name = f.getName();
    const isSheet = mime === MimeType.GOOGLE_SHEETS;
    if (!isSheet && !/\.xlsx?$/i.test(name)) continue;
    const kind = kindOf(name, '');
    if (kind) add({ kind: kind, name: name, date: f.getLastUpdated(), source: 'Google Drive', ref: { type: 'drive', id: f.getId(), sheet: isSheet } });
  }

  Object.keys(seen).forEach(function (k) { found.push(seen[k]); });
  found.sort(function (a, b) { return b.date - a.date || versionOf_(b.name) - versionOf_(a.name); });
  return found;
}

function download_(c) {
  if (c.ref.type === 'att') return GmailApp.getMessageById(c.ref.msgId).getAttachments({ includeInlineImages: false })[c.ref.idx].getBytes();
  if (c.ref.sheet) {
    const url = 'https://docs.google.com/spreadsheets/d/' + c.ref.id + '/export?format=xlsx';
    const res = UrlFetchApp.fetch(url, { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
    if (res.getResponseCode() !== 200) throw new Error('Google Sheets export failed (' + res.getResponseCode() + ')');
    return res.getContent();
  }
  return DriveApp.getFileById(c.ref.id).getBlob().getBytes();
}

/** "v1.1.5" -> 1001005, used only as a tie-breaker. */
function versionOf_(name) {
  const m = String(name).match(/v(\d+)(?:\.(\d+))?(?:\.(\d+))?/i);
  return m ? (+m[1]) * 1e6 + (+(m[2] || 0)) * 1e3 + (+(m[3] || 0)) : 0;
}

/* ---------- optional: email me when a new version appears ---------- */

/** Run once from the editor to check every hour. */
function installHourlyCheck() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'checkForUpdates') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('checkForUpdates').timeBased().everyHours(1).create();
  checkForUpdates();
}

function checkForUpdates() {
  const props = PropertiesService.getUserProperties();
  const all = findCandidates_();
  const news = [];
  ['tt', 'ds'].forEach(function (kind) {
    const top = all.filter(function (c) { return c.kind === kind; })[0];
    if (!top) return;
    const sig = top.name + '|' + top.date.getTime();
    const key = 'last_' + kind;
    const before = props.getProperty(key);
    if (before && before !== sig) news.push((kind === 'tt' ? 'Timetable: ' : 'Date sheet: ') + top.name + ' (' + top.source + ')');
    props.setProperty(key, sig);
  });
  if (news.length) {
    MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'New FAST timetable / date sheet',
      'A newer version was found:\n\n' + news.join('\n') + '\n\nOpen your timetable app to see what changed for your courses:\n' + ScriptApp.getService().getUrl());
  }
}

/** Run from the editor to see what the script finds, without opening the app. */
function testFind() {
  findCandidates_().slice(0, 10).forEach(function (c) { Logger.log(c.kind + '  ' + c.date + '  ' + c.name + '  [' + c.source + ']'); });
}
