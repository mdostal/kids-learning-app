/**
 * Sound rules (README kids-safety): no sound before the child's first tap,
 * and a mute button that always works. Mute is remembered on this device only.
 */

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** The subset of AudioContext we use, so tests can pass a fake. */
export interface ToneContext {
  readonly currentTime: number;
  readonly destination: AudioNode;
  readonly state: string;
  resume(): Promise<void>;
  createOscillator(): OscillatorNode;
  createGain(): GainNode;
}

export const MUTE_KEY = 'kla.muted';
/**
 * A grown-up's lock on the sound, kept on the device ('1' locked). Founder, 2026-12-26: "a way to lock the
 * sound on or off ... She accidentally turns the sound off a lot, or she turns it back on when I don't
 * want it back on." While it is set the child's speaker button changes nothing; the grown-ups' area still does.
 */
export const MUTE_LOCK_KEY = 'kla.muteLock';

/** Oscillator shapes the tune engine may use (src/core/tune.ts). */
export type Wave = 'sine' | 'triangle' | 'square' | 'sawtooth';

/**
 * One synthesized note. Only freq and ms are needed; the rest lets the tune
 * engine (Music Pond, PANT-1671) make bars, drums and animal sounds in code.
 */
export interface Tone {
  /** Pitch in Hz; 0 is a rest (silence for ms). */
  freq: number;
  ms: number;
  /** Oscillator shape (default sine). */
  wave?: Wave;
  /** Glide to this pitch by the end of the note. */
  to?: number;
  /** Loudness, 0 to 1 of the usual (default 1). */
  vol?: number;
}

/** The usual peak loudness of a note: soft, never startling. */
export const PEAK_GAIN = 0.25;

