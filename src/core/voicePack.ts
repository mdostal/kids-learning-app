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
  readonly voice: string;
  readonly hashes: readonly string[];
}

export type VoiceChoice = 'leda' | 'device';
export const VOICES: readonly VoiceChoice[] = ['leda', 'device'];
export const DEFAULT_VOICE: VoiceChoice = 'leda';
export const VOICE_KEY = 'kla.voice.v1';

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
export function textHash(text: string): string {
  let h = 0x811c9dc5;
  for (const b of new TextEncoder().encode(text)) {
    h ^= b;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/** The catalog with each line that has a clip in the pack pointed at it (`dir` ends in a slash). */
export function withVoicePack(catalog: LineCatalog, pack: VoicePack, dir: string): LineCatalog {
  const have = new Set(pack.hashes);
  const out = new Map<string, Line>();
  for (const [id, line] of catalog) {
    if (line.audio || line.text.includes('{')) {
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
