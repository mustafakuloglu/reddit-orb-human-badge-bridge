import { defineConfig } from 'vite';

export default defineConfig({
  base: '/reddit-orb-human-badge-bridge/',
  build: {
    outDir: 'docs',
    emptyOutDir: true,
  },
});
