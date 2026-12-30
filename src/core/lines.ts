/**
 * The spoken-line system (README "Content and voice").
 *
 * Every spoken line lives in content/lines/<file>.json and is addressed as
 * "<file>.<key>", e.g. "guide.welcome". Lines are played through one helper,
 * LinePlayer, which hands the text (or a recorded clip) to a Voice. The
 * placeholder voice is the browser's speech synthesis; a recorded-voice Voice
 * can replace it later without touching any scene code.
 *
 * Kids never read these lines: the text is only spoken.
 */

export interface Line {
  id: string;
  text: string;
  /** Optional recorded clip, relative to the app root. Used instead of TTS when present. */
  audio?: string;
}

export type LineCatalog = ReadonlyMap<string, Line>;

const KEY_RE = /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/;
const FILE_RE = /(?:^|\/)([a-z0-9-]+)\.json$/;

/**
 * Build the catalog from lines files (path -> parsed JSON). Throws with every
 * problem listed, so a bad lines file fails the tests and the build loudly.
 */
export function buildCatalog(files: Record<string, unknown>): LineCatalog {
  const lines = new Map<string, Line>();
  const problems: string[] = [];

  for (const [path, json] of Object.entries(files)) {
    const file = FILE_RE.exec(path)?.[1];
    if (!file) {
      problems.push(`${path}: lines file names must be lowercase, digits or dashes`);
      continue;
    }
    const entries = (json as { lines?: unknown } | null)?.lines;
    if (!entries || typeof entries !== 'object' || Array.isArray(entries)) {
      problems.push(`${path}: needs a "lines" object`);
      continue;
    }
    for (const [key, value] of Object.entries(entries)) {
      const id = `${file}.${key}`;
      if (!KEY_RE.test(key)) problems.push(`${id}: keys are lowercase words joined by "." or "-"`);
      const v = value as { text?: unknown; audio?: unknown } | null;
      if (!v || typeof v.text !== 'string' || v.text.trim() === '') {
        problems.push(`${id}: needs non-empty "text"`);
        continue;
      }
      if (v.audio !== undefined && (typeof v.audio !== 'string' || v.audio === '')) {
        problems.push(`${id}: "audio" must be a path`);
        continue;
      }
      if (lines.has(id)) problems.push(`${id}: duplicate line id`);
      lines.set(id, { id, text: v.text.trim(), ...(v.audio ? { audio: v.audio as string } : {}) });
    }
  }

  if (problems.length) throw new Error(`Bad lines files:\n  ${problems.join('\n  ')}`);
  return lines;
}

/**
 * A line with a bare sound written between slashes ("This letter makes the /h/ sound…", "/b/ ... /b/"):
 * only a person can say it (src/core/soundHints.ts). The device voice reads "/h/" as "slash h slash"
 * or "aitch", so it never speaks one: such a line plays only from a recording.
 */
export const isBareSoundText = (text: string): boolean => /(^|[\s(])\/[^/\s]+\/(?=$|[\s.,!?)])/.test(text);

/** Parameters for a character's placeholder on-device TTS voice. */
export interface VoiceProfile {
  readonly id: string;
  readonly rate: number;
  readonly pitch: number;
  readonly lang?: string;
}

/** The guide's clear instructional placeholder voice (default). */
export const GUIDE_VOICE_PROFILE: VoiceProfile = {
  id: 'voice.lantern',
  rate: 0.9,
  pitch: 1.25,
  lang: 'en-US',
};

/** Something that can speak a line out loud. Swap the implementation to re-voice the app. */
export interface Voice {
  /** Stable identifier for this voice (e.g. "voice.lantern", "voice.nubbin"). */
  readonly id?: string;
  /** Start speaking; call onEnd when finished (or when cancelled). */
  speak(line: Line, onEnd: () => void): void;
  /** Stop whatever is being spoken right now. */
  cancel(): void;
}

/** The parts of SoundGate the player needs (no sound before the first tap, mute). */
export interface SpeakGate {
  readonly unlocked: boolean;
  readonly muted: boolean;
  onMuteChange(fn: (muted: boolean) => void): () => void;
}

export type SpeakListener = (line: Line, speaking: boolean) => void;

/**
 * Hears every line `say` is asked for, spoken or not (`spoken` is false while
 * muted or before the first tap), so captions show even on a muted tablet
 * (ui-redo slice 5, src/core/captions.ts). The line has its {slot} marks filled.
 */
export type CaptionListener = (line: Line, spoken: boolean) => void;

/** The one audio helper for spoken lines. */
export class LinePlayer {
  private current: Line | null = null;
  private activeVoice: Voice;
  private speakerId: string | null = null;
  private readonly characterVoices = new Map<string, Voice>();
  private listeners = new Set<SpeakListener>();
  private captionListeners = new Set<CaptionListener>();
  /** Values for {slot} marks in line texts (the child's name). Kept in memory only, never stored or sent. */
  private readonly slots = new Map<string, string>();

