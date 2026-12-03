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

export interface Tone {
  freq: number;
  ms: number;
}

/** Original little blips, built in code: no copied sounds or songs. */
export const Tones = {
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
} satisfies Record<string, Tone[]>;

export class SoundGate {
  private ctx: ToneContext | null = null;
  private _muted: boolean;
  private listeners = new Set<(muted: boolean) => void>();

  constructor(
    private readonly makeContext: () => ToneContext | null,
    private readonly store: KeyValueStore | null,
  ) {
    this._muted = store?.getItem(MUTE_KEY) === '1';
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

  toggleMute(): boolean {
    this.setMuted(!this._muted);
    return this._muted;
  }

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
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(tone.freq, t);
      const end = t + tone.ms / 1000;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.25, t + 0.01);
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
