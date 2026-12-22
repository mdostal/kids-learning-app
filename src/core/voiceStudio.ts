/**
 * The founder's Voice Studio (`?voiceStudio=1`, dev/preview only): the rules, with no DOM.
 *
 * He records his own take of any spoken line. A take is saved on this device (IndexedDB, see
 * src/ui/voiceStudio/voiceStudioStore.ts) under the line's id and the hash of the words it says
 * (`textHash`, the same hash the voice packs use), so:
 *
 * - a take is only ever played for the exact words it says: edit a line and its take is "stale"
 *   (shown in the studio, never played in the game) until it is recorded again;
 * - one take serves every line with the same words (many lines share "Great job!").
 *
 * In the game, with "Hear my takes in the game" on (and only where `isDevMapAllowed()`), a line is
 * spoken by: its own `audio` > his take > the recorded voice packs (his imported pack, then Leda) >
 * the device's speech. Nothing here is uploaded anywhere; the zip export is a download.
 */
import type { Line, LineCatalog } from './lines';
import { cleanWordTimes, type WordTime } from './soundHints';
import { isBaseClip, textHash } from './voicePack';

export type TakeVerdict = 'keep' | 'redo';

/** The voice set a take is recorded into when none is named (every take saved before voice sets). */
export const FOUNDER_VOICE = 'founder';

/** One saved take, as kept in IndexedDB (the blob is the trimmed WAV, or the raw recording if it could not be decoded). */
export interface TakeRecord {
  /** `takeKey(id, hash, voice)`. */
  readonly key: string;
  /** The voice set it was recorded into ("founder", "grandma"…). Missing on takes from before voice sets: the founder's. */
  readonly voice?: string;
  readonly id: string;
  readonly hash: string;
  /** The words when it was recorded (so a stale take can show what it says). */
  readonly text: string;
  readonly blob: Blob;
  readonly mime: string;
  /** File extension for the export: wav, webm, ogg or m4a. */
  readonly ext: string;
  readonly durationMs: number;
  readonly recordedAt: string;
  /** Where it came from when not recorded in the studio ('sound-audit': brought in from the Sound Audit). */
  readonly from?: string;
  /**
   * A sound hint's example words, when he tapped them as he said them (optional): when each starts, in
   * ms from the start of this clip (src/core/soundHints.ts), so the hint card's pictures can follow him.
   */
  readonly words?: readonly WordTime[];
}

/** A keep/redo mark and a note, per line id and voice set (a line can be marked before it has a take). */
export interface LineMark {
  readonly id: string;
  /** The voice set the mark is about. Missing on marks from before voice sets: the founder's. */
  readonly voice?: string;
  verdict?: TakeVerdict;
  note?: string;
  /** His own "what it should be" for this line (shown over the written direction, and exported). */
  direction?: string;
  updatedAt?: string;
}

/** The voice set of a take or mark (old ones have none: the founder's). */
export const voiceOf = (r: { voice?: string }): string => r.voice ?? FOUNDER_VOICE;

/** The founder's keys stay as they were before voice sets (`<id>#<hash>`), so his saved takes keep working. */
export const takeKey = (id: string, hash: string, voice: string = FOUNDER_VOICE): string => (voice === FOUNDER_VOICE ? `${id}#${hash}` : `${voice}:${id}#${hash}`);
/** A mark's key in the store: the line id for the founder (as before), `<voice>:<id>` for any other set. */
export const markKey = (id: string, voice: string = FOUNDER_VOICE): string => (voice === FOUNDER_VOICE ? id : `${voice}:${id}`);

/** Lines with a {slot} (the child's name) are always spoken by the device and cannot be recorded. */
export const isSlotLine = (line: Pick<Line, 'text'>): boolean => line.text.includes('{');

/** The lines file a line comes from: "letters.phoneme.b" -> "letters". */
export const lineFile = (id: string): string => id.slice(0, id.indexOf('.') < 0 ? id.length : id.indexOf('.'));

export type TakeState =
  /** Spoken by the device ({slot} lines). */
  | 'device'
  /** A fresh take for this line's own id. */
  | 'recorded'
  /** No take of its own, but another line with the same words has one (it plays that). */
  | 'shared'
  /** Its only take says older words. */
  | 'stale'
  | 'none';