/** Original little blips, built in code: no copied sounds or songs. */
export const Tones = {
  crabClick: [{ freq: 890, ms: 35 }, { freq: 1180, ms: 50 }],
  tap: [{ freq: 660, ms: 70 }],
  door: [
    { freq: 523, ms: 90 },
    { freq: 659, ms: 90 },
    { freq: 784, ms: 140 },
  ],
  sparkle: [
    { freq: 880, ms: 60 },
    { freq: 1175, ms: 90 },
  ],
  /** The whole game is done: a bright climb to a held high note, heard only at the end of a game (ActivityScene.allDone). */
  allDone: [
    { freq: 784, ms: 80 },
    { freq: 1047, ms: 80 },
    { freq: 1319, ms: 80 },
    { freq: 1568, ms: 220, vol: 0.8 },
  ],
  /** A soft, low "try again" (never a buzzer). */
  oops: [
    { freq: 392, ms: 90 },
    { freq: 349, ms: 130 },
  ],
  /** Shape Shop sound patterns (MA-15): a short high clap and a low stomp. */
  clap: [
    { freq: 1320, ms: 45 },
    { freq: 1180, ms: 45 },
  ],
  stomp: [{ freq: 110, ms: 160 }],
  /** A vegetable pops out of the garden on the home map: a low "plop" sliding up (PANT-2048). */
  pick: [
    { freq: 300, to: 760, ms: 90, wave: 'triangle' },
    { freq: 990, ms: 80, vol: 0.7 },
  ],
  /** A snowy fir shivers and its snow slides off: a soft run down (PANT-2050). */
  shake: [
    { freq: 520, to: 380, ms: 70, wave: 'triangle', vol: 0.6 },
    { freq: 460, to: 300, ms: 90, wave: 'triangle', vol: 0.5 },
    { freq: 400, to: 240, ms: 120, wave: 'triangle', vol: 0.4 },
  ],
  /** A lantern swings on its hook: two little bell notes (PANT-2050). */
  swing: [
    { freq: 1047, ms: 110, vol: 0.6 },
    { freq: 1319, ms: 160, vol: 0.5 },
  ],
  /** A chimney puffs: low soft breaths (PANT-2050). */
  puff: [
    { freq: 180, to: 140, ms: 110, wave: 'triangle', vol: 0.6 },
    { freq: 0, ms: 60 },
    { freq: 200, to: 150, ms: 110, wave: 'triangle', vol: 0.5 },
  ],
  /** A door creaks open and someone peeks out: a slow slide up, then a bright "hi" (PANT-2050). */
  peek: [
    { freq: 240, to: 420, ms: 220, wave: 'triangle', vol: 0.5 },
    { freq: 784, ms: 90 },
    { freq: 988, ms: 120 },
  ],
  /** The school bell: two strokes, each a clear note with its ring (ow-04). */
  ring: [
    { freq: 784, ms: 60, vol: 0.65 },
    { freq: 1568, ms: 420, vol: 0.4 },
    { freq: 784, ms: 60, vol: 0.5 },
    { freq: 1568, ms: 520, vol: 0.3 },
  ],
  /** A duck on the pond: "quack, quack" (ow-04). */
  quack: [
    { freq: 520, to: 330, ms: 120, wave: 'triangle', vol: 0.65 },
    { freq: 0, ms: 60 },
    { freq: 490, to: 300, ms: 150, wave: 'triangle', vol: 0.6 },
  ],
  /** The duckling answers higher and quicker (ow-04). */
  peep: [
    { freq: 1175, to: 1480, ms: 70, wave: 'triangle', vol: 0.45 },
    { freq: 0, ms: 40 },
    { freq: 1175, to: 1568, ms: 80, wave: 'triangle', vol: 0.45 },
  ],
  /** Water splashes up in the well: a deep plop out of the stones, and a small one after it (ow-15). */
  splash: [
    { freq: 210, to: 430, ms: 120, wave: 'triangle', vol: 0.55 },
    { freq: 0, ms: 130 },
    { freq: 290, to: 560, ms: 90, wave: 'triangle', vol: 0.4 },
  ],
  /** A knock on a big wooden door, with nobody home: three dull knocks (ow-18). */
  knock: [
    { freq: 190, to: 130, ms: 60, wave: 'triangle', vol: 0.6 },
    { freq: 0, ms: 110 },
    { freq: 190, to: 130, ms: 60, wave: 'triangle', vol: 0.6 },
    { freq: 0, ms: 110 },
    { freq: 210, to: 140, ms: 70, wave: 'triangle', vol: 0.65 },
  ],
  /** The lighthouse's lamp goes round: two soft, low notes of a far horn (ow-19). */
  beam: [
    { freq: 262, ms: 420, wave: 'triangle', vol: 0.4 },
    { freq: 0, ms: 120 },
    { freq: 196, ms: 700, wave: 'triangle', vol: 0.4 },
  ],
  /** A cloth on the line flaps in the wind: three soft breaths, each shorter (ow-19). */
  flap: [
    { freq: 230, to: 150, ms: 130, wave: 'triangle', vol: 0.4 },
    { freq: 0, ms: 90 },
    { freq: 250, to: 165, ms: 100, wave: 'triangle', vol: 0.32 },
    { freq: 0, ms: 110 },
    { freq: 240, to: 170, ms: 80, wave: 'triangle', vol: 0.24 },
  ],
  /** The mill wheel turns in the river: soft gurgles of water, each a small slide up, dying away (ow-12). */
  turn: [
    { freq: 340, to: 520, ms: 110, wave: 'triangle', vol: 0.4 },
    { freq: 0, ms: 90 },
    { freq: 430, to: 650, ms: 90, wave: 'triangle', vol: 0.32 },
    { freq: 0, ms: 130 },
    { freq: 310, to: 480, ms: 120, wave: 'triangle', vol: 0.36 },
    { freq: 0, ms: 110 },
    { freq: 470, to: 710, ms: 90, wave: 'triangle', vol: 0.26 },
    { freq: 0, ms: 180 },
    { freq: 350, to: 540, ms: 130, wave: 'triangle', vol: 0.2 },
  ],
  /** A sled rides down the snowy hill: a joyful rising whoosh and a bright chime (PANT-2047). */
  ride: [
    { freq: 392, to: 659, ms: 180, wave: 'triangle', vol: 0.65 },
    { freq: 659, to: 988, ms: 200, wave: 'triangle', vol: 0.6 },
    { freq: 1175, ms: 130, vol: 0.55 },
  ],
  /** A pirouette on the ice: a rising glissando with a twinkling finish (PANT-2049). */
  spin: [
    { freq: 523, to: 1047, ms: 300, wave: 'sine', vol: 0.5 },
    { freq: 1319, ms: 80, vol: 0.6 },
    { freq: 1568, ms: 80, vol: 0.5 },
    { freq: 2093, ms: 120, vol: 0.4 },
  ],
  /** Two mugs clink at the cocoa delivery: a bright tap and its ring (PANT-2641). */
  clink: [
    { freq: 2093, ms: 40, vol: 0.55 },
    { freq: 3136, ms: 180, vol: 0.3 },
  ],
  /** A wooden or clay bead drops onto the cord: a short hollow click (PANT-2840). */
  bead: [
    { freq: 1180, to: 900, ms: 30, wave: 'triangle', vol: 0.5 },
    { freq: 1560, ms: 60, wave: 'triangle', vol: 0.25 },
  ],
  /** A needle through quilt fabric: two soft in-and-out stitches (PANT-2837). */
  stitch: [
    { freq: 760, to: 620, ms: 45, wave: 'triangle', vol: 0.4 },
    { freq: 840, to: 680, ms: 45, wave: 'triangle', vol: 0.35 },
  ],
  /** A bucket of wet sand patted down: a soft low thump and a little pat (PANT-2845). */
  pat: [
    { freq: 240, to: 150, ms: 70, wave: 'triangle', vol: 0.5 },
    { freq: 320, to: 260, ms: 40, wave: 'triangle', vol: 0.3 },
  ],
  /** A beeswax crayon rubbed over parchment: a soft scratchy back-and-forth (PANT-2850). */
  rub: [
    { freq: 520, to: 600, ms: 70, wave: 'triangle', vol: 0.3 },
    { freq: 600, to: 500, ms: 70, wave: 'triangle', vol: 0.28 },
    { freq: 540, to: 620, ms: 60, wave: 'triangle', vol: 0.22 },
  ],
  /** A kite catches the wind: a soft rising whoosh (PANT-2846). */
  whoosh: [
    { freq: 300, to: 620, ms: 160, wave: 'triangle', vol: 0.35 },
    { freq: 620, to: 520, ms: 90, wave: 'sine', vol: 0.25 },
  ],
  /** A paper wing rustles or a bow is tied: a quick soft flick (PANT-2846). */
  rustle: [
    { freq: 980, to: 760, ms: 40, wave: 'triangle', vol: 0.3 },
  ],
  /** A snowdrift pops into a puff: a soft "poof" (PANT-2641). */
  pop: [
    { freq: 420, to: 180, ms: 110, wave: 'triangle', vol: 0.55 },
    { freq: 880, ms: 50, vol: 0.35 },
  ],
  /** The sled rider giggles when tapped (PANT-2641). */
  giggle: [
    { freq: 784, to: 880, ms: 70, wave: 'triangle', vol: 0.5 },
    { freq: 0, ms: 30 },
    { freq: 880, to: 988, ms: 70, wave: 'triangle', vol: 0.5 },
    { freq: 0, ms: 30 },
    { freq: 988, to: 1175, ms: 90, wave: 'triangle', vol: 0.45 },
  ],
  /** The kettle bubbles and pours: the cocoa delivery begins (PANT-2641). */
  cocoa: [
    { freq: 330, to: 392, ms: 90, wave: 'triangle', vol: 0.5 },
    { freq: 392, to: 523, ms: 90, wave: 'triangle', vol: 0.5 },
    { freq: 659, ms: 140, vol: 0.5 },
  ],
  /** The wooden train's whistle: two breathy notes (PANT-2831). */
  toot: [
    { freq: 587, to: 622, ms: 220, wave: 'triangle', vol: 0.5 },
    { freq: 0, ms: 60 },
    { freq: 587, to: 622, ms: 320, wave: 'triangle', vol: 0.45 },
  ],
  /** The train crosses a chime crossing: a little bell (PANT-2831). */
  chime: [
    { freq: 1568, ms: 90, vol: 0.5 },
    { freq: 1319, ms: 140, vol: 0.45 },
  ],
} satisfies Record<string, Tone[]>;

