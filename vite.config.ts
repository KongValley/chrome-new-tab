import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: { index: 'index.html', background: 'src/background.ts' },
      output: {
        entryFileNames: ({ name }) => name === 'background' ? 'background.js' : 'assets/[name]-[hash].js',
      },
    },
  },
});
