import { defineConfig } from '@playwright/test';
import base, { FAKE_MIC } from './playwright.config';

/**
 * The same browser tests on WebGL, the renderer every tablet uses (`npm run test:webgl`).
 *
 * The everyday run (playwright.config.ts) draws with Canvas, because WebGL in software starved
 * the tests' frames. So nothing in it can see a WebGL-only fault: a shader that does not
 * compile, a texture the GPU refuses, a picture that draws on one renderer and not the other.
 * This run uses the machine's real GPU through Vulkan (60 frames a second on dragon) and
 * every test checks that the game really drew with WebGL and that the GPU refused nothing
 * (tests/e2e/test.ts); tests/e2e/renderer.spec.ts also checks it is a real GPU.
 *
 * On a machine with no GPU, `WEBGL_SOFTWARE=1` draws WebGL in software (SwiftShader): correct but
 * slow, so run a few specs, not the whole suite. WEBGL_ARGS replaces the browser flags (space
 * separated) for a GPU that needs different ones.
 */
const software = process.env.WEBGL_SOFTWARE === '1';
const GPU_ARGS = ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu'];
const SOFTWARE_ARGS = ['--use-angle=swiftshader', '--ignore-gpu-blocklist'];
const given = process.env.WEBGL_ARGS?.split(' ').filter(Boolean) ?? [];
const args = given.length > 0 ? given : software ? SOFTWARE_ARGS : GPU_ARGS;

export default defineConfig({
  ...base,
  use: { ...base.use, launchOptions: { args: [...args, '--mute-audio', ...FAKE_MIC] } },
  metadata: { renderer: 'webgl', software },
});
