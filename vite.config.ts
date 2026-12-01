import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { crx } from '@crxjs/vite-plugin';
import manifest from './manifest.json' with { type: 'json' };

const faviconBase64 = fs
  .readFileSync(fileURLToPath(new URL('./public/icons/icon48.png', import.meta.url)))
  .toString('base64');
const FAVICON_DATA_URL = `data:image/png;base64,${faviconBase64}`;

export default defineConfig({
  plugins: [react(), crx({ manifest })],
  define: {
    __FAVICON_DATA_URL__: JSON.stringify(FAVICON_DATA_URL),
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
    rollupOptions: {
      input: {
        offscreen: 'src/offscreen/index.html',
      },
    },
  },
});
