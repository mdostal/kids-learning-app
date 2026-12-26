import { readFileSync } from 'node:fs';
import { test } from '@playwright/test';
import { expectScene, passGate, SPOTS, tapSpot } from '../e2e/helpers';

const OUT = 'docs/media';
const RES = 'android/app/src/main/res';

function dataUrl(path: string): string {
  return `data:image/png;base64,${readFileSync(path).toString('base64')}`;
}

test('capture PANT-1551: privacy policy in the parent area, the public page, and the app icons, at 1180x820', async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => {
    Object.defineProperty(window, 'speechSynthesis', { value: { speak() {}, cancel() {} }, configurable: true });
  });

  // The policy behind the grown-up gate, folded open.
  await page.goto('./');
  await expectScene(page, 'hub');
  await tapSpot(page, SPOTS.grownUp);
  await passGate(page);
  const privacy = page.locator('#parent .p-privacy');
  await privacy.locator('summary').click();
  await privacy.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/store-01-privacy-in-parent-area.png` });

  // The public page the store listings link to.
  await page.goto('./privacy.html');
  await page.screenshot({ path: `${OUT}/store-02-privacy-page.png` });

  // The launcher icons (legacy, round, adaptive foreground on its background) and the landscape launch screen.
  await page.setContent(`<body style="margin:0;background:#f4f1ea;font:20px system-ui;display:flex;flex-direction:column;align-items:center;gap:28px;padding-top:40px">
    <div style="display:flex;gap:48px;align-items:end">
      <figure><img src="${dataUrl(`${RES}/mipmap-xxxhdpi/ic_launcher.png`)}" width="192"><figcaption>Android</figcaption></figure>
      <figure><img src="${dataUrl(`${RES}/mipmap-xxxhdpi/ic_launcher_round.png`)}" width="192"><figcaption>Android round</figcaption></figure>
      <figure><img style="background:#1a2f4e;border-radius:40px" src="${dataUrl(`${RES}/mipmap-xxxhdpi/ic_launcher_foreground.png`)}" width="192"><figcaption>Adaptive</figcaption></figure>
      <figure><img style="border-radius:40px" src="${dataUrl('ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png')}" width="192"><figcaption>iPad</figcaption></figure>
    </div>
    <figure><img src="${dataUrl(`${RES}/drawable-land-xhdpi/splash.png`)}" height="330"><figcaption>Launch screen</figcaption></figure>
  </body>`);
  await page.screenshot({ path: `${OUT}/store-03-icons-and-launch.png` });
});
