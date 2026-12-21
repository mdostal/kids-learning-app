/**
 * The founder's Voice Studio (`?voiceStudio=1`, dev/preview only, never on the kid hosts or in the
 * store app: src/main.ts gates it with `isDevMapAllowed()` and lazy-loads it, so it adds nothing to
 * the child's startup bundle).
 *
 * Every spoken line, grouped by lines file, and the Phonics section in teaching order. He records
 * INTO a voice set ("founder", or a new name such as a second reader); each set has its own takes,
 * keep/redo marks, coverage and export. A made voice set (tools/voice/make-voice.mjs, e.g. "kore")
 * can be auditioned clip by clip the same way. Per line: what it should be (src/core/voiceDirections.ts),
 * hear the usual voice, record a take (live mic level; the silence at both ends is trimmed), play it,
 * re-record, delete, mark keep or redo, add a note. "Run a section" plays a section line by line
 * (count-in, record, play back, next) and can run it again, or just the lines marked redo
 * (src/core/voiceSections.ts). Takes are kept in this browser's IndexedDB (voiceStudioStore.ts) and can be
 * heard in the game ("Hear my takes in the game"), exported as a zip for tools/voice/import-takes.mjs,
 * and the redo list exported as markdown. Nothing is uploaded anywhere. docs/voice-studio.md is the guide.
 *
 * Keys: Space record/stop, Enter next unrecorded, P play my take, V usual voice, C the voice set's
 * clip, K keep, R redo, ↑/↓ previous/next line, / search. In a section run: Space record/stop,
 * Enter accept & next, K keep & next, R redo, ← back, → skip, Esc close.
 */
import { LINES, VOICE_LAYERS } from '../../content';
import { GUIDE_VOICE_PROFILE, isBareSoundText, type Line } from '../../core/lines';
import { cleanWordTimes, HINT_GROUPS, hintWords, wordTimesFromTaps, type HintGroupId, type WordTap } from '../../core/soundHints';
import { directionFor } from '../../core/voiceDirections';
import { BASE_VOICE, defaultLayers, isConfirmed, setLabel, textHash, withVoicePacks } from '../../core/voicePack';
import {
  addStudioVoice,
  advance,
  back,
  coverage,
  currentLine,
  findSession,
  firstNeeding,
  gameAreas,
  hintLines,
  isVowelTailed,
  loadSessions,
  loadStudioVoices,
  newSession,
  noteOutcome,
  phonicsGroupAt,
  phonicsSection,
  redoIds,
  rerun,
  resumeSession,
  saveSession,
  sectionKey,
  sectionLabel,
  sectionLines,
  sessionKey,
  sessionProgress,
  STUDIO_VOICE_KEY,
  voiceSetName,
  type CoverState,
  type Outcome,
  type SectionContext,
  type SectionSpec,
  type Session,
} from '../../core/voiceSections';
import {
  encodeWav,
  formatBytes,
  FOUNDER_VOICE as FOUNDER,
  HEAR_TAKES_KEY,
  isRecorded,
  lineFile,
  matchesFilter,
  matchesSearch,
  nextUnrecorded,
  planAuditImport,
  planExport,
  redoMarkdown,
  speechBounds,
  STUDIO_FILTERS,
  takeKey,
  TakeIndex,
  voiceOf,
  type LineMark,
  type StudioFilter,
  type TakeRecord,
  type TakeState,
  type TakeVerdict,
} from '../../core/voiceStudio';
import { zipParts, type ZipEntry } from '../../core/zip';
import { FolderBackup, folderBackupSupported } from './folderBackup';
import { openTakeStore, readSoundAuditClips, rescueTakes, type SoundAuditClip } from './voiceStudioStore';

const MIC_EXPLAINED_KEY = 'kla.voiceStudio.micExplained.v1';
/** The sidebar groups of the sound hints (src/core/soundHints.ts). */
const HINTS_GROUP = '@hints';
const THREE_GROUP = '@hints-three';
const HINT_GROUP_OF: Readonly<Record<string, HintGroupId>> = { [HINTS_GROUP]: 'hint', [THREE_GROUP]: 'three' };
const AUTOPLAY_KEY = 'kla.voiceStudio.autoplay.v1';
/** Takes are kept as 32 kHz mono WAV: clear for speech (sibilants up to 16 kHz), two thirds the size of 48 kHz. */
const TAKE_RATE = 32000;
const RUN_OPTS_KEY = 'kla.voiceStudio.runOpts.v1';

const FILTER_LABEL: Record<StudioFilter, string> = {
  all: 'All',
  unrecorded: 'Not recorded',
  recorded: 'Recorded',
  redo: 'Marked redo',
  stale: 'Changed since recorded',
};

const STATE_LABEL: Record<TakeState, string> = {
  device: 'Spoken by the device',
  recorded: 'My take',
  shared: 'My take (same words)',
  stale: 'Words changed',
  none: 'Not recorded',
};

const KEYS: readonly [string, string][] = [
  ['Space', 'record / stop'],
  ['Enter', 'next unrecorded'],
  ['P', 'my take'],
  ['V', 'usual voice'],
  ['C', 'set’s clip'],
  ['K', 'keep'],
  ['R', 'redo'],
  ['↑ ↓', 'move'],
  ['/', 'search'],
];

function pickRecorderMime(): { mime: string; ext: string } {
  if (typeof MediaRecorder === 'undefined') return { mime: '', ext: 'webm' };
  for (const c of [
    { mime: 'audio/webm;codecs=opus', ext: 'webm' },
    { mime: 'audio/ogg;codecs=opus', ext: 'ogg' },
    { mime: 'audio/webm', ext: 'webm' },
    { mime: 'audio/mp4', ext: 'm4a' },
  ]) {
    if (MediaRecorder.isTypeSupported(c.mime)) return c;
  }
  return { mime: '', ext: 'webm' };
}

const extFor = (mime: string, fallback: string): string =>
  mime.includes('wav') ? 'wav' : mime.includes('ogg') ? 'ogg' : mime.includes('mp4') || mime.includes('aac') ? 'm4a' : mime.includes('webm') ? 'webm' : fallback;

