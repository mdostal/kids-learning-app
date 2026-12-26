import { clipLengths } from './core/clipLengths';
import { buildCatalog, linesWithPrefix, type LineCatalog } from './core/lines';
import { voiceLayers, type VoicePack } from './core/voicePack';
import lengths from '../content/voice-lengths.json';

/** Every content/lines/*.json file, bundled at build time (so it works offline). */
const files = import.meta.glob('../content/lines/*.json', { eager: true, import: 'default' });

export const LINES: LineCatalog = buildCatalog(files);

/** The recorded voices (content/voice/<voice>.json), in the order they speak: a person's recordings, then Leda. */
export const VOICE_LAYERS = voiceLayers(import.meta.glob<VoicePack>('../content/voice/*.json', { eager: true, import: 'default' }));

/** How long a recorded clip lasts, by its path (content/voice-lengths.json; null for anything else). */
export const CLIP_MS = clipLengths(VOICE_LAYERS, lengths as Record<string, unknown>);

/**
 * Name a line where the app speaks it: `lines.say(line('guide.welcome'))`.
 * The unit tests scan src/ for line('...') and lineGroup('...') to check that
 * every id exists and every line in content/lines is actually spoken.
 */
export function line(id: string): string {
  if (!LINES.has(id)) throw new Error(`Unknown line id "${id}" (add it to content/lines/)`);
  return id;
}

/** All variants that start with a prefix, e.g. lineGroup('guide.hello.') for a random pick. */
export function lineGroup(prefix: string): string[] {
  const ids = linesWithPrefix(LINES, prefix);
  if (ids.length === 0) throw new Error(`No lines start with "${prefix}"`);
  return ids;
}

/** A game's name as written (the name card and the name plate): its spoken name without the full stop. */
export function gameName(kind: string): string {
  const id = `games.name.${kind}`;
  const said = LINES.get(id);
  if (!said) throw new Error(`No name for the game "${kind}" (content/lines/games.json)`);
  return said.text.replace(/\.$/, '');
}
