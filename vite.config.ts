/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';

/** CrazyGames build only (`vite build --mode crazygames`): load their HTML5 SDK v3 before the game. */
const CRAZYGAMES_SDK = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';
function crazyGamesSdk(): Plugin {
  return {
    name: 'crazygames-sdk',
    transformIndexHtml: () => [{ tag: 'script', attrs: { src: CRAZYGAMES_SDK }, injectTo: 'head-prepend' }],
  };
}

// Static build, host-agnostic (relative base) so it runs on Cloudflare Pages or any static host.
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: mode === 'crazygames' ? [react(), crazyGamesSdk()] : [react()],
  build: {
    outDir: mode === 'crazygames' ? 'dist-crazygames' : 'dist',
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 4600,
    rollupOptions: {
      output: {
        // keep the big, rarely-changing libraries in their own long-cached chunks
        manualChunks(id: string) {
          if (id.includes('@dimforge/rapier3d')) return 'physics';
          if (id.includes('node_modules/three/') || id.includes('node_modules/postprocessing/'))
            return 'three';
          if (
            id.includes('node_modules/react') ||
            id.includes('node_modules/scheduler') ||
            id.includes('node_modules/zustand')
          )
            return 'ui-vendor';
          return undefined;
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['tests/unit/**/*.test.ts', 'tests/sim/**/*.test.ts'],
    testTimeout: 120000,
    // setup hooks build and compose whole courses; on a busy machine that outlasts the 10 s default
    hookTimeout: 60000,
  },
}));
