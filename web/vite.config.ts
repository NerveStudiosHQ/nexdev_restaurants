import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// FiveM's NUI loads files relative to the resource URL, so emit a fully
// relative base. Everything is inlined into a single index.html-ish bundle
// under dist/, which we ship and reference from fxmanifest.lua.
export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 2000,
    rollupOptions: {
      output: {
        // Stable filenames so cache-busting between resource reloads stays sane.
        entryFileNames: 'assets/[name].js',
        chunkFileNames: 'assets/[name].js',
        assetFileNames: 'assets/[name].[ext]',
      },
    },
  },
});