export class SoundGate {
  private ctx: ToneContext | null = null;
  private _muted: boolean;
  private _locked: boolean;
  private _refusals = 0;
  private listeners = new Set<(muted: boolean) => void>();
  private lockListeners = new Set<(locked: boolean) => void>();

  constructor(
    private readonly makeContext: () => ToneContext | null,
    private readonly store: KeyValueStore | null,
  ) {
    this._muted = store?.getItem(MUTE_KEY) === '1';
    this._locked = store?.getItem(MUTE_LOCK_KEY) === '1';
  }

  /** True once the child has tapped and audio may play. */
  get unlocked(): boolean {
    return this.ctx !== null;
  }

  get muted(): boolean {
    return this._muted;
  }

  /** Call from the first pointer-down handler. Creating the context any earlier is not allowed. */
  unlock(): void {
    if (this.ctx) return;
    this.ctx = this.makeContext();
    if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume();
  }

  /** True while a grown-up has locked the sound as it is (`MUTE_LOCK_KEY`). */
  get locked(): boolean {
    return this._locked;
  }

  /** How many presses of the child's button the lock has turned away since the app opened. */
  get refusals(): number {
    return this._refusals;
  }

  /** The child's speaker button. Locked, it changes nothing and the press is counted as turned away. */
  toggleMute(): boolean {
    if (this._locked) {
      this._refusals++;
      return this._muted;
    }
    this.setMuted(!this._muted);
    return this._muted;
  }

