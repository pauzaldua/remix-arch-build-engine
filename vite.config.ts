/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const rootDir = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react()],
  server: {
    hmr: process.env.DISABLE_HMR !== 'true',
    watch: process.env.DISABLE_HMR === 'true' ? null : {},
  },
  // Two apps served together: Pro (/) and Play (/lab/)
  build: {
    rollupOptions: {
      input: {
        main: resolve(rootDir, 'index.html'),
        lab: resolve(rootDir, 'lab/index.html'),
      },
    },
  },
});
