/** The course surveys the LMS asks students to fill in ("Surveys For Subjects"). */
import { clean, label, pairs, pick, type Fields, type Pair, type Sheet } from './portal';

/** open: still to fill in. filled: done. closed: ended without the student's answers. unknown: the LMS uses a word the app does not know. */
export type SurveyState = 'open' | 'filled' | 'closed' | 'unknown';
export interface Survey { key: string; subject: string; code: string; title: string; teacher: string; semester: string; state: SurveyState; status: string; until: string; more: Pair[] }

export function stateOf(status: string, filled: boolean | null, until: string, today: string): SurveyState {
  if (filled) return 'filled';
  if (/\b(not|un|in)[\s-]*(filled|submitted|complete[d]?|attempted|done)\b|\b(pending|draft|new|open|opened|start|started|progress|partial\w*|skip|remaining|available)\b/i.test(status)) return until && until < today ? 'closed' : 'open';
  if (/\b(filled|submitted|complete[d]?|done|attempted|answered)\b/i.test(status)) return 'filled';
  if (/\b(closed?|expired|ended|cancel\w*|locked)\b/i.test(status)) return 'closed';
  if (filled === false) return until && until < today ? 'closed' : 'open';
  return 'unknown';
}

export function surveysFrom(sheets: Sheet[], today: string): Survey[] {
  return sheets.flatMap(({ menu, model, fields, rows }) => {
    const map = mapSurvey(fields);
    return rows.map((r): Survey => {
      const text = (k: string) => (k ? label(fields[k], r[k]) : '');
      const subject = text(map.subject) || text(map.title) || clean(menu), code = subject.match(/\b[A-Za-z]{2,5}-\d{3}[A-Za-z]?\b/)?.[0] ?? '';
      const until = text(map.until).slice(0, 10), status = text(map.status), filled = map.filled ? !!r[map.filled] : null;
      return { key: `${model},${r.id}`, subject: clean(subject.replace(code, '').replace(/^[\s:–-]+/, '')) || subject, code, title: map.title && map.subject ? text(map.title) : '', teacher: text(map.teacher), semester: text(map.semester), state: stateOf(status, filled, until, today), status: status || (filled === null ? '' : filled ? 'Filled' : 'Not filled'), until, more: pairs(r, fields, Object.values(map), 10).filter(([k]) => !/\bstudent\b/i.test(k)) };
    });
  }).sort((a, b) => 'open unknown closed filled'.indexOf(a.state) - 'open unknown closed filled'.indexOf(b.state) || a.subject.localeCompare(b.subject));
}
function mapSurvey(fields: Fields) {
  const used = new Set<string>();
  return {
    subject: pick(fields, ['many2one', 'char'], [/\b(subject|course)\b/i, /\b(section|register|registration)\b/i], /\b(teacher|faculty|status|code)\b/i, used),
    teacher: pick(fields, ['many2one', 'char'], [/\b(teacher|faculty|instructor|employee)\b/i], /^$/, used),
    semester: pick(fields, ['many2one', 'char', 'selection'], [/\bsemester\b/i, /\b(term|session)\b/i], /^$/, used),
    status: pick(fields, ['selection', 'char'], [/\b(survey|filled|fill)\s*(status|state)\b/i, /\b(status|state)\b/i], /^$/, used),
    filled: pick(fields, ['boolean'], [/\b(filled|submitted|completed?|done|attempted)\b/i], /^$/, used),
    until: pick(fields, ['date', 'datetime'], [/\b(end|close|closing|last|due|deadline|until|expiry|to)\b/i], /^$/, used),
    title: pick(fields, ['many2one', 'char'], [/\bsurvey\b/i, /\b(title|name)\b/i], /\b(student|user|token|url|link)\b/i, used)
  };
}
