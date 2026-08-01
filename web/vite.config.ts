import { createReadStream, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const here = path.dirname(fileURLToPath(import.meta.url));
const IMAGES_DIR = path.resolve(here, '..', 'images');

// txData mounts every resource as an NTFS junction, so the same folder has two
// absolute paths: the junction you cd into and the workspace path it points at.
// Vite realpaths its config file but takes `root` (and the dep optimizer takes
// its esbuild output keys) from `process.cwd()`, which cmd.exe keeps as the
// junction. The two disagree and dev dies twice over:
//
//   Failed to load url /src/main.tsx        <- resolved id realpaths outside root
//   TypeError: Cannot read properties of undefined (reading 'imports')
//                                           <- path.relative(cwd, cacheDir) misses
//                                              every key in the esbuild metafile
//
// Anchoring cwd to the config's own directory makes root, the cache dir and
// resolved ids agree no matter which of the two paths you launched from.
if (process.cwd() !== here) process.chdir(here);

// Dev only. In FiveM the NUI reaches item art through `nui://<resource>/images`,
// which resolves to nothing in a browser tab. Serving the resource's real
// images/ folder at /images lets the preview show actual item art instead of
// the fallback cube. Never runs during `build` (apply: 'serve').
function devItemImages(): Plugin {
  return {
    name: 'nexdev-dev-item-images',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/images', (req, res, next) => {
        const rel = decodeURIComponent((req.url ?? '').split('?')[0]).replace(/^\/+/, '');
        // Reject traversal; the folder is flat PNGs anyway.
        if (!rel || rel.includes('..') || rel.includes('/') || rel.includes('\\')) return next();
        const file = path.join(IMAGES_DIR, rel);
        try {
          if (!statSync(file).isFile()) return next();
        } catch {
          return next();
        }
        res.setHeader('Content-Type', rel.endsWith('.png') ? 'image/png' : 'application/octet-stream');
        res.setHeader('Cache-Control', 'max-age=3600');
        createReadStream(file).pipe(res);
      });
    },
  };
}

// FiveM's NUI loads files relative to the resource URL, so emit a fully
// relative base. Everything is inlined into a single index.html-ish bundle
// under dist/, which we ship and reference from fxmanifest.lua.
export default defineConfig({
  plugins: [react(), devItemImages()],
  base: './',
  // Explicit, so root never silently follows whichever path you cd'd through.
  root: here,
  server: {
    port: 5173,
    strictPort: false,
    open: true,
  },
  preview: {
    port: 4173,
  },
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
