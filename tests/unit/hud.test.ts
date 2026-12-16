import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ACTIVITY_NAME, GAME_HEIGHT, GAME_WIDTH, HUD, HUD_SIZE, hudBox, KID_HUD_TARGET, MIN_TOUCH_TARGET, type HudButton } from '../../src/core/layout';

const BUTTONS = Object.keys(HUD_SIZE) as HudButton[];
const KID: HudButton[] = ['book', 'map', 'mute'];
const UI = readFileSync('src/scenes/UiScene.ts', 'utf8');
const TEXTURES = readFileSync('src/scenes/textures.ts', 'utf8');

describe('the top bar (#177, PANT-2661)', () => {
  it('gives every kid button a hit area of at least 112 px and the grown-ups padlock at least 64 px', () => {
    expect(KID_HUD_TARGET).toBe(112);
    for (const k of KID) expect(HUD_SIZE[k].hit, k).toBeGreaterThanOrEqual(KID_HUD_TARGET);
    expect(HUD_SIZE.grownUp.hit).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
    // The padlock stays small and plain, so it doesn't invite play.
    expect(HUD_SIZE.grownUp.hit).toBeLessThan(KID_HUD_TARGET);
    expect(HUD_SIZE.stars.hit).toBe(0); // the star and heart counters only show
    expect(HUD_SIZE.hearts.hit).toBe(0);
  });

  it('keeps every button inside the 1180x820 stage, with no two overlapping', () => {
    for (const k of BUTTONS) {
      const b = hudBox(k);
      expect(b.left, k).toBeGreaterThanOrEqual(0);
      expect(b.top, k).toBeGreaterThanOrEqual(0);
      expect(b.right, k).toBeLessThanOrEqual(GAME_WIDTH);
      expect(b.bottom, k).toBeLessThanOrEqual(GAME_HEIGHT);
    }
    for (const a of BUTTONS)
      for (const c of BUTTONS) {
        if (a >= c) continue;
        const p = hudBox(a);
        const q = hudBox(c);
        expect(p.left < q.right && q.left < p.right && p.top < q.bottom && q.top < p.bottom, `${a} overlaps ${c}`).toBe(false);
      }
  });

  it('leaves room for a three-digit star count between the star and the map', () => {
    const countLeft = HUD.stars.x + HUD_SIZE.stars.art / 2 + 4;
    expect(countLeft).toBeGreaterThanOrEqual(hudBox('book').right + 12);
    expect(countLeft + 3 * 0.56 * 44 + 8).toBeLessThanOrEqual(hudBox('map').left); // 44 px bold digits, 8 px stroke
  });

  it('leaves room for a three-digit heart count before the padlock', () => {
    const countLeft = HUD.hearts.x + HUD_SIZE.hearts.art / 2 + 4;
    expect(hudBox('hearts').left).toBeGreaterThanOrEqual(hudBox('map').right);
    expect(countLeft + 3 * 0.56 * 44 + 8).toBeLessThanOrEqual(hudBox('grownUp').left);
  });

  it('keeps the activity name plate clear of the bigger map button and the padlock', () => {
    const n = ACTIVITY_NAME;
    expect(n.x - n.maxWidth / 2 - n.border).toBeGreaterThanOrEqual(hudBox('map').right);
    expect(n.x + n.maxWidth / 2 + n.border).toBeLessThanOrEqual(hudBox('grownUp').left);
    // The plate covers the heart counter's place, so the hearts hide while an activity is open (PANT-2640).
    expect(UI).toMatch(/!this\.scene\.isActive\(SceneKey\.Activity\)/);
  });

  it('draws the buttons through one helper with an explicit hit area, not the art’s own bounds', () => {
    expect(UI).toMatch(/hitArea: new Phaser\.Geom\.Rectangle/);
    // One in the helper; the other is the area lock turning book and map back on, which keeps their hit area.
    expect(UI.match(/\.setInteractive\(/g)).toHaveLength(2);
    for (const k of ['book', 'map', 'stars', 'grownUp']) expect(UI, k).toContain(`hudImage(this, '${k}', HudTex.`);
    expect(UI).toContain(`hudImage(this, 'hearts', Tex.Heart, 'hearts')`);
    expect(UI).toMatch(/hudImage\(this, 'mute', sound\.muted \? HudTex\.SpeakerOff : HudTex\.Speaker, 'mute'\)/);
  });

  it('loads the HUD art at twice its display size', () => {
    const entries = [...TEXTURES.matchAll(/\[HudTex\.(\w+)\]: \{ url: \w+, width: (\d+), height: (\d+) \}/g)];
    expect(entries.map((m) => m[1]).sort()).toEqual(['Book', 'GrownUp', 'Map', 'Speaker', 'SpeakerOff', 'Star']);
    const key: Record<string, HudButton> = { Book: 'book', Map: 'map', Star: 'stars', GrownUp: 'grownUp', Speaker: 'mute', SpeakerOff: 'mute' };
    for (const [, tex, w, h] of entries) expect(Math.max(Number(w), Number(h)), tex).toBe(2 * HUD_SIZE[key[tex]].art);
  });
});
