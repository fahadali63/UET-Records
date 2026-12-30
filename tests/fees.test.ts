// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { challansFrom, isPaid, joinFees, mapFields, outstanding, parseFms, rupees, type FeeItem } from '../src/core/records/fees';
import { diffResults, keepPages } from '../src/core/records/merge';
import { pairs, readPages } from '../src/core/records/portal';
import { stateOf, surveysFrom } from '../src/core/records/surveys';
import { isRecords } from '../src/core/validate';
import type { RecordsStore } from '../src/core/records/types';
import type { Rpc } from '../src/core/records/uet';

// Made-up student and layouts. The menu names are the portal's own; its fields are behind the login, so common ones are used.
const OWN = { 'obe.core.student': [7], 'res.users': [5], 'obe.core.register': [70, 71] }, mine = [7, 'Test Student'], other = [8, 'Someone Else'];
const student = { type: 'many2one', relation: 'obe.core.student', string: 'Student' };
const MODELS: Record<string, { fields: any; rows: any[] }> = {
  'fee.challan': { fields: {
    student_id: student, challan_no: { type: 'char', string: 'Challan No' }, semester_id: { type: 'many2one', relation: 'obe.core.semester', string: 'Semester' }, total_amount: { type: 'float', string: 'Total Amount' }, paid_amount: { type: 'float', string: 'Paid Amount' },
    due_date: { type: 'date', string: 'Due Date' }, payment_date: { type: 'date', string: 'Payment Date' }, state: { type: 'selection', string: 'Status', selection: [['draft', 'Unpaid'], ['done', 'Paid']] }, fee_type: { type: 'char', string: 'Fee Type' },
    bank_id: { type: 'many2one', relation: 'res.bank', string: 'Bank' }, cnic: { type: 'char', string: 'CNIC' }, line_ids: { type: 'one2many', relation: 'fee.line', string: 'Fee Details' } },
    rows: [
      { id: 1, student_id: mine, challan_no: '900001', semester_id: [3, 'Fall 2026'], total_amount: 50000, paid_amount: 0, due_date: '2027-01-10', payment_date: false, state: 'draft', fee_type: 'Tuition fee', bank_id: [1, 'Test Bank'], line_ids: [11, 12] },
      { id: 9, student_id: other, challan_no: '900009', semester_id: false, total_amount: 1, paid_amount: 0, due_date: false, payment_date: false, state: 'draft', fee_type: 'Not mine', bank_id: false, line_ids: [] }] },
  'fee.line': { fields: { name: { type: 'char', string: 'Description' }, amount: { type: 'float', string: 'Amount' } }, rows: [{ id: 11, name: 'Tuition', amount: 45000 }, { id: 12, name: 'Library', amount: 5000 }] },
  'obe.core.student': { fields: { roll_no: { type: 'char', string: 'Roll No' }, father_name: { type: 'char', string: 'Father Name' }, mobile: { type: 'char', string: 'Mobile' } }, rows: [{ id: 7, roll_no: '2099-XYZ-01', father_name: 'Test Parent' }] },
  'course.survey': { fields: { register_id: { type: 'many2one', relation: 'obe.core.register', string: 'Registration' }, subject: { type: 'char', string: 'Subject' }, state: { type: 'selection', string: 'State', selection: [['o', 'Open'], ['s', 'Submitted']] }, end_date: { type: 'date', string: 'End Date' } },
    rows: [{ id: 1, register_id: [70, 'x'], subject: 'XYZ-101 Test Course', state: 's', end_date: '2027-01-05' }, { id: 2, register_id: [71, 'x'], subject: 'XYZ-102L Another Course', state: 'o', end_date: '2027-01-05' }, { id: 3, register_id: [99, 'x'], subject: 'XYZ-999 Not mine', state: 'o', end_date: false }] },
  'no.owner.b': { fields: { name: { type: 'char', string: 'Name' } }, rows: [{ id: 1, name: 'whose?' }] },
  'no.owner': { fields: { name: { type: 'char', string: 'Name' } }, rows: [{ id: 1, name: 'whose?' }] }
};
const MENUS = [['Dues Management', ''], ['Student Profile', 'obe.core.student'], ['Fee Challans', 'fee.challan'], ['COVID19 vaccination c...', 'no.owner'], ['Apply Scholarship', 'no.owner'], ['Surveys For Subjects', 'course.survey'], ['Student Request', 'no.owner.b'], ['Feedback', 'no.owner']];
const asked: any[] = [];
const rpc: Rpc = async (path, p: any) => {
  asked.push([path, p]);
  if (path === '/web/action/load') return { res_model: MENUS[p.action_id][1] };
  if (p.model === 'ir.ui.menu') return MENUS.map(([name, m], i) => ({ id: i, name, action: m && `ir.actions.act_window,${i}` }));
  return p.method === 'fields_get' ? MODELS[p.model].fields : MODELS[p.model].rows;
};

