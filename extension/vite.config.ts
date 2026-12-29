import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { crx } from '@crxjs/vite-plugin';
import manifest from './manifest.json' with { type: 'json' };

export default defineConfig({
  root: 'extension',
  plugins: [react(), crx({ manifest })],
  build: {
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
