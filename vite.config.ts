import { defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { VitePWA } from 'vite-plugin-pwa';
import type { Plugin } from 'vite';
import { readFileSync } from 'node:fs';

/** Tesseract's own files at fixed addresses, because its worker looks for them by name. */
const OCR: Record<string, string> = {
  'worker.min.js': 'tesseract.js/dist/worker.min.js',
  'tesseract-core-simd-lstm.wasm.js': 'tesseract.js-core/tesseract-core-simd-lstm.wasm.js',
  'eng.traineddata.gz': '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz'
};
const ocr: Plugin = {
  name: 'ocr-files',
  configureServer(server) {
    server.middlewares.use('/ocr/', (req, res, next) => {
      const name = (req.url ?? '').replace(/^\/|\?.*$/g, '');
      if (!(name in OCR)) return next();
      res.setHeader('Content-Type', name.endsWith('.js') ? 'text/javascript' : 'application/octet-stream');
      res.end(readFileSync('node_modules/' + OCR[name]));
    });
  },
  generateBundle() { for (const [name, from] of Object.entries(OCR)) this.emitFile({ type: 'asset', fileName: 'ocr/' + name, source: readFileSync('node_modules/' + from) }); }
};

/** The one server function (api/fees.ts), for `npm run dev`. Vercel runs it on the site. */
const api: Plugin = {
  name: 'api',
  configureServer(server) {
    server.middlewares.use('/api/fees', async (req, res) => {
      const { POST } = await server.ssrLoadModule('/api/fees.ts'), parts: Uint8Array[] = [];
      for await (const c of req) parts.push(c);
      const r: Response = await POST(new Request('http://' + req.headers.host + '/api/fees', { method: 'POST', headers: Object.fromEntries(Object.entries(req.headers).filter((h): h is [string, string] => typeof h[1] === 'string')), body: Buffer.concat(parts) }));
      res.writeHead(r.status, Object.fromEntries(r.headers)).end(await r.text());
    });
  }
};

export default defineConfig({
  plugins: [
    svelte(),
    ocr,
    api,
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'script-defer', // an external file: the site's CSP blocks inline scripts
      manifest: {
        name: 'UET Records', short_name: 'UET Records', description: 'UET Lahore results, attendance, GPA, timetable and exams, saved on your device.',
        start_url: '/', display: 'standalone', background_color: '#141517', theme_color: '#141517',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2}'], globIgnores: ['**/pdf*', '**/ocr/**'], // big files that only some imports need: kept after the first use instead
        runtimeCaching: [{ urlPattern: ({ url, sameOrigin }) => sameOrigin && /^\/assets\/pdf/.test(url.pathname), handler: 'CacheFirst', options: { cacheName: 'pdf-reader', expiration: { maxEntries: 6 } } },
          { urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith('/ocr/'), handler: 'StaleWhileRevalidate', options: { cacheName: 'picture-reader', expiration: { maxEntries: 6 } } }],
        navigateFallbackDenylist: [/\.zip$/] }
    })
  ],
  server: { port: 5174, strictPort: true }, // the extension's bridge is built for this origin
  test: { include: ['tests/**/*.test.ts'] }
});
