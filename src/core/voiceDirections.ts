/**
 * "What it should be": how to say each spoken line, shown in the Voice Studio next to the words and
 * sent as director's notes when a made voice is generated (tools/voice/make-voice.mjs).
 *
 * The words for it live in content/voice-directions.json (who speaks, mood, pace, and a "say" note,
 * by line, id prefix, lines file or default; the most specific entry wins field by field). Every
 * letters.phoneme.* line also gets the pure-sound guidance of src/core/phoneticGuide.ts: the sound,
 * how to make it, what to avoid ("no 'uh'") and an example word. Pure data, no DOM.
 */
import directions from '../../content/voice-directions.json';
import { getPhoneticGuide, type PhoneticGuideEntry } from './phoneticGuide';

export interface DirectionFields {
  who?: string;
  mood?: string;
  pace?: string;
  say?: string;
}

export interface DirectionsData {
  default: DirectionFields;
  files: Record<string, DirectionFields>;
  prefixes: Record<string, DirectionFields>;
  lines: Record<string, DirectionFields>;
  variants: Record<string, string>;
}

export interface Direction {
  /** How to say it (for a sound: the sound, how to make it and what to avoid). May be empty for plain lines. */
  readonly say: string;
  readonly who: string;
  readonly mood: string;
  readonly pace: string;
  /** For a sound: an example word ("tap"). */
  readonly example?: string;
  /** For a sound: its IPA ("/t/"). */
  readonly ipa?: string;
  /** For a sound: the trap to avoid. */
  readonly avoid?: string;
  /** Where the "say" came from: a line entry, the phonics guide, an id prefix, the lines file, or nothing. */
  readonly source: 'line' | 'phonics' | 'prefix' | 'file' | 'default';
}

export const DIRECTIONS = directions as unknown as DirectionsData;

export const PHONEME_PREFIX = 'letters.phoneme.';

/** Sound line names that differ from the phonics guide's ids ("ae" is the guide's "a_e"; the q line says "qu"). */
const GUIDE_ALIAS: Readonly<Record<string, string>> = { ae: 'a_e', ie: 'i_e', oe: 'o_e', ue: 'u_e', q: 'qu' };

/** A sound line's guide entry: "letters.phoneme.b.bounce" -> the "b.bounce" entry, else "b"; "letters.phoneme.ae" -> "a_e". */
export function phonicsGuideFor(lineId: string): PhoneticGuideEntry | undefined {
  if (!lineId.startsWith(PHONEME_PREFIX)) return undefined;
  const rest = lineId.slice(PHONEME_PREFIX.length);
  const base = rest.split('.')[0]!;
  return getPhoneticGuide(rest) ?? getPhoneticGuide(GUIDE_ALIAS[base] ?? base);
}

/** "[t]ap" -> "tap". */
const plainWord = (example: string): string => example.replace(/[[\]]/g, '');

/** The variant of a sound line: "long" for letters.phoneme.sh.long, "bounce" for .bounce, else null. */
export function soundVariant(lineId: string): string | null {
  if (!lineId.startsWith(PHONEME_PREFIX)) return null;
  const parts = lineId.slice(PHONEME_PREFIX.length).split('.');
  return parts.length > 1 ? parts[parts.length - 1]! : null;
}

/** The direction for a line id (the line need not exist). */
export function directionFor(id: string, data: DirectionsData = DIRECTIONS): Direction {
  const file = id.slice(0, Math.max(0, id.indexOf('.')));
  const prefixes = Object.keys(data.prefixes)
    .filter((p) => id.startsWith(p))
    .sort((a, b) => a.length - b.length);
  const layers: [Direction['source'], DirectionFields | undefined][] = [
    ['default', data.default],
    ['file', data.files[file]],
    ...prefixes.map((p): [Direction['source'], DirectionFields] => ['prefix', data.prefixes[p]!]),
  ];
  const out: { who: string; mood: string; pace: string; say: string; source: Direction['source'] } = { who: '', mood: '', pace: '', say: '', source: 'default' };
  for (const [source, f] of layers) {
    if (!f) continue;
    if (f.who) out.who = f.who;
    if (f.mood) out.mood = f.mood;
    if (f.pace) out.pace = f.pace;
    if (f.say) {
      out.say = f.say;
      out.source = source;
    }
  }

  // A sound: the phonics guide says how to make it.
  const guide = phonicsGuideFor(id);
  let extra: Pick<Direction, 'example' | 'ipa' | 'avoid'> = {};
  if (guide) {
    const example = guide.examples[0] ? plainWord(guide.examples[0]) : undefined;
    const variant = soundVariant(id);
    const note = variant ? data.variants[variant] : undefined;
    out.say = [`${guide.ipa}: ${guide.howToSay}`, guide.avoid, example ? `As in "${example}".` : '', note ?? ''].filter(Boolean).join(' ');
    out.source = 'phonics';
    if (variant && note) out.pace = note;
    extra = { example, ipa: guide.ipa, avoid: guide.avoid };
  }

  const own = data.lines[id];
  if (own) {
    if (own.who) out.who = own.who;
    if (own.mood) out.mood = own.mood;
    if (own.pace) out.pace = own.pace;
    if (own.say) {
      out.say = guide ? `${own.say}${extra.example && !own.say.includes(extra.example) ? ` As in "${extra.example}".` : ''}` : own.say;
      out.source = 'line';
    }
  }
  return { ...out, ...extra };
}

/** The direction as one short paragraph (the studio's card, a made voice's director's notes). */
export function directionText(d: Direction): string {
  return [d.say, `Who: ${d.who}.`, `Mood: ${d.mood}.`, `Pace: ${d.pace}.`].filter((s) => s && !s.endsWith(': .')).join(' ');
}
