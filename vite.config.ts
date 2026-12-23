/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Rapier's module carries its WebAssembly as 4 MB of base64 text. The package has the same bytes as a
 * file too, so a build serves that instead: a quarter less to download, and compiled as it arrives.
 * Dev and the tests use the module as it is. Anything unexpected (a new version of the package) stops
 * the build rather than change the physics.
 */
function physicsAsFile(): Plugin {
  return {
    name: 'physics-as-file',
    apply: 'build',
    transform: {
      filter: { id: /@dimforge\/rapier3d-compat\/dist\/rapier\.mjs$/ },
      handler(code, id) {
        const inline = [...code.matchAll(/module_or_path:\w+\.toByteArray\("([\w+/=]+)"\)\.buffer/g)];
        const file = readFileSync(id.replace(/rapier\.mjs$/, 'rapier_wasm3d_bg.wasm'));
        if (inline.length !== 1 || !Buffer.from(inline[0][1], 'base64').equals(file))
          return this.error('the physics module is not laid out as expected');
        return {
          code: `import wasm from './rapier_wasm3d_bg.wasm?url';${code.replace(inline[0][0], 'module_or_path:wasm')}`,
          map: null,
        };
      },
    },
  };
}

// Static build, host-agnostic (relative base) so it runs on Cloudflare Pages or any static host.
export default defineConfig({
  base: './',
  plugins: [react(), physicsAsFile()],
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 1100,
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
});
