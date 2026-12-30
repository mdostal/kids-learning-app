/**
 * The Voice Studio's sections and sessions (founder, 2026-12-20: "i need all sound clips, what it
 * should be and i can run and rerun sections repeatedly"). Pure rules, no DOM.
 *
 * - The Phonics section: every line the phonics games and the reading path speak, in teaching order
 *   (unit by unit: each sound's lines, its letter line, the unit's words; then the tricky words; then
 *   the reading path's own talk).
 * - Game areas: Letters & phonics, the reading path, then each lines file, with how many lines have a
 *   take and how many he kept, per voice set (the "bare minimum" bars).
 * - Sections: a lines file, a phonics unit, "marked redo", "changed since recorded", "missing in a
 *   voice", or a search. A session runs a section line by line and remembers where it got to; it can
 *   be run again in full, or on just the lines marked redo.
 */
import { UNITS } from './activities/letters/phonemeLadder';
import { SOUND_STONES } from './activities/letters/readingPath';
import { PRE_PRIMER, PRIMER, sightLineId } from './activities/letters/sight';
import type { Line, LineCatalog } from './lines';
import { HINT_GROUPS, type HintGroupId } from './soundHints';
import type { LineMark, TakeState } from './voiceStudio';

const PHONEME = 'letters.phoneme.';

/** A line the studio can record: not one that says the child's name (the device speaks those). */
export const recordable = (l: Pick<Line, 'text'>): boolean => !l.text.includes('{');

/**
 * A consonant sound said with a vowel after it ("Buh.", "Hah.", "Kwuh.", "Chuh, chuh"): the made voice
 * reads a bare sound like that, which teaches blending wrong (tests/unit/pureSounds.test.ts).
 */
export const isVowelTailed = (text: string): boolean => /^[^aeiou\s,.]+(uh|ah)\b/i.test(text.trim());

export type PhonicsKind = 'sound' | 'letter' | 'word' | 'tricky' | 'path';

export interface PhonicsItem {
  readonly id: string;
  /** "u1".."u9", "other" (sound lines no unit names), "tricky", "path". */
  readonly group: string;
  readonly kind: PhonicsKind;
}

export interface PhonicsGroup {
  readonly id: string;
  readonly label: string;
}

export interface PhonicsSection {
  readonly groups: readonly PhonicsGroup[];
  /** In teaching order, each line once (where it is first taught). */
  readonly items: readonly PhonicsItem[];
  /** Words a unit teaches that have no line yet (text-only in the game until one is added). */
  readonly noLine: readonly { group: string; word: string }[];
}

/** The reading path's own talk: its stones, the Sound Bench, Busy Bee's sounds, Robo's blends. */
export const PATH_PREFIXES = ['letters.path.', 'letters.bench.', 'letters.sounds.', 'letters.blend.'] as const;

/**
 * The phonics lines in teaching order. A sound's lines are the ones the Reading Cabin plays
 * (src/scenes/activities/letters/cabin.ts cabinSoundLine): the plain sound, its held (.long) and
 * bounced (.bounce) takes; a sound with none of its own says its first letter's (ck, ff, qu…).
 */
