import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BOOT_STEPS } from '../../src/core/boot';

const page = readFileSync('index.html', 'utf8');
const css = /<!-- boot:css[^>]*-->\s*(<style>.*?<\/style>)\s*<!-- \/boot:css -->/s.exec(page)?.[1] ?? '';
const html = /<!-- boot:html[^>]*-->\s*(<div id="boot".*?)\s*<!-- \/boot:html -->/s.exec(page)?.[1] ?? '';
const js = /<!-- boot:js[^>]*-->\s*(<script>.*?<\/script>)\s*<!-- \/boot:js -->/s.exec(page)?.[1] ?? '';
/** The styles without their picture data. */
const rules = css.replace(/data:image\/webp;base64,[A-Za-z0-9+/=]+/g, 'PICTURE');

describe('the loading screen in index.html (t-126)', () => {
  it('is all inline and under 40 KB, pictures included', () => {
    expect(css.length).toBeGreaterThan(1000);
    expect(html.length).toBeGreaterThan(500);
    expect(css.length + html.length).toBeLessThan(40 * 1024);
    // Nothing to fetch: every picture is data in the page.
    expect(rules.match(/url\([^)]*\)/g)).toEqual(Array(rules.split('url(').length - 1).fill('url(PICTURE)'));
    expect(html).not.toMatch(/src=|href=|url\(/);
  });

  it('moves only by transform and opacity', () => {
    for (const [, frames] of rules.matchAll(/@keyframes [\w-]+ \{((?:[^{}]*\{[^{}]*\})+)/g)) {
      for (const [, body] of frames.matchAll(/\{([^{}]*)\}/g)) {
        for (const prop of body.split(';').map((d) => d.split(':')[0].trim()).filter(Boolean)) expect(['transform', 'opacity']).toContain(prop);
      }
    }
    for (const [, on] of rules.matchAll(/transition: ([^;}]*)/g)) expect(on).toMatch(/^(transform|opacity|none)\b/);
  });

  it('blinks at nothing faster than a slow breath, and never three times a second', () => {
    const loops = [...rules.matchAll(/animation: [\w-]+ ([\d.]+)s[^;]*infinite/g)].map((m) => Number(m[1]));
    expect(loops.length).toBeGreaterThan(2);
    for (const s of loops) expect(s).toBeGreaterThanOrEqual(1);
  });

  it('lights the lanterns in order, the last one only once every file is here', () => {
    const at = [...html.matchAll(/boot-light" style="[^"]*--at:([\d.]+)/g)].map((m) => Number(m[1]));
    expect(at).toHaveLength(4);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect([...html.matchAll(/boot-frost" style="[^"]*--at:([\d.]+)/g)].map((m) => Number(m[1]))).toEqual(at);
    // It is lit when the loaders are done (0.95), and not much before.
    expect(at[3]).toBeLessThanOrEqual(BOOT_STEPS.world[1]);
    expect(at[3]).toBeGreaterThan(BOOT_STEPS.world[1] - 0.03);
  });

  it('has no words, and starts on the native start picture\'s navy', () => {
    expect(html.replace(/<[^>]*>/g, '').trim()).toBe('');
    // The one thing a screen reader finds is the try-again button; the rest is empty.
    expect(html).not.toContain('aria-hidden');
    expect(html.match(/aria-label="[^"]*"/g)).toEqual(['aria-label="Try again"']);
    expect(rules).toMatch(/html \{ background: #1a2f4e; \}/);
    expect(readFileSync('src/style.css', 'utf8')).toMatch(/html, body \{[^}]*background: #1a2f4e/);
    expect(readFileSync('capacitor.config.ts', 'utf8')).toContain("backgroundColor: '#1a2f4e'");
    expect(readFileSync('android/app/src/main/res/values/styles.xml', 'utf8')).toContain('<item name="windowSplashScreenBackground">#1a2f4e</item>');
  });

  it('is what tools/boot writes from its source', () => {
    const source = readFileSync('tools/boot/boot.html', 'utf8').replace(/\n\s*/g, '');
    expect(html).toBe(source);
    const plain = readFileSync('tools/boot/boot.css', 'utf8').replace(/\/\*.*?\*\//gs, '').replace(/\s*\n\s*/g, '').replace(/url\((VIEW|GUIDE|LIGHT|WOOD)\)/g, 'url(PICTURE)');
    expect(rules).toBe(`<style>${plain}</style>`);
    const script = readFileSync('tools/boot/boot.js', 'utf8').replace(/\/\*.*?\*\//gs, '').replace(/^\s*\/\/[^\n]*/gm, '').replace(/\s*\n\s*/g, ' ').trim();
    expect(js).toBe(`<script>${script}</script>`);
  });

  it('notices a missing file from the first moment: its script comes before the stylesheet and the game (t-130)', () => {
    expect(js.length).toBeGreaterThan(500);
    expect(js.length).toBeLessThan(4 * 1024);
    expect(page.indexOf('<!-- boot:js')).toBeLessThan(page.indexOf('src="/src/main.ts"'));
  });
});
