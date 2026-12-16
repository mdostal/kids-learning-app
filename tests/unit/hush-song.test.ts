import { describe, expect, it } from 'vitest';
import { LINES } from '../../src/content';
import { HushSong, LANDMARKS, LANDMARK_SFX, lullaby, noteStem, type LandmarkId } from '../../src/core/activities/letters/hush-song';
import { MODES } from '../../src/core/progress';
import { CHARACTER_VOICES, OWLET_ID, OWLET_VOICE } from '../../src/core/lantern/voices';
import { GUIDE_VOICE_PROFILE } from '../../src/core/lines';
import { tuneMs } from '../../src/core/tune';

const ids = LANDMARKS.map((l) => l.id);

/** Every order the three landmarks can be found in. */
function orders(items: LandmarkId[]): LandmarkId[][] {
  if (items.length <= 1) return [items];
  return items.flatMap((x, i) => orders([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [x, ...rest]));
}

describe("Sleepy Owlet's Hush-Song (PANT-2637)", () => {
  it('has the three sounds of the plan: brook /b/, pines /sh/, chime /ch/, each with a spoken line', () => {
    expect(LANDMARKS.map((l) => [l.id, l.sound])).toEqual([
      ['brook', 'b'],
      ['pines', 'sh'],
      ['chime', 'ch'],
    ]);
    for (const l of LANDMARKS) {
      expect(LINES.get(l.line)?.text, l.line).toBeTruthy();
      expect(LANDMARK_SFX[l.id].length, l.id).toBeGreaterThan(0);
      expect(noteStem(l)[0].freq).toBe(l.note);
    }
  });

  it('runs its four beats in order: wake, hunt, stitch, hush', () => {
    const g = new HushSong('easy');
    expect(g.phase).toBe('wake');
    // Nothing in the woods answers before the owlet is woken.
    expect(g.tap('brook')).toBe('none');
    expect(g.decoy()).toBe('none');
    expect(g.stitched()).toBe(false);
    expect(g.wake()).toBe('woke');
    expect(g.phase).toBe('hunt');
    expect(g.wake()).toBe('none');
    for (const id of ids) {
      expect(g.tap(id)).toBe('hear');
      g.tap(id);
    }
    expect(g.phase).toBe('stitch');
    expect(g.done).toBe(false);
    expect(g.stitched()).toBe(true);
    expect(g.phase).toBe('hush');
    expect(g.done).toBe(true);
    expect(g.star).toBe(true);
    expect(g.stitched()).toBe(false);
  });

  it('finds the landmarks in any order: one tap to hear, the next to free the note', () => {
    for (const mode of MODES)
      for (const order of orders(ids)) {
        const g = new HushSong(mode);
        g.wake();
        order.forEach((id, i) => {
          expect(g.stateOf(id)).toBe('asleep');
          expect(g.tap(id)).toBe('hear');
          expect(g.stateOf(id)).toBe('singing');
          expect(g.tap(id)).toBe(i === order.length - 1 ? 'all-found' : 'free');
          expect(g.stateOf(id)).toBe('found');
          // A found note stays found.
          expect(g.tap(id)).toBe('none');
          expect(g.foundCount).toBe(i + 1);
        });
        expect(g.points).toBe(3);
        expect(g.waiting).toEqual([]);
      }
  });

  it('lets the child hear one landmark, wander to another and come back', () => {
    const g = new HushSong('easy');
    g.wake();
    expect(g.tap('pines')).toBe('hear');
    expect(g.tap('chime')).toBe('hear');
    expect(g.tap('pines')).toBe('free');
    expect(g.tap('chime')).toBe('free');
    expect(g.waiting.map((l) => l.id)).toEqual(['brook']);
  });

  it('never fails: rocks and mushrooms only boop, and take nothing away', () => {
    const g = new HushSong('hard');
    g.wake();
    g.tap('brook');
    g.tap('brook');
    for (let i = 0; i < 10; i++) expect(g.decoy()).toBe('boop');
    expect(g.points).toBe(1);
    expect(g.hints.tries).toBe(0);
    expect(g.stateOf('pines')).toBe('asleep');
  });

  it('sings a gentle lullaby of about 12 seconds, built from soft waves only', () => {
    const song = lullaby();
    expect(tuneMs(song)).toBeGreaterThanOrEqual(11000);
    expect(tuneMs(song)).toBeLessThanOrEqual(14000);
    for (const t of song.filter((n) => n.freq > 0)) {
      expect(['sine', 'triangle']).toContain(t.wave ?? 'sine');
      expect(t.vol ?? 1).toBeLessThanOrEqual(0.6);
    }
    // The found notes are in it.
    const pitches = new Set(song.map((t) => t.freq));
    for (const l of LANDMARKS) expect(pitches.has(l.note), l.id).toBe(true);
  });

  it('the owlet talks in its own second voice: higher than the guide, and like no one in the cast', () => {
    expect(OWLET_ID).toBe('owlet');
    expect(OWLET_VOICE.pitch).toBeGreaterThan(GUIDE_VOICE_PROFILE.pitch);
    for (const spec of Object.values(CHARACTER_VOICES)) {
      expect(spec.voiceId).not.toBe(OWLET_VOICE.id);
      expect([spec.profile.rate, spec.profile.pitch]).not.toEqual([OWLET_VOICE.rate, OWLET_VOICE.pitch]);
    }
  });
});