/** What the studio knows about every take, indexed for quick lookups. */
export class TakeIndex {
  /** Every take by key. */
  readonly byKey = new Map<string, TakeRecord>();
  /** The newest take of each line id (whatever words it says). */
  readonly latestById = new Map<string, TakeRecord>();
  /** The newest take per words hash (whatever line it was recorded for). */
  readonly latestByHash = new Map<string, TakeRecord>();

  constructor(takes: Iterable<TakeRecord> = []) {
    for (const t of takes) this.byKey.set(t.key, t);
    this.reindex();
  }

  /** The takes of one voice set only. */
  static forVoice(takes: Iterable<TakeRecord>, voice: string): TakeIndex {
    return new TakeIndex([...takes].filter((t) => voiceOf(t) === voice));
  }

  put(t: TakeRecord): void {
    this.byKey.set(t.key, t);
    this.reindex();
  }

  remove(key: string): void {
    this.byKey.delete(key);
    this.reindex();
  }

  private reindex(): void {
    this.latestById.clear();
    this.latestByHash.clear();
    for (const t of this.byKey.values()) {
      const a = this.latestById.get(t.id);
      if (!a || a.recordedAt < t.recordedAt) this.latestById.set(t.id, t);
      const b = this.latestByHash.get(t.hash);
      if (!b || b.recordedAt < t.recordedAt) this.latestByHash.set(t.hash, t);
    }
  }

  /** The take that speaks this line now: its own take of these words, else any take of the same words. */
  takeFor(line: Line): TakeRecord | null {
    if (isSlotLine(line)) return null;
    const hash = textHash(line.text);
    const own = this.latestById.get(line.id);
    return (own?.hash === hash ? own : null) ?? this.latestByHash.get(hash) ?? null;
  }

  stateOf(line: Line): TakeState {
    if (isSlotLine(line)) return 'device';
    const hash = textHash(line.text);
    if (this.latestById.get(line.id)?.hash === hash) return 'recorded';
    if (this.latestByHash.has(hash)) return 'shared';
    if (this.latestById.has(line.id)) return 'stale';
    return 'none';
  }

  /** Total bytes of every saved take. */
  get bytes(): number {
    let n = 0;
    for (const t of this.byKey.values()) n += t.blob.size;
    return n;
  }
}

/** A line counts as recorded when a fresh take speaks it (its own, or one of the same words). */
export const isRecorded = (s: TakeState): boolean => s === 'recorded' || s === 'shared';

export type StudioFilter = 'all' | 'unrecorded' | 'recorded' | 'redo' | 'stale';
export const STUDIO_FILTERS: readonly StudioFilter[] = ['all', 'unrecorded', 'recorded', 'redo', 'stale'];

export function matchesFilter(filter: StudioFilter, state: TakeState, mark: LineMark | undefined): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'unrecorded':
      return state === 'none' || state === 'stale';
    case 'recorded':
      return isRecorded(state);
    case 'redo':
      return mark?.verdict === 'redo';
    case 'stale':
      return state === 'stale';
  }
}

/** Every word of the query appears in the line's id or words (case and punctuation ignored). */
export function matchesSearch(query: string, line: Line): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const hay = `${line.id} ${line.text}`.toLowerCase();
  return words.every((w) => hay.includes(w));
}

export interface GroupCount {
  readonly file: string;
  /** Lines that can be recorded (no {slot}). */
  readonly total: number;
  readonly recorded: number;
  /** Lines spoken by the device. */
  readonly device: number;
}

/** Per lines file: how many of its recordable lines have a fresh take. In file order of first appearance, sorted by name. */
export function groupCounts(catalog: LineCatalog, takes: TakeIndex): GroupCount[] {
  const m = new Map<string, { total: number; recorded: number; device: number }>();
  for (const line of catalog.values()) {
    const g = m.get(lineFile(line.id)) ?? { total: 0, recorded: 0, device: 0 };
    const s = takes.stateOf(line);
    if (s === 'device') g.device++;
    else {
      g.total++;
      if (isRecorded(s)) g.recorded++;
    }
    m.set(lineFile(line.id), g);
  }
  return [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([file, g]) => ({ file, ...g }));
}