  constructor(
    private catalog: LineCatalog,
    private voice: Voice,
    private readonly gate: SpeakGate,
  ) {
    this.activeVoice = voice;
    gate.onMuteChange((muted) => {
      if (muted) this.stop();
    });
  }

  has(id: string): boolean {
    return this.catalog.has(id);
  }

  get(id: string): Line {
    const line = this.catalog.get(id);
    if (!line) throw new Error(`Unknown line id "${id}" (add it to content/lines/)`);
    return line;
  }

  get speaking(): Line | null {
    return this.current;
  }

  /** The current default speaker id, or null for the guide's default voice. */
  get speaker(): string | null {
    return this.speakerId;
  }

  /** Set who is currently speaking (null returns to the default guide voice). */
  setSpeaker(characterId: string | null): void {
    this.speakerId = characterId;
  }

  /** Bind a voice to a character id (placeholder TTS now, recorded clips per character later). */
  registerVoice(characterId: string, voice: Voice): void {
    this.characterVoices.set(characterId, voice);
  }

  /** Resolve the voice for a character id, falling back to the current speaker or default voice. */
  voiceFor(characterId?: string | null): Voice {
    const id = characterId === undefined ? this.speakerId : characterId;
    if (id) {
      const bound = this.characterVoices.get(id);
      if (bound) return bound;
    }
    return this.voice;
  }

  /**
   * Swap the catalog (the same lines, other clips: a child picked another voice set). A line playing
   * now stops, so the next one is in the new voice. The same catalog again changes nothing.
   */
  setCatalog(catalog: LineCatalog): void {
    if (catalog === this.catalog) return;
    this.stop();
    this.catalog = catalog;
  }

  /** Swap the default voice (placeholder TTS now, recorded clips later). */
  setVoice(voice: Voice): void {
    this.stop();
    this.voice = voice;
    this.activeVoice = voice;
  }

  /**
   * Fill a {slot} mark in line texts, e.g. setSlot('name', 'Mia') makes
   * "{name}." say "Mia." A line with a slot is always spoken by the
   * placeholder voice, never a recording. An empty value clears the slot.
   */
  setSlot(name: string, value: string): void {
    if (value) this.slots.set(name, value);
    else this.slots.delete(name);
  }

  /** The line with its {slot} marks filled (an unset slot says nothing). */
  private fill(line: Line): Line {
    if (!line.text.includes('{')) return line;
    const text = line.text.replace(/\{(\w+)\}/g, (_, k: string) => this.slots.get(k) ?? '').trim();
    // A recording cannot say the name: the placeholder voice reads it.
    return { id: line.id, text };
  }

  /**
   * Speak a line, interrupting any line already playing.
   * Returns false (and stays silent) before the first tap or while muted.
   * Unknown ids throw: every line must come from a lines file.
   * When `speakerId` is given, speaks in that character's bound voice.
   */
  say(id: string, speakerId?: string): boolean {
    const line = this.fill(this.get(id));
    if (!this.gate.unlocked || this.gate.muted) {
      this.captionListeners.forEach((fn) => fn(line, false));
      return false;
    }
    this.stop();
    this.captionListeners.forEach((fn) => fn(line, true));
    const voice = this.voiceFor(speakerId);
    this.activeVoice = voice;
    this.current = line;
    this.emit(line, true);
    voice.speak(line, () => {
      if (this.current !== line) return; // a newer line already took over
      this.current = null;
      this.emit(line, false);
    });
    return true;
  }

  /** Speak a line as a specific character without changing the default speaker. */
  sayAs(characterId: string, id: string): boolean {
    return this.say(id, characterId);
  }

  /** Say one of several lines, picked by `pick` (default random). */
  sayOneOf(
    ids: readonly string[],
    pick: (n: number) => number = (n) => Math.floor(Math.random() * n),
    speakerId?: string,
  ): boolean {
    if (ids.length === 0) return false;
    return this.say(ids[Math.min(ids.length - 1, Math.max(0, pick(ids.length)))], speakerId);
  }

  stop(): void {
    const line = this.current;
    if (!line) return;
    this.current = null;
    this.activeVoice.cancel();
    this.emit(line, false);
  }

  onSpeak(fn: SpeakListener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Hear every line asked for, spoken or not (captions). Returns the unsubscribe. */
  onCaption(fn: CaptionListener): () => void {
    this.captionListeners.add(fn);
    return () => this.captionListeners.delete(fn);
  }

  /**
   * Tell the listeners that were listening when this happened, and only those. A listener added
   * while a line's end is being told (a chain says its next line from inside that event) must not
   * hear that end too: when the next line is the same line again (a card's word, then the same word
   * for its pair), it took the new saying as already over, and whatever came next cut it (t-118).
   */
  private emit(line: Line, speaking: boolean): void {
    for (const fn of [...this.listeners]) if (this.listeners.has(fn)) fn(line, speaking);
  }
}

/** Ids of all lines in a lines-file group, e.g. linesIn(catalog, 'guide.hello.') -> the hello variants. */
export function linesWithPrefix(catalog: LineCatalog, prefix: string): string[] {
  return [...catalog.keys()].filter((id) => id.startsWith(prefix)).sort();
}

/** The subset of the Web Speech API we use, so tests can pass a fake. */
export interface SpeechLike {
  speak(u: SpeechSynthesisUtterance): void;
  cancel(): void;
}

/**
 * Placeholder voice: the device's built-in text to speech, slightly slow and
 * bright for little ears. Silently does nothing where speech isn't available.
 */
export class TtsVoice implements Voice {
  readonly id: string;

