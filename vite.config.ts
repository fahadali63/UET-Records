import { defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';

export default defineConfig({
  plugins: [svelte()],
  server: { port: 5173, strictPort: true }, // the extension's bridge is built for this origin
  test: { include: ['tests/**/*.test.ts'] }
});
