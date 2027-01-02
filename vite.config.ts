import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { execSync } from 'node:child_process';
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CORE_BLOCK, tilesOutside } from './src/core/lantern/tileBlocks';
import { installs, LATER_SUFFIX, readVoiceSets } from './scripts/voice-sets.mjs';

/**
 * Dev-server-only HMR listener (`ramble:save-dev-map`) so local `npm run dev`
 * sessions can save Dev Map Editor patches straight to `.dev-map-layout.json`
 * with zero network APIs (`fetch`/`XHR`) anywhere in `src/`.
 */
function devMapSavePlugin() {
  return {
    name: 'ramble-dev-map-save',
    configureServer(server: { ws: { on: (event: string, fn: (data: unknown) => void) => void } }) {
      server.ws.on('ramble:save-dev-map', (payload) => {
        try {
          const outPath = fileURLToPath(new URL('./.dev-map-layout.json', import.meta.url));
          writeFileSync(outPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
        } catch {
          // ignore write errors in dev helper
        }
      });
    },
  };
}

/**
 * World tiles outside the core stay out of the install download, so it stays small: those of open land are a
 * background pack (scripts/packs.mjs), the rest are only shown with ?world=all while the map is being built.
 */
const outerTiles = tilesOutside(CORE_BLOCK, readdirSync(fileURLToPath(new URL('./public/assets/lantern/worlds/tiles', import.meta.url))))
  .map((f) => `assets/lantern/worlds/tiles/${f}`);

/**
 * Voice sets outside the first-visit install (scripts/voice-sets.mjs): their packs stay on the server.
 * Only the default voice is installed; a set a grown-up picks instead is saved for offline when picked
 * (src/core/voiceDownload.ts, behind a switch), so a second voice never grows the first download.
 */
const voiceRoot = fileURLToPath(new URL('./public/audio/voice', import.meta.url));
const voiceSets = readVoiceSets(fileURLToPath(new URL('.', import.meta.url)));
const outerVoices = (existsSync(voiceRoot) ? readdirSync(voiceRoot) : [])
  .filter((v) => !v.includes('.') && !installs(v, voiceSets))
  .map((v) => `audio/voice/${v}.packs/**`);

/**
 * This build's name: the commit it was made from. Shown on the grown-ups page and set on the game
 * element (`data-build`), so anyone can tell which version a device is running (src/core/update.ts).
 */
function buildName(): string {
  const given = process.env.BUILD_ID ?? process.env.VERCEL_GIT_COMMIT_SHA;
  if (given) return given.slice(0, 12);
  try {
    return execSync('git rev-parse --short=12 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return 'unknown';
  }
}
const BUILD = buildName();

/**
 * The page's stylesheet link goes from the head to just after the loading screen. A stylesheet in the head
 * holds back the first paint until it has arrived, and the loading screen has to paint at once (index.html
 * `#boot` carries its own styles).
 */
function paintBootFirst(): Plugin {
  return {
    name: 'ramble-paint-boot-first',
    apply: 'build',
    enforce: 'post',
    transformIndexHtml: {
      order: 'post',
      handler: (html) => {
        const link = /\s*<link rel="stylesheet"[^>]*>/.exec(html)?.[0];
        const mark = '<!-- /boot:html -->';
        if (!link || !html.includes(mark)) throw new Error('index.html: no stylesheet link or no boot:html mark');
        return html.replace(link, '').replace(mark, `${mark}${link}`);
      },
    },
  };
}

export default defineConfig({
  base: './',
  define: { __BUILD__: JSON.stringify(BUILD) },
  build: {
    target: 'es2022',
    // Phaser is one big chunk; that's expected.
    chunkSizeWarningLimit: 2000,
    // Art SVGs (docs/art) stay real files: Phaser's loader can't read Vite's inline svg data URLs.
    assetsInlineLimit: (file) => (file.endsWith('.svg') ? false : undefined),
  },
  plugins: [
    devMapSavePlugin(),
    paintBootFirst(),
    VitePWA({
      // The worker this builds WAITS once fetched, until a page sends it SKIP_WAITING (src/pwa.ts does, on the
      // bar's tap). `public/sw-update.js` is the part of it that moves on pages saved from builds with no bar.
      registerType: 'autoUpdate',
      injectRegister: false, // registered in src/pwa.ts
      includeAssets: [
        'favicon.ico',
        'icons/favicon-16.png',
        'icons/favicon-32.png',
        'icons/apple-touch-icon.png',
        'icons/icon-maskable-512.png',
      ],
      manifest: {
        id: './',
        name: 'Ramble Hollow',
        short_name: 'Ramble Hollow',
        description: 'Walk around Ramble Hollow, step through cozy doors, play and learn.',
        display: 'fullscreen',
        orientation: 'landscape',
        background_color: '#183054',
        theme_color: '#183054',
        start_url: './',
        scope: './',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Bump cacheId so returning devices that precached unhashed assets/lantern/** with revision: null
        // drop the old precache bucket completely on activation (see public/sw-update.js).
        cacheId: 'kla-v2',
        // Painted art (public/assets/lantern) is jpg, png and webp; it is cached at install like everything else.
        // The recorded voice goes in as a few packs (scripts/pack-voice.mjs), never as one file per line:
        // public/sw-update.js cuts each clip out of its pack. The arrival clip (mp4) is precached on every
        // device too, and sw-update.js serves it in byte ranges for iOS.
        globPatterns: ['**/*.{js,css,html,ico,svg,png,jpg,webp,json,webmanifest,ogg,pack,mp4}'],
        // The large map tiles are a background pack (scripts/packs.mjs): they arrive once the game is saved.
        // The Voice Studio and Sound Audit chunks (dev/preview only, src/ui/voiceStudio/ and
        // src/ui/soundAuditStudio.ts, ?soundAudit=1) stay out of a child's install.
        // A voice's later clips (content/voice-later.json) are in packs of their own, fetched after the install.
        // The link-preview card (icons/og-share.jpg, 85 KB) is for crawlers fetching index.html, never for play.
        // The painted art's provenance record (assets/lantern/manifest.json, ~0.3 MB) is read by tests and tools,
        // never by the app, so it ships with the site but stays out of the install budget.
        // The arrival's landing frame (landing.webp, 0.09 MB) is what the build checks the clip's last frame against; the app never shows it.
        globIgnores: ['**/node_modules/**', 'icons/og-share.jpg', 'audio/voice/*/*.ogg', `audio/voice/*${LATER_SUFFIX}.packs/**`, 'assets/voiceStudio*.js', 'assets/soundAuditStudio-*.js', 'assets/lantern/manifest.json', 'assets/lantern/arrival/landing.webp', 'assets/lantern/worlds/tiles2x/**', ...outerTiles, ...outerVoices],
        // Only Vite's direct content-hashed outputs under assets/<name>-<hash>.<ext> are immutable.
        // Never skip revision hashing for public/assets/lantern/** — the Workbox default (/^assets\//)
        // matched them and emitted revision: null, freezing painted art across deploys.
        dontCacheBustURLsMatching: /^assets\/[^/]+-[A-Za-z0-9_-]{8}\.[^/]+$/,
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallback: 'index.html',
        importScripts: ['sw-update.js'],
      },
    }),
  ],
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'jsdom',
    // Dragon is shared and its load can rise in the middle of a run, so the 5 s default is a constant 20 s here (t-121).
    testTimeout: 20_000,
  },
});
