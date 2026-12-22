import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HUD_ART, HUD_ART_ROOT, HudTex } from '../../src/scenes/hudArt';
import { HUD_BOXES } from '../../src/core/lantern/places';
import { ACTIVITY_NAME, GAME_HEIGHT, GAME_WIDTH, GROWN_UP_CORNER, HUD, HUD_BUTTONS, HUD_CHIP, HUD_SIZE, hudBox, hudChipBox, KID_HUD_TARGET, MIN_TOUCH_TARGET, WALKER_SWITCH, walkerTraySpot, type HudButton } from '../../src/core/layout';

const BUTTONS: readonly HudButton[] = HUD_BUTTONS;
const KID: HudButton[] = ['book', 'map', 'mute'];
const UI = readFileSync('src/scenes/UiScene.ts', 'utf8');

describe('the top bar (#177, PANT-2661)', () => {
  it('gives every kid button a hit area of at least 112 px and the grown-ups padlock at least 64 px', () => {
    expect(KID_HUD_TARGET).toBe(112);
    for (const k of KID) expect(HUD_SIZE[k].hit, k).toBeGreaterThanOrEqual(KID_HUD_TARGET);
    expect(HUD_SIZE.grownUp.hit).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
    // The padlock stays small and plain, so it doesn't invite play.
    expect(HUD_SIZE.grownUp.hit).toBeLessThan(KID_HUD_TARGET);
    expect(HUD_SIZE.stars.hit).toBe(0); // the star and heart jars only show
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

  // ui-redo slice 1 (.pHive/epics/ui-redo): play things top left, grown-up things top right, nothing in the middle.
  it('puts the book, then the map, top left and the padlock and sound top right', () => {
    expect(HUD.book).toEqual({ x: 72, y: 70 }); // where every test and a child's habit already find it
    expect(hudBox('map').left).toBeGreaterThan(hudBox('book').right);
    expect(hudBox('map').right).toBeLessThan(GAME_WIDTH / 3);
    expect(hudBox('grownUp').left).toBeGreaterThan((GAME_WIDTH * 3) / 4);
    expect(hudBox('mute').left).toBeGreaterThan(hudBox('grownUp').right); // the two never share a finger
  });

  it('hangs each jar on its own button: stars on the book, hearts on the map, no counter alone in the bar', () => {
    expect(HUD_CHIP.on).toEqual({ stars: 'book', hearts: 'map' });
    for (const jar of ['stars', 'hearts'] as const) {
      const on = hudBox(HUD_CHIP.on[jar]);
      const chip = hudChipBox(jar, 1);
      // The chip sits on its button's lower-right corner, overlapping the button and nothing else.
      expect(chip.left < on.right && chip.right > on.left && chip.top < on.bottom && chip.bottom > on.top, jar).toBe(true);
      expect(chip.bottom, jar).toBeGreaterThan(on.bottom - 4);
      // The flying token lands on the jar's picture (cocoa delivery, the shop, earned stars).
      expect(HUD[jar].x, jar).toBeGreaterThan(chip.left);
      expect(HUD[jar].x, jar).toBeLessThan(chip.right);
      expect(HUD[jar].y, jar).toBe((chip.top + chip.bottom) / 2);
    }
  });

  it('keeps painted places\' star pins out from under the jar chips at their widest, not just under the buttons', () => {
    for (const chip of [hudChipBox('stars', 3), hudChipBox('hearts', 2)])
      expect(HUD_BOXES.some((b) => b.left <= chip.left && b.right >= chip.right && b.bottom >= chip.bottom), JSON.stringify(chip)).toBe(true);
  });

  it('leaves room for a three-digit star jar and a two-digit heart jar without reaching another button', () => {
    const stars = hudChipBox('stars', 3); // up to 999 (BONUS_STAR_CAP)
    const hearts = hudChipBox('hearts', 2); // up to 99 (HEART_CAP)
    expect(stars.left).toBeGreaterThanOrEqual(0);
    expect(stars.right).toBeLessThan(hudBox('map').left);
    expect(hearts.left).toBeGreaterThan(stars.right);
    expect(hearts.left).toBeGreaterThan(hudBox('book').right);
    for (const c of [stars, hearts]) expect(c.right - c.left).toBeGreaterThanOrEqual(HUD_CHIP.padLeft + HUD_SIZE.stars.art + HUD_CHIP.padRight);
  });

  it('keeps the middle of the bar empty for an open game\'s name plate', () => {
    const n = ACTIVITY_NAME;
    const plate = { left: n.x - n.maxWidth / 2 - n.border, right: n.x + n.maxWidth / 2 + n.border };
    for (const k of BUTTONS) {
      const b = hudBox(k);
      expect(b.right <= plate.left || b.left >= plate.right, k).toBe(true);
    }
    expect(hudChipBox('hearts', 2).right).toBeLessThanOrEqual(plate.left);
    expect(hudChipBox('stars', 3).right).toBeLessThanOrEqual(plate.left);
    expect(plate.right).toBeLessThanOrEqual(GROWN_UP_CORNER.left);
    // The hearts no longer share the plate's place, so they don't hide while a game is open.
    expect(UI).not.toMatch(/isActive\(SceneKey\.Activity\)/);
  });

  it('draws the grown-ups corner behind the padlock and the sound button, inside the stage', () => {
    const g = GROWN_UP_CORNER;
    expect(g.left).toBeGreaterThanOrEqual(0);
    expect(g.right).toBeLessThanOrEqual(GAME_WIDTH);
    for (const k of ['grownUp', 'mute'] as const) {
      expect(HUD[k].x, k).toBeGreaterThan(g.left);
      expect(HUD[k].x, k).toBeLessThan(g.right);
      expect(HUD[k].y, k).toBeGreaterThan(g.top);
      expect(HUD[k].y, k).toBeLessThan(g.bottom);
    }
    expect(UI).toContain("setName('grown-up-corner')");
  });

  it('opens the guide tray upward in columns of five, clear of the top bar, every choice at least 80 px', () => {
    const w = WALKER_SWITCH;
    expect(w.main.size).toBeGreaterThanOrEqual(96);
    expect(w.choice).toBeGreaterThanOrEqual(80);
    expect(w.step - w.choice).toBeGreaterThanOrEqual(8); // a finger's gap between two faces
    const bar = Math.max(...BUTTONS.map((k) => hudBox(k).bottom), hudChipBox('stars', 1).bottom);
    for (let i = 0; i < 10; i++) {
      const at = walkerTraySpot(i);
      expect(at.y - w.choice / 2, `choice ${i}`).toBeGreaterThan(bar);
      expect(at.x - w.choice / 2, `choice ${i}`).toBeGreaterThanOrEqual(0);
      expect(at.y + w.choice / 2, `choice ${i}`).toBeLessThan(w.main.y - w.main.size / 2); // above the medallion, not beside it
    }
    expect(walkerTraySpot(5).x).toBe(walkerTraySpot(0).x + w.step);
  });

  it('draws the buttons through one helper with an explicit hit area, not the art’s own bounds', () => {
    expect(UI).toMatch(/hitArea: new Phaser\.Geom\.Rectangle/);
    // One in the helper; the other is the area lock turning book and map back on, which keeps their hit area.
    expect(UI.match(/\.setInteractive\(/g)).toHaveLength(2);
    for (const k of ['book', 'map', 'grownUp']) expect(UI, k).toContain(`hudImage(this, '${k}', HudTex.`);
    expect(UI).toMatch(/hudImage\(this, 'mute', sound\.muted \? HudTex\.SpeakerOff : HudTex\.Speaker, 'mute'\)/);
    // The jars are chips: they only show.
    expect(UI).toContain(`jarChip(this, 'stars', HudTex.Star)`);
    expect(UI).toContain(`jarChip(this, 'hearts', Tex.Heart)`);
  });

  it('has a still version of every top bar animation (reduced motion or Calm)', () => {
    expect(UI).toMatch(/import \{ reducedMotion \} from '\.\.\/core\/motion'/);
    expect(UI).toMatch(/reducedMotion\(services\(scene\)\.progress\.child\.calm\)/); // the press
    expect(UI).toMatch(/if \(still\(\)\) return;/); // the chip pop
  });

  it('loads the felt HUD art at twice its display size, from PNGs that are that size', () => {
    expect(Object.values(HudTex).sort()).toEqual(Object.keys(HUD_ART).sort());
    const key: Record<string, HudButton> = { [HudTex.Book]: 'book', [HudTex.Map]: 'map', [HudTex.Star]: 'stars', [HudTex.GrownUp]: 'grownUp', [HudTex.Speaker]: 'mute', [HudTex.SpeakerOff]: 'mute' };
    for (const [tex, a] of Object.entries(HUD_ART)) {
      // The jar's star is drawn smaller on its chip than the felt PNG was cut for; it only needs to stay sharp (2x or more).
      if (tex === HudTex.Star) expect(Math.max(a.width, a.height), tex).toBeGreaterThanOrEqual(2 * HUD_SIZE[key[tex]].art);
      else expect(Math.max(a.width, a.height), tex).toBe(2 * HUD_SIZE[key[tex]].art);
      const png = readFileSync(`public/${HUD_ART_ROOT}${a.file}`);
      expect(png.subarray(1, 4).toString('latin1'), tex).toBe('PNG');
      expect([png.readUInt32BE(16), png.readUInt32BE(20)], tex).toEqual([a.width, a.height]);
    }
    // The flat look keeps its own textures; the felt set loads beside it.
    expect(readFileSync('src/scenes/BootScene.ts', 'utf8')).toMatch(/loadHudArt\(this\)/);
  });
});