  constructor(
    private readonly synth: SpeechLike | null,
    private readonly makeUtterance: (text: string) => SpeechSynthesisUtterance,
    private readonly profile: VoiceProfile = GUIDE_VOICE_PROFILE,
  ) {
    this.id = profile.id;
  }

  speak(line: Line, onEnd: () => void): void {
    if (!this.synth || isBareSoundText(line.text)) {
      onEnd();
      return;
    }
    const u = this.makeUtterance(line.text);
    u.rate = this.profile.rate;
    u.pitch = this.profile.pitch;
    u.lang = this.profile.lang ?? 'en-US';
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      onEnd();
    };
    u.onend = finish;
    u.onerror = finish;
    this.synth.speak(u);
  }

  cancel(): void {
    this.synth?.cancel();
  }
}

/** The subset of HTMLAudioElement ClipVoice uses, so tests can pass a fake. */
export interface ClipAudio {
  play(): Promise<void>;
  pause(): void;
  onended: ((ev: Event) => unknown) | null;
  onerror: ((ev: Event) => unknown) | null;
}

/**
 * Recorded-voice wrapper for later: plays a line's "audio" clip when it has one
 * and falls back to another voice (TTS) for lines not yet recorded.
 */
export class ClipVoice implements Voice {
  readonly id?: string;
  private playing: ClipAudio | null = null;

  constructor(
    private readonly fallback: Voice,
    private readonly makeAudio: (src: string) => ClipAudio,
    id?: string,
  ) {
    this.id = id ?? fallback.id;
  }

  speak(line: Line, onEnd: () => void): void {
    if (!line.audio) {
      this.fallback.speak(line, onEnd);
      return;
    }
    const a = this.makeAudio(line.audio);
    this.playing = a;
    let done = false;
    a.onended = () => {
      if (done) return;
      done = true;
      if (this.playing === a) this.playing = null;
      onEnd();
    };
    // Clip missing or broken: say it with the fallback instead of going quiet.
    const failed = () => {
      if (done) return;
      done = true;
      if (this.playing !== a) return; // cancelled: stay quiet
      this.playing = null;
      this.fallback.speak(line, onEnd);
    };
    a.onerror = failed;
    a.play().catch(failed);
  }

  cancel(): void {
    this.playing?.pause();
    this.playing = null;
    this.fallback.cancel();
  }
}

/** The part of a native text-to-speech plugin NativeTtsVoice uses (the Capacitor TTS plugin's shape). */
export interface NativeSpeaker {
  speak(options: { text: string; lang: string; rate: number; pitch: number; volume: number; category: string }): Promise<void>;
  stop(): Promise<void>;
}

/**
 * Placeholder voice for the tablet builds: the device's own text to speech through a
 * native plugin. Android's WebView has no speechSynthesis, so without this the
 * Android app would be silent. Speech is made on the device; nothing is sent anywhere.
 */
export class NativeTtsVoice implements Voice {
  readonly id: string;
  /** onEnd of the line being spoken, so a cancel can end it right away. */
  private pending: (() => void) | null = null;

  constructor(
    private readonly speaker: NativeSpeaker,
    private readonly profile: VoiceProfile = GUIDE_VOICE_PROFILE,
  ) {
    this.id = profile.id;
  }

  speak(line: Line, onEnd: () => void): void {
    let done = false;
    const finish = () => {
      if (this.pending === finish) this.pending = null;
      if (done) return;
      done = true;
      onEnd();
    };
    this.pending = finish;
    if (isBareSoundText(line.text)) {
      finish();
      return;
    }
    // 'ambient' on iOS: follows the silent switch and mixes with other audio, like the web voice.
    this.speaker
      .speak({
        text: line.text,
        lang: this.profile.lang ?? 'en-US',
        rate: this.profile.rate,
        pitch: this.profile.pitch,
        volume: 1,
        category: 'ambient',
      })
      .then(finish, finish);
  }

  cancel(): void {
    const pending = this.pending;
    this.pending = null;
    this.speaker.stop().catch(() => undefined);
    pending?.();
  }
}

/** Browser wiring: placeholder TTS, wrapped so recorded clips win once they exist. */
export function createBrowserVoice(
  native: NativeSpeaker | null = null,
  profile: VoiceProfile = GUIDE_VOICE_PROFILE,
): Voice {
  if (native) return new ClipVoice(new NativeTtsVoice(native, profile), (src) => new Audio(src));
  const synth = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
  const tts = new TtsVoice(synth, (text) => new SpeechSynthesisUtterance(text), profile);
  return new ClipVoice(tts, (src) => new Audio(src));
}
