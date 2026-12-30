import { describe, expect, it } from 'vitest';
import { GAME_HEIGHT, GAME_WIDTH } from '../../src/core/layout';
import { bigEnough, boxToScreen, FOCUS, focusCompare, layerTransform, mirrorName, onScreen, toScreen, transformBox, transformCss, type CameraView } from '../../src/core/mirrorLayout';

/** A camera that shows design px as they are (every interface scene). */
const flat: CameraView = { x: 0, y: 0, width: GAME_WIDTH, height: GAME_HEIGHT, scrollX: 0, scrollY: 0, zoom: 1, originX: 0.5, originY: 0.5 };

describe('mirror layout: one transform lays the mirrors over the canvas', () => {
  it('scales the design-size layer onto the canvas as the page shows it, at every size', () => {
    // The tablet's own size: no scale.
    expect(layerTransform({ x: 0, y: 0, width: 1180, height: 820 })).toEqual({ left: 0, top: 0, scale: 1 });
    // A wider window: Phaser FIT centres the canvas; the layer follows its corner and its scale.
    expect(layerTransform({ x: 129.6, y: 0, width: 1180.8, height: 820.6 })).toEqual({ left: 129.6, top: 0, scale: 1180.8 / 1180 });
    // A small phone: half size.
    expect(layerTransform({ x: 0, y: 40, width: 590, height: 410 })).toEqual({ left: 0, top: 40, scale: 0.5 });
  });

  it('never gives a zero or NaN scale for a canvas not drawn yet', () => {
    expect(layerTransform({ x: 0, y: 0, width: 0, height: 0 }).scale).toBe(1);
  });

  it('writes a stable CSS transform, so an unchanged canvas rewrites no style', () => {
    const a = transformCss(layerTransform({ x: 10.0001, y: 20, width: 1180, height: 820 }));
    const b = transformCss(layerTransform({ x: 10.0004, y: 20, width: 1180, height: 820 }));
    expect(a).toBe('translate(10px, 20px) scale(1)');
    expect(a).toBe(b);
  });

  it('a resize moves every mirror together: a box in design px lands on the same canvas spot at any size', () => {
    const box = { left: 16, top: 14, right: 128, bottom: 126 }; // the book button's hit area
    for (const canvas of [
      { x: 0, y: 0, width: 1180, height: 820 },
      { x: 130, y: 0, width: 1180 * 1.1, height: 820 * 1.1 },
      { x: 0, y: 60, width: 1180 * 0.6, height: 820 * 0.6 },
    ]) {
      const t = layerTransform(canvas);
      // What the transform does to the box's corner, and where the same design spot is on the canvas.
      const shown = { x: t.left + box.left * t.scale, y: t.top + box.top * t.scale };
      const onCanvas = { x: canvas.x + (box.left / GAME_WIDTH) * canvas.width, y: canvas.y + (box.top / GAME_HEIGHT) * canvas.height };
      expect(shown.x).toBeCloseTo(onCanvas.x, 6);
      expect(shown.y).toBeCloseTo(onCanvas.y, 6);
    }
  });
});