describe('the LMS pages', () => {
  it('reads the wanted menus only: no COVID-19 or feedback', async () => {
    const { sheets, shape } = await readPages(rpc, OWN);
    expect(shape.menus).toEqual(['Student Profile', 'Fee Challans', 'Apply Scholarship', 'Surveys For Subjects', 'Student Request']);
    expect(Object.keys(sheets).sort()).toEqual(['challans', 'profile', 'surveys']);
    expect(shape.notes).toEqual(['Fee Challans: 1 rows of other students were dropped', 'Apply Scholarship: the LMS does not say whose rows they are, so none were kept', 'Surveys For Subjects: 1 rows of other students were dropped', 'Student Request: the LMS does not say whose rows they are, so none were kept']);
  });
  it('uses the menus on the page when it has them, without asking for the list', async () => {
    asked.length = 0;
    await readPages(rpc, OWN, [{ name: 'Fee Challans', action: 'ir.actions.act_window,2' }]);
    expect(asked.some(([, p]) => p.model === 'ir.ui.menu')).toBe(false);
  });
  it('only reads, never asks for identity or contact fields, and puts no values in the shape', async () => {
    asked.length = 0;
    const { shape } = await readPages(rpc, OWN);
    expect(new Set(asked.filter(([p]) => p === '/web/dataset/call_kw').map(([, p]) => p.method))).toEqual(new Set(['search_read', 'fields_get']));
    for (const [, p] of asked) if (p.method === 'search_read' && p.model !== 'ir.ui.menu') for (const f of ['cnic', 'mobile']) expect(p.args[1]).not.toContain(f);
    for (const v of ['900001', '50000', 'Test Student', 'Test Bank', 'Test Parent']) expect(JSON.stringify(shape)).not.toContain(v);
  });
  it('turns challans, heads and the profile into what the app shows', async () => {
    const { sheets } = await readPages(rpc, OWN), [f, ...rest] = await challansFrom(rpc, sheets.challans!);
    expect([f.title, f.no, f.semester, f.amount, f.due, f.dueDate, f.status, f.parts, f.more, rest]).toEqual(['Tuition fee', '900001', 'Fall 2026', 50000, 50000, '2027-01-10', 'Unpaid', [{ title: 'Tuition', amount: 45000 }, { title: 'Library', amount: 5000 }], [['Bank', 'Test Bank']], []]);
    expect(pairs(sheets.profile![0].rows[0], sheets.profile![0].fields)).toEqual([['Roll No', '2099-XYZ-01'], ['Father Name', 'Test Parent']]);
  });
  it('understands other ways of naming the same things', () => {
    expect(mapFields({ name: { type: 'char', string: 'Voucher Number' }, x_net: { type: 'float', string: 'Net Payable' }, bal: { type: 'float', string: 'Balance' }, last: { type: 'date', string: 'Last Date' }, is_paid: { type: 'boolean', string: 'Paid' }, fine: { type: 'float', string: 'Late Fee Fine' } }))
      .toMatchObject({ no: 'name', amount: 'x_net', due: 'bal', dueDate: 'last', status: 'is_paid', paid: '' });
  });
});

describe('course surveys', () => {
  it('lists each subject, the open ones first', async () => {
    const { sheets } = await readPages(rpc, OWN);
    expect(surveysFrom(sheets.surveys!, '2026-12-30').map(s => [s.code, s.subject, s.state, s.until])).toEqual([['XYZ-102L', 'Another Course', 'open', '2027-01-05'], ['XYZ-101', 'Test Course', 'filled', '2027-01-05']]);
  });
  it('tells open, filled and closed apart, and does not guess at a word it does not know', () => {
    const t = '2026-12-30';
    expect(['Open', 'Not Filled', 'Partially completed', 'Pending'].map(s => stateOf(s, null, '', t))).toEqual(['open', 'open', 'open', 'open']);
    expect([stateOf('Completed', null, '', t), stateOf('', true, '', t), stateOf('', false, '', t), stateOf('Open', null, '2026-12-01', t), stateOf('Closed', null, '', t), stateOf('Zeta', null, '', t)]).toEqual(['filled', 'filled', 'open', 'closed', 'closed', 'unknown']);
  });
});

/** The finance site's own markup, with made-up challans. */
const row = (no: string, status: string, program: string, term: string, amount: string, until: string, href = `https://fms.uet.edu.pk/income/api/print_challan_no/${no}`) => `<tr class="open"><td>1 </td><td><strong><a href="${href}" target="_blank">Print </a></strong></td><td><strong>${no} </strong> </td><td><strong>${status} </strong> </td><td>${program}  </td><td>${term}  </td><td> </td><td><strong>${amount} </strong> </td><td><strong>TEST STUDENT </strong> </td><!--<td><strong>1234512345671 </strong> </td> --><td>  </td><td>  </td><td>${until}  </td></tr>`;
const page = (rows: string) => new DOMParser().parseFromString(`<form><table><tr><td>Search</td></tr></table></form><table id="onlineusergrid"><thead><tr>${['S #', ' Print', 'Challan', 'Status ', 'Program ', 'Semester / Month', 'Address', 'Amount ', 'Name ', 'From ', 'To ', 'Exp. Date '].map(h => `<td><strong>${h}</strong></td>`).join('')}</tr><tr></tr></thead><tbody>${rows}</tbody></table>`, 'text/html');

