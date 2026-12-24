import { defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    svelte(),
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
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2}'], navigateFallbackDenylist: [/\.zip$/] }
    })
  ],
  server: { port: 5174, strictPort: true }, // the extension's bridge is built for this origin
  test: { include: ['tests/**/*.test.ts'] }
});
