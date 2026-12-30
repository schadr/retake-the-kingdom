// SPDX-License-Identifier: GPL-3.0-only
import { defineConfig } from 'vite';

export default defineConfig({
  // Relative base keeps static builds portable across root and subpath hosts (e.g. GitHub Pages).
  base: './',
  build: {
    outDir: 'dist',
    target: 'es2022',
    sourcemap: false,
  },
  server: {
    port: 5173,
    strictPort: false,
  },
  preview: {
    port: 4173,
    strictPort: false,
  },
});
