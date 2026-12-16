import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MUSIC_FADE_MS, MUSIC_FILES, MUSIC_VOLUME, MusicPlayer, SHORE_TILE, trackFor, type MusicClip, type Track } from '../../src/core/music';

class FakeClip implements MusicClip {
  volume = 1;
  loop = false;
  paused = true;
  plays = 0;
  constructor(readonly file: string) {}
  play(): void {
    this.paused = false;
    this.plays++;
  }
  pause(): void {
    this.paused = true;
  }
}

function rig(start: { unlocked?: boolean; muted?: boolean } = {}) {
  const state = { unlocked: start.unlocked ?? true, muted: start.muted ?? false };
  const clips = new Map<string, FakeClip>();
  let tick: (() => void) | null = null;
  const player = new MusicPlayer({
    make: (file) => {
      const c = new FakeClip(file);
      clips.set(file, c);
      return c;
    },
    unlocked: () => state.unlocked,
    muted: () => state.muted,
    every: (_ms, fn) => {
      tick = fn;
      return () => {
        tick = null;
      };
    },
  });
  /** Run the fade timer until it stops itself. */
  const settle = (): number => {
    let n = 0;
    while (tick && n < 1000) {
      (tick as () => void)();
      n++;
    }
    return n;
  };
  const clip = (t: Track): FakeClip | undefined => clips.get(MUSIC_FILES[t]);
  return { player, state, settle, clip, ticking: () => tick !== null };
}

describe('background music', () => {
  it('each area has its piece; screens over a place keep what is playing', () => {
    expect(trackFor('home')).toBe('home');
    expect(trackFor('hub')).toBe('home');
    expect(trackFor('home', 'home')).toBe('home');
    expect(trackFor('home', SHORE_TILE)).toBe('shore'); // the beach on the home map
    expect(trackFor('world:letters', SHORE_TILE)).toBe('indoors');
    expect(trackFor('world:shore')).toBe('shore');
    expect(trackFor('world:shore:pier')).toBe('shore');
    expect(trackFor('world:letters')).toBe('indoors');
    expect(trackFor('loading')).toBeUndefined();
    expect(trackFor('map')).toBeUndefined();
  });

  it('every piece is a file in the app, small enough for the install cache, with a record of where it came from', () => {
    const record = JSON.parse(readFileSync('content/music.json', 'utf8')) as { files: Record<string, { model: string; prompt: string; approved_by: string | null }> };
    for (const file of Object.values(MUSIC_FILES)) {
      expect(existsSync(`public/${file}`), file).toBe(true);
      expect(statSync(`public/${file}`).size, file).toBeLessThan(1.5 * 1024 * 1024);
      expect(record.files[file]?.model, file).toBeTruthy();
      expect(record.files[file]?.prompt, file).toBeTruthy();
    }
    expect(readdirSync('public/audio/music').sort()).toEqual(Object.values(MUSIC_FILES).map((f) => f.split('/').pop()).sort());
  });

  it('nothing plays before the first tap; after it the piece fades in', () => {
    const r = rig({ unlocked: false });
    r.player.scene('home');
    r.settle();
    expect(r.clip('home')?.plays ?? 0).toBe(0);
    r.state.unlocked = true;
    r.player.refresh();
    expect(r.clip('home')!.paused).toBe(false);
    expect(r.clip('home')!.loop).toBe(true);
    expect(r.clip('home')!.volume).toBe(0); // it starts silent
    const steps = r.settle();
    expect(steps * 50).toBeGreaterThanOrEqual(MUSIC_FADE_MS - 100);
    expect(r.clip('home')!.volume).toBeCloseTo(MUSIC_VOLUME.walk);
    expect(r.ticking()).toBe(false);
  });

  it('a new area fades the old piece out and the new one in', () => {
    const r = rig();
    r.player.scene('home');
    r.settle();
    r.player.scene('world:shore');
    expect(r.clip('shore')!.paused).toBe(false);
    expect(r.clip('home')!.volume).toBeCloseTo(MUSIC_VOLUME.walk); // not cut off
    r.settle();
    expect(r.clip('home')!.volume).toBe(0);
    expect(r.clip('home')!.paused).toBe(true);
    expect(r.clip('shore')!.volume).toBeCloseTo(MUSIC_VOLUME.walk);
    // Walking back off the beach tile of the home map brings the home piece back.
    r.player.scene('home');
    r.player.tile(SHORE_TILE);
    expect(r.player.track).toBe('shore');
    r.player.tile('home');
    expect(r.player.track).toBe('home');
    r.player.tile(SHORE_TILE);
    r.settle();
    // The map or the sticker book over the place changes nothing.
    r.player.scene('map');
    expect(r.player.track).toBe('shore');
  });

  it('the music drops low inside a game and comes back after', () => {
    const r = rig();
    r.player.scene('home');
    r.settle();
    r.player.game(true);
    r.settle();
    expect(r.clip('home')!.volume).toBeCloseTo(MUSIC_VOLUME.game);
    expect(r.clip('home')!.paused).toBe(false);
    r.player.game(false);
    r.settle();
    expect(r.clip('home')!.volume).toBeCloseTo(MUSIC_VOLUME.walk);
  });

  it('the walking music drops at bedtime dusk and lower at goodnight (PANT-2651)', () => {
    const r = rig();
    r.player.scene('home');
    r.settle();
    r.player.dusk('dusk');
    r.settle();
    expect(r.clip('home')!.volume).toBeCloseTo(MUSIC_VOLUME.dusk);
    r.player.dusk('hush');
    r.settle();
    expect(r.clip('home')!.volume).toBeCloseTo(MUSIC_VOLUME.hush);
    r.player.game(true);
    r.settle();
    expect(r.clip('home')!.volume).toBeCloseTo(MUSIC_VOLUME.game);
    r.player.game(false);
    r.player.dusk('day');
    r.settle();
    expect(r.clip('home')!.volume).toBeCloseTo(MUSIC_VOLUME.walk);
  });

  it('mute silences it at once; unmute brings it back', () => {
    const r = rig();
    r.player.scene('home');
    r.settle();
    r.state.muted = true;
    r.player.refresh();
    expect(r.clip('home')!.volume).toBe(0);
    expect(r.clip('home')!.paused).toBe(true);
    r.settle();
    r.state.muted = false;
    r.player.refresh();
    r.settle();
    expect(r.clip('home')!.paused).toBe(false);
    expect(r.clip('home')!.volume).toBeCloseTo(MUSIC_VOLUME.walk);
  });

  it('the page in the background is silent at once, and the music comes back with it', () => {
    const r = rig();
    r.player.scene('home');
    r.settle();
    r.player.away(true);
    expect(r.clip('home')!.paused).toBe(true);
    r.settle();
    r.player.away(false);
    r.settle();
    expect(r.clip('home')!.paused).toBe(false);
    expect(r.clip('home')!.volume).toBeCloseTo(MUSIC_VOLUME.walk);
  });

  it('a device that cannot play the clips just has no music', () => {
    const player = new MusicPlayer({ make: () => null, unlocked: () => true, muted: () => false, every: () => () => {} });
    expect(() => {
      player.scene('home');
      player.game(true);
      player.refresh();
    }).not.toThrow();
  });
});
