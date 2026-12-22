/**
 * Recorded voices for the spoken lines (founder, 2026-12-05: one voice to start, Leda).
 *
 * A voice is a folder of clips, public/audio/voice/<voice>/<hash>.ogg, made by
 * tools/voice/pack.py, and a list of the hashes it has (content/voice/<voice>.json).
 * The hash is of the line's words, so a clip is only ever played for the exact words
 * it says: change a line and it is spoken by the device until the voice is run again.
 * A line's own "audio" (a person's recording) always wins, and a line with a {slot}
 * (the child's name) is never a clip.
 *
 * Which voice speaks is a choice on the device (`?voice=device` for the device's own
 * speech, `?voice=leda` back), remembered like the look. Nothing about it is sent anywhere.
 */
import type { Line, LineCatalog } from './lines';

export interface VoicePack {
  /** What the voice is (for Leda the Cloud voice's name); the set's name is its file name. */
  readonly voice: string;
  readonly hashes: readonly string[];
  /** The name grown-ups see in the Voice setting ("Dad", "Kore"). Falls back to the file name. */
  readonly label?: string;
  /**
   * The founder confirmed this set (`tools/voice/import-takes.mjs --confirm`): only a confirmed set
   * is ever heard by a child. The base voice (Leda) is always confirmed.
   */
  readonly confirmed?: boolean;
  readonly confirmedAt?: string;
  /**
   * Part of the default voice: a confirmed set marked default speaks over Leda for every child
   * (the founder's pure phonics sounds, say). Without it a confirmed set is a choice in the
   * grown-ups' Voice setting.
   */
  readonly default?: boolean;
  /** Its clips go into the first-visit install (default sets always do). Otherwise it is saved for offline when picked. */
  readonly install?: boolean;
}

export type VoiceChoice = 'leda' | 'device';
export const VOICES: readonly VoiceChoice[] = ['leda', 'device'];
export const DEFAULT_VOICE: VoiceChoice = 'leda';
export const VOICE_KEY = 'kla.voice.v1';
/**
 * The Voice Studio's "Hear my takes in the game" switch (src/core/voiceStudio.ts), on this device only.
 * It lives here, not in voiceStudio.ts, so the game's startup bundle does not pull in the studio's code.
 */
export const HEAR_TAKES_KEY = 'kla.voiceStudio.hear.v1';

type Store = Pick<Storage, 'getItem' | 'setItem'>;

const parse = (v: string | null | undefined): VoiceChoice | null => VOICES.find((x) => x === v) ?? null;

/** The voice for this launch: the address wins (and is remembered), then the remembered choice, then Leda. */
export function resolveVoice(search: string, store: Store | null): VoiceChoice {
  const asked = parse(new URLSearchParams(search).get('voice'));
  if (asked) {
    try {
      store?.setItem(VOICE_KEY, asked);
    } catch {
      // Not remembered; the address still decides this launch.
    }
    return asked;
  }
  try {
    return parse(store?.getItem(VOICE_KEY)) ?? DEFAULT_VOICE;
  } catch {
    return DEFAULT_VOICE;
  }
}

/**
 * Whether this browser can play the clips (Ogg Opus). Older iPads cannot; there the device's own
 * speech is used from the start, rather than each clip failing and falling back late, outside the tap.
 */
export function canPlayClips(probe: { canPlayType(type: string): string } | null): boolean {
  try {
    return !!probe && probe.canPlayType('audio/ogg; codecs=opus') !== '';
  } catch {
    return false;
  }
}

/** FNV-1a 32 of the words' UTF-8 bytes, as 8 hex digits (the same as tools/voice/pack.py). */
const hashMemo = new Map<string, string>();
const encoder = new TextEncoder();
export function textHash(text: string): string {
  const memo = hashMemo.get(text);
  if (memo !== undefined) return memo;
  if (hashMemo.size > 50_000) hashMemo.clear();
  const hash = fnv1a(text);
  hashMemo.set(text, hash);
  return hash;
}

