import { defineConfig, devices } from '@playwright/test';

/** E2E_PORT lets several checkouts run the tests side by side on one machine. */
const PORT = Number(process.env.E2E_PORT) || 4173;

/** Smoke tests run against the production build (that's where the service worker exists). */
export default defineConfig({
  testDir: 'tests/e2e',
  /** Every world test now walks in through the picture map, and the full suite runs on a shared, often loaded machine. */
  timeout: 60_000,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}/`,
    viewport: { width: 1180, height: 820 },
    hasTouch: true,
    isMobile: false,
    serviceWorkers: 'allow',
  },
  projects: [{ name: 'tablet-landscape', use: { ...devices['Desktop Chrome'], viewport: { width: 1180, height: 820 }, hasTouch: true } }],
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
