import { defineConfig } from '@playwright/test';
import base from '../../playwright.config';

/*
 * The walk-through tools (tools/dive/*.dive.ts): one game played start to end as a person would, with a
 * picture and the words spoken at every step, for a deep dive to judge (tools/dive/README.md).
 *
 *   DIVE_OUT=<folder> [DIVE_URL=http://localhost:4398/] npx playwright test --config tools/dive/playwright.config.ts train
 *
 * With DIVE_URL the walk uses a site that is already being served (one build, many walks); without it
 * the game is built and served like the browser tests (E2E_PORT).
 */
const url = process.env.DIVE_URL;

export default defineConfig({
  ...base,
  testDir: '.',
  testMatch: '**/*.dive.ts',
  workers: 1,
  timeout: 15 * 60_000,
  // A step that cannot be done as written gives up quickly and is written down; the walk goes on.
  use: { ...base.use, ...(url ? { baseURL: url } : {}), actionTimeout: 8_000 },
  webServer: url ? undefined : base.webServer,
});
