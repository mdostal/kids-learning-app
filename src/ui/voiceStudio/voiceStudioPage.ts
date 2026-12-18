/**
 * The founder's Voice Studio (`?voiceStudio=1`, dev/preview only, never on the kid hosts or in the
 * store app: src/main.ts gates it with `isDevMapAllowed()` and lazy-loads it, so it adds nothing to
 * the child's startup bundle).
 *
 * Every spoken line, grouped by lines file. Per line: hear the current voice, record a take (live
 * mic level; the silence at both ends is trimmed), play it, re-record, delete, mark keep or redo,
 * add a note. Takes are kept in this browser's IndexedDB (voiceStudioStore.ts) and can be heard in the
 * game ("Hear my takes in the game"), exported as a zip for tools/voice/import-takes.mjs, and the
 * redo list exported as markdown. Nothing is uploaded anywhere.
 *
 * Keys: Space record/stop, Enter next unrecorded, P play my take, V current voice, K keep,
 * R redo, ↑/↓ previous/next line, / search.
 */
import { LINES, VOICE_LAYERS } from '../../content';
import { GUIDE_VOICE_PROFILE, type Line } from '../../core/lines';
import { textHash, withVoicePacks } from '../../core/voicePack';
import {
  encodeWav,
  formatBytes,
  groupCounts,
  HEAR_TAKES_KEY,
  lineFile,
  matchesFilter,
  matchesSearch,
  nextUnrecorded,
  planExport,
  redoMarkdown,
  speechBounds,
  STUDIO_FILTERS,
  takeKey,
  TakeIndex,
  type LineMark,
  type StudioFilter,
  type TakeRecord,
  type TakeState,
  type TakeVerdict,
} from '../../core/voiceStudio';
import { zipParts, type ZipEntry } from '../../core/zip';
import { TakeStore } from './voiceStudioStore';