function download(name: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function stamp(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

function ago(iso: string): string {
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString();
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function button(label: string, cls: string, testId: string, onClick: () => void, title?: string): HTMLButtonElement {
  const b = el('button', `vs-btn ${cls}`, label);
  b.type = 'button';
  b.dataset.testid = testId;
  if (title) b.title = title;
  b.addEventListener('click', onClick);
  return b;
}

/** A decoded recording, trimmed, mixed to mono and resampled: the WAV take and its length. Null if it cannot be decoded. */
async function processTake(raw: Blob, ctx: BaseAudioContext): Promise<{ blob: Blob; durationMs: number; trimmedMs: number; leadMs: number } | null> {
  try {
    const decoded = await ctx.decodeAudioData(await raw.arrayBuffer());
    const n = decoded.length;
    const mono = new Float32Array(n);
    for (let c = 0; c < decoded.numberOfChannels; c++) {
      const ch = decoded.getChannelData(c);
      for (let i = 0; i < n; i++) mono[i]! += ch[i]! / decoded.numberOfChannels;
    }
    const [a, b] = speechBounds(mono, decoded.sampleRate);
    let samples = mono.slice(a, b);
    let rate = decoded.sampleRate;
    if (rate !== TAKE_RATE && typeof OfflineAudioContext !== 'undefined') {
      try {
        const off = new OfflineAudioContext(1, Math.max(1, Math.ceil((samples.length * TAKE_RATE) / rate)), TAKE_RATE);
        const buf = off.createBuffer(1, samples.length, rate);
        buf.copyToChannel(samples, 0);
        const src = off.createBufferSource();
        src.buffer = buf;
        src.connect(off.destination);
        src.start();
        samples = (await off.startRendering()).getChannelData(0).slice();
        rate = TAKE_RATE;
      } catch {
        // Keep the recording's own rate.
      }
    }
    // 8 ms fades so the cut ends do not click.
    const fade = Math.min(Math.floor(samples.length / 2), Math.round(rate * 0.008));
    for (let i = 0; i < fade; i++) {
      samples[i]! *= i / fade;
      samples[samples.length - 1 - i]! *= i / fade;
    }
    const wav = encodeWav(samples, rate);
    return {
      blob: new Blob([wav.buffer as ArrayBuffer], { type: 'audio/wav' }),
      durationMs: Math.round((samples.length / rate) * 1000),
      trimmedMs: Math.round(((n - (b - a)) / decoded.sampleRate) * 1000),
      /** The silence cut from the start: word taps are moved back by this much. */
      leadMs: Math.round((a / decoded.sampleRate) * 1000),
    };
  } catch {
    return null;
  }
}

const enc = (s: string): Uint8Array => new TextEncoder().encode(s);
const hhmm = (d: Date): string => d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/**
 * Everything saved in the take store, read at whatever version it is (no upgrade), as one zip: the
 * usual export per voice set (importable), plus every take exactly as saved and every mark.
 */
async function rescueExport(): Promise<number | null> {
  const r = await rescueTakes();
  if (!r || (!r.takes.length && !r.marks.length)) return null;
  const now = new Date();
  const voices = [...new Set([...r.takes.map(voiceOf), ...r.marks.map(voiceOf)])].sort();
  const entries: ZipEntry[] = [];
  for (const v of voices) {
    const plan = planExport(LINES, TakeIndex.forVoice(r.takes, v), new Map(r.marks.filter((m) => voiceOf(m) === v).map((m) => [m.id, m])), v, now);
    const dir = voices.length > 1 ? `${v}/` : '';
    for (const f of plan.files) entries.push({ name: `${dir}${f.name}`, data: new Uint8Array(await f.take.blob.arrayBuffer()), date: new Date(f.take.recordedAt) });
    entries.push({ name: `${dir}manifest.json`, data: enc(`${JSON.stringify(plan.manifest, null, 2)}\n`), date: now });
  }
  // Every take as saved (old words too) and every mark: nothing left behind.
  for (const t of r.takes) {
    const safe = t.key.replace(/[^\w.-]+/g, '_');
    entries.push({ name: `all-takes/${voiceOf(t)}/${safe}.${t.ext || 'bin'}`, data: new Uint8Array(await t.blob.arrayBuffer()), date: new Date(t.recordedAt || now) });
  }
  entries.push({ name: 'all-takes/takes.json', data: enc(`${JSON.stringify(r.takes.map((t) => ({ key: t.key, voice: voiceOf(t), id: t.id, hash: t.hash, text: t.text, mime: t.mime, ext: t.ext, durationMs: t.durationMs, recordedAt: t.recordedAt, bytes: t.blob.size, ...(t.from ? { from: t.from } : {}), ...(cleanWordTimes(t.words).length ? { words: cleanWordTimes(t.words) } : {}) })), null, 2)}\n`), date: now });
  entries.push({ name: 'all-takes/marks.json', data: enc(`${JSON.stringify(r.marks, null, 2)}\n`), date: now });
  const parts = zipParts(entries, now);
  download(`ramble-hollow-voice-studio-rescue-${stamp(now)}.zip`, new Blob(parts.map((p) => p.buffer as ArrayBuffer), { type: 'application/zip' }));
  return r.takes.length;
}

/** The take store did not open: say so loudly and offer the rescue export, never an empty studio. */
function showOpenFailure(root: HTMLElement, err: Error): void {
  const card = el('div', 'vs-db-error');
  card.dataset.testid = 'vs-db-error';
  const newer = err.name === 'VersionError';
  card.append(
    el('h2', '', '⚠ Your saved takes did not open'),
    el('p', '', newer
      ? 'This browser has takes saved by a newer Voice Studio than this page. Reload to get the newest one.'
      : 'The studio could not open the takes saved in this browser, so it is not showing an empty list instead.'),
    el('p', 'vs-db-error-strong', 'Nothing has been deleted. Export everything first, then reload.'),
    el('code', 'vs-db-error-msg', `${err.name}: ${err.message}`),
  );
  const note = el('p', 'vs-dim', '');
  const row = el('div', 'vs-modal-row');
  row.append(
    button('⬇ Export everything saved (.zip)', 'vs-gold', 'vs-rescue-export', () => {
      note.textContent = 'Reading…';
      void rescueExport().then(
        (n) => (note.textContent = n === null ? 'Nothing could be read from this browser’s take store.' : `Exported ${n} take${n === 1 ? '' : 's'} and every mark.`),
        (e: unknown) => (note.textContent = `Could not read it: ${e instanceof Error ? e.message : String(e)}`),
      );
    }),
    button('↻ Reload', '', 'vs-db-reload', () => window.location.reload()),
  );
  card.append(row, note);
  root.replaceChildren(card);
  root.dataset.ready = '1';
  root.dataset.dbError = err.name;
}

export async function mountVoiceStudio(): Promise<void> {
  document.getElementById('boot')?.remove();
  const gameEl = document.getElementById('game');
  if (gameEl) gameEl.style.display = 'none';
  document.title = 'Ramble Hollow · Voice Studio';
  document.documentElement.style.overflow = 'hidden';
  document.body.style.cssText = 'margin:0;overflow:hidden;background:#101a2c;color:#f3efe4;font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;';

  const style = el('style');
  style.textContent = CSS;
  document.head.appendChild(style);

  const root = el('div');
  root.id = 'voice-studio';
  document.body.appendChild(root);

  // Ask the browser to keep the takes when the disk is low (it may say no; the status says which).
  const persisted: Promise<boolean> = (async () => {
    try {
      const s = navigator.storage;
      if (!s?.persist) return false;
      return (await s.persisted?.()) || (await s.persist());
    } catch {
      return false;
    }
  })();
  const blockedNote = el('div', 'vs-db-error', 'Waiting for another Ramble Hollow tab… Close (or reload) the other tabs of the game and the studio, and the studio opens by itself.');
  blockedNote.dataset.testid = 'vs-db-blocked';
  const opened = await openTakeStore(globalThis.indexedDB, { onBlocked: () => root.append(blockedNote) });
  blockedNote.remove();
  const store = opened.store;
  let records: TakeRecord[] = [];
  let markList: LineMark[] = [];
  let openError = opened.error;
  if (store) {
    try {
      records = await store.allTakes();
      markList = await store.allMarks();
    } catch (err) {
      openError = err instanceof Error ? err : new Error(String(err));
    }
  }
  if (openError) return showOpenFailure(root, openError);
  /** Phoneme clips recorded in the Sound Audit (?soundAudit=1), to bring in as the founder's takes. */
  let auditClips: SoundAuditClip[] = await readSoundAuditClips();
  // Back from recording in the Sound Audit (another tab): look again.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    void readSoundAuditClips().then((c) => {
      if (c.length === auditClips.length && c.every((x, i) => x.recordedAt === auditClips[i]?.recordedAt)) return;
      auditClips = c;
      scheduleSummary();
    });
  });
  // What a child hears today with the usual voice (the default sets over Leda).
  const voiced = withVoicePacks(LINES, defaultLayers(VOICE_LAYERS));
  const all: Line[] = [...LINES.values()].sort((a, b) => lineFile(a.id).localeCompare(lineFile(b.id)));
  const phonics = phonicsSection(LINES);
  const areas = gameAreas(LINES, phonics);
  const phonicsGroupOf = new Map(phonics.items.map((i) => [i.id, i.group]));

  // ── Voice sets ───────────────────────────────────────────────────────────
  // Each set has its own takes and marks; the studio records into one at a time.
  const takeIdx = new Map<string, TakeIndex>();
  const markIdx = new Map<string, Map<string, LineMark>>();
  for (const m of markList) {
    const v = voiceOf(m);
    const map = markIdx.get(v) ?? new Map<string, LineMark>();
    map.set(m.id, m);
    markIdx.set(v, map);
  }
  const takesOf = (v: string): TakeIndex => {
    let t = takeIdx.get(v);
    if (!t) {
      t = TakeIndex.forVoice(records, v);
      takeIdx.set(v, t);
    }
    return t;
  };
  const marksOf = (v: string): Map<string, LineMark> => {
    let m = markIdx.get(v);
    if (!m) {
      m = new Map();
      markIdx.set(v, m);
    }
    return m;
  };
  /** The clips a set ships (content/voice/<set>.json), by words hash. */
  const shipped = new Map(VOICE_LAYERS.map((l) => [l.voice, { layer: l, hashes: new Set(l.pack.hashes) }]));
  const shippedUrl = (v: string, line: Line): string | null => {
    if (line.text.includes('{')) return null;
    const s = shipped.get(v);
    const h = textHash(line.text);
    if (!s?.hashes.has(h)) return v === BASE_VOICE && LINES.get(line.id)?.audio?.startsWith(`audio/voice/${BASE_VOICE}/`) ? LINES.get(line.id)!.audio! : null;
    return `${s.layer.dir}${h}.ogg`;
  };
  const voiceList = (): string[] =>
    [...new Set([...loadStudioVoices(localStorage), ...VOICE_LAYERS.map((l) => l.voice), ...records.map(voiceOf), ...markIdx.keys()])].sort(
      (a, b) => Number(b === 'founder') - Number(a === 'founder') || Number(a === BASE_VOICE) - Number(b === BASE_VOICE) || a.localeCompare(b),
    );
  let voice = localStorage.getItem(STUDIO_VOICE_KEY) ?? 'founder';
  if (!voiceList().includes(voice)) voice = 'founder';
  let takes = takesOf(voice);
  let marks = marksOf(voice);
  /** A made or base voice: its clips are auditioned (keep/redo), and takes are still allowed except into Leda. */
  const canRecordInto = (v: string): boolean => v !== BASE_VOICE;
  const voiceTitle = (v: string): string => {
    const s = shipped.get(v);
    if (v === BASE_VOICE) return 'Leda (the usual made voice)';
    if (!s) return v;
    return `${setLabel(s.layer)}${isConfirmed(s.layer) ? ' ✓' : ''} · ${s.hashes.size} clip${s.hashes.size === 1 ? '' : 's'}${isConfirmed(s.layer) ? '' : ', not confirmed'}`;
  };
  /** Kept: a take or shipped clip he marked keep (or a confirmed set's clip); recorded: one with no keep yet. */
  const coverOf = (v: string, l: Line): CoverState => {
    const t = takesOf(v);
    const own = isRecorded(t.stateOf(l));
    const ship = !own && shippedUrl(v, l) !== null;
    if (!own && !ship) return 'none';
    const m = marksOf(v).get(l.id);
    if (m?.verdict === 'keep') return 'kept';
    if (ship && shipped.get(v) && isConfirmed(shipped.get(v)!.layer) && m?.verdict !== 'redo') return 'kept';
    return 'recorded';
  };
  /** The flags a line shows: its made sound still says "uh", or the game has no clip for it at all. */
  const flagsOf = (l: Line): { uh: boolean; noClip: boolean } => {
    const heard = voiced.get(l.id)?.audio;
    const mine = isRecorded(takes.stateOf(l)) || (voice !== BASE_VOICE && shippedUrl(voice, l) !== null);
    // A person's clip in the default voice (his phonics sounds) is not the made "tuh": only flag Leda's or none.
    const heardMade = !heard || heard.startsWith(`audio/voice/${BASE_VOICE}/`);
    return {
      uh: l.id.startsWith('letters.phoneme.') && isVowelTailed(l.text) && !mine && heardMade,
      noClip: !l.text.includes('{') && !heard && !isBareSoundText(l.text),
    };
  };

  // The list he was looking at (group and filter) comes back on reload.
  const VIEW_KEY = 'kla.voiceStudio.view.v1';
  const view = ((): { group?: string | null; filter?: StudioFilter } => {
    try {
      return JSON.parse(localStorage.getItem(VIEW_KEY) ?? '{}') as { group?: string | null; filter?: StudioFilter };
    } catch {
      return {};
    }
  })();
  let group: string | null = typeof view.group === 'string' ? view.group : null;
  // `?voiceStudio=1&group=hints` (or three, phonics, path, a lines file) opens on that group.
  const urlGroup = new URLSearchParams(window.location.search).get('group');
  if (urlGroup) group = ({ hints: HINTS_GROUP, three: THREE_GROUP, phonics: '@phonics', path: '@path' } as Record<string, string>)[urlGroup] ?? urlGroup;
  let filter: StudioFilter = view.filter && (STUDIO_FILTERS as readonly string[]).includes(view.filter) ? view.filter : 'all';
  const saveView = (): void => {
    try {
      localStorage.setItem(VIEW_KEY, JSON.stringify({ group, filter }));
    } catch {
      // This visit only.
    }
  };
  /** A line that still needs him in this voice set: no fresh take, or marked redo. */
  const needs = (id: string): boolean => {
    const l = LINES.get(id);
    return !!l && (!isRecorded(takes.stateOf(l)) || marks.get(id)?.verdict === 'redo');
  };
  let query = '';
  let visible: Line[] = [];
  let selected: Line | null = null;
  let autoplay = localStorage.getItem(AUTOPLAY_KEY) === '1';
  /** The section run on screen, if any (it takes the keys and hears about new takes). */
  let runner: { render(): void; key(e: KeyboardEvent): boolean; tookTake(l: Line, t: TakeRecord): void } | null = null;

  // ── Sound out ────────────────────────────────────────────────────────────
  let playing: HTMLAudioElement | null = null;
  const stopSound = (): void => {
    playing?.pause();
    playing = null;
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  };
  const playUrl = (url: string): void => {
    stopSound();
    const a = new Audio(url);
    playing = a;
    a.onended = () => {
      if (playing === a) playing = null;
    };
    void a.play().catch(() => toast('Could not play that clip'));
  };
  const takeUrls = new Map<string, string>();
  const urlOf = (t: TakeRecord): string => {
    let u = takeUrls.get(t.key);
    if (!u) {
      u = URL.createObjectURL(t.blob);
      takeUrls.set(t.key, u);
    }
    return u;
  };
  const forget = (key: string): void => {
    const u = takeUrls.get(key);
    if (u) URL.revokeObjectURL(u);
    takeUrls.delete(key);
  };
  const playCurrentVoice = (line: Line, quiet = false): void => {
    const v = voiced.get(line.id) ?? line;
    if (v.audio) return playUrl(v.audio);
    stopSound();
    // "/h/" is for a person to say: the device would read "slash h slash" (src/core/lines.ts isBareSoundText).
    if (isBareSoundText(line.text)) {
      if (!quiet) toast('No usual voice for a bare sound: only you can say it');
      return;
    }
    if (!('speechSynthesis' in window)) return toast('This browser has no speech');
    const u = new SpeechSynthesisUtterance(line.text.replace(/\{(\w+)\}/g, 'Sam'));
    u.rate = GUIDE_VOICE_PROFILE.rate;
    u.pitch = GUIDE_VOICE_PROFILE.pitch;
    u.lang = GUIDE_VOICE_PROFILE.lang ?? 'en-US';
    window.speechSynthesis.speak(u);
  };
  /** The voice set's own shipped clip for a line (a made set being auditioned, or an imported set). */
  const playSetClip = (line: Line): void => {
    const url = shippedUrl(voice, line);
    if (!url) return toast(`${voice} has no clip for this line`);
    playUrl(url);
  };
  const playMyTake = (line: Line): void => {
    const t = takes.takeFor(line) ?? (takes.stateOf(line) === 'stale' ? takes.latestById.get(line.id) : null);
    if (!t) return toast('No take yet: press Space to record');
    playUrl(urlOf(t));
  };
  const currentVoiceName = (line: Line): string => {
    if (line.text.includes('{')) return 'device speech';
    if (isBareSoundText(line.text) && !voiced.get(line.id)?.audio) return 'nothing yet (only you can say it)';
    const audio = voiced.get(line.id)?.audio;
    if (!audio) return 'device speech';
    if (LINES.get(line.id)?.audio && !LINES.get(line.id)!.audio!.startsWith(`audio/voice/${BASE_VOICE}/`)) return 'its own recording';
    const layer = VOICE_LAYERS.find((l) => audio.startsWith(l.dir));
    return layer ? (layer.voice === 'leda' ? 'Leda' : `${layer.voice} pack`) : 'recording';
  };

  // ── Header ───────────────────────────────────────────────────────────────
  const header = el('header', 'vs-header');
  const title = el('div', 'vs-title');
  title.append(el('h1', '', '🎙 Voice Studio'), el('span', 'vs-sub', 'Ramble Hollow · takes stay on this device'));

  // The voice set he records into (and auditions): its own takes, marks, coverage and export.
  const voicePick = el('label', 'vs-voice');
  const voiceSelect = el('select', 'vs-voice-select');
  voiceSelect.dataset.testid = 'vs-voice';
  voiceSelect.addEventListener('change', () => switchVoice(voiceSelect.value));
  voicePick.append(el('span', 'vs-voice-label', 'Recording into'), voiceSelect);
  const renderVoices = (): void => {
    voiceSelect.replaceChildren(
      ...voiceList().map((v) => {
        const o = el('option', '', voiceTitle(v));
        o.value = v;
        o.selected = v === voice;
        return o;
      }),
    );
  };
  renderVoices();
  const newVoiceBtn = button('＋ New voice', '', 'vs-new-voice', () => void askNewVoice(), 'Record a second reader into a voice set of its own');
  voicePick.append(newVoiceBtn);
  const totals = el('div', 'vs-totals');
  totals.dataset.testid = 'vs-totals';
  const storage = el('div', 'vs-storage');
  storage.dataset.testid = 'vs-storage';

  const hearWrap = el('label', 'vs-switch');
  const hear = el('input');
  hear.type = 'checkbox';
  hear.dataset.testid = 'vs-hear';
  hear.checked = localStorage.getItem(HEAR_TAKES_KEY) === '1';
  hear.addEventListener('change', () => {
    try {
      if (hear.checked) localStorage.setItem(HEAR_TAKES_KEY, '1');
      else localStorage.removeItem(HEAR_TAKES_KEY);
    } catch {
      toast('This browser will not keep the setting');
    }
    toast(hear.checked ? 'The game will speak your takes (open or reload the game)' : 'The game is back to the recorded voices');
  });
  hearWrap.append(hear, el('span', 'vs-knob'), el('span', '', 'Hear my takes in the game'));

  const studioUrl = (set: Record<string, string | null>): string => {
    const u = new URL(window.location.href);
    for (const [k, v] of Object.entries(set)) {
      if (v === null) u.searchParams.delete(k);
      else u.searchParams.set(k, v);
    }
    return `${u.pathname}${u.search}`;
  };
  const actions = el('div', 'vs-actions');
  actions.append(
    button('▶ Run a section', 'vs-run', 'vs-run', () => openSectionPicker(), 'Record or audition a section line by line, then run it again'),
    hearWrap,
    button('⬇ Export takes (.zip)', 'vs-gold', 'vs-export', () => void exportZip(), 'Every take of this voice set plus manifest.json, for tools/voice/import-takes.mjs'),
    button('⬇ Redo list (.md)', '', 'vs-export-redo', () => exportRedo()),
    button('🔊 Sound audit', '', 'vs-sound-audit', () => window.location.assign(studioUrl({ voiceStudio: null, soundAudit: '1' }))),
    button('▶ Open the game', '', 'vs-open-game', () => window.location.assign(studioUrl({ voiceStudio: null }))),
  );
  const saveEl = el('div', 'vs-save');
  saveEl.dataset.testid = 'vs-save';
  header.append(title, voicePick, totals, storage, actions, saveEl);

  // ── Columns ──────────────────────────────────────────────────────────────
  const main = el('div', 'vs-main');
  const groupsCol = el('nav', 'vs-groups');
  const listCol = el('section', 'vs-listcol');
  const deck = el('section', 'vs-deck');
  deck.dataset.testid = 'vs-deck';
  main.append(groupsCol, listCol, deck);
  root.append(header, main);

  const search = el('input', 'vs-search');
  search.type = 'search';
  search.placeholder = 'Search words or id  (/)';
  search.dataset.testid = 'vs-search';
  let searchTimer = 0;
  search.addEventListener('input', () => {
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => {
      query = search.value;
      renderList();
    }, 90);
  });
  const pills = el('div', 'vs-pills');
  const list = el('div', 'vs-list');
  list.dataset.testid = 'vs-list';
  listCol.append(search, pills, list);

  const toastEl = el('div', 'vs-toast');
  toastEl.dataset.testid = 'vs-toast';
  document.body.appendChild(toastEl);
  let toastTimer = 0;
  function toast(msg: string): void {
    toastEl.textContent = msg;
    toastEl.classList.add('on');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toastEl.classList.remove('on'), 2600);
  }

  // ── Autosave: what is saved, and loudly when something is not ────────────
  let savedCount = records.length;
  let lastSaved: Date | null = null;
  for (const t of [...records.map((r) => r.recordedAt), ...markList.map((m) => m.updatedAt ?? '')]) {
    const d = t ? new Date(t) : null;
    if (d && !Number.isNaN(d.getTime()) && (!lastSaved || d > lastSaved)) lastSaved = d;
  }
  /** Sticky until an export: a take or mark that did not reach IndexedDB is only in this tab. */
  let saveError: string | null = store ? null : 'This browser will not keep takes (no IndexedDB): they last until you close the tab.';
  let pendingSaves = 0;
  let keptForSure = false;
  void persisted.then((v) => {
    keptForSure = v;
    renderSave();
  });
  let backup: FolderBackup | null = null;
  let backupState: 'off' | 'on' | 'paused' | 'failed' = 'off';
  let backupMsg = '';
  function backupControl(): HTMLElement {
    const wrap = el('span', 'vs-save-backup');
    if (backupState === 'off') wrap.append(button('📁 Back up to a folder', '', 'vs-backup', () => void pickBackup(), 'Chrome/Edge: pick a folder once; every take is also written there as a WAV with a manifest.json'));
    else if (backupState === 'paused') wrap.append(button(`📁 Allow the backup to “${backup?.name ?? ''}”`, '', 'vs-backup', () => void allowBackup(), 'The browser asks again each visit'));
    else if (backupState === 'failed') wrap.append(el('span', 'vs-save-warn', `📁 folder backup failed: ${backupMsg}`), button('Try again', '', 'vs-backup', () => void allowBackup()));
    else wrap.append(el('span', 'vs-dim', `📁 also in “${backup?.name ?? ''}”`));
    return wrap;
  }
  function renderSave(): void {
    saveEl.classList.toggle('bad', saveError !== null);
    saveEl.dataset.state = saveError ? 'error' : pendingSaves ? 'saving' : 'saved';
    const parts: HTMLElement[] = [];
    if (saveError) {
      const msg = el('span', 'vs-save-text', `⚠ ${saveError}`);
      msg.dataset.testid = 'vs-save-text';
      parts.push(msg, button('⬇ Export takes now', 'vs-gold', 'vs-save-export', () => void exportZip()));
    } else {
      const text = el('span', 'vs-save-text', `${savedCount.toLocaleString()} take${savedCount === 1 ? '' : 's'} saved in this browser${lastSaved ? ` · last saved ${hhmm(lastSaved)}` : ''}${pendingSaves ? ' · saving…' : ''}`);
      text.dataset.testid = 'vs-save-text';
      parts.push(el('span', 'vs-save-dot'), text);
    }
    if (folderBackupSupported()) parts.push(backupControl());
    saveEl.title = keptForSure
      ? 'The browser agreed to keep these: it will not clear them when the disk is low. Still, export now and then.'
      : 'The browser may clear site data if the disk gets very low: export now and then, or back up to a folder.';
    saveEl.replaceChildren(...parts);
  }
  /** Runs a save, counts it while it runs (leaving the page warns), and shows a failure in red. */
  async function saving<T>(what: string, job: () => Promise<T>): Promise<T | undefined> {
    pendingSaves++;
    renderSave();
    try {
      const r = await job();
      if (store) lastSaved = new Date();
      return r;
    } catch (err) {
      saveError = `${what} was NOT saved in this browser (${err instanceof Error ? err.message : String(err)}). Export your takes now.`;
      return undefined;
    } finally {
      pendingSaves--;
      renderSave();
    }
  }

  // ── Counts, groups, filters ──────────────────────────────────────────────
  let storageTimer = 0;
  const scheduleStorage = (): void => {
    if (storageTimer) return;
    storageTimer = window.setTimeout(() => {
      storageTimer = 0;
      void renderStorage();
    }, 1500);
  };
  /** The coverage bars and filter counts, at most once a frame however many lines change. */
  let summaryRaf = 0;
  const scheduleSummary = (): void => {
    if (summaryRaf) return;
    summaryRaf = requestAnimationFrame(() => {
      summaryRaf = 0;
      renderGroups();
      renderPills();
    });
  };
  async function renderStorage(): Promise<void> {
    let text = `Takes ${formatBytes(takes.bytes)}`;
    try {
      const est = await navigator.storage?.estimate?.();
      if (est?.usage !== undefined && est.quota) text += ` · browser ${formatBytes(est.usage)} of ${formatBytes(est.quota)}`;
    } catch {
      // No estimate here.
    }
    storage.textContent = text;
  }

  const PHONICS_GROUP = '@phonics';
  const PATH_GROUP = '@path';
  const pathArea = areas.find((a) => a.id === 'path')!;
  /** One pass of the bars works each line out once (All and every area share it). */
  let coverPass: Map<string, CoverState> | null = null;
  const coverIds = (ids: readonly string[]) =>
    coverage(ids, (id) => {
      let c = coverPass?.get(id);
      if (c === undefined) {
        c = coverOf(voice, LINES.get(id)!);
        coverPass?.set(id, c);
      }
      return c;
    });

  function renderGroups(): void {
    coverPass = new Map();
    try {
      drawGroups();
    } finally {
      coverPass = null;
    }
  }
  function drawGroups(): void {
    const recordable = all.filter((l) => !l.text.includes('{'));
    const sum = coverIds(recordable.map((l) => l.id));
    totals.textContent = `${voice}: ${sum.recorded.toLocaleString()} / ${sum.total.toLocaleString()} lines recorded · ${sum.kept.toLocaleString()} kept · ${all.length - recordable.length} spoken by the device`;
    groupsCol.replaceChildren(el('div', 'vs-groups-head', `Bare minimum in ${voice}: kept ✓ and recorded`));
    const bring = auditToBring();
    if (bring.length) {
      const b = button(`🎙 Bring in my Sound Audit clips (${bring.length})`, 'vs-gold vs-audit', 'vs-audit-import', () => void importAuditClips(), 'Phoneme clips you recorded in the Sound Audit become your founder takes for those sound lines (trimmed like a studio take)');
      groupsCol.append(b);
    }
    const item = (key: string | null, label: string, c: { total: number; recorded: number; kept: number }, testId?: string): void => {
      const b = el('button', `vs-group${group === key ? ' on' : ''}${key === PHONICS_GROUP || key === PATH_GROUP || (key !== null && key in HINT_GROUP_OF) ? ' vs-group-main' : ''}`);
      b.type = 'button';
      b.dataset.group = key ?? '*';
      if (testId) b.dataset.testid = testId;
      const bar = el('span', 'vs-group-bar');
      const keptFill = el('span', 'vs-bar-kept');
      keptFill.style.width = `${c.total ? (100 * c.kept) / c.total : 0}%`;
      const recFill = el('span', 'vs-bar-rec');
      recFill.style.width = `${c.total ? (100 * (c.recorded - c.kept)) / c.total : 0}%`;
      bar.append(keptFill, recFill);
      b.append(el('span', 'vs-group-name', label), el('span', 'vs-group-count', `${c.kept}✓ ${c.recorded}/${c.total}`), bar);
      b.title = `${label}: ${c.recorded} of ${c.total} recorded in ${voice}, ${c.kept} kept`;
      b.addEventListener('click', () => {
        group = key;
        saveView();
        renderGroups();
        renderList();
        if (key === PHONICS_GROUP || (key !== null && key in HINT_GROUP_OF)) selectResume();
      });
      groupsCol.append(b);
    };
    item(PHONICS_GROUP, 'Phonics (teaching order)', coverIds(areas.find((a) => a.id === 'phonics')!.ids), 'vs-group-phonics');
    item(PATH_GROUP, 'Reading path', coverIds(pathArea.ids), 'vs-group-path');
    for (const g of HINT_GROUPS) item(g.id === 'hint' ? HINTS_GROUP : THREE_GROUP, g.id === 'hint' ? '💡 Sound hints' : '🔁 Sounds, three times', coverIds(g.ids.filter((id) => LINES.has(id))), `vs-group-hints-${g.id}`);
    item(null, 'All lines', sum);
    for (const a of areas) if (a.id.startsWith('file:') && a.id !== 'file:hints') item(a.id.slice(5), a.label, coverIds(a.ids));
  }

  /** The lines of the chosen group, in its own order (phonics: teaching order). */
  function groupLines(): Line[] {
    if (group === PHONICS_GROUP) return phonics.items.map((i) => LINES.get(i.id)!);
    if (group === PATH_GROUP) return pathArea.ids.map((id) => LINES.get(id)!);
    if (group !== null && HINT_GROUP_OF[group]) return hintLines(LINES, HINT_GROUP_OF[group]);
    if (group === null) return all;
    return all.filter((l) => lineFile(l.id) === group);
  }
  const inScope = (l: Line): boolean => matchesSearch(query, l);

  function renderPills(): void {
    pills.replaceChildren();
    const scoped = groupLines().filter(inScope);
    for (const f of STUDIO_FILTERS) {
      const n = scoped.filter((l) => matchesFilter(f, takes.stateOf(l), marks.get(l.id))).length;
      const b = el('button', `vs-pill${filter === f ? ' on' : ''}`, `${FILTER_LABEL[f]} ${n}`);
      b.type = 'button';
      b.dataset.filter = f;
      b.addEventListener('click', () => {
        filter = f;
        saveView();
        renderList();
      });
      pills.append(b);
    }
    const run = el('button', 'vs-pill vs-pill-run', '▶ Run this list');
    run.type = 'button';
    run.dataset.testid = 'vs-run-list';
    run.addEventListener('click', () => runList());
    pills.append(run);
  }

  // ── The list ─────────────────────────────────────────────────────────────
  const rows = new Map<string, HTMLElement>();
  function fillRow(row: HTMLElement, l: Line): void {
    const s = takes.stateOf(l);
    const m = marks.get(l.id);
    row.className = `vs-row st-${s}${m?.verdict ? ` v-${m.verdict}` : ''}${selected?.id === l.id ? ' sel' : ''}`;
    row.dataset.state = s;
    const body = el('span', 'vs-row-body');
    body.append(el('span', 'vs-row-text', l.text), el('span', 'vs-row-id', l.id));
    const tags = el('span', 'vs-row-tags');
    const flags = flagsOf(l);
    if (flags.uh) tags.append(el('span', 'vs-tag t-uh', '“uh”'));
    if (flags.noClip) tags.append(el('span', 'vs-tag t-noclip', 'no clip'));
    if (s !== 'none') tags.append(el('span', `vs-tag t-${s}`, STATE_LABEL[s]));
    if (s === 'recorded' && takes.takeFor(l)?.from === 'sound-audit') tags.append(el('span', 'vs-tag t-audit', 'Sound Audit'));
    else if (voice !== BASE_VOICE && shippedUrl(voice, l)) tags.append(el('span', 'vs-tag t-shipped', `${voice} clip`));
    if (m?.verdict) tags.append(el('span', `vs-tag t-${m.verdict}`, m.verdict === 'keep' ? '✓ keep' : '↻ redo'));
    if (m?.note?.trim() || m?.direction?.trim()) tags.append(el('span', 'vs-tag t-note', '📝'));
    row.replaceChildren(el('span', 'vs-dot'), body, tags);
  }
  function renderList(): void {
    renderPills();
    visible = groupLines().filter((l) => inScope(l) && matchesFilter(filter, takes.stateOf(l), marks.get(l.id)));
    rows.clear();
    const frag = document.createDocumentFragment();
    let lastHead = '';
    for (const l of visible) {
      // Phonics: a heading per unit (and for the tricky words and the path's talk).
      if (group === PHONICS_GROUP) {
        const g = phonicsGroupOf.get(l.id) ?? '';
        if (g !== lastHead) {
          lastHead = g;
          frag.append(el('div', 'vs-list-head', phonics.groups.find((x) => x.id === g)?.label ?? g));
          if (g.startsWith('u')) {
            const missing = phonics.noLine.filter((n) => n.group === g).map((n) => n.word);
            if (missing.length) frag.append(el('div', 'vs-list-note', `No line yet (text only in the game): ${missing.join(', ')}`));
          }
        }
      }
      const row = el('div');
      row.dataset.lineId = l.id;
      row.addEventListener('click', () => select(l));
      fillRow(row, l);
      rows.set(l.id, row);
      frag.append(row);
    }
    list.replaceChildren(frag);
    if (visible.length === 0) list.append(el('p', 'vs-empty', 'No lines here.'));
    const cur = selected;
    if (!cur || !visible.some((l) => l.id === cur.id)) {
      if (visible[0]) select(visible[0], false);
      else renderDeck();
    } else rows.get(cur.id)?.scrollIntoView({ block: 'nearest' });
  }
  function refreshLine(l: Line): void {
    // Every line with the same words changes too (one take serves them all).
    const h = textHash(l.text);
    for (const v of visible) {
      if (v.id !== l.id && textHash(v.text) !== h) continue;
      const row = rows.get(v.id);
      if (row) fillRow(row, v);
    }
    scheduleSummary();
    renderDeck();
    scheduleStorage();
  }

  function select(l: Line, scroll = true): void {
    if (recorder) return; // finish the take first
    const prev = selected;
    selected = l;
    if (prev) {
      const r = rows.get(prev.id);
      if (r) fillRow(r, prev);
    }
    const row = rows.get(l.id);
    if (row) {
      fillRow(row, l);
      if (scroll) row.scrollIntoView({ block: 'nearest' });
    }
    renderDeck();
  }
  /** Phonics: on the first sound he still needs, in teaching order (where he left off). */
  function selectResume(): void {
    const i = firstNeeding(visible.map((l) => l.id), needs);
    const l = visible[i];
    if (l) select(l);
  }
  function step(by: number): void {
    if (!visible.length) return;
    const cur = selected;
    const i = cur ? visible.findIndex((l) => l.id === cur.id) : -1;
    select(visible[Math.max(0, Math.min(visible.length - 1, i + by))]!);
  }
  function goNextUnrecorded(): void {
    const n = nextUnrecorded(visible, selected?.id ?? null, takes);
    if (n) select(n);
    else toast('Every line in this list is recorded 🎉');
  }

  // ── Marks ────────────────────────────────────────────────────────────────
  async function saveMark(l: Line, change: Partial<LineMark>, v: string = voice): Promise<void> {
    const map = marksOf(v);
    const m: LineMark = { ...(map.get(l.id) ?? { id: l.id }), ...change, voice: v, updatedAt: new Date().toISOString() };
    if (!m.verdict && !m.note?.trim() && !m.direction?.trim()) map.delete(l.id);
    else map.set(l.id, m);
    await saving(`The mark on “${l.id}”`, async () => store?.putMark(m));
    scheduleManifest(v);
  }
  function toggleVerdict(v: TakeVerdict): void {
    const l = selected;
    if (!l) return;
    void saveMark(l, { verdict: marks.get(l.id)?.verdict === v ? undefined : v }).then(() => refreshLine(l));
  }

  // ── Recording ────────────────────────────────────────────────────────────
  let stream: MediaStream | null = null;
  let actx: AudioContext | null = null;
  let analyser: AnalyserNode | null = null;
  let recorder: MediaRecorder | null = null;
  let recLine: Line | null = null;
  let recStart = 0;
  /** Word chips tapped during this recording (a sound hint's example words; optional). */
  let taps: WordTap[] = [];
  /** When the recorder really started (its start event; Firefox can take a moment): word taps count from here. */
  let tapZero = 0;
  let meterRaf = 0;
  let busy = false;
  const meterFill = el('span', 'vs-meter-fill');
  meterFill.dataset.testid = 'vs-meter';
  const meterTime = el('span', 'vs-meter-time', '');

  function meterLoop(): void {
    if (!analyser) return;
    const buf = new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(buf);
    let peak = 0;
    for (const v of buf) peak = Math.max(peak, Math.abs(v));
    // A dB scale from -60 to 0, so quiet speech still moves the bar.
    const db = 20 * Math.log10(Math.max(peak, 1e-4));
    meterFill.style.width = `${Math.max(0, Math.min(100, ((db + 60) / 60) * 100))}%`;
    meterFill.classList.toggle('hot', peak > 0.95);
    if (recorder) meterTime.textContent = `${((performance.now() - recStart) / 1000).toFixed(1)} s`;
    meterRaf = requestAnimationFrame(meterLoop);
  }

  function explainMicOnce(): Promise<boolean> {
    if (localStorage.getItem(MIC_EXPLAINED_KEY) === '1') return Promise.resolve(true);
    return new Promise((resolve) => {
      const veil = el('div', 'vs-veil');
      const card = el('div', 'vs-modal');
      card.append(
        el('h2', '', 'The microphone'),
        el('p', '', 'The browser will now ask to use your microphone. Say yes, and it remembers for this site.'),
        el('p', '', 'Your takes are kept only in this browser on this device. Nothing is uploaded. To put them in the game for everyone, use “Export takes”, then the import tool (docs/dev.md, “Voice Studio”).'),
        el('p', 'vs-dim', 'Space starts and stops a take. Enter goes to the next line with no take. P plays your take.'),
      );
      const row = el('div', 'vs-modal-row');
      const finish = (ok: boolean): void => {
        veil.remove();
        if (ok) localStorage.setItem(MIC_EXPLAINED_KEY, '1');
        resolve(ok);
      };
      const yes = button('OK, ask me', 'vs-gold', 'vs-mic-ok', () => finish(true));
      row.append(button('Not now', '', 'vs-mic-no', () => finish(false)), yes);
      card.append(row);
      veil.append(card);
      document.body.append(veil);
      yes.focus();
    });
  }

  async function startRecording(target: Line | null = selected): Promise<boolean> {
    const l = target;
    if (!l || recorder || busy) return false;
    if (l.text.includes('{')) {
      toast('This line says the child’s name, so the device speaks it');
      return false;
    }
    if (!canRecordInto(voice)) {
      toast('Leda is the made voice: pick your own voice set (or ＋ New voice) to record');
      return false;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      toast('This browser cannot record (no MediaRecorder or mic access)');
      return false;
    }
    if (!(await explainMicOnce())) return false;
    stopSound();
    busy = true;
    try {
      if (!stream || stream.getAudioTracks().every((t) => t.readyState === 'ended')) {
        stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } });
        void navigator.storage?.persist?.().catch(() => undefined);
        analyser = null;
      }
      if (!actx) actx = new AudioContext();
      if (actx.state === 'suspended') await actx.resume();
      if (!analyser) {
        analyser = actx.createAnalyser();
        analyser.fftSize = 1024;
        actx.createMediaStreamSource(stream).connect(analyser);
      }
      const { mime, ext } = pickRecorderMime();
      const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      const into = voice;
      rec.onstop = () => void finishTake(l, new Blob(chunks, { type: rec.mimeType || mime || 'audio/webm' }), ext, into);
      recorder = rec;
      recLine = l;
      taps = [];
      recStart = performance.now();
      tapZero = recStart;
      rec.onstart = () => {
        tapZero = performance.now();
      };
      rec.start();
      cancelAnimationFrame(meterRaf);
      meterLoop();
      busy = false;
      renderDeck();
      runner?.render();
      return true;
    } catch (err) {
      busy = false;
      toast(`Mic: ${err instanceof Error ? err.message : 'not allowed'}`);
      return false;
    }
  }

  /**
   * Keep recording a moment after Stop: people press Stop as the sound ends, and 29 of the founder's
   * 56 Sound Audit takes (12-19) were cut off mid-sound. The silence is trimmed afterwards anyway.
   */
  const STOP_TAIL_MS = 400;

  function stopRecording(): void {
    if (!recorder) return;
    busy = true;
    const r = recorder;
    recorder = null;
    renderDeck();
    runner?.render();
    window.setTimeout(() => {
      if (r.state !== 'inactive') r.stop();
    }, STOP_TAIL_MS);
  }

  async function finishTake(l: Line, raw: Blob, ext: string, into: string): Promise<void> {
    const rawMs = performance.now() - recStart;
    recLine = null;
    const tapped = taps;
    taps = [];
    try {
      if (rawMs < 350 || raw.size === 0) {
        toast('Too short: not saved');
        return;
      }
      const processed = actx ? await processTake(raw, actx) : null;
      const hash = textHash(l.text);
      const blob = processed?.blob ?? raw;
      const durationMs = processed?.durationMs ?? Math.round(rawMs);
      const wordTimes = tapped.length ? wordTimesFromTaps(hintWords(l.id), tapped, processed?.leadMs ?? 0, durationMs) : [];
      const take: TakeRecord = {
        key: takeKey(l.id, hash, into),
        voice: into,
        id: l.id,
        hash,
        text: l.text,
        blob,
        mime: blob.type,
        ext: processed ? 'wav' : extFor(raw.type, ext),
        durationMs,
        recordedAt: new Date().toISOString(),
        ...(wordTimes.length ? { words: wordTimes } : {}),
      };
      const idx = takesOf(into);
      const old = idx.latestById.get(l.id);
      if (old) {
        forget(old.key);
        idx.remove(old.key);
      }
      idx.put(take);
      records = records.filter((r) => !(r.id === take.id && voiceOf(r) === into));
      records.push(take);
      await saving(`Your take of “${l.text}”`, async () => {
        if (!store) return;
        await store.putTake(take);
        savedCount = await store.countTakes();
      });
      void backupTake(into, take);
      const timed = wordTimes.length ? ` · ${wordTimes.length} word${wordTimes.length === 1 ? '' : 's'} timed` : '';
      toast(processed ? `Saved ${(take.durationMs / 1000).toFixed(1)} s (trimmed ${(processed.trimmedMs / 1000).toFixed(1)} s of silence)${timed}` : `Saved ${(take.durationMs / 1000).toFixed(1)} s (could not trim)${timed}`);
      refreshLine(l);
      if (runner) runner.tookTake(l, take);
      else if (autoplay && selected?.id === l.id) playUrl(urlOf(take));
    } finally {
      busy = false;
      cancelAnimationFrame(meterRaf);
      meterFill.style.width = '0%';
      renderDeck();
      runner?.render();
    }
  }

  // ── Word chips (sound hints) ─────────────────────────────────────────────
  /** Is a sound hint with example words being recorded now? */
  const tappingWords = (): readonly string[] => (recorder && recLine ? hintWords(recLine.id) : []);
  /** Marks when word `i` is said (a tap on its chip, or keys 1-4 / W). Optional, never in the way. */
  function tapWord(i: number): void {
    const words = tappingWords();
    if (i < 0 || i >= words.length) return;
    taps.push({ index: i, atMs: performance.now() - tapZero });
    const cur = document.querySelector('[data-testid="vs-word-chips"]');
    const fresh = recLine ? wordChips(recLine) : null;
    if (cur && fresh) cur.replaceWith(fresh);
  }
  /** W: the next word not tapped yet. */
  function tapNextWord(): void {
    const words = tappingWords();
    const done = new Set(taps.map((t) => t.index));
    const i = words.findIndex((_, k) => !done.has(k));
    if (i >= 0) tapWord(i);
  }
  /** A word key while a sound hint records (1-4, W); false for any other key or moment. */
  function wordKey(e: KeyboardEvent): boolean {
    if (!tappingWords().length) return false;
    if (e.key === 'w' || e.key === 'W') {
      tapNextWord();
      return true;
    }
    if (/^[1-9]$/.test(e.key)) {
      tapWord(Number(e.key) - 1);
      return true;
    }
    return false;
  }
  /**
   * A sound hint's example words as chips. While he records it, he can tap each as he says it, so the
   * hint card's pictures can light up with his voice later; after, they show the times saved with the take.
   */
  function wordChips(l: Line): HTMLElement | null {
    const words = hintWords(l.id);
    if (!words.length) return null;
    const recording = recorder !== null && recLine?.id === l.id;
    const box = el('div', `vs-chips${recording ? ' live' : ''}`);
    box.dataset.testid = 'vs-word-chips';
    const last = new Map<number, number>();
    for (const t of taps) last.set(t.index, t.atMs);
    const saved = cleanWordTimes(takes.takeFor(l)?.words);
    box.append(
      el(
        'span',
        'vs-chips-tip',
        recording
          ? 'Tap each word as you say it (or keys 1–4, W = next word). Optional.'
          : saved.length
            ? 'Word times saved with this take:'
            : 'Optional: while recording, tap each word as you say it, so the pictures can follow your voice.',
      ),
    );
    words.forEach((w, i) => {
      const at = recording ? last.get(i) : saved.find((x) => x.word === w)?.atMs;
      const chip = button(`${i + 1} · ${w}${at !== undefined ? ` · ${(at / 1000).toFixed(1)} s` : ''}`, `vs-chip${at !== undefined ? ' on' : ''}`, 'vs-word-chip', () => tapWord(i));
      chip.dataset.word = w;
      if (at !== undefined) chip.dataset.atMs = String(Math.round(at));
      chip.disabled = !recording;
      box.append(chip);
    });
    return box;
  }

  function toggleRecording(): void {
    if (recorder) stopRecording();
    else void startRecording();
  }

  async function deleteTake(l: Line): Promise<void> {
    const t = takes.byKey.get(takeKey(l.id, textHash(l.text), voice)) ?? takes.latestById.get(l.id);
    if (!t) return;
    takes.remove(t.key);
    forget(t.key);
    records = records.filter((r) => r.key !== t.key);
    await saving('Deleting the take', async () => {
      if (!store) return;
      await store.deleteTake(t.key);
      savedCount = await store.countTakes();
    });
    scheduleManifest(voice);
    toast('Take deleted');
    refreshLine(l);
  }

  // ── The deck (the selected line) ─────────────────────────────────────────
  const note = el('textarea', 'vs-note');
  note.placeholder = 'Note (how to say it, what to fix…)';
  note.dataset.testid = 'vs-note';
  note.rows = 3;
  const myDir = el('textarea', 'vs-note vs-my-direction');
  myDir.placeholder = '✎ My direction: what it should be (saved as you type)';
  myDir.dataset.testid = 'vs-my-direction';
  myDir.rows = 2;

  // Typed fields save themselves (a moment after typing stops, on leaving the field, and before the
  // page goes), each to the line and voice set it was showing when typed in.
  type Field = 'note' | 'direction';
  const unsaved = new Map<HTMLTextAreaElement, () => void>();
  function autoField(area: HTMLTextAreaElement, field: Field): void {
    let timer = 0;
    const flush = (): void => {
      window.clearTimeout(timer);
      unsaved.delete(area);
      const l = LINES.get(area.dataset.lineId ?? '');
      const v = area.dataset.voice;
      if (!l || !v) return;
      const value = area.value;
      if ((marksOf(v).get(l.id)?.[field] ?? '') === value) return;
      void saveMark(l, { [field]: value }, v).then(() => {
        const row = rows.get(l.id);
        if (row && v === voice) fillRow(row, l);
      });
    };
    area.addEventListener('input', () => {
      unsaved.set(area, flush);
      window.clearTimeout(timer);
      timer = window.setTimeout(flush, 400);
    });
    area.addEventListener('blur', flush);
  }
  autoField(note, 'note');
  autoField(myDir, 'direction');
  /** Points a field at a line (saving what was typed for the last one first). */
  function bindField(area: HTMLTextAreaElement, field: Field, l: Line): void {
    if (area.dataset.lineId !== l.id || area.dataset.voice !== voice) {
      unsaved.get(area)?.();
      area.dataset.lineId = l.id;
      area.dataset.voice = voice;
      area.value = marks.get(l.id)?.[field] ?? '';
    } else if (document.activeElement !== area && !unsaved.has(area)) area.value = marks.get(l.id)?.[field] ?? '';
  }
  const flushFields = (): void => {
    for (const f of [...unsaved.values()]) f();
  };

  const keys = el('div', 'vs-keys');
  for (const [k, what] of KEYS) {
    const pair = el('span', 'vs-key');
    pair.append(el('kbd', '', k), document.createTextNode(` ${what}`));
    keys.append(pair);
  }

  const opts = el('label', 'vs-opt');
  const ap = el('input');
  ap.type = 'checkbox';
  ap.checked = autoplay;
  ap.addEventListener('change', () => {
    autoplay = ap.checked;
    localStorage.setItem(AUTOPLAY_KEY, autoplay ? '1' : '0');
  });
  opts.append(ap, el('span', '', 'Play each take back when I stop'));

  /** "What it should be": how to say the line, and why it is flagged. */
  function directionCard(l: Line): HTMLElement {
    const d = directionFor(l.id);
    const card = el('div', 'vs-direction');
    card.dataset.testid = 'vs-direction';
    card.dataset.source = d.source;
    const mine = marks.get(l.id)?.direction?.trim();
    if (mine) {
      card.dataset.mine = '1';
      card.append(el('div', 'vs-direction-mine', `✎ Yours: ${mine}`));
    }
    if (d.say) card.append(el('div', mine ? 'vs-direction-say vs-dim' : 'vs-direction-say', d.say));
    const meta = el('div', 'vs-direction-meta');
    meta.append(el('span', '', `👤 ${d.who}`), el('span', '', `🙂 ${d.mood}`), el('span', '', `⏱ ${d.pace}`));
    card.append(meta);
    const flags = flagsOf(l);
    if (flags.uh) card.append(el('div', 'vs-flag', `The usual voice says “${l.text}”: a sound with “uh” after it. Record it pure.`));
    if (flags.noClip) card.append(el('div', 'vs-flag', 'No recorded clip in the game yet: the device reads this line.'));
    bindField(myDir, 'direction', l);
    card.append(myDir);
    return card;
  }

  function renderDeck(): void {
    if (runner) return; // the run owns the meter while it is open; the deck redraws when it closes
    const l = selected;
    if (!l) {
      deck.replaceChildren(el('p', 'vs-empty', 'Pick a line.'));
      return;
    }
    const s = takes.stateOf(l);
    const m = marks.get(l.id);
    deck.dataset.lineId = l.id;
    deck.dataset.state = s;
    const crumbs = el('div', 'vs-crumbs');
    crumbs.append(el('span', 'vs-crumb-file', lineFile(l.id)), el('code', '', l.id), el('span', 'vs-crumb-voice', `→ ${voice}`));
    const words = el('div', 'vs-words', l.text);
    const direction = directionCard(l);
    const status = el('div', 'vs-status');
    const t = takes.takeFor(l);
    status.append(el('span', `vs-tag t-${s}`, STATE_LABEL[s]));
    if (t) status.append(el('span', 'vs-dim', `${(t.durationMs / 1000).toFixed(1)} s · ${ago(t.recordedAt)}${t.id !== l.id ? ` · recorded for ${t.id}` : ''}`));
    status.append(el('span', 'vs-dim', `Now heard: ${currentVoiceName(l)}`));
    if (s === 'stale') {
      const old = takes.latestById.get(l.id)!;
      status.append(el('div', 'vs-stale', `Your take says: “${old.text}”. The line now says something else, so the game does not play it. Record it again.`));
    }

    const recording = recorder !== null && recLine?.id === l.id;
    const meter = el('div', `vs-meter${recording ? ' live' : ''}`);
    meter.append(meterFill, meterTime);
    if (!recording) meterTime.textContent = busy ? 'trimming…' : 'Mic level';

    const slot = s === 'device';
    const rec = button(recording ? '■ Stop (Space)' : t || s === 'stale' ? '● Re-record (Space)' : '● Record (Space)', `vs-rec${recording ? ' live' : ''}`, 'vs-record', toggleRecording);
    rec.disabled = slot || (busy && !recording);
    const playTake = button('▶ My take (P)', 'vs-play', 'vs-play-take', () => playMyTake(l));
    playTake.disabled = !t && s !== 'stale';
    const voiceName = currentVoiceName(l);
    const playVoice = button(`▶ ${voiceName === 'Leda' ? 'Leda' : 'Usual voice'} (V)`, '', 'vs-play-voice', () => playCurrentVoice(l));
    const setClip = voice !== BASE_VOICE && shippedUrl(voice, l) ? button(`▶ ${voice} clip (C)`, 'vs-play', 'vs-play-set', () => playSetClip(l)) : null;
    const del = button('🗑 Delete take', 'vs-del', 'vs-delete', () => void deleteTake(l));
    del.disabled = !takes.latestById.get(l.id) || recording;
    const keep = button('✓ Keep (K)', `vs-keep${m?.verdict === 'keep' ? ' on' : ''}`, 'vs-keep', () => toggleVerdict('keep'));
    const redo = button('↻ Redo (R)', `vs-redo${m?.verdict === 'redo' ? ' on' : ''}`, 'vs-redo', () => toggleVerdict('redo'));
    const next = button('Next unrecorded ⏎', 'vs-next', 'vs-next', goNextUnrecorded);

    const grid = el('div', 'vs-deck-grid');
    grid.append(rec, playTake, playVoice, ...(setClip ? [setClip] : []), keep, redo, del, next);
    if (slot) grid.prepend(el('p', 'vs-slot', 'This line says the child’s name, so the device always speaks it. It cannot be recorded.'));
    bindField(note, 'note', l);
    const chips = wordChips(l);
    deck.replaceChildren(crumbs, words, ...(chips ? [chips] : []), direction, status, meter, grid, note, opts, keys);
  }

  // ── Export ───────────────────────────────────────────────────────────────
  async function exportZip(): Promise<void> {
    const now = new Date();
    const plan = planExport(LINES, takes, marks, voice, now);
    if (plan.files.length === 0) return toast('No takes to export yet');
    const entries: ZipEntry[] = [];
    for (const f of plan.files) entries.push({ name: f.name, data: new Uint8Array(await f.take.blob.arrayBuffer()), date: new Date(f.take.recordedAt) });
    entries.push({ name: 'manifest.json', data: new TextEncoder().encode(`${JSON.stringify(plan.manifest, null, 2)}\n`), date: now });
    const parts = zipParts(entries, now);
    download(`ramble-hollow-${voice}-takes-${stamp(now)}.zip`, new Blob(parts.map((p) => p.buffer as ArrayBuffer), { type: 'application/zip' }));
    toast(`Exported ${plan.files.length} ${voice} takes for ${plan.manifest.lines.length} lines`);
    if (store && saveError) {
      saveError = null;
      renderSave();
    }
  }
  function exportRedo(): void {
    const now = new Date();
    download(`ramble-hollow-${voice}-redo-${stamp(now)}.md`, new Blob([redoMarkdown(LINES, marks, now).replace('# Voice studio: lines to redo', `# Voice studio: lines to redo (${voice})`)], { type: 'text/markdown' }));
  }


  // ── Voice sets: switch, add ──────────────────────────────────────────────
  function switchVoice(v: string): void {
    if (recorder || busy) {
      renderVoices();
      return toast('Finish the take first');
    }
    if (v === voice) return;
    flushFields();
    stopSound();
    for (const k of [...takeUrls.keys()]) forget(k);
    voice = v;
    try {
      localStorage.setItem(STUDIO_VOICE_KEY, v);
    } catch {
      // This launch only.
    }
    takes = takesOf(v);
    marks = marksOf(v);
    renderVoices();
    renderGroups();
    renderList();
    renderDeck();
    toast(canRecordInto(v) ? `Recording into ${v}` : `Auditioning ${v} (the made voice: keep / redo only)`);
  }

  function askNewVoice(): Promise<void> {
    return new Promise((resolve) => {
      const veil = el('div', 'vs-veil');
      const card = el('div', 'vs-modal');
      const input = el('input', 'vs-search');
      input.type = 'text';
      input.placeholder = 'e.g. Grandma, Reader two';
      input.dataset.testid = 'vs-new-voice-name';
      card.append(
        el('h2', '', 'A new voice set'),
        el('p', '', 'Record a second reader into a set of their own: its own takes, keep/redo marks, coverage and export. Lines it has not recorded are read by the usual voice.'),
        input,
      );
      const row = el('div', 'vs-modal-row');
      const finish = (ok: boolean): void => {
        veil.remove();
        if (ok) {
          const name = voiceSetName(input.value);
          if (!name) toast('Use letters or digits for the name (not leda, default or device)');
          else {
            addStudioVoice(localStorage, name);
            renderVoices();
            switchVoice(name);
          }
        }
        resolve();
      };
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') finish(true);
        if (e.key === 'Escape') finish(false);
      });
      row.append(button('Cancel', '', 'vs-new-voice-cancel', () => finish(false)), button('Make it', 'vs-gold', 'vs-new-voice-ok', () => finish(true)));
      card.append(row);
      veil.append(card);
      document.body.append(veil);
      input.focus();
    });
  }

  // ── Sections and runs ────────────────────────────────────────────────────
  const sectionCtx = (): SectionContext => ({
    catalog: LINES,
    phonics,
    areas,
    stateOf: (l) => takes.stateOf(l),
    markOf: (id) => marks.get(id),
    hasVoice: (v, l) => isRecorded(takesOf(v).stateOf(l)) || shippedUrl(v, l) !== null,
    matches: matchesSearch,
  });

  function startSection(spec: SectionSpec, fresh = false): void {
    const old = fresh ? undefined : findSession(localStorage, sessionKey(voice, spec));
    if (old && !sessionProgress(old).finished) return openRunner(resumed(old));
    const lines = sectionLines(spec, sectionCtx());
    if (!lines.length) return toast('Nothing in that section');
    const now = new Date();
    // Phonics opens where he left off: the first sound with no take (or marked redo), in teaching order.
    const at = (spec.kind === 'phonics' || spec.kind === 'hints') && !fresh ? firstNeeding(lines.map((l) => l.id), needs) : 0;
    const s = old ? rerun(old, lines.map((l) => l.id), now) : newSession(spec, voice, lines, sectionLabel(spec, phonics), now, at);
    openRunner(s);
  }
  /** A phonics run moved on past what he has recorded since (in the list, the Sound Audit or another run). */
  const resumed = (s: Session): Session => (s.spec.kind === 'phonics' || s.spec.kind === 'hints' ? resumeSession(s, needs, new Date()) : s);

  /** "Run this list": the list on screen as a section. */
  function runList(): void {
    let spec: SectionSpec;
    if (filter === 'redo') spec = { kind: 'redo' };
    else if (filter === 'stale') spec = { kind: 'stale' };
    else if (filter === 'unrecorded') spec = { kind: 'missing', voice };
    else if (query.trim()) spec = { kind: 'search', query };
    else if (group === PHONICS_GROUP) spec = { kind: 'phonics' };
    else if (group === PATH_GROUP) spec = { kind: 'area', area: 'path' };
    else if (group && HINT_GROUP_OF[group]) spec = { kind: 'hints', group: HINT_GROUP_OF[group] };
    else if (group) spec = { kind: 'file', file: group };
    else spec = { kind: 'missing', voice };
    startSection(spec);
  }

  function openSectionPicker(): void {
    const veil = el('div', 'vs-veil');
    const card = el('div', 'vs-modal vs-picker');
    card.dataset.testid = 'vs-picker';
    const ctx = sectionCtx();
    const close = (): void => veil.remove();
    const entry = (spec: SectionSpec, label = sectionLabel(spec, phonics)): HTMLElement => {
      const n = sectionLines(spec, ctx).length;
      const saved = findSession(localStorage, sessionKey(voice, spec));
      const p = saved ? sessionProgress(saved) : null;
      const b = el('button', 'vs-btn vs-pick');
      b.type = 'button';
      b.dataset.section = sectionKey(spec);
      b.disabled = n === 0;
      b.append(el('span', 'vs-pick-name', label), el('span', 'vs-pick-count', p && !p.finished ? `${p.done}/${p.total} · continue` : `${n}`));
      b.addEventListener('click', () => {
        close();
        startSection(spec);
      });
      return b;
    };
    const section = (title: string, ...items: HTMLElement[]): HTMLElement => {
      const box = el('div', 'vs-pick-group');
      box.append(el('h3', '', title), ...items);
      return box;
    };
    /** "Start at: <unit>": all of phonics from a unit on; it starts on the unit where he left off. */
    function startAt(): HTMLElement {
      const spec: SectionSpec = { kind: 'phonics' };
      const ids = sectionLines(spec, ctx).map((l) => l.id);
      const leftAt = firstNeeding(ids, needs);
      const leftGroup = phonicsGroupAt(phonics, ids[leftAt] ?? null);
      const wrap = el('div', 'vs-start-at');
      const sel = el('select', 'vs-voice-select');
      sel.dataset.testid = 'vs-start-at';
      for (const g of phonics.groups) {
        const first = ids.findIndex((id) => phonicsGroupOf.get(id) === g.id);
        if (first < 0) continue;
        const o = el('option', '', `${g.label}${g.id === leftGroup ? ' · you left off here' : ''}`);
        o.value = g.id;
        o.selected = g.id === leftGroup;
        sel.append(o);
      }
      const go = button('▶ Start here', 'vs-gold', 'vs-start-at-go', () => {
        const g = sel.value;
        const at = g === leftGroup ? leftAt : ids.findIndex((id) => phonicsGroupOf.get(id) === g);
        close();
        openRunner(newSession(spec, voice, ids.map((id) => ({ id })), sectionLabel(spec, phonics), new Date(), Math.max(0, at)));
      });
      wrap.append(el('span', 'vs-pick-name', 'Start at:'), sel, go);
      return wrap;
    }
    const search = el('input', 'vs-search');
    search.type = 'search';
    search.placeholder = 'Words or id';
    search.value = query;
    search.dataset.testid = 'vs-pick-search';
    const searchGo = button('Run search', '', 'vs-pick-search-go', () => {
      if (!search.value.trim()) return;
      close();
      startSection({ kind: 'search', query: search.value });
    });
    search.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') searchGo.click();
      e.stopPropagation();
    });
    const remembered = loadSessions(localStorage).filter((x) => x.voice === voice);
    const rememberedBox = el('div', 'vs-pick-group');
    rememberedBox.append(el('h3', '', `Your runs in ${voice}`));
    if (!remembered.length) rememberedBox.append(el('p', 'vs-dim', 'None yet: pick a section below.'));
    for (const r of remembered.slice(0, 12)) {
      const p = sessionProgress(r);
      const row = el('div', 'vs-pick-run');
      row.dataset.session = r.key;
      const redo = redoIds(r, (id) => marks.get(id)?.verdict === 'redo');
      row.append(
        el('span', 'vs-pick-name', `${r.label} · round ${r.round}`),
        el('span', 'vs-dim', `${p.done}/${p.total}${p.redo ? ` · ${p.redo} redo` : ''}${p.finished ? ' · done' : ''}`),
        button(p.finished ? 'Open' : 'Continue', '', 'vs-run-continue', () => {
          close();
          openRunner(p.finished ? r : resumed(r));
        }),
        button('Run again', '', 'vs-run-again', () => {
          close();
          startSection(r.spec, true);
        }),
      );
      const redoBtn = button(`Redo only (${redo.length})`, '', 'vs-run-redo', () => {
        close();
        openRunner(rerun(r, redo, new Date()));
      });
      redoBtn.disabled = redo.length === 0;
      row.append(redoBtn);
      rememberedBox.append(row);
    }
    card.append(
      el('h2', '', `Run a section · ${voice}`),
      el('p', 'vs-dim', 'Each line: what it should be, the usual voice (if you want it), a count-in, record, play back, next. Your place is remembered; run it again whenever, or just the lines marked redo.'),
      rememberedBox,
      section('Phonics, in teaching order', startAt(), entry({ kind: 'phonics' }), ...phonics.groups.map((g) => entry({ kind: 'phonics', group: g.id }, g.label))),
      section('Sound hints (for the hint card)', ...HINT_GROUPS.map((g) => entry({ kind: 'hints', group: g.id }))),
      section('Lists', entry({ kind: 'area', area: 'path' }), entry({ kind: 'redo' }), entry({ kind: 'stale' }), ...voiceList().map((v) => entry({ kind: 'missing', voice: v }))),
      section('Search', search, searchGo),
      section('Lines files', ...areas.filter((a) => a.id.startsWith('file:') && a.id !== 'file:hints').map((a) => entry({ kind: 'file', file: a.id.slice(5) }))),
    );
    const row = el('div', 'vs-modal-row');
    row.append(button('Close', '', 'vs-picker-close', close));
    card.append(row);
    veil.append(card);
    veil.addEventListener('click', (e) => {
      if (e.target === veil) close();
    });
    document.body.append(veil);
  }

  interface RunOpts {
    ref: boolean;
    countIn: boolean;
    playBack: boolean;
  }
  const runOpts = ((): RunOpts => {
    try {
      return { ref: true, countIn: true, playBack: true, ...(JSON.parse(localStorage.getItem(RUN_OPTS_KEY) ?? '{}') as Partial<RunOpts>) };
    } catch {
      return { ref: true, countIn: true, playBack: true };
    }
  })();

  function openRunner(start: Session): void {
    if (runner) return;
    let s = start;
    let count = 0;
    let countTimer = 0;
    const veil = el('div', 'vs-run-veil');
    veil.dataset.testid = 'vs-runner';
    const box = el('div', 'vs-run-box');
    veil.append(box);
    document.body.append(veil);
    const lineNow = (): Line | null => {
      const id = currentLine(s);
      return id ? (LINES.get(id) ?? null) : null;
    };
    const persist = (): void => {
      saveSession(localStorage, s);
      if (findSession(localStorage, s.key)?.updatedAt !== s.updatedAt) {
        saveError = 'Your place in this run was NOT saved (this browser refused local storage)';
        renderSave();
      }
    };
    persist();
    const audition = (l: Line): string | null => (voice !== BASE_VOICE && !isRecorded(takes.stateOf(l)) ? shippedUrl(voice, l) : null);
    const cue = (): void => {
      const l = lineNow();
      if (!l) return;
      const clip = audition(l);
      if (clip) playUrl(clip);
      else if (runOpts.ref) playCurrentVoice(l, true);
    };
    const go = (next: Session): void => {
      if (recorder) return toast('Stop the take first (Space)');
      stopSound();
      s = next;
      persist();
      render();
      cue();
    };
    const close = (): void => {
      flushFields();
      if (recorder) stopRecording();
      window.clearInterval(countTimer);
      stopSound();
      persist();
      runner = null;
      veil.remove();
      renderGroups();
      renderList();
      renderDeck();
    };
    const record = async (): Promise<void> => {
      const l = lineNow();
      if (!l || busy) return;
      if (recorder) return stopRecording();
      stopSound();
      // The recorder starts with the count-in, so the first sound is never clipped; the trim cuts the wait.
      if (!(await startRecording(l))) return;
      if (runOpts.countIn) {
        count = 3;
        render();
        window.clearInterval(countTimer);
        countTimer = window.setInterval(() => {
          count--;
          if (count <= 0) window.clearInterval(countTimer);
          render();
        }, 450);
      }
    };
    const outcome = async (o: Outcome, move: boolean): Promise<void> => {
      const l = lineNow();
      if (!l || recorder || busy) return;
      if (o === 'kept' || o === 'redo') await saveMark(l, { verdict: o === 'kept' ? 'keep' : 'redo' });
      s = noteOutcome(s, l.id, o, new Date());
      if (move) go(advance(s, new Date()));
      else {
        persist();
        render();
        refreshLine(l);
      }
    };
    const opt = (key: keyof RunOpts, label: string): HTMLElement => {
      const wrap = el('label', 'vs-opt');
      const box = el('input');
      box.type = 'checkbox';
      box.checked = runOpts[key];
      box.dataset.testid = `vs-run-opt-${key}`;
      box.addEventListener('change', () => {
        runOpts[key] = box.checked;
        localStorage.setItem(RUN_OPTS_KEY, JSON.stringify(runOpts));
      });
      wrap.append(box, el('span', '', label));
      return wrap;
    };

    function render(): void {
      const p = sessionProgress(s);
      const head = el('div', 'vs-run-head');
      const bar = el('span', 'vs-run-bar');
      const fill = el('span');
      fill.style.width = `${p.total ? (100 * p.done) / p.total : 100}%`;
      bar.append(fill);
      const pos = el('span', 'vs-run-pos', `${Math.min(p.done + 1, p.total)} / ${p.total}`);
      pos.dataset.testid = 'vs-run-pos';
      head.append(el('span', 'vs-run-title', `${s.label} · ${voice} · round ${s.round}`), pos, bar, button('✕ Close (Esc)', '', 'vs-run-close', close));
      const l = lineNow();
      box.dataset.lineId = l?.id ?? '';
      box.dataset.round = String(s.round);
      if (!l) {
        const redo = redoIds(s, (id) => marks.get(id)?.verdict === 'redo');
        const done = el('div', 'vs-run-done');
        done.dataset.testid = 'vs-run-done';
        done.append(
          el('h2', '', 'Section done 🎉'),
          el('p', '', `${p.total} lines · ${p.kept} accepted or kept · ${redo.length} to redo`),
        );
        const again = button('↻ Run it all again', 'vs-gold', 'vs-run-rerun', () => go(rerun(s, sectionLines(s.spec, sectionCtx()).map((x) => x.id), new Date())));
        const redoOnly = button(`↻ Just the ${redo.length} marked redo`, '', 'vs-run-rerun-redo', () => go(rerun(s, redo, new Date())));
        redoOnly.disabled = redo.length === 0;
        const row = el('div', 'vs-modal-row');
        row.append(again, redoOnly, button('Close', '', 'vs-run-finish', close));
        done.append(row);
        box.replaceChildren(head, done);
        return;
      }
      const st = takes.stateOf(l);
      const mark = marks.get(l.id);
      const out = s.outcomes[l.id];
      const status = el('div', 'vs-status');
      status.append(el('span', `vs-tag t-${st}`, STATE_LABEL[st]));
      if (audition(l)) status.append(el('span', 'vs-tag t-shipped', `${voice} clip`));
      if (mark?.verdict) status.append(el('span', `vs-tag t-${mark.verdict}`, mark.verdict === 'keep' ? '✓ keep' : '↻ redo'));
      if (out) status.append(el('span', 'vs-dim', `this run: ${out}`));
      const recording = recorder !== null && recLine?.id === l.id;
      const meter = el('div', `vs-meter${recording ? ' live' : ''}`);
      meter.append(meterFill, meterTime);
      if (!recording) meterTime.textContent = busy ? 'trimming…' : 'Mic level';
      const countEl = el('div', `vs-count${recording && count > 0 ? ' on' : ''}`, recording ? (count > 0 ? String(count) : 'Go') : '');
      countEl.dataset.testid = 'vs-run-count';
      const t = takes.takeFor(l);
      const rec = button(recording ? '■ Stop (Space)' : t ? '● Again (Space)' : '● Record (Space)', `vs-rec${recording ? ' live' : ''}`, 'vs-run-record', () => void record());
      rec.disabled = (busy && !recording) || !canRecordInto(voice);
      const accept = button('Accept & next ⏎', 'vs-next', 'vs-run-accept', () => void outcome('accepted', true));
      const keep = button('✓ Keep & next (K)', `vs-keep${mark?.verdict === 'keep' ? ' on' : ''}`, 'vs-run-keep', () => void outcome('kept', true));
      const redo = button('↻ Redo (R)', `vs-redo${mark?.verdict === 'redo' ? ' on' : ''}`, 'vs-run-redo-mark', () => void outcome('redo', false));
      const mine = button('▶ My take (P)', 'vs-play', 'vs-run-play', () => playMyTake(l));
      mine.disabled = !t;
      const ref = button('▶ Usual voice (V)', '', 'vs-run-ref', () => playCurrentVoice(l));
      const clip = audition(l) || (voice !== BASE_VOICE && shippedUrl(voice, l)) ? button(`▶ ${voice} clip (C)`, 'vs-play', 'vs-run-clip', () => playSetClip(l)) : null;
      const prev = button('← Back', '', 'vs-run-back', () => go(back(s, new Date())));
      prev.disabled = s.at === 0;
      const skip = button('Skip →', '', 'vs-run-skip', () => go(advance(s, new Date())));
      for (const b of [accept, keep, redo, prev, skip]) b.disabled = recording || busy || b.disabled;
      const grid = el('div', 'vs-run-grid');
      grid.append(rec, keep, accept, redo, mine, ref, ...(clip ? [clip] : []), prev, skip);
      const opts = el('div', 'vs-run-opts');
      opts.append(opt('ref', 'Play the usual voice first'), opt('countIn', 'Count in 3-2-1'), opt('playBack', 'Play my take back'));
      const keyRow = el('div', 'vs-keys');
      for (const [k, what] of [
        ['Space', 'record / stop'],
        ['Enter', 'accept & next'],
        ['K', 'keep & next'],
        ['R', 'redo'],
        ['P', 'my take'],
        ['V', 'usual voice'],
        ['← →', 'back / skip'],
        ['Esc', 'close'],
      ] as const) {
        const pair = el('span', 'vs-key');
        pair.append(el('kbd', '', k), document.createTextNode(` ${what}`));
        keyRow.append(pair);
      }
      const words = el('div', 'vs-run-words', l.text);
      words.dataset.testid = 'vs-run-words';
      bindField(note, 'note', l);
      const chips = wordChips(l);
      box.replaceChildren(head, el('div', 'vs-row-id', l.id), words, ...(chips ? [chips] : []), directionCard(l), status, countEl, meter, grid, note, opts, keyRow);
    }

    runner = {
      render,
      tookTake: (l, take) => {
        if (lineNow()?.id !== l.id) return;
        // A fresh take of a line marked redo: the redo is done.
        if (marks.get(l.id)?.verdict === 'redo') void saveMark(l, { verdict: undefined }).then(() => refreshLine(l));
        if (runOpts.playBack) playUrl(urlOf(take));
        render();
      },
      key: (e) => {
        if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return false;
        if (wordKey(e)) return true;
        const l = lineNow();
        switch (e.key) {
          case ' ':
            void record();
            return true;
          case 'Enter':
            if (l) void outcome('accepted', true);
            return true;
          case 'k':
          case 'K':
            if (l) void outcome('kept', true);
            return true;
          case 'r':
          case 'R':
            if (l) void outcome('redo', false);
            return true;
          case 'p':
          case 'P':
            if (l) playMyTake(l);
            return true;
          case 'v':
          case 'V':
            if (l) playCurrentVoice(l);
            return true;
          case 'c':
          case 'C':
            if (l) playSetClip(l);
            return true;
          case 'ArrowLeft':
            go(back(s, new Date()));
            return true;
          case 'ArrowRight':
            if (l) go(advance(s, new Date()));
            return true;
          case 'Escape':
            close();
            return true;
          default:
            return false;
        }
      },
    };
    render();
    cue();
  }

  // ── Keys ─────────────────────────────────────────────────────────────────
  document.addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement | null;
    const typing = !!t && (t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && (t as HTMLInputElement).type !== 'checkbox'));
    if (runner && !typing) {
      if (runner.key(e)) e.preventDefault();
      return;
    }
    if (document.querySelector('.vs-veil')) return;
    if (typing) {
      if (e.key === 'Escape' || (e.key === 'Enter' && t === search)) {
        e.preventDefault();
        t.blur();
      }
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
    if (wordKey(e)) {
      e.preventDefault();
      return;
    }
    const l = selected;
    switch (e.key) {
      case ' ':
        toggleRecording();
        break;
      case 'Enter':
        goNextUnrecorded();
        break;
      case 'p':
      case 'P':
        if (l) playMyTake(l);
        break;
      case 'v':
      case 'V':
        if (l) playCurrentVoice(l);
        break;
      case 'c':
      case 'C':
        if (l) playSetClip(l);
        break;
      case 'k':
      case 'K':
        toggleVerdict('keep');
        break;
      case 'r':
      case 'R':
        toggleVerdict('redo');
        break;
      case 'ArrowDown':
        step(1);
        break;
      case 'ArrowUp':
        step(-1);
        break;
      case '/':
        search.focus();
        break;
      default:
        return;
    }
    e.preventDefault();
  });
  // A tapped button must not keep the focus, or Space would press it again instead of recording.
  document.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button');
    if (b && (root.contains(b) || b.closest('.vs-run-veil'))) b.blur();
  });

  // ── Folder backup (Chrome / Edge) ────────────────────────────────────────
  /** Writes a voice set's takes (all, one, or none: 'manifest') and its manifest.json to the backup folder. */
  async function backupFiles(v: string, only?: TakeRecord | 'manifest'): Promise<void> {
    if (!backup || backupState !== 'on') return;
    const plan = planExport(LINES, takesOf(v), marksOf(v), v, new Date());
    const pick = (t: TakeRecord): boolean => only === undefined || (only !== 'manifest' && t.key === only.key);
    const files: { name: string; data: Blob | string }[] = plan.files.filter((f) => pick(f.take)).map((f) => ({ name: f.name, data: f.take.blob }));
    files.push({ name: 'manifest.json', data: `${JSON.stringify(plan.manifest, null, 2)}\n` });
    try {
      await backup.write(v, files);
    } catch (err) {
      backupState = 'failed';
      backupMsg = err instanceof Error ? err.message : String(err);
      renderSave();
    }
  }
  const backupTake = (v: string, t: TakeRecord): Promise<void> => backupFiles(v, t);
  const manifestTimers = new Map<string, number>();
  function scheduleManifest(v: string): void {
    if (!backup || backupState !== 'on') return;
    window.clearTimeout(manifestTimers.get(v));
    manifestTimers.set(v, window.setTimeout(() => void backupFiles(v, 'manifest'), 1500));
  }
  async function backupAll(): Promise<void> {
    const vs = [...new Set(records.map(voiceOf))];
    for (const v of vs) await backupFiles(v);
    if (backupState === 'on') toast(`Backed up ${records.length} takes to “${backup?.name ?? ''}”`);
  }
  async function pickBackup(): Promise<void> {
    const b = await FolderBackup.pick();
    if (!b) return;
    backup = b;
    backupState = (await b.allow()) ? 'on' : 'paused';
    renderSave();
    await backupAll();
  }
  async function allowBackup(): Promise<void> {
    if (!backup) return pickBackup();
    backupState = (await backup.allow()) ? 'on' : 'paused';
    renderSave();
    if (backupState === 'on') await backupAll();
  }
  if (folderBackupSupported()) {
    void FolderBackup.load().then(async (b) => {
      if (!b) return;
      backup = b;
      backupState = (await b.allowed()) ? 'on' : 'paused';
      renderSave();
    });
  }

  // ── The Sound Audit's clips → his founder takes ──────────────────────────
  function auditToBring() {
    return planAuditImport(auditClips, LINES, takesOf(FOUNDER)).filter((p) => p.action === 'add' || p.action === 'newer');
  }
  async function importAuditClips(): Promise<void> {
    if (recorder || busy) return toast('Finish the take first');
    const plan = planAuditImport(auditClips, LINES, takesOf(FOUNDER));
    const bring = auditToBring();
    if (!bring.length) return toast('Every Sound Audit clip is already in');
    busy = true;
    try {
      if (!actx) actx = new AudioContext();
      const made: TakeRecord[] = [];
      for (const p of bring) {
        if (!p.line) continue;
        const processed = await processTake(p.clip.blob, actx);
        const hash = textHash(p.line.text);
        const blob = processed?.blob ?? p.clip.blob;
        made.push({
          key: takeKey(p.line.id, hash, FOUNDER),
          voice: FOUNDER,
          id: p.line.id,
          hash,
          text: p.line.text,
          blob,
          mime: blob.type,
          ext: processed ? 'wav' : extFor(p.clip.mime || blob.type, p.clip.ext || 'webm'),
          durationMs: processed?.durationMs ?? p.clip.durationMs,
          recordedAt: p.clip.recordedAt,
          from: 'sound-audit',
        });
      }
      const idx = takesOf(FOUNDER);
      for (const t of made) {
        const old = idx.latestById.get(t.id);
        if (old) {
          forget(old.key);
          idx.remove(old.key);
        }
        idx.put(t);
        records = records.filter((r) => !(r.id === t.id && voiceOf(r) === FOUNDER));
        records.push(t);
      }
      await saving('The Sound Audit clips', async () => {
        if (!store) return;
        await store.putTakes(made);
        savedCount = await store.countTakes();
      });
      void backupFiles(FOUNDER);
      const kept = plan.filter((p) => p.action === 'have').length;
      const noLine = plan.filter((p) => p.action === 'no-line').length;
      toast(`Brought in ${made.length} Sound Audit clip${made.length === 1 ? '' : 's'} as founder takes${kept ? ` · ${kept} left (your studio take is newer)` : ''}${noLine ? ` · ${noLine} have no game line yet` : ''}`);
    } finally {
      busy = false;
    }
    renderVoices();
    renderGroups();
    renderList();
  }

  // ── Leaving: never with a take or a typed field unsaved ──────────────────
  window.addEventListener('beforeunload', (e) => {
    flushFields();
    if (recorder || busy || pendingSaves > 0 || unsaved.size > 0) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
  window.addEventListener('pagehide', () => {
    flushFields();
    for (const k of [...takeUrls.keys()]) forget(k);
  });
  (window as unknown as { __vsPending?: () => number }).__vsPending = () => pendingSaves + unsaved.size + (recorder || busy ? 1 : 0);

  renderGroups();
  renderList();
  if (group === PHONICS_GROUP) selectResume();
  void renderStorage();
  renderSave();
  root.dataset.ready = '1';
}

const CSS = `
#voice-studio { height: 100vh; height: 100dvh; display: flex; flex-direction: column; }
.vs-header { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 18px; padding: 10px 16px; background: linear-gradient(135deg, #1b2b4b, #243a63); border-bottom: 1.5px solid rgba(245,207,122,0.4); }
.vs-title h1 { margin: 0; font-size: 21px; color: #ffe7a8; }
.vs-sub { font-size: 12px; color: #b9cbea; }
.vs-totals { font-weight: 800; color: #ffd98e; font-size: 14px; }
.vs-storage { font-size: 12.5px; color: #b9cbea; }
.vs-save { flex-basis: 100%; display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; font-size: 13.5px; font-weight: 700; color: #cdeccd; background: rgba(76,175,80,0.12); border: 1.5px solid rgba(76,175,80,0.45); border-radius: 10px; padding: 5px 10px; }
.vs-save[data-state="saving"] { color: #ffe7a8; border-color: rgba(245,207,122,0.55); background: rgba(245,207,122,0.1); }
.vs-save.bad { color: #fff; background: #a3241c; border-color: #ff6b5e; font-size: 14.5px; animation: vs-save-pulse 1.4s ease-in-out infinite alternate; }
@keyframes vs-save-pulse { from { box-shadow: 0 0 0 0 rgba(255,107,94,0.5); } to { box-shadow: 0 0 0 6px rgba(255,107,94,0); } }
@media (prefers-reduced-motion: reduce) { .vs-save.bad { animation: none; } }
.vs-save-dot { width: 9px; height: 9px; border-radius: 50%; background: #66d17a; flex: none; }
.vs-save-backup { margin-left: auto; display: flex; gap: 8px; align-items: center; font-weight: 600; }
.vs-save-warn { color: #ffd4a0; }
.vs-db-error { max-width: 640px; margin: 48px auto; background: #3a1512; border: 2px solid #ff6b5e; border-radius: 16px; padding: 18px 22px; color: #fff; font-size: 16px; line-height: 1.45; }
.vs-db-error h2 { margin: 0 0 8px; color: #ffb4ab; }
.vs-db-error-strong { font-weight: 800; color: #ffe7a8; }
.vs-db-error-msg { display: block; font-size: 12.5px; color: #ffcfc9; margin: 6px 0 12px; word-break: break-word; }
.vs-start-at { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 6px 0 8px; }
.vs-audit { margin: 4px 0 8px; width: 100%; }
.vs-actions { margin-left: auto; display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.vs-btn { appearance: none; border: 1.5px solid #435e91; background: #24385e; color: #f4f8ff; min-height: 44px; padding: 8px 14px; border-radius: 10px; font-size: 14px; font-weight: 700; cursor: pointer; touch-action: manipulation; }
.vs-btn:hover:not(:disabled) { background: #314b7d; }
.vs-btn:disabled { opacity: 0.4; cursor: not-allowed; }
.vs-gold { background: #f5cf7a; color: #16233d; border-color: #fff2cc; }
.vs-gold:hover:not(:disabled) { background: #ffdd92; }
.vs-switch { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 12px; border-radius: 10px; background: rgba(0,0,0,0.22); cursor: pointer; font-weight: 700; font-size: 14px; position: relative; }
.vs-switch input { position: absolute; opacity: 0; width: 1px; height: 1px; }
.vs-knob { width: 44px; height: 26px; border-radius: 13px; background: #3a4d72; position: relative; transition: background 0.15s; flex: none; }
.vs-knob::after { content: ''; position: absolute; top: 3px; left: 3px; width: 20px; height: 20px; border-radius: 50%; background: #fff; transition: left 0.15s; }
.vs-switch input:checked + .vs-knob { background: #3fb36b; }
.vs-switch input:checked + .vs-knob::after { left: 21px; }
.vs-switch input:focus-visible + .vs-knob { outline: 2px solid #ffe7a8; }
.vs-main { flex: 1; min-height: 0; display: grid; grid-template-columns: 210px minmax(0, 1fr) minmax(380px, 470px); }
.vs-groups { overflow-y: auto; padding: 10px 8px; border-right: 1px solid #24365a; display: flex; flex-direction: column; gap: 4px; }
.vs-group { appearance: none; text-align: left; border: 1px solid transparent; background: transparent; color: #dce7fb; border-radius: 9px; padding: 8px 10px 9px; min-height: 44px; cursor: pointer; display: grid; grid-template-columns: 1fr auto; gap: 4px 6px; font-size: 14px; touch-action: manipulation; flex: none; }
.vs-group:hover { background: #1a2945; }
.vs-group.on { background: #263c66; border-color: #f5cf7a; }
.vs-group-name { font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.vs-group-count { font-size: 12.5px; color: #ffd98e; font-variant-numeric: tabular-nums; }
.vs-group-bar { grid-column: 1 / -1; height: 6px; border-radius: 3px; background: #22324f; overflow: hidden; display: flex; }
.vs-group-bar span { display: block; height: 100%; }
.vs-bar-kept { background: #4cd97b; }
.vs-bar-rec { background: rgba(76,217,123,0.38); }
.vs-groups-head { font-size: 11.5px; font-weight: 800; color: #9fb4db; text-transform: uppercase; letter-spacing: 0.04em; padding: 2px 6px 4px; }
.vs-group-main { background: rgba(245,207,122,0.08); }
.vs-group-main .vs-group-name { color: #ffe7a8; }
.vs-voice { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.vs-voice-label { font-size: 12px; color: #b9cbea; font-weight: 700; }
.vs-voice-select { min-height: 44px; border-radius: 10px; border: 1.5px solid #f5cf7a; background: #0d1626; color: #ffe7a8; font-size: 15px; font-weight: 800; padding: 0 10px; max-width: 300px; }
.vs-run { background: #3fb36b; border-color: #a6f0c3; color: #08200f; }
.vs-run:hover:not(:disabled) { background: #55c87f; }
.vs-list-head { position: sticky; top: 0; z-index: 1; background: #101a2c; color: #ffd98e; font-weight: 800; font-size: 13px; text-transform: uppercase; letter-spacing: 0.04em; padding: 10px 10px 6px; border-bottom: 1px solid #24365a; }
.vs-list-note { font-size: 12.5px; color: #ffd4a0; padding: 4px 10px 6px; }
.t-uh { background: rgba(255,107,120,0.25); color: #ffc4ca; }
.t-noclip { background: rgba(245,176,65,0.2); color: #ffd080; }
.t-shipped { background: rgba(93,173,226,0.22); color: #bfe4ff; }
.vs-crumb-voice { margin-left: auto; font-weight: 800; color: #a6f0c3; }
.vs-direction { background: #15233d; border: 1.5px solid #2f4a78; border-radius: 12px; padding: 10px 12px; display: flex; flex-direction: column; gap: 6px; }
.vs-direction-say { font-size: 15px; line-height: 1.4; color: #fff4d6; }
.vs-direction-mine { font-size: 15px; line-height: 1.4; color: #b8f0c4; font-weight: 700; }
.vs-my-direction { font-size: 14px; padding: 6px 9px; }
.vs-tag.t-audit { background: rgba(123,104,238,0.22); color: #d9d2ff; }
.vs-direction-meta { display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 13px; color: #b9cbea; }
.vs-flag { font-size: 13px; color: #ffd4a0; background: rgba(245,176,65,0.12); border-left: 3px solid #f5b041; padding: 5px 8px; border-radius: 4px; }
.vs-pill-run { margin-left: auto; background: #3fb36b; color: #08200f; border-color: #a6f0c3; }
.vs-picker { max-width: 980px; width: calc(100vw - 48px); max-height: calc(100vh - 48px); overflow-y: auto; }
.vs-pick-group { margin-top: 14px; display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.vs-pick-group h3 { width: 100%; margin: 0 0 2px; font-size: 14px; color: #ffd98e; text-transform: uppercase; letter-spacing: 0.04em; }
.vs-pick { display: inline-flex; gap: 10px; align-items: center; }
.vs-pick-count { font-size: 12.5px; color: #ffd98e; font-variant-numeric: tabular-nums; }
.vs-pick-run { width: 100%; display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding: 6px 8px; border-radius: 10px; background: #14213a; }
.vs-pick-run .vs-pick-name { font-weight: 800; margin-right: auto; }
.vs-run-veil { position: fixed; inset: 0; background: rgba(5,10,20,0.86); z-index: 40; display: flex; align-items: center; justify-content: center; }
.vs-run-box { width: min(920px, calc(100vw - 32px)); max-height: calc(100vh - 32px); overflow-y: auto; background: #0e1829; border: 1.5px solid #f5cf7a; border-radius: 18px; padding: 16px 20px; display: flex; flex-direction: column; gap: 12px; box-shadow: 0 20px 60px rgba(0,0,0,0.6); }
.vs-run-head { display: grid; grid-template-columns: 1fr auto auto; gap: 6px 12px; align-items: center; }
.vs-run-title { font-weight: 800; color: #ffe7a8; }
.vs-run-pos { font-weight: 800; color: #ffd98e; font-variant-numeric: tabular-nums; }
.vs-run-bar { grid-column: 1 / -1; grid-row: 2; height: 6px; border-radius: 3px; background: #22324f; overflow: hidden; }
.vs-run-bar span { display: block; height: 100%; background: #4cd97b; }
.vs-run-words { font-size: 40px; line-height: 1.2; font-weight: 800; color: #fff8e6; overflow-wrap: anywhere; }
.vs-run-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
.vs-run-grid .vs-btn { min-height: 60px; font-size: 16px; border-radius: 13px; }
.vs-run-grid .vs-rec { grid-column: 1 / -1; min-height: 80px; font-size: 21px; background: #7a2232; border-color: #ff6b78; color: #fff0f2; }
.vs-run-grid .vs-rec.live { background: #e82c3f; border-color: #fff; animation: vsPulse 1s infinite; }
.vs-run-grid .vs-next { background: #f5cf7a; color: #16233d; border-color: #fff2cc; }
.vs-run-grid .vs-keep { background: #266b41; border-color: #58d68d; }
.vs-run-grid .vs-redo.on { background: #7f222e; border-color: #ff6b78; }
.vs-run-grid .vs-play { background: #2c5b43; border-color: #54b884; }
.vs-run-opts { display: flex; flex-wrap: wrap; gap: 4px 18px; }
.vs-count { height: 0; overflow: visible; text-align: center; font-size: 0; }
.vs-count.on { height: auto; font-size: 54px; font-weight: 900; color: #ffe7a8; }
.vs-run-done { text-align: center; padding: 20px 0; }
.vs-run-done .vs-modal-row { justify-content: center; }
.vs-listcol { display: flex; flex-direction: column; min-height: 0; padding: 10px 12px 0; gap: 8px; }
.vs-search { width: 100%; box-sizing: border-box; min-height: 46px; border-radius: 11px; border: 1.5px solid #39517f; background: #0d1626; color: #f3efe4; padding: 0 14px; font-size: 16px; }
.vs-pills { display: flex; flex-wrap: wrap; gap: 6px; }
.vs-pill { appearance: none; border: 1px solid #3c5482; background: #172540; color: #c9d9f5; min-height: 40px; padding: 0 13px; border-radius: 999px; font-size: 13px; font-weight: 700; cursor: pointer; touch-action: manipulation; }
.vs-pill.on { background: #5dade2; color: #0e1a2e; border-color: #aee0ff; }
.vs-list { flex: 1; min-height: 0; overflow-y: auto; padding-bottom: 20px; }
.vs-row { display: grid; grid-template-columns: 12px 1fr auto; align-items: center; gap: 10px; padding: 9px 10px; min-height: 52px; box-sizing: border-box; border-radius: 10px; border: 1.5px solid transparent; cursor: pointer; content-visibility: auto; contain-intrinsic-size: auto 52px; }
.vs-row:hover { background: #172440; }
.vs-row.sel { background: #22375e; border-color: #f5cf7a; }
.vs-dot { width: 10px; height: 10px; border-radius: 50%; background: #3b4e74; }
.st-recorded .vs-dot, .st-shared .vs-dot { background: #4cd97b; }
.st-stale .vs-dot { background: #f5b041; }
.st-device .vs-dot { background: transparent; border: 2px dashed #6f86b3; width: 6px; height: 6px; }
.v-redo .vs-dot { background: #ff6b78; }
.vs-row-body { display: flex; flex-direction: column; min-width: 0; }
.vs-row-text { font-size: 15px; line-height: 1.3; color: #f6f1e4; }
.st-device .vs-row-text { color: #9fb0cf; }
.vs-row-id { font-size: 11.5px; color: #8ea4cb; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.vs-row-tags { display: flex; gap: 4px; flex-wrap: wrap; justify-content: flex-end; }
.vs-tag { display: inline-block; padding: 2px 8px; border-radius: 6px; font-size: 11.5px; font-weight: 800; white-space: nowrap; }
.t-recorded, .t-shared { background: rgba(76,217,123,0.18); color: #86f0aa; }
.t-stale { background: rgba(245,176,65,0.2); color: #ffd080; }
.t-device { background: rgba(111,134,179,0.22); color: #b8c7e6; }
.t-none { background: rgba(255,255,255,0.08); color: #c9d5ea; }
.t-keep { background: rgba(76,217,123,0.28); color: #d9ffe6; }
.t-redo { background: rgba(255,107,120,0.25); color: #ffc4ca; }
.t-note { background: transparent; }
.vs-empty { color: #8ea4cb; padding: 16px; }
.vs-deck { border-left: 1px solid #24365a; padding: 14px 16px; overflow-y: auto; display: flex; flex-direction: column; gap: 12px; background: #0e1829; }
.vs-crumbs { display: flex; gap: 8px; align-items: center; font-size: 12.5px; color: #9fb4db; }
.vs-crumb-file { font-weight: 800; color: #ffd98e; text-transform: uppercase; letter-spacing: 0.04em; }
.vs-crumbs code { font-size: 12px; color: #b9cbea; overflow-wrap: anywhere; }
.vs-words { font-size: 26px; line-height: 1.3; font-weight: 700; color: #fff8e6; overflow-wrap: anywhere; }
.vs-status { display: flex; flex-wrap: wrap; gap: 6px 10px; align-items: center; }
.vs-chips { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.vs-chips-tip { width: 100%; color: #9fb4db; font-size: 13px; }
.vs-chips.live .vs-chips-tip { color: #ffd98e; }
.vs-chip { font-size: 18px; min-height: 48px; padding: 8px 16px; border-radius: 999px; }
.vs-chips.live .vs-chip { border-color: #ffd98e; background: #3a3320; }
.vs-chip:disabled { opacity: 0.75; cursor: default; }
.vs-chip.on, .vs-chips.live .vs-chip.on { background: #2f6b46; border-color: #6fdc8c; color: #eafff0; }
.vs-dim { color: #9fb4db; font-size: 13px; }
.vs-stale { width: 100%; font-size: 13px; color: #ffd4a0; background: rgba(245,176,65,0.12); border-left: 3px solid #f5b041; padding: 6px 9px; border-radius: 4px; }
.vs-meter { position: relative; height: 34px; border-radius: 10px; background: #18243b; border: 1.5px solid #2c4168; overflow: hidden; flex: none; }
.vs-meter.live { border-color: #ff4757; }
.vs-meter-fill { position: absolute; inset: 0 auto 0 0; width: 0; background: linear-gradient(90deg, #3fb36b, #c8e35a 70%, #ffb347); transition: width 0.05s linear; }
.vs-meter-fill.hot { background: #ff4757; }
.vs-meter-time { position: absolute; right: 10px; top: 50%; transform: translateY(-50%); font-size: 13px; font-weight: 800; color: #e8f0ff; font-variant-numeric: tabular-nums; }
.vs-deck-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.vs-deck-grid .vs-btn { min-height: 64px; font-size: 16px; border-radius: 13px; }
.vs-deck-grid .vs-rec { grid-column: 1 / -1; min-height: 84px; font-size: 21px; background: #7a2232; border-color: #ff6b78; color: #fff0f2; }
.vs-deck-grid .vs-rec:hover:not(:disabled) { background: #93293c; }
.vs-deck-grid .vs-rec.live { background: #e82c3f; border-color: #fff; animation: vsPulse 1s infinite; }
.vs-deck-grid .vs-play { background: #2c5b43; border-color: #54b884; }
.vs-deck-grid .vs-play:hover:not(:disabled) { background: #377355; }
.vs-deck-grid .vs-keep.on { background: #266b41; border-color: #58d68d; }
.vs-deck-grid .vs-redo.on { background: #7f222e; border-color: #ff6b78; }
.vs-deck-grid .vs-next { grid-column: 1 / -1; background: #f5cf7a; color: #16233d; border-color: #fff2cc; }
.vs-deck-grid .vs-next:hover:not(:disabled) { background: #ffdd92; }
.vs-slot { grid-column: 1 / -1; margin: 0; font-size: 14px; color: #c9d5ea; background: rgba(111,134,179,0.16); border-left: 3px solid #6f86b3; padding: 8px 10px; border-radius: 4px; }
.vs-note { width: 100%; box-sizing: border-box; background: #121c30; border: 1.5px solid #304773; color: #eaf2ff; border-radius: 10px; padding: 9px 11px; font-size: 15px; font-family: inherit; resize: vertical; flex: none; }
.vs-opt { display: flex; gap: 8px; align-items: center; font-size: 14px; color: #c9d5ea; min-height: 36px; cursor: pointer; }
.vs-opt input { width: 20px; height: 20px; }
.vs-keys { font-size: 12px; color: #8ea4cb; line-height: 2.1; display: flex; flex-wrap: wrap; gap: 0 12px; }
.vs-key { white-space: nowrap; }
.vs-keys kbd { display: inline-block; min-width: 18px; text-align: center; padding: 0 6px; margin-right: 3px; border-radius: 5px; border: 1px solid #3c5482; background: #172540; color: #e8f0ff; font-family: inherit; font-weight: 700; }
.vs-veil { position: fixed; inset: 0; background: rgba(5,10,20,0.72); display: flex; align-items: center; justify-content: center; z-index: 50; }
.vs-modal { max-width: 520px; margin: 16px; background: #1a2742; border: 1.5px solid #f5cf7a; border-radius: 16px; padding: 20px 22px; box-shadow: 0 20px 50px rgba(0,0,0,0.5); }
.vs-modal h2 { margin: 0 0 10px; color: #ffe7a8; }
.vs-modal p { font-size: 15px; line-height: 1.45; }
.vs-modal-row { display: flex; gap: 10px; justify-content: flex-end; margin-top: 14px; }
.vs-modal-row .vs-btn { min-height: 56px; padding: 0 22px; font-size: 16px; }
.vs-toast { position: fixed; bottom: 18px; left: 50%; transform: translateX(-50%); background: #f5cf7a; color: #16233d; font-weight: 800; font-size: 14px; padding: 11px 18px; border-radius: 11px; box-shadow: 0 8px 24px rgba(0,0,0,0.45); opacity: 0; pointer-events: none; transition: opacity 0.18s; z-index: 60; }
.vs-toast.on { opacity: 1; }
@keyframes vsPulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.72; } }
@media (max-width: 1240px) {
  .vs-main { grid-template-columns: 170px minmax(0, 1fr) 400px; }
  .vs-words { font-size: 23px; }
}
`;
