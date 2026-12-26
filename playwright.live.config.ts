import { defineConfig } from '@playwright/test';
import base from './playwright.config';

/**
 * The browser tests against a site that is already deployed (`npm run test:live -- <spec files>`).
 *
 * The everyday run builds this checkout and serves it on this machine, so it says nothing about
 * what the deployed site does. This run starts no server at all: every test opens LIVE_URL, so a
 * pass means the deployed build passed. It is for a handful of specs after a merge (the ones for
 * what the merge changed), not the whole suite: the site is far away and one worker is used, so
 * two tests never share the site's saved game by accident of timing.
 *
 * - LIVE_URL: the site, e.g. the dev alias or a PR preview. Required; the run stops without it,
 *   so it can never fall back to a local server and pass on the wrong build.
 * - VERCEL_AUTOMATION_BYPASS_SECRET: needed for previews and the dev alias (they are behind
 *   Vercel's deployment protection; see "Verifying a deploy" in docs/dev.md). It is sent as a
 *   header on every request, with a second header that asks Vercel for a cookie, because the
 *   service worker's own requests do not carry the header. Not needed for the public site.
 *
 * Run the specs from a checkout of the commit that was deployed: a spec newer or older than the
 * site tests something the site does not have.
 */
const given = process.env.LIVE_URL;
if (!given) throw new Error('LIVE_URL is not set. Give the deployed site to test, e.g. LIVE_URL=https://… npm run test:live -- tests/e2e/train.spec.ts');
const url = given.endsWith('/') ? given : `${given}/`;
const secret = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;

export default defineConfig({
  ...base,
  workers: Number(process.env.E2E_WORKERS) || 1,
  webServer: undefined,
  use: {
    ...base.use,
    baseURL: url,
    ...(secret ? { extraHTTPHeaders: { 'x-vercel-protection-bypass': secret, 'x-vercel-set-bypass-cookie': 'true' } } : {}),
  },
  metadata: { live: url },
});