export function phonicsSection(catalog: LineCatalog): PhonicsSection {
  const seen = new Set<string>();
  const items: PhonicsItem[] = [];
  const groups: PhonicsGroup[] = [];
  const noLine: { group: string; word: string }[] = [];
  const add = (id: string, group: string, kind: PhonicsKind): boolean => {
    if (seen.has(id) || !catalog.has(id)) return false;
    seen.add(id);
    items.push({ id, group, kind });
    return true;
  };

  for (const unit of UNITS) {
    groups.push({ id: unit.id, label: `Unit ${unit.unit}: ${unit.sounds.map((s) => s.replace('_', '-')).join(' ')}` });
    for (const s of unit.sounds) {
      const base = `${PHONEME}${s.replace('_', '')}`;
      const own = [base, `${base}.long`, `${base}.bounce`].filter((id) => catalog.has(id));
      if (own.length) for (const id of own) add(id, unit.id, 'sound');
      else add(`${PHONEME}${s[0]}`, unit.id, 'sound');
      if (s.length === 1) add(`letters.sound.${s}`, unit.id, 'letter');
    }
    for (const w of unit.words) {
      if (!add(`words.${w}`, unit.id, 'word') && !catalog.has(`words.${w}`)) noLine.push({ group: unit.id, word: w });
    }
  }

  // Any sound line no unit names yet (still a sound the games can play).
  const other = [...catalog.keys()].filter((id) => id.startsWith(PHONEME) && !seen.has(id)).sort();
  if (other.length) {
    groups.push({ id: 'other', label: 'Other sounds' });
    for (const id of other) add(id, 'other', 'sound');
  }

  groups.push({ id: 'tricky', label: 'Tricky words' });
  for (const w of [...PRE_PRIMER, ...PRIMER]) add(sightLineId(w), 'tricky', 'tricky');

  groups.push({ id: 'path', label: 'Reading path talk' });
  for (const id of catalog.keys()) if (PATH_PREFIXES.some((p) => id.startsWith(p))) add(id, 'path', 'path');

  return { groups, items, noLine };
}

// ── Game areas and coverage ─────────────────────────────────────────────────

export interface GameArea {
  readonly id: string;
  readonly label: string;
  /** Recordable line ids, in order. */
  readonly ids: readonly string[];
}

/**
 * The areas the coverage bars show, most important first: Letters & phonics (the phonics section),
 * the reading path (its talk and every sound on its stones), then each lines file.
 */
export function gameAreas(catalog: LineCatalog, phonics: PhonicsSection = phonicsSection(catalog)): GameArea[] {
  const ok = (id: string): boolean => {
    const l = catalog.get(id);
    return !!l && recordable(l);
  };
  const pathSounds = Object.values(SOUND_STONES)
    .flat(2)
    .map((s) => {
      const base = `${PHONEME}${s.replace('_', '')}`;
      return catalog.has(base) ? base : `${PHONEME}${s[0]}`;
    });
  const path = [...new Set([...phonics.items.filter((i) => i.group === 'path').map((i) => i.id), ...pathSounds])].filter(ok);
  const areas: GameArea[] = [
    { id: 'phonics', label: 'Letters & phonics', ids: phonics.items.filter((i) => i.group !== 'path').map((i) => i.id).filter(ok) },
    { id: 'path', label: 'Reading path', ids: path },
  ];
  const byFile = new Map<string, string[]>();
  for (const l of catalog.values()) {
    if (!recordable(l)) continue;
    const f = l.id.slice(0, l.id.indexOf('.'));
    const list = byFile.get(f) ?? [];
    list.push(l.id);
    byFile.set(f, list);
  }
  for (const [file, ids] of [...byFile.entries()].sort(([a], [b]) => a.localeCompare(b))) areas.push({ id: `file:${file}`, label: file, ids });
  return areas;
}

/** How a line stands in one voice set: kept (a take or clip he marked keep), recorded (not yet kept), or nothing. */
export type CoverState = 'kept' | 'recorded' | 'none';

export interface Coverage {
  readonly total: number;
  readonly recorded: number;
  /** Of those recorded, how many he marked keep: the "confirmed" count. */
  readonly kept: number;
}

export function coverage(ids: readonly string[], state: (id: string) => CoverState): Coverage {
  let recorded = 0;
  let kept = 0;
  for (const id of ids) {
    const s = state(id);
    if (s !== 'none') recorded++;
    if (s === 'kept') kept++;
  }
  return { total: ids.length, recorded, kept };
}

// ── Sections ────────────────────────────────────────────────────────────────

