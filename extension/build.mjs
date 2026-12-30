// Builds the Chrome extension into extension/dist.
// APP_ORIGINS: comma-separated origins of the UET Records app the extension may hand records to.
// Keep this list exact: any page on these origins can ask for the student's records.
// On Vercel it defaults to the project's production address. `--zip <file>` also packs it for download.
import { build } from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync, copyFileSync, cpSync, readdirSync } from 'node:fs';
import { zipSync } from 'fflate';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, 'dist');
const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const origins = (process.env.APP_ORIGINS || (vercel ? `https://${vercel}` : 'http://localhost:5174,http://127.0.0.1:5174'))
  .split(',').map(s => s.trim().replace(/\/$/, '')).filter(Boolean);

mkdirSync(out, { recursive: true });
await build({
  entryPoints: ['lms', 'bridge', 'background', 'popup'].map(n => join(here, 'src', n + '.ts')),
  outdir: out, bundle: true, format: 'iife', target: 'chrome110', minify: false, logLevel: 'info',
  define: { __APP_ORIGINS__: JSON.stringify(origins) }
});
const manifest = JSON.parse(readFileSync(join(here, 'manifest.json'), 'utf8'));
manifest.content_scripts[1].matches = origins.map(o => o + '/*');
writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest, null, 2));
for (const f of ['popup.html', 'popup.css']) copyFileSync(join(here, 'src', f), join(out, f));
mkdirSync(join(out, 'fonts'), { recursive: true });
for (const w of [400, 500, 600, 700]) copyFileSync(join(here, `../node_modules/@fontsource/poppins/files/poppins-latin-${w}-normal.woff2`), join(out, 'fonts', `${w}.woff2`));
cpSync(join(here, 'icons'), join(out, 'icons'), { recursive: true });

const zip = process.argv.indexOf('--zip');
if (zip > 0) {
  const files = readdirSync(out, { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => join(f.parentPath, f.name));
  writeFileSync(process.argv[zip + 1], zipSync(Object.fromEntries(files.map(f => ['uet-records-extension/' + relative(out, f).replaceAll('\\', '/'), new Uint8Array(readFileSync(f))]))));
}
console.log('Extension built in', out, '\nApp origins:', origins.join(', '));
