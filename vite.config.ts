import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Silences jolt-physics WASM's optional Node.js `node:module` import in browser builds.
 * In browsers, Jolt runs purely in WASM and never invokes createRequire().
 */
const stubNodeModule = {
  name: 'stub-node-module',
  enforce: 'pre' as const,
  resolveId(id: string) {
    if (id === 'node:module') return '\0node-module-stub';
    return null;
  },
  load(id: string) {
    if (id === '\0node-module-stub') {
      return 'export const createRequire = () => () => ({}); export default { createRequire };';
    }
    return null;
  },
};

export default defineConfig({
  plugins: [stubNodeModule, react(), tailwindcss()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
          jolt: ['jolt-physics/wasm'],
        },
      },
    },
  },
});