  /** The grown-ups' lock: from the grown-ups' area only. */
  setLocked(locked: boolean): void {
    if (locked === this._locked) return;
    this._locked = locked;
    try {
      this.store?.setItem(MUTE_LOCK_KEY, locked ? '1' : '0');
    } catch {
      // A full or blocked store: the lock still holds until the app is closed, and the screen still shows it.
    }
    this.lockListeners.forEach((fn) => fn(locked));
  }

  onLockChange(fn: (locked: boolean) => void): () => void {
    this.lockListeners.add(fn);
    return () => this.lockListeners.delete(fn);
  }

  /** The grown-ups' own switch (and the tests'): works whether or not the sound is locked. */
  setMuted(muted: boolean): void {
    this._muted = muted;
    this.store?.setItem(MUTE_KEY, muted ? '1' : '0');
    this.listeners.forEach((fn) => fn(muted));
  }

  onMuteChange(fn: (muted: boolean) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Returns true if the sound was actually scheduled. */
  play(tones: readonly Tone[]): boolean {
    const ctx = this.ctx;
    if (!ctx || this._muted || tones.length === 0) return false;
    let t = ctx.currentTime;
    for (const tone of tones) {
      const end = t + tone.ms / 1000;
      if (tone.freq <= 0) {
        t = end;
        continue;
      }
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = tone.wave ?? 'sine';
      osc.frequency.setValueAtTime(tone.freq, t);
      if (tone.to && tone.to > 0) osc.frequency.exponentialRampToValueAtTime(tone.to, end);
      const peak = PEAK_GAIN * Math.min(1, Math.max(0.05, tone.vol ?? 1));
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(peak, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(end + 0.02);
      t = end;
    }
    return true;
  }
}

/** Browser wiring: real AudioContext, localStorage when available. */
export function createBrowserSoundGate(): SoundGate {
  const make = (): ToneContext | null => {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    return Ctor ? new Ctor() : null;
  };
  return new SoundGate(make, deviceStore());
}

/** localStorage, or nothing if the browser blocks it (private mode). The only place the app keeps anything. */
export function deviceStore(): KeyValueStore | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