/** The next line after `fromId` (wrapping round) in `order` that still needs a take. */
export function nextUnrecorded(order: readonly Line[], fromId: string | null, takes: TakeIndex): Line | null {
  if (order.length === 0) return null;
  const start = fromId ? order.findIndex((l) => l.id === fromId) : -1;
  for (let i = 1; i <= order.length; i++) {
    const line = order[(start + i + order.length) % order.length]!;
    const s = takes.stateOf(line);
    if (s === 'none' || s === 'stale') return line;
  }
  return null;
}

/**
 * The game's catalog with his takes layered in: per line, its own `audio` (from `original`, the
 * lines files) wins; then his fresh take of the same words; then whatever `voiced` had (the voice
 * packs); then the device. `urlFor` turns a take into a playable address (a blob: URL).
 */
export function layerTakes(
  voiced: LineCatalog,
  original: LineCatalog,
  takes: TakeIndex,
  urlFor: (take: TakeRecord) => string,
): LineCatalog {
  const out = new Map<string, Line>();
  for (const [id, line] of voiced) {
    // A person's own recording in the lines file wins; a base voice clip there is only the base layer.
    const audio = original.get(id)?.audio;
    const own = !!audio && !isBaseClip(audio);
    const take = own ? null : takes.takeFor(original.get(id) ?? line);
    out.set(id, take ? { id, text: line.text, audio: urlFor(take) } : line);
  }
  return out;
}

/** The export's manifest.json. */
export interface TakesManifest {
  readonly voice: string;
  readonly exportedAt: string;
  readonly lines: readonly {
    id: string;
    hash: string;
    text: string;
    file: string;
    recordedAt: string;
    verdict: TakeVerdict | null;
    note: string | null;
    /** His own direction for the line, when he wrote one. */
    direction?: string;
    /** A sound hint's word timings (ms into the clip), when he tapped them. */
    words?: WordTime[];
  }[];
}

export interface ExportPlan {
  readonly manifest: TakesManifest;
  /** One file per distinct words hash: the newest take of those words. */
  readonly files: readonly { name: string; take: TakeRecord }[];
}

/**
 * What goes in the zip: every fresh take (stale ones say old words and would only be skipped by the
 * import), one file per words hash, and a manifest line per line id that a take speaks.
 */
export function planExport(catalog: LineCatalog, takes: TakeIndex, marks: ReadonlyMap<string, LineMark>, voice: string, now: Date): ExportPlan {
  const files = new Map<string, { name: string; take: TakeRecord }>();
  const lines: TakesManifest['lines'][number][] = [];
  for (const line of catalog.values()) {
    if (!isRecorded(takes.stateOf(line))) continue;
    const take = takes.takeFor(line)!;
    const name = `${take.hash}.${take.ext}`;
    const have = files.get(take.hash);
    if (!have || have.take.recordedAt < take.recordedAt) files.set(take.hash, { name, take });
    const mark = marks.get(line.id);
    lines.push({
      id: line.id,
      hash: take.hash,
      text: line.text,
      file: name,
      recordedAt: take.recordedAt,
      verdict: mark?.verdict ?? null,
      note: mark?.note?.trim() ? mark.note.trim() : null,
      ...(mark?.direction?.trim() ? { direction: mark.direction.trim() } : {}),
      ...(cleanWordTimes(take.words).length ? { words: cleanWordTimes(take.words) } : {}),
    });
  }
  // Two lines with the same words point at the one file kept for them.
  for (const l of lines) l.file = files.get(l.hash)!.name;
  return { manifest: { voice, exportedAt: now.toISOString(), lines }, files: [...files.values()] };
}

/** The lines marked redo, as markdown grouped by lines file. */
export function redoMarkdown(catalog: LineCatalog, marks: ReadonlyMap<string, LineMark>, now: Date): string {
  const byFile = new Map<string, string[]>();
  for (const line of catalog.values()) {
    const m = marks.get(line.id);
    if (m?.verdict !== 'redo') continue;
    const list = byFile.get(lineFile(line.id)) ?? [];
    list.push(`- [ ] \`${line.id}\`: "${line.text}"${m.note?.trim() ? `\n  - note: ${m.note.trim()}` : ''}`);
    byFile.set(lineFile(line.id), list);
  }
  const total = [...byFile.values()].reduce((n, l) => n + l.length, 0);
  const out = [`# Voice studio: lines to redo`, '', `${total} line${total === 1 ? '' : 's'}, exported ${now.toISOString()}.`];
  for (const [file, list] of [...byFile.entries()].sort(([a], [b]) => a.localeCompare(b))) out.push('', `## ${file} (${list.length})`, '', ...list);
  if (total === 0) out.push('', '_Nothing is marked redo._');
  return `${out.join('\n')}\n`;
}