const MIC_EXPLAINED_KEY = 'kla.voiceStudio.micExplained.v1';
const AUTOPLAY_KEY = 'kla.voiceStudio.autoplay.v1';
/** Takes are kept as 32 kHz mono WAV: clear for speech (sibilants up to 16 kHz), two thirds the size of 48 kHz. */
const TAKE_RATE = 32000;
const EXPORT_VOICE = 'founder';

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
  ['V', 'current voice'],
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
async function processTake(raw: Blob, ctx: BaseAudioContext): Promise<{ blob: Blob; durationMs: number; trimmedMs: number } | null> {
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
    };
  } catch {
    return null;
  }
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

  const store = await TakeStore.open();
  const takes = new TakeIndex(store ? await store.allTakes() : []);
  const marks = new Map<string, LineMark>((store ? await store.allMarks() : []).map((m) => [m.id, m]));
  const voiced = withVoicePacks(LINES, VOICE_LAYERS);
  const all: Line[] = [...LINES.values()].sort((a, b) => lineFile(a.id).localeCompare(lineFile(b.id)));

  let group: string | null = null;
  let filter: StudioFilter = 'all';
  let query = '';
  let visible: Line[] = [];
  let selected: Line | null = null;
  let autoplay = localStorage.getItem(AUTOPLAY_KEY) === '1';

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
  const playCurrentVoice = (line: Line): void => {
    const v = voiced.get(line.id) ?? line;
    if (v.audio) return playUrl(v.audio);
    stopSound();
    if (!('speechSynthesis' in window)) return toast('This browser has no speech');
    const u = new SpeechSynthesisUtterance(line.text.replace(/\{(\w+)\}/g, 'Sam'));
    u.rate = GUIDE_VOICE_PROFILE.rate;
    u.pitch = GUIDE_VOICE_PROFILE.pitch;
    u.lang = GUIDE_VOICE_PROFILE.lang ?? 'en-US';
    window.speechSynthesis.speak(u);
  };
  const playMyTake = (line: Line): void => {
    const t = takes.takeFor(line) ?? (takes.stateOf(line) === 'stale' ? takes.latestById.get(line.id) : null);
    if (!t) return toast('No take yet: press Space to record');
    playUrl(urlOf(t));
  };
  const currentVoiceName = (line: Line): string => {
    if (line.text.includes('{')) return 'device speech';
    const audio = voiced.get(line.id)?.audio;
    if (!audio) return 'device speech';
    if (LINES.get(line.id)?.audio) return 'its own recording';
    const layer = VOICE_LAYERS.find((l) => audio.startsWith(l.dir));
    return layer ? (layer.voice === 'leda' ? 'Leda' : `${layer.voice} pack`) : 'recording';
  };

  // ── Header ───────────────────────────────────────────────────────────────
  const header = el('header', 'vs-header');
  const title = el('div', 'vs-title');
  title.append(el('h1', '', '🎙 Voice Studio'), el('span', 'vs-sub', 'Ramble Hollow · takes stay on this device'));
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
    hearWrap,
    button('⬇ Export takes (.zip)', 'vs-gold', 'vs-export', () => void exportZip(), 'Every take plus manifest.json, for tools/voice/import-takes.mjs'),
    button('⬇ Redo list (.md)', '', 'vs-export-redo', () => exportRedo()),
    button('🔊 Sound audit', '', 'vs-sound-audit', () => window.location.assign(studioUrl({ voiceStudio: null, soundAudit: '1' }))),
    button('▶ Open the game', '', 'vs-open-game', () => window.location.assign(studioUrl({ voiceStudio: null }))),
  );
  header.append(title, totals, storage, actions);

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
  if (!store) toast('This browser will not keep takes (no IndexedDB): they last until you close the tab');

  // ── Counts, groups, filters ──────────────────────────────────────────────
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

  function renderGroups(): void {
    const counts = groupCounts(LINES, takes);
    const sum = counts.reduce((a, g) => ({ total: a.total + g.total, recorded: a.recorded + g.recorded, device: a.device + g.device }), { total: 0, recorded: 0, device: 0 });
    totals.textContent = `${sum.recorded.toLocaleString()} / ${sum.total.toLocaleString()} lines recorded · ${sum.device} spoken by the device`;
    groupsCol.replaceChildren();
    const item = (file: string | null, label: string, rec: number, total: number): void => {
      const b = el('button', `vs-group${group === file ? ' on' : ''}`);
      b.type = 'button';
      b.dataset.group = file ?? '*';
      const fill = el('span');
      fill.style.width = `${total ? (100 * rec) / total : 0}%`;
      const bar = el('span', 'vs-group-bar');
      bar.append(fill);
      b.append(el('span', 'vs-group-name', label), el('span', 'vs-group-count', `${rec}/${total}`), bar);
      b.title = `${label}: ${rec} of ${total} recorded`;
      b.addEventListener('click', () => {
        group = file;
        renderGroups();
        renderList();
      });
      groupsCol.append(b);
    };
    item(null, 'All lines', sum.recorded, sum.total);
    for (const g of counts) item(g.file, g.file, g.recorded, g.total);
  }

  const inScope = (l: Line): boolean => (group === null || lineFile(l.id) === group) && matchesSearch(query, l);

  function renderPills(): void {
    pills.replaceChildren();
    const scoped = all.filter(inScope);
    for (const f of STUDIO_FILTERS) {
      const n = scoped.filter((l) => matchesFilter(f, takes.stateOf(l), marks.get(l.id))).length;
      const b = el('button', `vs-pill${filter === f ? ' on' : ''}`, `${FILTER_LABEL[f]} ${n}`);
      b.type = 'button';
      b.dataset.filter = f;
      b.addEventListener('click', () => {
        filter = f;
        renderList();
      });
      pills.append(b);
    }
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
    if (s !== 'none') tags.append(el('span', `vs-tag t-${s}`, STATE_LABEL[s]));
    if (m?.verdict) tags.append(el('span', `vs-tag t-${m.verdict}`, m.verdict === 'keep' ? '✓ keep' : '↻ redo'));
    if (m?.note?.trim()) tags.append(el('span', 'vs-tag t-note', '📝'));
    row.replaceChildren(el('span', 'vs-dot'), body, tags);
  }
  function renderList(): void {
    renderPills();
    visible = all.filter((l) => inScope(l) && matchesFilter(filter, takes.stateOf(l), marks.get(l.id)));
    rows.clear();
    const frag = document.createDocumentFragment();
    for (const l of visible) {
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
    renderGroups();
    renderPills();
    renderDeck();
    void renderStorage();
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
  async function saveMark(l: Line, change: Partial<LineMark>): Promise<void> {
    const m: LineMark = { ...(marks.get(l.id) ?? { id: l.id }), ...change, updatedAt: new Date().toISOString() };
    if (!m.verdict && !m.note?.trim()) marks.delete(l.id);
    else marks.set(l.id, m);
    await store?.putMark(m);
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

  async function startRecording(): Promise<void> {
    const l = selected;
    if (!l || recorder || busy) return;
    if (l.text.includes('{')) return toast('This line says the child’s name, so the device speaks it');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') return toast('This browser cannot record (no MediaRecorder or mic access)');
    if (!(await explainMicOnce())) return;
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
      rec.onstop = () => void finishTake(l, new Blob(chunks, { type: rec.mimeType || mime || 'audio/webm' }), ext);
      recorder = rec;
      recLine = l;
      recStart = performance.now();
      rec.start();
      cancelAnimationFrame(meterRaf);
      meterLoop();
      busy = false;
      renderDeck();
    } catch (err) {
      busy = false;
      toast(`Mic: ${err instanceof Error ? err.message : 'not allowed'}`);
    }
  }

  function stopRecording(): void {
    if (!recorder) return;
    busy = true;
    recorder.stop();
    recorder = null;
    renderDeck();
  }

  async function finishTake(l: Line, raw: Blob, ext: string): Promise<void> {
    const rawMs = performance.now() - recStart;
    recLine = null;
    try {
      if (rawMs < 350 || raw.size === 0) {
        toast('Too short: not saved');
        return;
      }
      const processed = actx ? await processTake(raw, actx) : null;
      const hash = textHash(l.text);
      const blob = processed?.blob ?? raw;
      const take: TakeRecord = {
        key: takeKey(l.id, hash),
        id: l.id,
        hash,
        text: l.text,
        blob,
        mime: blob.type,
        ext: processed ? 'wav' : extFor(raw.type, ext),
        durationMs: processed?.durationMs ?? Math.round(rawMs),
        recordedAt: new Date().toISOString(),
      };
      const old = takes.latestById.get(l.id);
      if (old) {
        forget(old.key);
        takes.remove(old.key);
      }
      takes.put(take);
      try {
        await store?.putTake(take);
      } catch (err) {
        toast(`Not saved on the device: ${err instanceof Error ? err.message : 'storage full?'}`);
      }
      toast(processed ? `Saved ${(take.durationMs / 1000).toFixed(1)} s (trimmed ${(processed.trimmedMs / 1000).toFixed(1)} s of silence)` : `Saved ${(take.durationMs / 1000).toFixed(1)} s (could not trim)`);
      refreshLine(l);
      if (autoplay && selected?.id === l.id) playUrl(urlOf(take));
    } finally {
      busy = false;
      cancelAnimationFrame(meterRaf);
      meterFill.style.width = '0%';
      renderDeck();
    }
  }

  function toggleRecording(): void {
    if (recorder) stopRecording();
    else void startRecording();
  }

  async function deleteTake(l: Line): Promise<void> {
    const t = takes.byKey.get(takeKey(l.id, textHash(l.text))) ?? takes.latestById.get(l.id);
    if (!t) return;
    takes.remove(t.key);
    forget(t.key);
    await store?.deleteTake(t.key);
    toast('Take deleted');
    refreshLine(l);
  }

  // ── The deck (the selected line) ─────────────────────────────────────────
  const note = el('textarea', 'vs-note');
  note.placeholder = 'Note (how to say it, what to fix…)';
  note.dataset.testid = 'vs-note';
  note.rows = 3;
  let noteTimer = 0;
  note.addEventListener('input', () => {
    const l = selected;
    if (!l) return;
    window.clearTimeout(noteTimer);
    const value = note.value;
    noteTimer = window.setTimeout(() => {
      void saveMark(l, { note: value }).then(() => {
        const row = rows.get(l.id);
        if (row) fillRow(row, l);
      });
    }, 300);
  });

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

  function renderDeck(): void {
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
    crumbs.append(el('span', 'vs-crumb-file', lineFile(l.id)), el('code', '', l.id));
    const words = el('div', 'vs-words', l.text);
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
    const playVoice = button(`▶ ${voiceName === 'Leda' ? 'Leda' : 'Current voice'} (V)`, '', 'vs-play-voice', () => playCurrentVoice(l));
    const del = button('🗑 Delete take', 'vs-del', 'vs-delete', () => void deleteTake(l));
    del.disabled = !takes.latestById.get(l.id) || recording;
    const keep = button('✓ Keep (K)', `vs-keep${m?.verdict === 'keep' ? ' on' : ''}`, 'vs-keep', () => toggleVerdict('keep'));
    const redo = button('↻ Redo (R)', `vs-redo${m?.verdict === 'redo' ? ' on' : ''}`, 'vs-redo', () => toggleVerdict('redo'));
    const next = button('Next unrecorded ⏎', 'vs-next', 'vs-next', goNextUnrecorded);

    const grid = el('div', 'vs-deck-grid');
    grid.append(rec, playTake, playVoice, keep, redo, del, next);
    if (slot) grid.prepend(el('p', 'vs-slot', 'This line says the child’s name, so the device always speaks it. It cannot be recorded.'));
    if (document.activeElement !== note) note.value = m?.note ?? '';
    deck.replaceChildren(crumbs, words, status, meter, grid, note, opts, keys);
  }

  // ── Export ───────────────────────────────────────────────────────────────
  async function exportZip(): Promise<void> {
    const now = new Date();
    const plan = planExport(LINES, takes, marks, EXPORT_VOICE, now);
    if (plan.files.length === 0) return toast('No takes to export yet');
    const entries: ZipEntry[] = [];
    for (const f of plan.files) entries.push({ name: f.name, data: new Uint8Array(await f.take.blob.arrayBuffer()), date: new Date(f.take.recordedAt) });
    entries.push({ name: 'manifest.json', data: new TextEncoder().encode(`${JSON.stringify(plan.manifest, null, 2)}\n`), date: now });
    const parts = zipParts(entries, now);
    download(`ramble-hollow-takes-${stamp(now)}.zip`, new Blob(parts.map((p) => p.buffer as ArrayBuffer), { type: 'application/zip' }));
    toast(`Exported ${plan.files.length} takes for ${plan.manifest.lines.length} lines`);
  }
  function exportRedo(): void {
    const now = new Date();
    download(`ramble-hollow-redo-${stamp(now)}.md`, new Blob([redoMarkdown(LINES, marks, now)], { type: 'text/markdown' }));
  }

  // ── Keys ─────────────────────────────────────────────────────────────────
  document.addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement | null;
    const typing = !!t && (t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && (t as HTMLInputElement).type !== 'checkbox'));
    if (document.querySelector('.vs-veil')) return;
    if (typing) {
      if (e.key === 'Escape' || (e.key === 'Enter' && t === search)) {
        e.preventDefault();
        t.blur();
      }
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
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
  root.addEventListener('click', (e) => {
    (e.target as HTMLElement).closest('button')?.blur();
  });

  renderGroups();
  renderList();
  void renderStorage();
  root.dataset.ready = '1';
}

const CSS = `
#voice-studio { height: 100vh; height: 100dvh; display: flex; flex-direction: column; }
.vs-header { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 18px; padding: 10px 16px; background: linear-gradient(135deg, #1b2b4b, #243a63); border-bottom: 1.5px solid rgba(245,207,122,0.4); }
.vs-title h1 { margin: 0; font-size: 21px; color: #ffe7a8; }
.vs-sub { font-size: 12px; color: #b9cbea; }
.vs-totals { font-weight: 800; color: #ffd98e; font-size: 14px; }
.vs-storage { font-size: 12.5px; color: #b9cbea; }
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
.vs-group-bar { grid-column: 1 / -1; height: 4px; border-radius: 2px; background: #22324f; overflow: hidden; }
.vs-group-bar span { display: block; height: 100%; background: #4cd97b; }
.vs-listcol { display: flex; flex-direction: column; min-height: 0; padding: 10px 12px 0; gap: 8px; }
.vs-search { width: 100%; box-sizing: border-box; min-height: 46px; border-radius: 11px; border: 1.5px solid #39517f; background: #0d1626; color: #f3efe4; padding: 0 14px; font-size: 16px; }
.vs-pills { display: flex; flex-wrap: wrap; gap: 6px; }
.vs-pill { appearance: none; border: 1px solid #3c5482; background: #172540; color: #c9d9f5; min-height: 40px; padding: 0 13px; border-radius: 999px; font-size: 13px; font-weight: 700; cursor: pointer; touch-action: manipulation; }
.vs-pill.on { background: #5dade2; color: #0e1a2e; border-color: #aee0ff; }
.vs-list { flex: 1; min-height: 0; overflow-y: auto; padding-bottom: 20px; }
.vs-row { display: grid; grid-template-columns: 12px 1fr auto; align-items: center; gap: 10px; padding: 9px 10px; min-height: 52px; box-sizing: border-box; border-radius: 10px; border: 1.5px solid transparent; cursor: pointer; }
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