export type SectionSpec =
  | { readonly kind: 'phonics'; readonly group?: string }
  /** The sound hints he reads for the hint card (src/core/soundHints.ts), in teaching order. */
  | { readonly kind: 'hints'; readonly group: HintGroupId }
  | { readonly kind: 'area'; readonly area: string }
  | { readonly kind: 'file'; readonly file: string }
  | { readonly kind: 'redo' }
  | { readonly kind: 'stale' }
  | { readonly kind: 'missing'; readonly voice: string }
  | { readonly kind: 'search'; readonly query: string };

/** A stable key for a section (sessions are remembered per voice set and section). */
export function sectionKey(spec: SectionSpec): string {
  switch (spec.kind) {
    case 'phonics':
      return `phonics:${spec.group ?? '*'}`;
    case 'file':
      return `file:${spec.file}`;
    case 'hints':
      return `hints:${spec.group}`;
    case 'area':
      return `area:${spec.area}`;
    case 'redo':
    case 'stale':
      return spec.kind;
    case 'missing':
      return `missing:${spec.voice}`;
    case 'search':
      return `search:${spec.query.trim().toLowerCase()}`;
  }
}

export function sectionLabel(spec: SectionSpec, phonics?: PhonicsSection): string {
  switch (spec.kind) {
    case 'phonics':
      return spec.group ? `Phonics · ${phonics?.groups.find((g) => g.id === spec.group)?.label ?? spec.group}` : 'Phonics (all, teaching order)';
    case 'file':
      return `Lines: ${spec.file}`;
    case 'hints':
      return HINT_GROUPS.find((g) => g.id === spec.group)?.label ?? 'Sound hints';
    case 'area':
      return spec.area === 'path' ? 'Reading path' : spec.area === 'phonics' ? 'Letters & phonics' : spec.area;
    case 'redo':
      return 'Marked redo';
    case 'stale':
      return 'Changed since recorded';
    case 'missing':
      return `Missing in ${spec.voice}`;
    case 'search':
      return `Search: “${spec.query.trim()}”`;
  }
}

export interface SectionContext {
  readonly catalog: LineCatalog;
  readonly phonics: PhonicsSection;
  /** Game areas (gameAreas), for an 'area' section. */
  readonly areas?: readonly GameArea[];
  /** The current voice set's take state for a line. */
  stateOf(line: Line): TakeState;
  /** The current voice set's mark for a line. */
  markOf(id: string): LineMark | undefined;
  /** Whether a voice set speaks the line: a fresh take on this device, or a clip it ships. */
  hasVoice(voice: string, line: Line): boolean;
  /** Search matcher (src/core/voiceStudio.ts matchesSearch). */
  matches(query: string, line: Line): boolean;
}

/** The lines of a section, in order (phonics in teaching order, the rest by lines file), recordable ones only. */
export function sectionLines(spec: SectionSpec, ctx: SectionContext): Line[] {
  const all = [...ctx.catalog.values()].filter(recordable).sort((a, b) => fileOf(a.id).localeCompare(fileOf(b.id)));
  switch (spec.kind) {
    case 'phonics':
      return ctx.phonics.items
        .filter((i) => !spec.group || i.group === spec.group)
        .map((i) => ctx.catalog.get(i.id)!)
        .filter(recordable);
    case 'file':
      return all.filter((l) => fileOf(l.id) === spec.file);
    case 'hints':
      return hintLines(ctx.catalog, spec.group);
    case 'area':
      return (ctx.areas ?? gameAreas(ctx.catalog, ctx.phonics)).find((a) => a.id === spec.area)?.ids.map((id) => ctx.catalog.get(id)!).filter(recordable) ?? [];
    case 'redo':
      return all.filter((l) => ctx.markOf(l.id)?.verdict === 'redo');
    case 'stale':
      return all.filter((l) => ctx.stateOf(l) === 'stale');
    case 'missing':
      return all.filter((l) => !ctx.hasVoice(spec.voice, l));
    case 'search':
      return spec.query.trim() ? all.filter((l) => ctx.matches(spec.query, l)) : [];
  }
}

