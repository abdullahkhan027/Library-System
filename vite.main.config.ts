import { defineConfig } from 'vite';

// https://vitejs.dev/config
export default defineConfig({
  build: {
    rollupOptions: {
      external: ['node:sqlite', 'node:path', 'node:fs', 'better-sqlite3']
    }
  }
});
