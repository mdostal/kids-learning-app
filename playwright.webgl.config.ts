import { defineConfig } from '@playwright/test';
import base from './playwright.config';

/**
 * The same browser tests on WebGL, the renderer every tablet uses (`npm run test:webgl`).
 *
 * The everyday run (playwright.config.ts) draws with Canvas, because WebGL in software starved
 * the tests' frames. So nothing in it can see a WebGL-only fault: a shader that does not
 * compile, a texture the GPU refuses, a picture that draws on one renderer and not the other.
 * This run uses the machine's real GPU through Vulkan (60 frames a second on dragon) and
 * checks first that the game really is on WebGL (tests/e2e/renderer.spec.ts).
 *
 * WEBGL_ARGS overrides the browser flags (space separated). On a machine with no GPU,
 * `WEBGL_ARGS="--enable-unsafe-swiftshader --use-angle=swiftshader --ignore-gpu-blocklist"`
 * draws WebGL in software: correct but slow, so run a few specs, not the whole suite.
 */
const args = process.env.WEBGL_ARGS?.split(' ').filter(Boolean) ?? ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu'];

export default defineConfig({
  ...base,
  use: { ...base.use, launchOptions: { args } },
  metadata: { renderer: 'webgl' },
});