/** The lines of a sound-hint group (hints or three times), in teaching order. */
export function hintLines(catalog: LineCatalog, group: HintGroupId): Line[] {
  const ids = HINT_GROUPS.find((g) => g.id === group)?.ids ?? [];
  return ids.map((id) => catalog.get(id)).filter((l): l is Line => !!l && recordable(l));
}

const fileOf = (id: string): string => id.slice(0, id.indexOf('.') < 0 ? id.length : id.indexOf('.'));

// ── Sessions ────────────────────────────────────────────────────────────────

/** What happened to a line in a session run: accepted (Enter), kept (K), marked redo (R) or skipped. */
export type Outcome = 'accepted' | 'kept' | 'redo' | 'skipped';

export interface Session {
  /** `<voice>|<section key>`: one remembered session per voice set and section. */
  readonly key: string;
  readonly voice: string;
  readonly spec: SectionSpec;
  readonly label: string;
  /** Line ids in run order. */
  readonly order: readonly string[];
  /** Index of the line now up; order.length when the run is through. */
  readonly at: number;
  readonly outcomes: Readonly<Record<string, Outcome>>;
  /** 1 for the first run, then +1 for every rerun. */
  readonly round: number;
  readonly startedAt: string;
  readonly updatedAt: string;
}

export const sessionKey = (voice: string, spec: SectionSpec): string => `${voice}|${sectionKey(spec)}`;

export function newSession(spec: SectionSpec, voice: string, lines: readonly Pick<Line, 'id'>[], label: string, now: Date, at = 0): Session {
  const t = now.toISOString();
  const order = lines.map((l) => l.id);
  return { key: sessionKey(voice, spec), voice, spec, label, order, at: Math.max(0, Math.min(at, order.length)), outcomes: {}, round: 1, startedAt: t, updatedAt: t };
}

/**
 * Where to pick up: the first line at or after `from` that still needs him (no fresh take, or marked
 * redo). Every line is done: `from` (the run just shows what is there).
 */
export function firstNeeding(order: readonly string[], needs: (id: string) => boolean, from = 0): number {
  for (let i = Math.max(0, from); i < order.length; i++) if (needs(order[i]!)) return i;
  return Math.max(0, Math.min(from, order.length));
}

/** A remembered run moved on past the lines he has done since (in the list, the Sound Audit or another run). */
export function resumeSession(s: Session, needs: (id: string) => boolean, now: Date): Session {
  const at = firstNeeding(s.order, needs, s.at);
  return at === s.at ? s : { ...s, at, updatedAt: now.toISOString() };
}

/** The phonics unit (group id) a line is in, for "Start at". */
export function phonicsGroupAt(phonics: PhonicsSection, id: string | null): string | null {
  return id ? (phonics.items.find((i) => i.id === id)?.group ?? null) : null;
}

/** The line id now up, or null when the run is through. */
export const currentLine = (s: Session): string | null => s.order[s.at] ?? null;

/** Notes what happened to a line (the run stays on it until `advance`). */
export function noteOutcome(s: Session, id: string, outcome: Outcome, now: Date): Session {
  return { ...s, outcomes: { ...s.outcomes, [id]: outcome }, updatedAt: now.toISOString() };
}

/** On to the next line (a line left with no outcome counts as skipped). */
export function advance(s: Session, now: Date): Session {
  const id = currentLine(s);
  if (id === null) return s;
  const outcomes = s.outcomes[id] ? s.outcomes : { ...s.outcomes, [id]: 'skipped' as const };
  return { ...s, outcomes, at: s.at + 1, updatedAt: now.toISOString() };
}

/** Back one line (to hear or redo it). */
export function back(s: Session, now: Date): Session {
  return s.at > 0 ? { ...s, at: s.at - 1, updatedAt: now.toISOString() } : s;
}

/**
 * Run the section again: `ids` are the lines for the new round, in order (the section read afresh, or
 * just the ones marked redo: `redoIds`). Outcomes start over; the round counts up.
 */
