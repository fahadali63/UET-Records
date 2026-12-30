/**
 * The one piece of this site that runs on a server. Browsers do not let a page read another website, so this passes a
 * CNIC on to UET's public "Search Challan Status" page and hands the result back. It stores and logs nothing, answers
 * only this site's own pages, and takes the names out, so it tells no more than the challans.
 * No imports: Vercel runs this file as it is.
 */
const FMS = 'https://fms.uet.edu.pk/income/login/search_by_cnic';

const say = (status: number, body: object) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });

/** The result table without the student's name and the CNIC the page hides in comments. null when there is no such table. */
export function tableOnly(html: string): string | null {
  const table = html.replace(/<!--[\s\S]*?-->/g, '').match(/<table[^>]*id="onlineusergrid"[\s\S]*?<\/table>/i)?.[0];
  if (!table) return null;
  const cell = /<t[dh]\b[^>]*>[\s\S]*?<\/t[dh]>/gi, heads = (table.match(/<tr[\s\S]*?<\/tr>/i)?.[0].match(cell) ?? []).map(c => c.replace(/<[^>]+>/g, '').trim().toLowerCase());
  const hide = new Set(heads.flatMap((h, i) => (/^(name|address|cnic)/.test(h) ? [i] : [])));
  return table.replace(/<tbody[\s\S]*<\/tbody>/i, body => body.replace(/<tr[\s\S]*?<\/tr>/gi, tr => { let i = 0; return tr.replace(cell, c => (hide.has(i++) ? '<td></td>' : c)); }));
}

export async function POST(request: Request): Promise<Response> {
  const from = request.headers.get('origin'), host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  let same = false;
  try { same = !!from && new URL(from).host === host; } catch { /* not an address */ }
  if (!same || !request.headers.get('content-type')?.startsWith('application/json')) return say(403, { error: 'Only UET Records can ask this.' });
  const cnic = await request.json().then(b => (typeof b?.cnic === 'string' ? b.cnic : ''), () => '');
  if (!/^\d{13}$/.test(cnic)) return say(400, { error: 'A CNIC has 13 digits.' });
  try {
    const r = await fetch(FMS, { method: 'POST', signal: AbortSignal.timeout(9000), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ strSearch: cnic, strSraechBy: 'candidate_nic', search: 'Search' }) }); // the site's own spelling
    if (!r.ok) return say(502, { error: `UET's finance site answered with an error (${r.status}). Try again later.` });
    const table = tableOnly(await r.text());
    return table ? say(200, { table }) : say(502, { error: "UET's finance site has changed its page, so it could not be read." });
  } catch { return say(504, { error: "UET's finance site did not answer. Try again later." }); }
}
