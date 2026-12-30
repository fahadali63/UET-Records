import { describe, expect, it } from 'vitest';
import { POST as relay, tableOnly } from '../api/fees';

describe('the relay to the finance site', () => {
  const html = `<html><table id="onlineusergrid"><thead><tr>${['S #', 'Challan', 'Amount', 'Name'].map(h => `<td><strong>${h}</strong></td>`).join('')}</tr></thead><tbody><tr><td>1</td><td>900001</td><td>500</td><td>TEST STUDENT</td><!--<td>1234512345671</td>--></tr></tbody></table></html>`;
  const post = (body: unknown, headers: Record<string, string> = {}) => new Request('https://app.test/api/fees', { method: 'POST', headers: { origin: 'https://app.test', host: 'app.test', 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  it('takes out the name and the hidden CNIC, and keeps the challan', () => {
    const t = tableOnly(html)!;
    expect(t).not.toMatch(/TEST STUDENT|1234512345671/);
    expect(t.match(/<td>[^<]*<\/td>/g)).toEqual(['<td>1</td>', '<td>900001</td>', '<td>500</td>', '<td></td>']);
    expect(tableOnly('<p>Maintenance</p>')).toBeNull();
  });
  it('answers only this site, and only a whole CNIC, before asking anyone', async () => {
    const real = globalThis.fetch; let asked = 0;
    globalThis.fetch = (async () => { asked++; return new Response(html); }) as typeof fetch;
    try {
      const codes = [];
      for (const r of [post({ cnic: '1234512345671' }, { origin: 'https://elsewhere.test' }), post({ cnic: '1234512345671' }, { 'content-type': 'text/plain' }), post({ cnic: '123' }), post(null)]) codes.push((await relay(r)).status);
      expect([codes, asked]).toEqual([[403, 403, 400, 400], 0]);
      const good = await relay(post({ cnic: '1234512345671' }));
      expect([good.status, good.headers.get('cache-control'), asked]).toEqual([200, 'no-store', 1]);
    } finally { globalThis.fetch = real; }
  });
});
