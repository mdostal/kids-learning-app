/**
 * Quiet background music, one piece per area (founder, 2026-12-05: all three trial clips are kept,
 * each for a different area):
 *
 *   home     the snowy home map and the hub      (two minutes, celesta and felt piano)
 *   shore    Shell Shore                          (ukulele and marimba)
 *   indoors  every other place                    (the short snowy piece)
 *
 * The clips are files in the app (public/audio/music/, in the install cache like everything else),
 * made once with a music model and listed in content/music.json. Nothing is fetched while a child plays.
 *
 * Rules: nothing plays before the child's first tap; the mute button silences it at once; one piece
 * fades out while the next fades in; inside a game the music drops low so the guide's words are clear.
 */

export type Track = 'home' | 'shore' | 'indoors';

export const MUSIC_FILES: Record<Track, string> = {
  home: 'audio/music/home.ogg',
  shore: 'audio/music/shore.ogg',
  indoors: 'audio/music/indoors.ogg',
};

/** How loud the music is (of the device's full volume): walking about, and inside a game. */
export const MUSIC_VOLUME = { walk: 0.22, game: 0.09, dusk: 0.15, hush: 0.1 } as const;

/** The home map's bedtime dusk (PANT-2651): the walking music drops at dusk, and lower for a moment at goodnight. */
export type DuskMusic = 'day' | 'dusk' | 'hush';
/** A fade from silence to full, or back, takes this long. */
export const MUSIC_FADE_MS = 1500;
const STEP_MS = 50;

/** On the home map the beach has its own piece: the painted tile east of home, where Shell Shore's games stand. */
export const SHORE_TILE = 'c1r0';

/**
 * The piece for a screen, from its scene name (data-scene: `home`, `hub`, `world:<place>[:<zone>]`)
 * and, on the home map, the painted tile the guide is on. Screens that sit over a place (the map, the
 * sticker book, the loading screen) return undefined: whatever is playing carries on.
 */
export function trackFor(scene: string, tile?: string): Track | undefined {
  if (scene === 'home') return tile === SHORE_TILE ? 'shore' : 'home';
  if (scene === 'hub') return 'home';
  if (scene.startsWith('world:')) return scene.split(':')[1] === 'shore' ? 'shore' : 'indoors';
  return undefined;
}

/** The part of an audio element the player uses (so tests can hand in a fake). */
export interface MusicClip {
  volume: number;
  loop: boolean;
  readonly paused: boolean;
  play(): Promise<void> | void;
  pause(): void;
}

export interface MusicDeps {
  /** Make the clip for a file (the browser: `new Audio(src)`). Null when the device cannot play it. */
  make(file: string): MusicClip | null;
  /** True once the child has tapped. */
  unlocked(): boolean;
  muted(): boolean;
  /** Call `fn` every `ms` until the returned function is called. */
  every(ms: number, fn: () => void): () => void;
}

/** Plays one piece at a time and fades between them. */
export class MusicPlayer {
  private readonly clips = new Map<Track, MusicClip | null>();
  private want: Track | undefined;
  private inGame = false;
  private hidden = false;
  private duskMode: DuskMusic = 'day';
  private stopTimer: (() => void) | null = null;

  constructor(private readonly deps: MusicDeps) {}

  /** The piece that should be playing now (undefined before any place has been shown). */
  get track(): Track | undefined {
    return this.want;
  }

  private sceneName = '';
  private tileId: string | undefined;

  /** A screen was shown: switch to its piece, if it has one. */
  scene(name: string): void {
    this.sceneName = name;
    this.pick();
  }

  /** The guide walked onto another painted tile of the home map. */
  tile(id: string): void {
    this.tileId = id;
    this.pick();
  }

  private pick(): void {
    const next = trackFor(this.sceneName, this.tileId);
    if (!next || next === this.want) return;
    this.want = next;
    this.run();
  }

  /** A game opened or closed: the music drops low while it is open. */
  game(open: boolean): void {
    if (open === this.inGame) return;
    this.inGame = open;
    this.run();
  }

  /** The home map drifted into dusk or back to day: the walking music gets quieter at dusk. */
  dusk(mode: DuskMusic): void {
    if (mode === this.duskMode) return;
    this.duskMode = mode;
    this.run();
  }

  /** The page went to the background (true) or came back: silent at once while away. */
  away(hidden: boolean): void {
    if (hidden === this.hidden) return;
    this.hidden = hidden;
    this.refresh();
  }

  /** The first tap, the mute button, or the page hidden: start, or go silent at once. */
  refresh(): void {
    if (this.deps.muted() || this.hidden) {
      for (const clip of this.clips.values()) {
        if (!clip) continue;
        clip.volume = 0;
        if (!clip.paused) clip.pause();
      }
    }
    this.run();
  }

  /** How loud a piece should be right now. */
  private target(track: Track): number {
    if (track !== this.want || this.hidden || this.deps.muted() || !this.deps.unlocked()) return 0;
    if (this.inGame) return MUSIC_VOLUME.game;
    return this.duskMode === 'day' ? MUSIC_VOLUME.walk : MUSIC_VOLUME[this.duskMode];
  }

  private clip(track: Track): MusicClip | null {
    if (!this.clips.has(track)) {
      const clip = this.deps.make(MUSIC_FILES[track]);
      if (clip) {
        clip.loop = true;
        clip.volume = 0;
      }
      this.clips.set(track, clip);
    }
    return this.clips.get(track) ?? null;
  }

  private run(): void {
    if (this.want && this.target(this.want) > 0) {
      const clip = this.clip(this.want);
      if (clip?.paused) {
        try {
          void Promise.resolve(clip.play()).catch(() => {});
        } catch {
          // The device refused; the game goes on without music.
        }
      }
    }
    if (!this.stopTimer) this.stopTimer = this.deps.every(STEP_MS, () => this.step());
  }

  /** One fade step for every piece; the timer stops when all are where they should be. */
  private step(): void {
    const by = (MUSIC_VOLUME.walk * STEP_MS) / MUSIC_FADE_MS;
    let moving = false;
    for (const [track, clip] of this.clips) {
      if (!clip) continue;
      const to = this.target(track);
      if (Math.abs(clip.volume - to) <= by) {
        clip.volume = to;
        if (to === 0 && !clip.paused) clip.pause();
      } else {
        clip.volume += clip.volume < to ? by : -by;
        moving = true;
      }
    }
    if (!moving) {
      this.stopTimer?.();
      this.stopTimer = null;
    }
  }
}
