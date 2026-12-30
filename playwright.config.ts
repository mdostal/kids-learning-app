import { defineConfig, devices } from '@playwright/test';
import { cpus, loadavg } from 'node:os';

/**
 * How much longer than usual the waits are. Dragon is shared by many agents and its load swings
 * from idle to five times its cores (founder, 2026-12-05: it stays that way), so a fixed 5 s wait
 * fails on a busy hour with nothing wrong. The load per core when the run starts picks 1, 2 or 3;
 * E2E_SCALE sets it by hand. It is put in the environment so the test workers use the same value.
 * Only waits for something to happen are stretched; a short wait that checks something is quick
 * (a guide that must not walk) keeps its own number.
 */
const busy = loadavg()[0] / cpus().length;
process.env.E2E_SCALE ||= String(busy > 3 ? 3 : busy > 1.5 ? 2 : 1);
const SCALE = Number(process.env.E2E_SCALE) || 1;

/** E2E_PORT lets several checkouts run the tests side by side on one machine. */
const PORT = Number(process.env.E2E_PORT) || 4173;

/** Smoke tests run against the production build (that's where the service worker exists). */
/** Chrome's fake microphone, with its permission prompt answered, for the Voice Studio spec. Every run has it, so no spec sets its own browser flags (which would drop the renderer's). */
export const FAKE_MIC = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'];

export default defineConfig({
  testDir: 'tests/e2e',
  /** Measuring tools (tests/e2e/*.measure.ts) run only when asked for: E2E_MEASURE=1. */
  testMatch: process.env.E2E_MEASURE ? '**/*.measure.ts' : '**/*.spec.ts',
  /** Every world test now walks in through the picture map, and the full suite runs on a shared, often loaded machine. */
  timeout: 60_000 * SCALE,
  expect: { timeout: 5_000 * SCALE },
  /**
   * Each worker is a Chrome drawing in software (no GPU: see launchOptions below), so the default (half the cores, 16 on dragon) starves
   * every test's frames on a busy box: walks and fades crawl and tests time out. Six finish the suite as fast
   * and keep each test's timing steady. E2E_WORKERS overrides it.
   */
  workers: Number(process.env.E2E_WORKERS) || 6,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}/`,
    viewport: { width: 1180, height: 820 },
    hasTouch: true,
    isMobile: false,
    serviceWorkers: 'allow',
    /**
     * No WebGL in the test browser, so Phaser (type AUTO, src/main.ts) draws with its Canvas renderer.
     * Headless Chrome has no GPU here and drew WebGL in software (SwiftShader): about 7 frames a second
     * on a loaded box, with each tap taking close to a second to land, so walks, fades and taps ran out
     * the tests' waits. On Canvas the same page draws about 50 frames a second and a tap takes under
     * 0.2 s, and the suite stops eating the shared CPU. The game uses no WebGL-only feature, and the
     * tests read its state from data-* attributes, not pixels.
     */
    // --mute-audio: headless Chrome still plays sound on macOS; the narrator played out loud on hive (12/08).
    launchOptions: { args: ['--disable-gpu', '--disable-3d-apis', '--mute-audio', ...FAKE_MIC] },
  },
  projects: [{ name: 'tablet-landscape', use: { ...devices['Desktop Chrome'], viewport: { width: 1180, height: 820 }, hasTouch: true } }],
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: false,
    // The build is slow when the machine is busy; E2E_SERVER_TIMEOUT (ms) gives it longer.
    timeout: Number(process.env.E2E_SERVER_TIMEOUT ?? 120_000),
  },
});