describe('mirror layout: a control’s box from its hit area, matrix and camera', () => {
  it('moves and scales a local hit area by the control’s world matrix', () => {
    // A 112 px hit area round the middle of a 512 px picture drawn at 0.2187 scale at (72, 70).
    const s = 112 / 512;
    const m = { a: s, b: 0, c: 0, d: s, tx: 72, ty: 70 };
    const local = { x: -256, y: -256, width: 512, height: 512 };
    const b = transformBox(m, local);
    expect(b.left).toBeCloseTo(16);
    expect(b.right).toBeCloseTo(128);
    expect(b.top).toBeCloseTo(14);
    expect(b.bottom).toBeCloseTo(126);
  });

  it('a turned control (a tilted sticker) gets the box round its corners', () => {
    const a = Math.PI / 4;
    const m = { a: Math.cos(a), b: Math.sin(a), c: -Math.sin(a), d: Math.cos(a), tx: 100, ty: 100 };
    const b = transformBox(m, { x: -50, y: -50, width: 100, height: 100 });
    expect(b.right - b.left).toBeCloseTo(100 * Math.SQRT2);
    expect((b.left + b.right) / 2).toBeCloseTo(100);
  });

  it('a sheet sliding up carries its mirrors with it (the parent container’s y is in the matrix)', () => {
    const pin = { x: -48, y: -48, width: 96, height: 96 };
    const settled = transformBox({ a: 1, b: 0, c: 0, d: 1, tx: 400, ty: 300 }, pin);
    const sliding = transformBox({ a: 1, b: 0, c: 0, d: 1, tx: 400, ty: 300 + 250 }, pin);
    expect(sliding.top - settled.top).toBe(250);
  });

  it('a scrolled world camera moves world things, not things fixed to the screen', () => {
    const cam = { ...flat, scrollX: 300, scrollY: 40 };
    expect(toScreen(cam, { x: 500, y: 400 })).toEqual({ x: 200, y: 360 });
    expect(toScreen(cam, { x: 500, y: 400 }, 0)).toEqual({ x: 500, y: 400 });
  });

  it('a zoomed camera zooms about its middle (the view tools)', () => {
    const cam = { ...flat, zoom: 2 };
    expect(toScreen(cam, { x: GAME_WIDTH / 2, y: GAME_HEIGHT / 2 }, 0)).toEqual({ x: GAME_WIDTH / 2, y: GAME_HEIGHT / 2 });
    const b = boxToScreen(cam, { left: 590, top: 410, right: 640, bottom: 460 }, 0);
    expect(b).toEqual({ left: 590, top: 410, right: 690, bottom: 510 });
  });

  it('a mirror off screen or of no size is not shown', () => {
    expect(onScreen({ left: 10, top: 10, right: 80, bottom: 80 })).toBe(true);
    expect(onScreen({ left: -200, top: 10, right: -100, bottom: 80 })).toBe(false);
    expect(onScreen({ left: GAME_WIDTH + 1, top: 10, right: GAME_WIDTH + 90, bottom: 80 })).toBe(false);
    expect(onScreen({ left: 10, top: 10, right: 10, bottom: 80 })).toBe(false);
  });

  it('checks targets against the 64 px rule, with half a pixel of slack for matrix rounding', () => {
    expect(bigEnough({ left: 0, top: 0, right: 64, bottom: 64 })).toBe(true);
    expect(bigEnough({ left: 0, top: 0, right: 63.9999, bottom: 64 })).toBe(true);
    expect(bigEnough({ left: 0, top: 0, right: 60, bottom: 112 })).toBe(false);
  });
});

describe('mirror layout: focus order and names', () => {
  it('walks the child’s top bar, then the open sheet, then back-to-play, then the grown-ups’ corner', () => {
    const list = [
      { name: 'grown-ups', order: FOCUS.hudGrownUp, seq: 2 },
      { name: 'chevron', order: FOCUS.back, seq: 40 },
      { name: 'sticker', order: FOCUS.sheetBody, seq: 31 },
      { name: 'book', order: FOCUS.hudKid, seq: 0 },
      { name: 'tab', order: FOCUS.sheet, seq: 30 },
      { name: 'map', order: FOCUS.hudKid, seq: 1 },
      { name: 'path', order: FOCUS.home, seq: 9 },
    ];
    expect([...list].sort(focusCompare).map((e) => e.name)).toEqual(['book', 'map', 'path', 'tab', 'sticker', 'chevron', 'grown-ups']);
  });

  it('a modal screen (who is playing?) comes before everything', () => {
    expect(FOCUS.modal).toBeLessThan(FOCUS.hudKid);
  });

  it('cleans spoken words into a short name, never empty', () => {
    expect(mirrorName('The meadow.')).toBe('The meadow');
    expect(mirrorName('  Ooh,   shiny! ')).toBe('Ooh, shiny');
    expect(mirrorName('   ')).toBe('Button');
    expect(mirrorName('', 'Sticker')).toBe('Sticker');
  });
});