function fnv1a(text: string): string {
  let h = 0x811c9dc5;
  for (const b of encoder.encode(text)) {
    h ^= b;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/**
 * A line's own `audio` that is really a base voice clip (letters.json points some lines straight at
 * `audio/voice/leda/…`): it speaks like the base layer, so a recorded voice set can still replace it.
 */
export const isBaseClip = (audio: string | undefined): boolean => !!audio && audio.startsWith(`audio/voice/${BASE_VOICE}/`);

/** The catalog with each line that has a clip in the pack pointed at it (`dir` ends in a slash). */
export function withVoicePack(catalog: LineCatalog, pack: VoicePack, dir: string): LineCatalog {
  const have = new Set(pack.hashes);
  const out = new Map<string, Line>();
  for (const [id, line] of catalog) {
    // A person's own recording wins; a base clip in `audio` is only the base layer (another set may replace it).
    const own = line.audio && !(isBaseClip(line.audio) && dir !== `audio/voice/${BASE_VOICE}/`);
    if (own || line.text.includes('{')) {
      out.set(id, line);
      continue;
    }
    const h = textHash(line.text);
    out.set(id, have.has(h) ? { ...line, audio: `${dir}${h}.ogg` } : line);
  }
  return out;
}

/** Strip clip paths when the device voice is chosen (`?voice=device`) or the browser cannot play Ogg Opus. */
export function withoutClips(catalog: LineCatalog): LineCatalog {
  const out = new Map<string, Line>();
  for (const [id, line] of catalog) out.set(id, line.audio ? { id: line.id, text: line.text } : line);
  return out;
}

/** The voice every line falls back to: the last layer. */
export const BASE_VOICE = 'leda';

/** One recorded voice set: content/voice/<voice>.json and its clips in `dir`. */
export interface VoiceLayer {
  /** The set's name (its file name): "leda", "founder", "kore". */
  readonly voice: string;
  readonly pack: VoicePack;
  readonly dir: string;
}

/**
 * The recorded voices in the order they speak, from content/voice/<voice>.json files (path -> pack):
 * every other voice first (the founder's own recordings, tools/voice/import-takes.mjs), by name,
 * and Leda last, so per line a person's recording wins and Leda fills the rest.
 */
export function voiceLayers(files: Record<string, VoicePack>): VoiceLayer[] {
  const layers = Object.entries(files).map(([path, pack]) => {
    const voice = /([a-z0-9_-]+)\.json$/.exec(path)?.[1] ?? '';
    return { voice, pack, dir: `audio/voice/${voice}/` };
  });
  return layers.filter((l) => l.voice).sort((a, b) => Number(a.voice === BASE_VOICE) - Number(b.voice === BASE_VOICE) || a.voice.localeCompare(b.voice));
}

/** Two lists of layers as one, in speaking order; a set in `extra` replaces one of the same name. */
export function mergeLayers(base: readonly VoiceLayer[], extra: readonly VoiceLayer[]): VoiceLayer[] {
  const names = new Set(extra.map((l) => l.voice));
  return [...base.filter((l) => !names.has(l.voice)), ...extra].sort(
    (a, b) => Number(a.voice === BASE_VOICE) - Number(b.voice === BASE_VOICE) || a.voice.localeCompare(b.voice),
  );
}

/**
 * Browser tests only (navigator.webdriver): extra voice sets as `{ "<any>/<name>.json": VoicePack }`, so a
 * spec can try the grown-ups' Voice setting with a made-up second set.
 */
export const TEST_VOICES_GLOBAL = '__klaTestVoices';

/** `?voice=<set>` on a dev/preview host: hear any voice set in the game (confirmed or not), to audition it. */
export function forcedVoiceSet(search: string, layers: readonly VoiceLayer[]): string | null {
  const asked = new URLSearchParams(search).get('voice');
  return asked && asked !== BASE_VOICE && layers.some((l) => l.voice === asked) ? asked : null;
}

/** The catalog with every voice layer applied in order (the first layer with a clip for a line wins). */
export function withVoicePacks(catalog: LineCatalog, layers: readonly { pack: VoicePack; dir: string }[]): LineCatalog {
  return layers.reduce((c, l) => withVoicePack(c, l.pack, l.dir), catalog);
}

/** A set a child may hear: the base voice, or one the founder confirmed. */
export const isConfirmed = (l: VoiceLayer): boolean => l.voice === BASE_VOICE || l.pack.confirmed === true;
/** A set that is part of the default voice (heard by every child who has not picked another). */
export const inDefault = (l: VoiceLayer): boolean => l.voice === BASE_VOICE || (l.pack.default === true && isConfirmed(l));
/** A set whose clips are in the first-visit install. */
export const inInstall = (l: VoiceLayer): boolean => inDefault(l) || l.pack.install === true;

/** The default voice: confirmed sets marked default (by name), then the base voice. */
export function defaultLayers(layers: readonly VoiceLayer[]): VoiceLayer[] {
  return layers.filter(inDefault);
}

/** The value of a child's Voice setting that means "the default voice". */
export const DEFAULT_SET = 'default';

/**
 * Who speaks for a child, in order: the chosen voice set (if it is confirmed and not already part of
 * the default), then the default voice; a line none of them has is spoken by the device. An unknown,
 * unconfirmed or missing choice is the default. `force` (dev/preview hosts only, `?voice=<set>`) may
 * name any set, confirmed or not, so the founder can audition one in the game.
 */
export function layersFor(choice: string | undefined, layers: readonly VoiceLayer[], opts: { force?: boolean } = {}): VoiceLayer[] {
  const base = defaultLayers(layers);
  const chosen = layers.find((l) => l.voice === choice && (opts.force || isConfirmed(l)) && !inDefault(l));
  return chosen ? [chosen, ...base] : base;
}

/** One entry of the grown-ups' Voice setting. */
export interface VoiceChoiceItem {
  /** DEFAULT_SET or a set's name. */
  readonly id: string;
  readonly label: string;
  /** In the first-visit install, or saved for offline on this device: it can be picked now. */
  readonly ready: boolean;
  /** Not saved yet: a grown-up can save it for offline (only when the download is switched on). */
  readonly canSave: boolean;
  /** The size of its clips (bytes), when known. */
  readonly bytes?: number;
}

/** The label of a set as grown-ups see it. */
export const setLabel = (l: VoiceLayer): string => l.pack.label?.trim() || l.voice.charAt(0).toUpperCase() + l.voice.slice(1);

/**
 * What the grown-ups' Voice setting lists: the default voice, then every confirmed set that is not part
 * of it. A set outside the install is listed only once it is saved on this device, or (with the offline
 * download switched on) as one to save. Unconfirmed sets are never listed, so a child never sees a voice
 * that cannot be used.
 */
export function voiceChoices(layers: readonly VoiceLayer[], opts: { saved?: ReadonlySet<string>; download?: boolean } = {}): VoiceChoiceItem[] {
  const out: VoiceChoiceItem[] = [{ id: DEFAULT_SET, label: 'Usual voice', ready: true, canSave: false }];
  for (const l of layers) {
    if (!isConfirmed(l) || inDefault(l)) continue;
    const ready = inInstall(l) || !!opts.saved?.has(l.voice);
    if (!ready && !opts.download) continue;
    out.push({ id: l.voice, label: setLabel(l), ready, canSave: !ready });
  }
  return out;
}

/** A child's saved Voice setting, as it may be saved: DEFAULT_SET or a set name. */
export const VOICE_SET_RE = /^[a-z0-9_-]{1,32}$/;