/**
 * Where the speech is in a recording: [first, end) sample indexes with the silence at the start and
 * end cut, keeping `padMs` either side so no word is clipped. A 10 ms frame counts as sound when its
 * RMS is over the threshold: by default 8% of the loudest frame's RMS (so a quiet room and a loud
 * voice both work), never under 0.006. All quiet: the whole recording is kept.
 */
export function speechBounds(samples: Float32Array, sampleRate: number, opts: { threshold?: number; padMs?: number; frameMs?: number } = {}): [number, number] {
  const frame = Math.max(1, Math.round(((opts.frameMs ?? 10) / 1000) * sampleRate));
  const pad = Math.round(((opts.padMs ?? 120) / 1000) * sampleRate);
  const rms: number[] = [];
  for (let at = 0; at < samples.length; at += frame) {
    let sum = 0;
    const end = Math.min(samples.length, at + frame);
    for (let i = at; i < end; i++) sum += samples[i]! * samples[i]!;
    rms.push(Math.sqrt(sum / Math.max(1, end - at)));
  }
  const loudest = rms.reduce((a, b) => Math.max(a, b), 0);
  const threshold = opts.threshold ?? Math.max(0.006, loudest * 0.08);
  const first = rms.findIndex((r) => r > threshold);
  if (first < 0) return [0, samples.length];
  let last = first;
  for (let i = rms.length - 1; i >= first; i--) {
    if (rms[i]! > threshold) {
      last = i;
      break;
    }
  }
  return [Math.max(0, first * frame - pad), Math.min(samples.length, (last + 1) * frame + pad)];
}

/** Mono 16-bit PCM WAV. */
export function encodeWav(samples: Float32Array, sampleRate: number): Uint8Array {
  const out = new Uint8Array(44 + samples.length * 2);
  const v = new DataView(out.buffer);
  const str = (at: number, s: string) => {
    for (let i = 0; i < s.length; i++) out[at + i] = s.charCodeAt(i);
  };
  str(0, 'RIFF');
  v.setUint32(4, 36 + samples.length * 2, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, 'data');
  v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]!));
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return out;
}

/** Bytes as "12.3 MB". */
export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1048576).toFixed(1)} MB`;
  return `${(n / 1073741824).toFixed(2)} GB`;
}

/** The switch that lets the game speak his takes (kept in src/core/voicePack.ts, which the game loads anyway). */
export { HEAR_TAKES_KEY } from './voicePack';

// ── The Sound Audit's clips, brought in as takes ────────────────────────────

/** A phoneme clip from the Sound Audit (src/ui/soundAuditClipStore.ts), keyed by the phoneme row id. */
export interface AuditClip {
  readonly id: string;
  readonly recordedAt: string;
}

/** The game line a Sound Audit row speaks: `letters.phoneme.<row id>` (the audit builds its rows the same way). */
export const auditLineId = (rowId: string): string => `letters.phoneme.${rowId}`;

export type AuditPlan<C extends AuditClip> =
  /** No take of this line in the voice set yet (or only one of old words): bring the clip in. */
  | { clip: C; line: Line; action: 'add' }
  /** The clip is newer than the studio take: bring it in over the take. */
  | { clip: C; line: Line; action: 'newer' }
  /** The studio take is as new or newer: leave it. */
  | { clip: C; line: Line; action: 'have' }
  /** The game has no line for this row (yet), or the line says the child's name. */
  | { clip: C; line: null; action: 'no-line' };

/** What "Bring in my Sound Audit clips" would do with each clip, against one voice set's takes. */
export function planAuditImport<C extends AuditClip>(clips: readonly C[], catalog: LineCatalog, takes: TakeIndex): AuditPlan<C>[] {
  return clips.map((clip): AuditPlan<C> => {
    const line = catalog.get(auditLineId(clip.id));
    if (!line || isSlotLine(line)) return { clip, line: null, action: 'no-line' };
    const own = takes.latestById.get(line.id);
    if (!own || takes.stateOf(line) !== 'recorded') return { clip, line, action: 'add' };
    return own.recordedAt < clip.recordedAt ? { clip, line, action: 'newer' } : { clip, line, action: 'have' };
  });
}
