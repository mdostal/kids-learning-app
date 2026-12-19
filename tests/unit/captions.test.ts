import { describe, expect, it } from 'vitest';
import { CAPTION, CAPTION_MAX_CHARS, captionChunks, captionEndsAt, captionPlace, captionsOn, chunkTimes, holdMs, minMs, speakMs } from '../../src/core/captions';
import { ACTIVITY_NAME, GROWN_UP_CORNER, HUD, HUD_SIZE } from '../../src/core/layout';
import { LINES } from '../../src/content';

describe('captions: when they show', () => {
  it('show when a grown-up switched them on, and always while the sound is off', () => {
    expect(captionsOn({ captions: false, muted: false })).toBe(false);
    expect(captionsOn({ muted: false })).toBe(false);
    expect(captionsOn({ captions: true, muted: false })).toBe(true);
    expect(captionsOn({ captions: false, muted: true })).toBe(true);
    expect(captionsOn({ muted: true })).toBe(true);
  });

  it('hide under an open game’s name plate, which already shows the game’s name and what it asks', () => {
    expect(captionPlace({ plate: false })).toBe('bar');
    expect(captionPlace({ plate: true })).toBe('under-plate');
  });
});

describe('captions: where the bubble goes', () => {
  it('sits in the top bar’s free middle: past the map button, short of the grown-ups’ corner', () => {
    const b = CAPTION.box;
    expect(b.left).toBeGreaterThanOrEqual(HUD.map.x + HUD_SIZE.map.hit / 2);
    expect(b.right).toBeLessThanOrEqual(GROWN_UP_CORNER.left);
    expect(b.top).toBeGreaterThanOrEqual(0);
    // Above where the book's and the map's sheets start (132 px), so it never covers a sheet's tabs.
    expect(b.bottom).toBeLessThanOrEqual(132);
  });

  it('is the place a game’s name plate takes while a game is open (so it must hide under it)', () => {
    const plateLeft = ACTIVITY_NAME.x - ACTIVITY_NAME.maxWidth / 2;
    const plateRight = ACTIVITY_NAME.x + ACTIVITY_NAME.maxWidth / 2;
    expect(plateLeft < CAPTION.box.right && plateRight > CAPTION.box.left).toBe(true);
  });

  it('holds every line the game says in one piece (three lines of the bubble)', () => {
    const longest = Math.max(...[...LINES.values()].map((l) => l.text.length));
    expect(longest).toBeLessThanOrEqual(CAPTION_MAX_CHARS);
    for (const l of LINES.values()) expect(captionChunks(l.text)).toHaveLength(1);
  });
});

describe('captions: long lines and timing', () => {
  it('splits a line too long for the bubble at sentence ends, then between words, losing no word', () => {
    const text = 'One two three. Four five six seven. Eight nine ten eleven twelve.';
    const chunks = captionChunks(text, 20);
    expect(chunks.every((c) => c.length <= 20)).toBe(true);
    expect(chunks.join(' ').split(' ')).toEqual(text.split(' '));
    expect(chunks[0]).toBe('One two three.');
  });

  it('gives each piece its share of the saying time, in order, starting at once', () => {
    const at = chunkTimes(['A short one.', 'And then a much longer second piece follows.']);
    expect(at[0]).toBe(0);
    expect(at[1]).toBeGreaterThan(0);
    expect(at[1]).toBeLessThan(speakMs('A short one. And then a much longer second piece follows.'));
  });

  it('an unspoken caption (muted) stays about as long as saying it would take, between 2 and 9 s', () => {
    expect(holdMs('Yes!')).toBe(2000);
    expect(holdMs('x'.repeat(400))).toBe(9000);
    const mid = 'Here are your stickers. Tap one to hear it.';
    expect(holdMs(mid)).toBeGreaterThan(speakMs(mid));
    expect(captionEndsAt(mid, 1000)).toBe(1000 + holdMs(mid));
  });

  it('a spoken caption waits for the voice, then lingers a moment, and never goes before it can be read', () => {
    const text = 'Letters! This way to the Letter Garden.';
    expect(captionEndsAt(text, 0, null)).toBeNull();
    // A slow voice: the words stay until it ends, plus 0.6 s.
    expect(captionEndsAt(text, 0, 8000)).toBe(8600);
    // A quick (or cancelled) voice: still up for minMs.
    expect(captionEndsAt(text, 0, 200)).toBe(minMs(text));
    expect(minMs('Yes!')).toBeGreaterThanOrEqual(1600);
  });
});
