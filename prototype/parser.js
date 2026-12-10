/* FAST timetable / datesheet parser. Works in the browser (global XLSX) and in node.
   Every class is keyed by COURSE CODE + SECTION, never by course name. */
var FTParser = (function () {
  const norm = v => (v == null ? '' : String(v)).replace(/\s+/g, ' ').trim();
  const DAYS = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' };
  const dayOf = v => DAYS[norm(v).slice(0, 3).toLowerCase()] || '';
  function toMin(v) {
    const m = norm(v).match(/^(\d{1,2})[:.](\d{2})/);
    if (!m) return null;
    let h = +m[1];
    if (h < 8) h += 12; // "1:00" in afternoon sheets
    return h * 60 + +m[2];
  }
  function rows(ws) { return XLSX.utils.sheet_to_json(ws, { header: 1, defval: null, raw: true }); }
  function findHeader(r, need) {
    for (let i = 0; i < Math.min(r.length, 8); i++) {
      const cells = (r[i] || []).map(c => norm(c).toLowerCase());
      if (need.every(n => cells.includes(n))) return i;
    }
    return -1;
  }
  function versionFrom(text) {
    const m = norm(text).match(/\(?\bv(?:ersion)?\s*([\d]+(?:\.[\d]+)*[a-z]?)\)?/i);
    return m ? m[1] : '';
  }

  function parseTimetable(wb, fileName) {
    const offerings = [];
    let title = '', version = '';
    for (const name of wb.SheetNames) {
      const r = rows(wb.Sheets[name]);
      if (!title) {
        for (const row of r.slice(0, 3)) for (const c of row || []) {
          if (/time\s*table/i.test(norm(c))) { title = norm(c); break; }
        }
      }
      const h = findHeader(r, ['code', 'section']);
      if (h < 0) continue;
      const hdr = r[h].map(c => norm(c).toLowerCase());
      const col = n => hdr.indexOf(n);
      const ci = {
        code: col('code'), title: col('course title'), sec: col('section'), ins: col('instructor name'),
        cr: col('credit hours'), dur: col('duration in minutes'), cat: col('category')
      };
      const meet = [];
      for (let k = 1; k <= 6; k++) {
        const d = col('day ' + k), s = col('slot ' + k), v = col('venue ' + k);
        if (d >= 0 && s >= 0) meet.push([d, s, v]);
      }
      let group = '';
      for (let i = h + 1; i < r.length; i++) {
        const row = r[i] || [];
        const code = norm(row[ci.code]).toUpperCase(), sec = norm(row[ci.sec]);
        if (!code || !sec) { const g = norm(row[ci.title]); if (g && !code) group = g; continue; }
        const dur = parseInt(norm(row[ci.dur]), 10) || 80;
        const slots = [];
        for (const [d, s, v] of meet) {
          const day = dayOf(row[d]), start = toMin(row[s]);
          if (day && start != null) slots.push({ day, start, end: start + dur, room: norm(row[v]) });
        }
        offerings.push({
          key: code + '|' + sec, code, section: sec, title: norm(row[ci.title]),
          teacher: norm(row[ci.ins]), credits: norm(row[ci.cr]), dept: name.trim(), group, slots
        });
      }
    }
    if (!offerings.length) return null;
    version = versionFrom(title) || versionFrom(fileName);
    // de-duplicate identical keys (same code+section listed in two departments)
    const seen = new Map();
    for (const o of offerings) if (!seen.has(o.key)) seen.set(o.key, o);
    return { kind: 'tt', title, version, fileName: fileName || '', offerings: [...seen.values()] };
  }

  function fmtDate(v) {
    if (v instanceof Date) return new Date(v.getFullYear(), v.getMonth(), v.getDate());
    if (typeof v === 'number') { const p = XLSX.SSF.parse_date_code(v); return new Date(p.y, p.m - 1, p.d); }
    const s = norm(v); if (!s) return null;
    const m = s.match(/^(\d{1,2})[-\s/]([A-Za-z]{3,})[-\s/,]*(\d{2,4})$/);
    if (m) {
      const mi = 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(m[2].slice(0, 3).toLowerCase()) / 3;
      let y = +m[3]; if (y < 100) y += 2000;
      if (mi >= 0) return new Date(y, mi, +m[1]);
    }
    const d = new Date(s); return isNaN(d) ? null : new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

  function parseDatesheet(wb, fileName) {
    const exams = [];
    let title = '';
    for (const name of wb.SheetNames) {
      const r = rows(wb.Sheets[name]);
      const h = findHeader(r, ['date', 'code']);
      if (h < 0) continue;
      title = title || r.slice(0, h).map(x => norm((x || []).find(c => norm(c)))).filter(Boolean).join(' · ');
      const hdr = r[h].map(norm), low = hdr.map(s => s.toLowerCase());
      const dCol = low.indexOf('date'), dayCol = low.indexOf('day');
      const pairs = [];
      low.forEach((c, j) => { if (c === 'code') pairs.push([j, j + 1, hdr[j + 1] || '']); });
      let curDate = null;
      for (let i = h + 1; i < r.length; i++) {
        const row = r[i] || [];
        const d = fmtDate(row[dCol]); if (d) curDate = d;
        if (!curDate) continue;
        for (const [c, t, time] of pairs) {
          const code = norm(row[c]).toUpperCase();
          if (!/^[A-Z]{2,3}\d{3,4}[A-Z]?$/.test(code)) continue;
          exams.push({ code, title: norm(row[t]), date: iso(curDate), time: time.replace(/\s+/g, ' '), sheet: name.trim() });
        }
      }
    }
    if (!exams.length) return null;
    return { kind: 'ds', title, version: versionFrom(fileName) || versionFrom(title), fileName: fileName || '', exams };
  }

  function parse(wb, fileName) { return parseTimetable(wb, fileName) || parseDatesheet(wb, fileName); }
  return { parse, parseTimetable, parseDatesheet };
})();
if (typeof module !== 'undefined') module.exports = FTParser;
