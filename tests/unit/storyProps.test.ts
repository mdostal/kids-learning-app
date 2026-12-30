import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { keepsakeFrame, LANTERN_ASSETS, STORY_PROP_FRAME, STORY_PROPS_CELL, STORY_PROPS_KEY } from '../../src/core/lantern/assets';
import { ERRANDS } from '../../src/core/lantern/errands';
import { STORIES } from '../../src/core/lantern/stories';

/** Width and height of a WebP (VP8X, VP8L or VP8 header). */
function webpSize(file: string): { width: number; height: number } {
  const b = readFileSync(file);
  expect(b.toString('ascii', 0, 4)).toBe('RIFF');
  expect(b.toString('ascii', 8, 12)).toBe('WEBP');
  const chunk = b.toString('ascii', 12, 16);
  if (chunk === 'VP8X') return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) };
  if (chunk === 'VP8L') {
    const bits = b.readUInt32LE(21);
    return { width: 1 + (bits & 0x3fff), height: 1 + ((bits >> 14) & 0x3fff) };
  }
  return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
}

const SHEET = 'public/assets/lantern/story/props.webp';
const PICKS = JSON.parse(readFileSync('art/story/picks.json', 'utf8')) as { frames: { key: string; sheet: string; cell: number }[] };
const FRAMES = Object.entries(STORY_PROP_FRAME);

describe('painted story props (tools/lantern/story/)', () => {
  it('the props sheet is in the asset list, loaded as a spritesheet of its cells', () => {
    const asset = LANTERN_ASSETS.find((a) => a.key === STORY_PROPS_KEY);
    expect(asset).toEqual({ key: STORY_PROPS_KEY, file: 'story/props.webp', frame: STORY_PROPS_CELL });
  });

  it('every frame key is the one painted in that place, in picks.json order', () => {
    expect(FRAMES.map(([key]) => key)).toEqual(PICKS.frames.map((f) => f.key));
    expect(FRAMES.map(([, i]) => i)).toEqual(FRAMES.map((_, i) => i));
    const sheets = readdirSync('art/story');
    for (const f of PICKS.frames) {
      expect(sheets, f.key).toContain(f.sheet);
      expect(sheets, f.key).toContain(`${f.sheet}.meta.json`);
      expect(f.cell, f.key).toBeGreaterThanOrEqual(1);
      expect(f.cell, f.key).toBeLessThanOrEqual(9);
    }
  });

  it('the sheet holds every frame and is no bigger than that', () => {
    const { width, height } = webpSize(join(SHEET));
    const cols = width / STORY_PROPS_CELL.frameWidth;
    const rows = height / STORY_PROPS_CELL.frameHeight;
    expect(Number.isInteger(cols) && Number.isInteger(rows)).toBe(true);
    expect(cols * rows).toBeGreaterThanOrEqual(FRAMES.length);
    expect(cols * (rows - 1)).toBeLessThan(FRAMES.length);
  });

  it('every story prop, keepsake and stage picture has a painting', () => {
    const drawn = ['barrel', 'pot', 'potOpen', 'bowl', 'muddy', 'clean', 'mound', 'crab', 'snug', 'spiral', 'button', 'vest', 'boots', 'snow', 'mirror', 'sewing', 'basket', 'ladle'];
    for (const key of drawn) expect(STORY_PROP_FRAME, key).toHaveProperty(key);
    for (const story of STORIES) {
      // Painted in their own files: the mitten (outfit.winter.mitten-red, Nubbin's) and the star story's star and kite.
      if (story.prop.startsWith('lantern.')) continue;
      expect(STORY_PROP_FRAME, story.id).toHaveProperty(story.prop);
      expect(STORY_PROP_FRAME, story.id).toHaveProperty(story.keepsake);
    }
    for (const errand of ERRANDS) expect(keepsakeFrame(errand.keepsake), errand.id).toBeTypeOf('number');
    // The firefly errand's hedgehog has no critter painting of its own; it wears its story props frame.
    expect(ERRANDS.some((e) => e.spots.some((s) => s.kind === 'hedgehog'))).toBe(true);
    expect(STORY_PROP_FRAME).toHaveProperty('hedgehog');
  });

  it('a keepsake frame is only found for a sticker key that names a painted prop', () => {
    expect(keepsakeFrame('lantern.sticker.tea-set')).toBe(STORY_PROP_FRAME['tea-set']);
    expect(keepsakeFrame('tea-set')).toBeUndefined();
    expect(keepsakeFrame('lantern.sticker.star-kite')).toBeUndefined();
  });
});
