import { defineConfig } from '@playwright/test';
import base from './playwright.config';

/** Captures PR screenshots and a short recording at tablet landscape size into docs/media/. */
export default defineConfig({
  ...base,
  testDir: 'tests/media',
  use: { ...base.use, video: 'off' },
});