export function rerun(s: Session, ids: readonly string[], now: Date): Session {
  return { ...s, order: [...ids], at: 0, outcomes: {}, round: s.round + 1, updatedAt: now.toISOString() };
}

/** The lines to redo: marked redo in this run, or (in the studio's marks) marked redo now. Kept in run order. */
export function redoIds(s: Session, markedRedo: (id: string) => boolean = () => false): string[] {
  return s.order.filter((id) => s.outcomes[id] === 'redo' || markedRedo(id));
}

export interface SessionProgress {
  readonly done: number;
  readonly total: number;
  readonly redo: number;
  readonly kept: number;
  readonly finished: boolean;
}

export function sessionProgress(s: Session): SessionProgress {
  const outs = s.order.map((id) => s.outcomes[id]);
  return {
    done: Math.min(s.at, s.order.length),
    total: s.order.length,
    redo: outs.filter((o) => o === 'redo').length,
    kept: outs.filter((o) => o === 'kept' || o === 'accepted').length,
    finished: s.at >= s.order.length,
  };
}

// ── Remembered sessions (this device only) ──────────────────────────────────

export const SESSIONS_KEY = 'kla.voiceStudio.sessions.v1';
/** The most sessions kept (the oldest go first). */
export const MAX_SESSIONS = 60;

type Store = Pick<Storage, 'getItem' | 'setItem'>;

function isSession(v: unknown): v is Session {
  const s = v as Session | null;
  return !!s && typeof s.key === 'string' && typeof s.voice === 'string' && Array.isArray(s.order) && typeof s.at === 'number' && !!s.spec && typeof s.spec.kind === 'string';
}

/** Every remembered session, newest first. */
export function loadSessions(store: Store | null): Session[] {
  try {
    const raw = JSON.parse(store?.getItem(SESSIONS_KEY) ?? '[]') as unknown;
    return Array.isArray(raw) ? raw.filter(isSession).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)) : [];
  } catch {
    return [];
  }
}

/** Saves a session (replacing the one with its key), keeping the newest MAX_SESSIONS. Returns the list. */
export function saveSession(store: Store | null, s: Session): Session[] {
  const list = [s, ...loadSessions(store).filter((x) => x.key !== s.key)].slice(0, MAX_SESSIONS);
  try {
    store?.setItem(SESSIONS_KEY, JSON.stringify(list));
  } catch {
    // Not kept (private window, full): the run still works for now.
  }
  return list;
}

export function findSession(store: Store | null, key: string): Session | undefined {
  return loadSessions(store).find((s) => s.key === key);
}

// ── Voice sets the studio records into (this device only) ───────────────────

export const STUDIO_VOICES_KEY = 'kla.voiceStudio.voices.v1';
export const STUDIO_VOICE_KEY = 'kla.voiceStudio.voice.v1';
export const VOICE_NAME_RE = /^[a-z0-9_-]{1,32}$/;

/** A name he types ("Grandma Jo") as a voice set name ("grandma-jo"); null if nothing usable is left. */
export function voiceSetName(raw: string): string | null {
  const name = raw
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return VOICE_NAME_RE.test(name) && name !== 'leda' && name !== 'default' && name !== 'device' ? name : null;
}

/** The voice sets he has made in the studio (always "founder" first). */
export function loadStudioVoices(store: Store | null): string[] {
  let saved: unknown;
  try {
    saved = JSON.parse(store?.getItem(STUDIO_VOICES_KEY) ?? '[]');
  } catch {
    saved = [];
  }
  const names = Array.isArray(saved) ? saved.filter((v): v is string => typeof v === 'string' && VOICE_NAME_RE.test(v)) : [];
  return ['founder', ...names.filter((n) => n !== 'founder')];
}

export function addStudioVoice(store: Store | null, name: string): string[] {
  const list = [...new Set([...loadStudioVoices(store), name])];
  try {
    store?.setItem(STUDIO_VOICES_KEY, JSON.stringify(list.filter((n) => n !== 'founder')));
  } catch {
    // Not kept.
  }
  return list;
}
