import { expect, test } from './test';
import { expectScene } from './helpers';

/*
 * Which renderer is this run on? The everyday run draws with Canvas (fast with no GPU); the
 * WebGL run (playwright.webgl.config.ts) must really be on WebGL, the renderer the tablets
 * use, and on a real GPU, or its timings prove nothing. Each config says what it expects in
 * `metadata`. (Every other test checks the renderer and the GPU's complaints too: ./test.ts.)
 */
test('the game draws with the renderer this run is meant to test, in both looks', async ({ page }, info) => {
  const meta = info.config.metadata as { renderer?: string; software?: boolean };
  const want = meta.renderer ?? 'canvas';
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('./');
  await expectScene(page, 'hub');
  await expect(page.locator('#game')).toHaveAttribute('data-renderer', want);
  await page.goto('./?look=lantern');
  await expectScene(page, 'home');
  await expect(page.locator('#game')).toHaveAttribute('data-renderer', want);
  await page.waitForTimeout(1_000); // a few frames of the painted map
  expect(errors).toEqual([]);

  if (want !== 'webgl') return;
  // What is drawing: a real GPU, unless the run asked for software (WEBGL_SOFTWARE=1). Software
  // WebGL is right but slow, and its timeouts look like game bugs.
  const gpu = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2') ?? document.createElement('canvas').getContext('webgl');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    return gl && ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : 'unknown';
  });
  info.annotations.push({ type: 'gpu', description: gpu });
  if (!meta.software) expect(gpu, 'WebGL is drawn in software; set WEBGL_SOFTWARE=1 if that is meant').not.toMatch(/SwiftShader|llvmpipe|lavapipe|unknown/i);
});