describe('the finance site', () => {
  const items = parseFms(page(row('900001', 'Paid', 'B.Sc Test', '7', '50,000', '08-12-2026') + row('900002', 'Unpaid', '', '0', '500', '14-01-2027', 'javascript:alert(1)')), '2096-XYZ-01')!;
  it('reads challans, with the semester by name and dates day first', () => {
    expect(items.map(f => [f.title, f.no, f.semester, f.amount, f.due, f.dueDate, f.status])).toEqual([['Semester fee', '900001', 'Fall 2099', 50000, 0, '2026-12-08', 'Paid'], ['Miscellaneous challan', '900002', '', 500, 500, '2027-01-14', 'Unpaid']]);
    expect(parseFms(page(row('1', 'Paid', '', '6', '1', '')), '2096-XYZ-01')![0].semester).toBe('Spring 2099');
  });
  it('keeps only its own print links, and never the CNIC', () => {
    expect(items.map(f => f.link)).toEqual(['https://fms.uet.edu.pk/income/api/print_challan_no/900001', undefined]);
    expect(JSON.stringify(items)).not.toMatch(/1234512345671|TEST STUDENT/);
  });
  it('tells an empty result from a changed page', () => {
    expect([parseFms(page('')), parseFms(new DOMParser().parseFromString('<p>Maintenance</p>', 'text/html'))]).toEqual([[], null]);
  });
  it('joins the same challan from both sites, believing the finance site about payment', async () => {
    const { sheets } = await readPages(rpc, OWN), all = joinFees(await challansFrom(rpc, sheets.challans!), items);
    expect(all.map(f => [f.title, f.no, f.status, f.due, f.parts.length])).toEqual([['Miscellaneous challan', '900002', 'Unpaid', 500, 0], ['Tuition fee', '900001', 'Paid', 0, 2]]);
  });
});

const fee = (o: Partial<FeeItem>): FeeItem => ({ key: 'a', title: 'Tuition fee', no: '', semester: 'Fall 2026', amount: 100, paid: null, due: null, dueDate: '', paidDate: '', status: '', parts: [], more: [], ...o });
it('adds up what is still to pay', () => {
  expect(['Paid', 'Unpaid', 'Not paid', 'Partially Paid'].map(status => isPaid(fee({ status })))).toEqual([true, false, false, false]);
  expect(outstanding([fee({ due: 30 }), fee({ status: 'Paid' }), fee({}), fee({ status: 'Cancelled' })]).total).toBe(130);
  expect(rupees(48500.4)).toBe('Rs 48,500');
});
it('reports new and paid challans and opened surveys, and keeps a page that failed this time', () => {
  const store = (x: Partial<RecordsStore> = {}, roll = '2099-XYZ-01'): RecordsStore => ({ schema: 2, student: { rollNo: roll }, updatedAt: '2026-12-13T00:00:00Z', marks: {}, attendance: {}, transcript: {}, warnings: [], ...x });
  const fees = (...items: FeeItem[]) => ({ fees: { readAt: '', items } }), a = fee({ due: 100 });
  const survey = { key: 's', subject: 'Test Course', code: '', title: '', teacher: '', semester: '', state: 'open' as const, status: 'Open', until: '', more: [] };
  expect(diffResults(store({ ...fees(a), surveys: [] }), store({ ...fees({ ...a, due: 0 }, fee({ key: 'b', title: 'Hostel dues', dueDate: '2027-01-05' })), surveys: [survey] }))).toEqual(['Fees: Tuition fee, Fall 2026 is paid', 'Fees: Hostel dues, Fall 2026, Rs 100, due 2027-01-05', 'Survey open: Test Course']);
  expect(diffResults(store(), store(fees(a)))).toEqual([]);
  const old = store({ ...fees(a), surveys: [survey], dues: { profile: [['A', 'B']] } });
  expect(keepPages(old, store({ dues: { summary: [] } }))).toMatchObject({ fees: old.fees, surveys: [survey], dues: { profile: [['A', 'B']], summary: [] } });
  expect(keepPages(old, store({}, '2099-XYZ-02')).fees).toBeUndefined();
  expect([isRecords(old), isRecords(store()), isRecords(store(fees({ ...a, link: 'https://example.com' })))]).toEqual([true, true, false]);
});
