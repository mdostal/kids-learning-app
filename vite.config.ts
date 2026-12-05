import { defineConfig } from 'vitest/config';
import { VitePWA } from 'vite-plugin-pwa';
import { readdirSync } from 'node:fs';
import { LAUNCH_BLOCK } from './src/core/lantern/worldMap';

/**
 * World tiles outside the launch block stay out of the install download (they are
 * only shown with ?world=all while the map is being built), so the first download stays small.
 */
const TILE_RE = /^c(-?\d+)r(-?\d+)\.webp$/;
const outerTiles = readdirSync('public/assets/lantern/worlds/tiles')
  .filter((f) => {
    const m = TILE_RE.exec(f);
    if (!m) return false;
    const [col, row] = [Number(m[1]), Number(m[2])];
    return col < LAUNCH_BLOCK.cols[0] || col > LAUNCH_BLOCK.cols[1] || row < LAUNCH_BLOCK.rows[0] || row > LAUNCH_BLOCK.rows[1];
  })
  .map((f) => `assets/lantern/worlds/tiles/${f}`);

export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    // Phaser is one big chunk; that's expected.
    chunkSizeWarningLimit: 2000,
    // Art SVGs (docs/art) stay real files: Phaser's loader can't read Vite's inline svg data URLs.
    assetsInlineLimit: (file) => (file.endsWith('.svg') ? false : undefined),
  },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false, // registered in src/pwa.ts
      includeAssets: ['icons/icon.svg'],
      manifest: {
        name: 'Kids Learning App',
        short_name: 'Kids App',
        description: 'Walk around, step through doors, play and learn.',
        display: 'fullscreen',
        orientation: 'landscape',
        background_color: '#bfe8ff',
        theme_color: '#5bb8f0',
        start_url: './',
        scope: './',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
      workbox: {
        // Painted art (public/assets/lantern) is jpg, png and webp; it is cached at install like everything else.
        globPatterns: ['**/*.{js,css,html,svg,png,jpg,webp,json,webmanifest}'],
        globIgnores: ['**/node_modules/**', ...outerTiles],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallback: 'index.html',
      },
    }),
  ],
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'jsdom',
  },
});
