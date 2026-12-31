import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { crx } from '@crxjs/vite-plugin';
import manifest from './manifest.json' with { type: 'json' };

export default defineConfig({
  root: 'extension',
  plugins: [react(), crx({ manifest })],
  build: {
    // Service worker has no document: Vite's modulepreload polyfill
    // breaks every dynamic import in the background (stealth, pools, zama).
    modulePreload: false,
    outDir: '../dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        options: 'extension/src/options/index.html',
        offscreen: 'extension/src/offscreen/index.html',
      },
    },
  },
});
