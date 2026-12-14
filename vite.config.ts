import { defineConfig } from 'vite';

export default defineConfig({
  publicDir: false,
  build: {
    lib: {
      entry: 'src/index.ts',
      formats: ['es'],
      fileName: () => 'ha-touch.js',
    },
    emptyOutDir: true,
    sourcemap: false,
  },
});