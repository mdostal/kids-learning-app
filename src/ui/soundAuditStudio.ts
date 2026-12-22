/**
 * Dev/preview-only Interactive Sound Audit & Phoneme Recording Studio (?soundAudit=1).
 *
 * Lazy-loaded from src/main.ts BEFORE Phaser boots so it adds 0 KB to the normal
 * child startup bundle. Lets the founder audition every phoneme, synthesized SFX,
 * foley sound, friend voice, musical toy, and background music loop, record crisp
 * custom phoneme voice clips via MediaRecorder, and export a structured Keep /
 * Soften / Replace report.
 */
import LEDA from '../../content/voice/leda.json';
import SOUND_AUDIT from '../../content/sound-audit/phonemes.json';
import RETAKES from '../../content/sound-audit/retakes.json';
import { LINES, VOICE_LAYERS } from '../content';
import { SOUNDS, UNITS, type PhonicsSound } from '../core/activities/letters/phonemeLadder';
import { foleyTones, toyNote, toyRun, type ToyFoley, type ToyVoice } from '../core/lantern/foleyToys';
import { CHARACTER_VOICES } from '../core/lantern/voices';
import { MUSIC_FILES, MUSIC_VOLUME, type Track } from '../core/music';
import { ALTERNATE_PHONEMES, getPhoneticGuide, type PhoneticGuideEntry } from '../core/phoneticGuide';
import { createBrowserSoundGate, Tones, type Tone } from '../core/sound';
import { barNote, drumHit, PENTA, SOUND_IDS, SOUND_THINGS, tuneMs } from '../core/tune';
import { withVoicePack, withVoicePacks } from '../core/voicePack';
import { zipParts, type ZipEntry } from '../core/zip';
import { askToKeepStorage, ClipStore } from './soundAuditClipStore';

type Verdict = 'keep' | 'soften' | 'replace';
type VoicePackChoice = 'leda' | 'mine' | 'both';
type TabId = 'phonemes' | 'sfx' | 'music' | 'export';

interface AuditEntry {
  verdict?: Verdict;
  voiceChoice?: VoicePackChoice;
  note?: string;
}

interface RecordedClip {
  id: string;
  blob: Blob;
  url: string;
  mime: string;
  ext: string;
  durationMs: number;
  recordedAt: string;
}

const STORAGE_KEY = 'kla.soundAudit.v1';

/** Stop consonants / affricates whose current TTS text adds an unwanted trailing schwa ("uh"/"ah"). */
const SCHWA_FLAGGED = new Set(['b', 'c', 'd', 'g', 'h', 'j', 'k', 'p', 'q', 'qu', 't', 'w', 'y', 'ch']);

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Render bracketed example words like "[a]pple" with the target grapheme highlighted. */
function formatExampleWord(raw: string): string {
  return escapeHtml(raw).replace(/\[([^\]]+)\]/g, '<strong class="sa-ex-hi">$1</strong>');
}

const PENTA_NAMES = ['C5', 'D5', 'E5', 'G5', 'A5', 'C6', 'D6', 'E6'] as const;
const MAJOR_NAMES = ['C5', 'D5', 'E5', 'F5', 'G5', 'A5', 'B5', 'C6'] as const;

function loadAuditState(): Record<string, AuditEntry> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, AuditEntry>) : {};
  } catch {
    return {};
  }
}

function saveAuditState(state: Record<string, AuditEntry>): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore private-mode storage errors.
  }
}

function summarizeTones(tones: readonly Tone[]): { summary: string; hasHarshWave: boolean } {
  const waves = new Set<string>();
  let minHz = Infinity;
  let maxHz = 0;
  for (const t of tones) {
    if (t.freq > 0) {
      waves.add(t.wave ?? 'sine');
      minHz = Math.min(minHz, t.freq, t.to ?? t.freq);
      maxHz = Math.max(maxHz, t.freq, t.to ?? t.freq);
    }
  }
  const hasHarshWave = waves.has('square') || waves.has('sawtooth');
  const hzText = minHz === Infinity ? 'rest' : minHz === maxHz ? `${Math.round(minHz)} Hz` : `${Math.round(minHz)}–${Math.round(maxHz)} Hz`;
  return {
    summary: `${[...waves].join('+')} · ${hzText} · ${tuneMs(tones)} ms`,
    hasHarshWave,
  };
}

function downloadFile(filename: string, content: BlobPart, mime: string): void {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1200);
}

function pickRecorderMime(): { mime: string; ext: string } {
  if (typeof MediaRecorder === 'undefined') return { mime: 'audio/webm', ext: 'webm' };
  const candidates = [
    { mime: 'audio/ogg;codecs=opus', ext: 'ogg' },
    { mime: 'audio/webm;codecs=opus', ext: 'webm' },
    { mime: 'audio/webm', ext: 'webm' },
    { mime: 'audio/mp4', ext: 'm4a' },
  ];
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c.mime)) return c;
  }
  return { mime: '', ext: 'webm' };
}

export function mountSoundAuditStudio(): void {
  // Dismiss boot screen & hide Phaser game container
  document.getElementById('boot')?.remove();
  const gameEl = document.getElementById('game');
  if (gameEl) gameEl.style.display = 'none';
  document.title = 'Ramble Hollow · Sound Audit & Phoneme Studio';

  // Ensure page scrolls cleanly (style.css locks overflow:hidden for the Phaser canvas)
  document.documentElement.style.overflow = 'auto';
  document.body.style.overflow = 'auto';
  document.body.style.background = '#121c30';
  document.body.style.color = '#f5f1e6';
  document.body.style.margin = '0';
  document.body.style.fontFamily = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

  const sound = createBrowserSoundGate();
  // What the game plays (the founder's sounds above Leda), and Leda's clip for comparison: the one a
  // sound's line spoke before his recording replaced it (content/sound-audit/phonemes.json), else Leda's for its words.
  const voicedLines = withVoicePacks(LINES, VOICE_LAYERS);
  const ledaLines = withVoicePack(LINES, LEDA, 'audio/voice/leda/');
  const importedSounds = SOUND_AUDIT.sounds as Record<string, { leda?: string | null }>;
  const ledaUrlOf = (id: string, lineId: string): string | null => {
    const audio = importedSounds[id]?.leda ?? ledaLines.get(lineId)?.audio ?? null;
    return audio && audio.startsWith('audio/voice/leda/') ? audio : null;
  };
  /** Whose clip a path is: "Founder", "Leda" (audio/voice/<voice>/…). */
  const voiceOfUrl = (url: string): string => {
    const v = /audio\/voice\/([a-z0-9_-]+)\//.exec(url)?.[1] ?? 'recorded';
    return v.charAt(0).toUpperCase() + v.slice(1);
  };
  const audit: Record<string, AuditEntry> = loadAuditState();
  const recordings = new Map<string, RecordedClip>();
  /** Clips are saved in this browser as each recording stops; null where IndexedDB is refused. */
  let clipStore: ClipStore | null = null;
  const clipStoreReady = ClipStore.open().then((st) => (clipStore = st));
  let clipsSaved = true;

  let activeTab: TabId = 'phonemes';
  let phonemeFilter: 'todo' | 'redo' | 'new' | 'listen' | 'all' | 'multi' | 'schwa' | 'missing' | 'recorded' | 'flagged' = 'todo';
  let activeAudio: HTMLAudioElement | null = null;
  let activeMusicAudio: HTMLAudioElement | null = null;
  let activeMusicTrack: Track | null = null;
  let musicVol: number = MUSIC_VOLUME.walk;
  let toysCalm = false;

  // Mic recording state
  let activeRecorder: MediaRecorder | null = null;
  let recordingId: string | null = null;
  let recordStartedAt = 0;
  let micStream: MediaStream | null = null;

  const ensureUnlocked = (): void => {
    if (!sound.unlocked) sound.unlock();
    if (sound.muted) sound.setMuted(false);
  };

  const stopSpeechAndClip = (): void => {
    if (activeAudio) {
      activeAudio.pause();
      activeAudio.currentTime = 0;
      activeAudio = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  };

  const playClipUrl = (url: string, onEnd?: () => void): void => {
    stopSpeechAndClip();
    const audio = new Audio(url);
    activeAudio = audio;
    audio.onended = () => {
      if (activeAudio === audio) activeAudio = null;
      onEnd?.();
    };
    audio.onerror = () => {
      if (activeAudio === audio) activeAudio = null;
      onEnd?.();
    };
    void audio.play().catch(() => onEnd?.());
  };

  /** Wait after speechSynthesis.cancel() before the next speak(), so it is not dropped. */
  const SPEAK_AFTER_CANCEL_MS = 60;
  const speakBrowser = (text: string, opts?: { rate?: number; pitch?: number }): void => {
    stopSpeechAndClip();
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US';
    u.rate = opts?.rate ?? 0.9;
    u.pitch = opts?.pitch ?? 1.05;
    // Founder 12-20: some cast greetings (Bramble's) did not play. speak() straight after cancel() is dropped by
    // Firefox and Chrome on Linux now and then, more under load; a short wait after the cancel lets it through.
    window.setTimeout(() => window.speechSynthesis.speak(u), SPEAK_AFTER_CANCEL_MS);
  };

  const playTones = (tones: readonly Tone[], volScale = 1): void => {
    ensureUnlocked();
    const scaled = volScale === 1 ? tones : tones.map((t) => ({ ...t, vol: (t.vol ?? 1) * volScale }));
    sound.play(scaled);
  };

  const setVerdict = (key: string, verdict: Verdict): void => {
    const cur = audit[key] ?? {};
    cur.verdict = cur.verdict === verdict ? undefined : verdict;
    audit[key] = cur;
    saveAuditState(audit);
  };

  const setVoiceChoice = (key: string, choice: VoicePackChoice): void => {
    const cur = audit[key] ?? {};
    cur.voiceChoice = cur.voiceChoice === choice ? undefined : choice;
    audit[key] = cur;
    saveAuditState(audit);
  };

  const setNote = (key: string, note: string): void => {
    const cur = audit[key] ?? {};
    cur.note = note.trim() ? note : undefined;
    audit[key] = cur;
    saveAuditState(audit);
  };

  // Inject studio styles
  const style = document.createElement('style');
  style.textContent = `
    #sound-audit-root { max-width: 1160px; margin: 0 auto; padding: 20px 20px 64px; }
    .sa-header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; padding: 16px 20px; border-radius: 16px; background: linear-gradient(135deg, #1d2d4e 0%, #263b64 100%); border: 1.5px solid rgba(245,207,122,0.45); box-shadow: 0 12px 28px rgba(0,0,0,0.35); margin-bottom: 18px; }
    .sa-title { margin: 0; font-size: 22px; color: #ffe7a8; letter-spacing: -0.01em; }
    .sa-sub { margin: 4px 0 0; font-size: 13px; color: #c4d5f2; }
    .sa-tabs { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 18px; }
    .sa-tab { appearance: none; border: 1.5px solid #3c5482; background: #1a2844; color: #dce8ff; padding: 9px 15px; border-radius: 11px; font-size: 14px; font-weight: 700; cursor: pointer; transition: all 0.12s; }
    .sa-tab:hover { background: #24385e; }
    .sa-tab.active { background: #f5cf7a; color: #16233d; border-color: #fff2cc; }
    .sa-filters { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 14px; align-items: center; }
    .sa-pill { appearance: none; border: 1px solid #3c5482; background: #192640; color: #c9d9f5; padding: 5px 11px; border-radius: 999px; font-size: 12.5px; font-weight: 600; cursor: pointer; }
    .sa-pill.active { background: #5dade2; color: #0e1a2e; border-color: #aee0ff; }
    .sa-plan { font-size: 14px; font-weight: 700; color: #16233d; background: #f5cf7a; border-radius: 11px; padding: 10px 14px; margin-bottom: 12px; line-height: 1.4; }
    .sa-section { margin: 22px 0 10px; font-size: 15px; font-weight: 800; color: #f5cf7a; text-transform: uppercase; letter-spacing: 0.04em; display: flex; align-items: center; justify-content: space-between; gap: 10px; border-bottom: 1px solid rgba(245,207,122,0.22); padding-bottom: 6px; }
    .sa-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); gap: 12px; }
    .sa-card { background: #1a2742; border: 1.5px solid #2e446e; border-radius: 13px; padding: 12px 14px; display: flex; flex-direction: column; gap: 8px; transition: border-color 0.12s; }
    .sa-card.verdict-keep { border-color: #4cd97b; }
    .sa-card.verdict-soften { border-color: #f5b041; }
    .sa-card.verdict-replace { border-color: #ff6b78; }
    .sa-card.recording { border-color: #ff4757; box-shadow: 0 0 0 2px rgba(255,71,87,0.35); }
    .sa-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
    .sa-grapheme { display: inline-flex; align-items: center; justify-content: center; min-width: 44px; height: 40px; padding: 0 10px; border-radius: 10px; background: #263a62; border: 1.5px solid #f5cf7a; color: #fff8e6; font-size: 19px; font-weight: 900; }
    .sa-ipa { display: inline-block; padding: 2px 7px; border-radius: 6px; font-size: 12px; font-weight: 800; background: rgba(245,207,122,0.16); color: #ffe7a8; border: 1px solid rgba(245,207,122,0.45); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .sa-sound-name { font-size: 13px; font-weight: 800; color: #fff8e6; line-height: 1.3; }
    .sa-examples { display: flex; flex-wrap: wrap; gap: 5px; align-items: center; font-size: 12px; color: #c7d9f7; }
    .sa-ex-chip { background: #121d33; border: 1px solid #334c7a; border-radius: 6px; padding: 2px 7px; font-size: 12px; color: #dce8ff; }
    .sa-ex-hi { color: #ffd97d; font-weight: 900; text-decoration: underline; text-underline-offset: 2px; }
    .sa-badge { display: inline-block; padding: 2px 7px; border-radius: 6px; font-size: 11px; font-weight: 700; }
    .sa-badge-ogg { background: rgba(76,217,123,0.18); color: #7df2a4; border: 1px solid rgba(76,217,123,0.45); }
    .sa-badge-tts { background: rgba(93,173,226,0.18); color: #9ad4ff; border: 1px solid rgba(93,173,226,0.45); }
    .sa-badge-miss { background: rgba(255,107,120,0.2); color: #ff9ba4; border: 1px solid rgba(255,107,120,0.5); }
    .sa-badge-warn { background: rgba(245,176,65,0.2); color: #ffd080; border: 1px solid rgba(245,176,65,0.5); }
    .sa-badge-alt { background: rgba(165,120,255,0.2); color: #d5beff; border: 1px solid rgba(165,120,255,0.5); }
    .sa-btn { appearance: none; border: 1.5px solid #435e91; background: #24385e; color: #f4f8ff; padding: 6px 10px; border-radius: 8px; font-size: 12.5px; font-weight: 700; cursor: pointer; white-space: nowrap; }
    .sa-btn:hover { background: #314b7d; }
    .sa-btn:disabled { opacity: 0.45; cursor: not-allowed; }
    .sa-btn-play { background: #2c5b43; border-color: #54b884; color: #e8fff2; }
    .sa-btn-play:hover { background: #377355; }
    .sa-btn-rec { background: #6b2230; border-color: #ff6b78; color: #ffe8eb; }
    .sa-btn-rec.active { background: #e82c3f; border-color: #fff; animation: saPulse 0.9s infinite; }
    .sa-btn-gold { background: #f5cf7a; color: #16233d; border-color: #fff2cc; }
    .sa-verdicts { display: flex; gap: 5px; }
    .sa-v { appearance: none; flex: 1; padding: 5px 6px; border-radius: 7px; font-size: 11.5px; font-weight: 700; cursor: pointer; border: 1px solid #354c78; background: #142038; color: #b8c9e8; }
    .sa-v.on-keep { background: #266b41; color: #eafff2; border-color: #58d68d; }
    .sa-v.on-soften { background: #7a5218; color: #fff6e0; border-color: #f5b041; }
    .sa-v.on-replace { background: #7f222e; color: #ffecef; border-color: #ff6b78; }
    .sa-voice-row { display: flex; align-items: center; gap: 5px; font-size: 11px; color: #9db5dc; }
    .sa-vp { appearance: none; flex: 1; padding: 4px 6px; border-radius: 6px; font-size: 11px; font-weight: 700; cursor: pointer; border: 1px solid #324973; background: #121c30; color: #9fb4db; }
    .sa-vp.on { background: #2c4a7d; color: #fff4d2; border-color: #f5cf7a; }
    .sa-note { width: 100%; box-sizing: border-box; background: #121c30; border: 1px solid #304773; color: #eaf2ff; border-radius: 7px; padding: 6px 8px; font-size: 12px; }
    .sa-note::placeholder { color: #6c82ab; }
    .sa-meta { font-size: 11.5px; color: #a7bce0; line-height: 1.35; }
    .sa-tip { font-size: 11.5px; color: #d8ebff; background: rgba(93,173,226,0.1); border-left: 3px solid #5dade2; padding: 5px 8px; border-radius: 4px; line-height: 1.35; }
    .sa-avoid { font-size: 11.5px; color: #ffd4b8; background: rgba(255,107,120,0.12); border-left: 3px solid #ff6b78; padding: 5px 8px; border-radius: 4px; line-height: 1.35; }
    .sa-multi { font-size: 11.5px; color: #d9c8ff; background: rgba(165,120,255,0.12); border-left: 3px solid #a578ff; padding: 5px 8px; border-radius: 4px; line-height: 1.35; }
    .sa-keys { display: grid; grid-template-columns: repeat(8, minmax(0, 1fr)); gap: 6px; margin-top: 8px; }
    .sa-key { appearance: none; border: 1.5px solid #496699; border-radius: 10px; padding: 14px 4px; background: linear-gradient(180deg, #273d66 0%, #1d2e4f 100%); color: #fff8e6; font-weight: 800; font-size: 13px; cursor: pointer; text-align: center; }
    .sa-key:active { transform: translateY(2px); background: #f5cf7a; color: #16233d; }
    .sa-pre { background: #0e1626; border: 1px solid #314772; border-radius: 10px; padding: 14px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; color: #d6e6ff; white-space: pre-wrap; max-height: 440px; overflow: auto; }
    .sa-toast { position: fixed; bottom: 18px; right: 18px; background: #f5cf7a; color: #16233d; font-weight: 800; font-size: 13px; padding: 10px 16px; border-radius: 10px; box-shadow: 0 8px 24px rgba(0,0,0,0.4); opacity: 0; pointer-events: none; transition: opacity 0.18s; z-index: 9999; }
    @keyframes saPulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.65; } }
  `;
  document.head.appendChild(style);

  const root = document.createElement('div');
  root.id = 'sound-audit-root';
  document.body.appendChild(root);

  const toast = document.createElement('div');
  toast.className = 'sa-toast';
  document.body.appendChild(toast);
  let toastTimer = 0;
  const showToast = (msg: string): void => {
    toast.textContent = msg;
    toast.style.opacity = '1';
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toast.style.opacity = '0';
    }, 2400);
  };

  // Build complete phoneme catalog grouped by UNITS + Hush-Song + Multi-Sound / Alternate English Phonemes
  const soundById = new Map<string, PhonicsSound>(SOUNDS.map((s) => [s.id, s]));
  interface PhonemeRow {
    key: string;
    id: string;
    grapheme: string;
    mouth: string;
    unitLabel: string;
    lineId: string;
    text: string | null;
    audioUrl: string | null;
    /** Leda's clip for this sound, to compare with what the game plays now. */
    ledaUrl: string | null;
    isSchwaFlagged: boolean;
    isAlternate: boolean;
    guide: PhoneticGuideEntry | undefined;
  }
  const phonemeRows: PhonemeRow[] = [];
  for (const u of UNITS) {
    for (const sid of u.sounds) {
      const sp = soundById.get(sid);
      const lineId = `letters.phoneme.${sid}`;
      const entry = voicedLines.get(lineId);
      const text = entry?.text ?? null;
      const audioUrl = entry?.audio ?? null;
      const hasTrailingUh = Boolean(text && /\b\w*(uh|ah)\.?$/i.test(text.trim()));
      const guide = getPhoneticGuide(sid);
      phonemeRows.push({
        key: `phoneme:${sid}`,
        id: sid,
        grapheme: guide?.grapheme ?? sp?.grapheme ?? sid,
        mouth: sp?.mouth ?? 'open',
        unitLabel: `Unit ${u.unit} (${u.tier})`,
        lineId,
        text,
        audioUrl,
        ledaUrl: ledaUrlOf(sid, lineId),
        isSchwaFlagged: SCHWA_FLAGGED.has(sid) || hasTrailingUh,
        isAlternate: false,
        guide,
      });
    }
  }
  // Hush-Song stretched/bounced phonemes
  for (const extra of ['b.bounce', 'sh.long', 'ch.bounce'] as const) {
    const lineId = `letters.phoneme.${extra}`;
    const entry = voicedLines.get(lineId);
    const guide = getPhoneticGuide(extra);
    if (entry || guide) {
      phonemeRows.push({
        key: `phoneme:${extra}`,
        id: extra,
        grapheme: guide?.grapheme ?? extra,
        mouth: 'hush-song',
        unitLabel: 'Hush-Song Story Variants',
        lineId,
        text: entry?.text ?? null,
        audioUrl: entry?.audio ?? null,
        ledaUrl: ledaUrlOf(extra, lineId),
        isSchwaFlagged: Boolean(entry?.text && /uh/i.test(entry.text)),
        isAlternate: false,
        guide,
      });
    }
  }
  // Alternate / Multi-Sound & Extra English Phonemes (long vowels, soft c/g, voiced th/s, short oo, vowel-y, r-controlled, diphthongs)
  for (const alt of ALTERNATE_PHONEMES) {
    const lineId = `letters.phoneme.${alt.id}`;
    const entry = voicedLines.get(lineId);
    phonemeRows.push({
      key: `phoneme:${alt.id}`,
      id: alt.id,
      grapheme: alt.grapheme,
      mouth: alt.category,
      unitLabel: alt.sameAs
        ? 'Same sound, other spelling (already recorded: no take needed)'
        : 'New sounds for the phonics library (r-controlled, vowel teams, voiced th, zh, schwa)',
      lineId,
      text: entry?.text ?? null,
      audioUrl: entry?.audio ?? null,
      ledaUrl: ledaUrlOf(alt.id, lineId),
      isSchwaFlagged: false,
      isAlternate: true,
      guide: alt,
    });
  }

  // What is left to record for the game and the open phonics library (content/sound-audit/retakes.json): takes to
  // record again, and sounds with no take yet. A take made in this browser on or after RETAKES.since counts as done.
  const redoWhy = RETAKES.redo as Record<string, string>;
  const listenWhy = RETAKES.listen as Record<string, string>;
  const redoneToday = (id: string): boolean => {
    const rec = recordings.get(id);
    return Boolean(rec && rec.recordedAt.slice(0, 10) >= RETAKES.since);
  };
  const isRedo = (r: PhonemeRow): boolean => r.id in redoWhy;
  const isListen = (r: PhonemeRow): boolean => r.id in listenWhy;
  /** A sound the library needs and he has never recorded (not an other spelling of a recorded one). */
  const isNew = (r: PhonemeRow): boolean => r.isAlternate && !r.guide?.sameAs && !(r.id in importedSounds);
  const isDone = (r: PhonemeRow): boolean => (isNew(r) ? recordings.has(r.id) : redoneToday(r.id));
  const todoRows = (): PhonemeRow[] => phonemeRows.filter((r) => isRedo(r) || isNew(r));

  /** How long the mic keeps recording after Stop is tapped. */
  const STOP_TAIL_MS = 400;
  const startOrStopRecording = async (rowId: string, onDone: () => void): Promise<void> => {
    // Stop active recording if clicking the same button
    if (activeRecorder && activeRecorder.state === 'recording') {
      const wasSame = recordingId === rowId;
      // Keep listening a moment after the tap: half of the 12-19 takes ended mid-sound (the tap lands while the
      // sound is still going, and the last bit is lost). The import trims the extra quiet away.
      const rec = activeRecorder;
      await new Promise((r) => setTimeout(r, STOP_TAIL_MS));
      if (rec.state === 'recording') rec.stop();
      if (wasSame) return;
      // Wait briefly before starting a different recording
      await new Promise((r) => setTimeout(r, 150));
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      showToast('Mic recording requires a browser with MediaRecorder & microphone access');
      return;
    }
    stopSpeechAndClip();
    try {
      if (!micStream || micStream.getTracks().every((t) => t.readyState === 'ended')) {
        micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      }
      const { mime, ext } = pickRecorderMime();
      const recorder = mime ? new MediaRecorder(micStream, { mimeType: mime }) : new MediaRecorder(micStream);
      const chunks: BlobPart[] = [];
      recordingId = rowId;
      recordStartedAt = performance.now();
      activeRecorder = recorder;
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = () => {
        const elapsed = Math.max(100, Math.round(performance.now() - recordStartedAt));
        const blob = new Blob(chunks, { type: recorder.mimeType || mime || 'audio/webm' });
        const prev = recordings.get(rowId);
        if (prev) URL.revokeObjectURL(prev.url);
        const url = URL.createObjectURL(blob);
        recordings.set(rowId, {
          id: rowId,
          blob,
          url,
          mime: blob.type,
          ext,
          durationMs: elapsed,
          recordedAt: new Date().toISOString(),
        });
        recordingId = null;
        activeRecorder = null;
        const clip = recordings.get(rowId)!;
        showToast(`Recorded "${rowId}" (${(elapsed / 1000).toFixed(1)}s): saving…`);
        onDone();
        void saveClip(clip);
      };
      recorder.start();
      onDone();
    } catch (err) {
      recordingId = null;
      activeRecorder = null;
      showToast(`Mic error: ${err instanceof Error ? err.message : 'permission denied'}`);
      onDone();
    }
  };

  /** Writes one clip to this browser's storage at once, so a reload or crash keeps it. */
  const saveClip = async (clip: RecordedClip): Promise<void> => {
    await clipStoreReady;
    if (!clipStore) {
      clipsSaved = false;
      updateStatsBar();
      showToast(`Recorded "${clip.id}" but this browser will not save it: download your clips before closing`);
      return;
    }
    try {
      await clipStore.put(clip);
      clipsSaved = true;
      showToast(`Saved "${clip.id}" (${(clip.durationMs / 1000).toFixed(1)}s) in this browser`);
    } catch (err) {
      clipsSaved = false;
      showToast(`Not saved: ${err instanceof Error ? err.message : 'storage full?'}. Download your clips now`);
    }
    updateStatsBar();
  };

  /** One zip with every clip plus the ratings, named by date. */
  const downloadAllClipsZip = async (): Promise<void> => {
    const entries: ZipEntry[] = [];
    for (const rec of recordings.values()) {
      entries.push({ name: `clips/phoneme-${rec.id}.${rec.ext}`, data: new Uint8Array(await rec.blob.arrayBuffer()), date: new Date(rec.recordedAt) });
    }
    const report = {
      exportedAt: new Date().toISOString(),
      audit,
      recordedPhonemes: [...recordings.values()].map((r) => ({ id: r.id, filename: `clips/phoneme-${r.id}.${r.ext}`, mime: r.mime, durationMs: r.durationMs, recordedAt: r.recordedAt })),
    };
    entries.push({ name: 'sound-audit.json', data: new TextEncoder().encode(JSON.stringify(report, null, 2)) });
    entries.push({ name: 'sound-audit.md', data: new TextEncoder().encode(buildReportMarkdown()) });
    const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
    downloadFile(`ramble-hollow-phonemes-${stamp}.zip`, new Blob(zipParts(entries) as BlobPart[], { type: 'application/zip' }), 'application/zip');
    showToast(`Downloaded ${recordings.size} clip(s) and your ratings in one zip`);
  };

  // Leaving mid-recording, or with a clip that failed to save, loses it: ask first.
  window.addEventListener('beforeunload', (ev) => {
    if (activeRecorder?.state === 'recording' || !clipsSaved) {
      ev.preventDefault();
      ev.returnValue = '';
    }
  });

  const makeVerdictRow = (key: string, card: HTMLElement): HTMLElement => {
    const wrap = document.createElement('div');
    wrap.className = 'sa-verdicts';
    const cur = audit[key]?.verdict;
    const applyCardClass = (v?: Verdict): void => {
      card.classList.remove('verdict-keep', 'verdict-soften', 'verdict-replace');
      if (v) card.classList.add(`verdict-${v}`);
    };
    applyCardClass(cur);
    const defs: readonly [Verdict, string][] = [
      ['keep', '✓ Keep'],
      ['soften', '🔉 Soften'],
      ['replace', '♻ Replace'],
    ];
    const buttons: HTMLButtonElement[] = [];
    for (const [v, label] of defs) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `sa-v${cur === v ? ` on-${v}` : ''}`;
      b.textContent = label;
      b.addEventListener('click', () => {
        setVerdict(key, v);
        const next = audit[key]?.verdict;
        applyCardClass(next);
        buttons.forEach((btn, idx) => {
          const defV = defs[idx]![0];
          btn.className = `sa-v${next === defV ? ` on-${defV}` : ''}`;
        });
        updateStatsBar();
      });
      buttons.push(b);
      wrap.appendChild(b);
    }
    return wrap;
  };

  const makeNoteInput = (key: string, placeholder = 'Optional note (e.g. "too harsh", "clip the uh")'): HTMLInputElement => {
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'sa-note';
    input.placeholder = placeholder;
    input.value = audit[key]?.note ?? '';
    input.addEventListener('input', () => setNote(key, input.value));
    return input;
  };

  const buildReportMarkdown = (): string => {
    const entries = Object.entries(audit).filter(([, e]) => e.verdict || e.voiceChoice || e.note);
    const byVerdict = { keep: [] as string[], soften: [] as string[], replace: [] as string[], noted: [] as string[] };
    const voicePlan: string[] = [];
    for (const [key, e] of entries) {
      const vp = e.voiceChoice ? ` [voice: ${e.voiceChoice}]` : '';
      const line = `- \`${key}\`${vp}${e.note ? ` — ${e.note}` : ''}`;
      if (e.verdict === 'keep') byVerdict.keep.push(line);
      else if (e.verdict === 'soften') byVerdict.soften.push(line);
      else if (e.verdict === 'replace') byVerdict.replace.push(line);
      else byVerdict.noted.push(line);
      if (e.voiceChoice) voicePlan.push(`- \`${key}\` → **${e.voiceChoice}**`);
    }
    const recLines = [...recordings.values()].map(
      (r) => `- \`phoneme-${r.id}.${r.ext}\` (${(r.durationMs / 1000).toFixed(2)}s, ${r.mime})`,
    );
    return [
      `# Ramble Hollow Sound Audit Report (${new Date().toISOString()})`,
      '',
      `- Reviewed items: ${entries.length}`,
      `- Keep: ${byVerdict.keep.length} · Soften: ${byVerdict.soften.length} · Replace: ${byVerdict.replace.length}`,
      `- Voice pack selections: ${voicePlan.length}`,
      `- Founder-recorded phoneme clips: ${recLines.length}`,
      '',
      '## ♻ Replace',
      ...(byVerdict.replace.length ? byVerdict.replace : ['_(none)_']),
      '',
      '## 🔉 Soften',
      ...(byVerdict.soften.length ? byVerdict.soften : ['_(none)_']),
      '',
      '## ✓ Keep',
      ...(byVerdict.keep.length ? byVerdict.keep : ['_(none)_']),
      ...(voicePlan.length ? ['', '## 🎙 Voice Pack Blend Plan (Mine vs. Leda vs. Both)', ...voicePlan] : []),
      ...(byVerdict.noted.length ? ['', '## 📝 Notes Only', ...byVerdict.noted] : []),
      '',
      '## 🎙 Recorded Phoneme Clips',
      ...(recLines.length ? recLines : ['_(none recorded in this session)_']),
    ].join('\n');
  };

  // Header & stats bar
  const header = document.createElement('div');
  header.className = 'sa-header';
  const titleBox = document.createElement('div');
  titleBox.innerHTML = `
    <h1 class="sa-title">🔊 Ramble Hollow · Sound Audit &amp; Phoneme Studio</h1>
    <p class="sa-sub">Audition every phoneme, SFX, animal tone, toy chime, and music loop — record pure voice clips right in your browser.</p>
  `;
  const headerActions = document.createElement('div');
  headerActions.style.cssText = 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;';
  const statsSpan = document.createElement('span');
  statsSpan.style.cssText = 'font-size:12.5px;color:#ffd98e;font-weight:700;padding:5px 10px;border-radius:8px;background:rgba(0,0,0,0.25);';
  const backBtn = document.createElement('button');
  backBtn.type = 'button';
  backBtn.className = 'sa-btn sa-btn-gold';
  backBtn.textContent = '← Back to Village';
  backBtn.addEventListener('click', () => {
    const url = new URL(window.location.href);
    url.searchParams.delete('soundAudit');
    window.location.assign(`${url.pathname}${url.search}`);
  });
  const voiceBtn = document.createElement('button');
  voiceBtn.type = 'button';
  voiceBtn.className = 'sa-btn';
  voiceBtn.textContent = '🎙 Voice Studio';
  voiceBtn.title = 'Record every spoken line (?voiceStudio=1)';
  voiceBtn.addEventListener('click', () => {
    const url = new URL(window.location.href);
    url.searchParams.delete('soundAudit');
    url.searchParams.set('voiceStudio', '1');
    window.location.assign(`${url.pathname}${url.search}`);
  });
  headerActions.append(statsSpan, voiceBtn, backBtn);
  header.append(titleBox, headerActions);

  const tabsBar = document.createElement('div');
  tabsBar.className = 'sa-tabs';

  const body = document.createElement('div');
  root.append(header, tabsBar, body);

  const updateStatsBar = (): void => {
    const vals = Object.values(audit);
    const keep = vals.filter((v) => v.verdict === 'keep').length;
    const soften = vals.filter((v) => v.verdict === 'soften').length;
    const replace = vals.filter((v) => v.verdict === 'replace').length;
    const saved = clipStore && clipsSaved ? 'saved in this browser' : 'NOT SAVED: download them';
    statsSpan.textContent = `✓ ${keep} · 🔉 ${soften} · ♻ ${replace} · 🎙 ${recordings.size} clips (${saved})`;
    statsSpan.id = 'sa-stats';
    statsSpan.dataset.clipsSaved = clipStore && clipsSaved ? 'yes' : 'no';
  };

  const renderTabs = (): void => {
    tabsBar.innerHTML = '';
    const defs: readonly [TabId, string][] = [
      ['phonemes', `🗣️ Phonemes & Recorder (${phonemeRows.length})`],
      ['sfx', `🔔 SFX, Animals & Voices (${Object.keys(Tones).length + SOUND_IDS.length + 3 + Object.keys(CHARACTER_VOICES).length})`],
      ['music', '🎵 Music & Musical Toys'],
      ['export', '📋 Export Report & Clips'],
    ];
    for (const [id, label] of defs) {
      const b = document.createElement('button');
      b.type = 'button';
      b.id = `sa-tab-${id}`;
      b.className = `sa-tab${activeTab === id ? ' active' : ''}`;
      b.textContent = label;
      b.addEventListener('click', () => {
        activeTab = id;
        render();
      });
      tabsBar.appendChild(b);
    }
  };

  const renderPhonemes = (): void => {
    const filterBar = document.createElement('div');
    filterBar.className = 'sa-filters';
    const left = (rows: PhonemeRow[]): string => `${rows.filter((r) => !isDone(r)).length} left of ${rows.length}`;
    const filters: readonly [typeof phonemeFilter, string][] = [
      ['todo', `📋 To record (${left(todoRows())})`],
      ['redo', `🔁 Redo (${left(phonemeRows.filter(isRedo))})`],
      ['new', `🆕 New sounds (${left(phonemeRows.filter(isNew))})`],
      ['listen', `👂 Listen first (${phonemeRows.filter(isListen).length})`],
      ['all', `All Phonemes (${phonemeRows.length})`],
      ['multi', `🔀 Multi-Sound / Alternates (${phonemeRows.filter((r) => r.isAlternate || Boolean(r.guide?.multiSoundNote)).length})`],
      ['schwa', `⚠️ Stop/Schwa Flagged (${phonemeRows.filter((r) => r.isSchwaFlagged).length})`],
      ['missing', `Missing .ogg (${phonemeRows.filter((r) => !r.audioUrl).length})`],
      ['recorded', `🎙 Recorded by Me (${recordings.size})`],
      ['flagged', `Soften/Replace (${phonemeRows.filter((r) => audit[r.key]?.verdict === 'soften' || audit[r.key]?.verdict === 'replace').length})`],
    ];
    for (const [f, label] of filters) {
      const p = document.createElement('button');
      p.type = 'button';
      p.className = `sa-pill${phonemeFilter === f ? ' active' : ''}`;
      p.dataset.testid = `sa-filter-${f}`;
      p.textContent = label;
      p.addEventListener('click', () => {
        phonemeFilter = f;
        render();
      });
      filterBar.appendChild(p);
    }
    const todo = todoRows();
    const plan = document.createElement('div');
    plan.className = 'sa-plan';
    plan.id = 'sa-plan';
    plan.dataset.left = String(todo.filter((r) => !isDone(r)).length);
    const redoLeft = phonemeRows.filter((r) => isRedo(r) && !isDone(r)).length;
    const newLeft = phonemeRows.filter((r) => isNew(r) && !isDone(r)).length;
    plan.textContent = redoLeft + newLeft
      ? `For the game and the free phonics library: ${redoLeft} sound(s) to record again and ${newLeft} new sound(s). The red line on each card says why. Every take is saved in this browser the moment you stop; nothing to download. The mic keeps listening 0.4 s after Stop, so let the sound finish.`
      : 'Every sound is recorded. Thank you! Claude picks the takes up from this browser.';
    body.append(plan, filterBar);

    const visible = phonemeRows.filter((r) => {
      if (phonemeFilter === 'todo') return isRedo(r) || isNew(r);
      if (phonemeFilter === 'redo') return isRedo(r);
      if (phonemeFilter === 'new') return isNew(r);
      if (phonemeFilter === 'listen') return isListen(r);
      if (phonemeFilter === 'multi') return r.isAlternate || Boolean(r.guide?.multiSoundNote);
      if (phonemeFilter === 'schwa') return r.isSchwaFlagged;
      if (phonemeFilter === 'missing') return !r.audioUrl;
      if (phonemeFilter === 'recorded') return recordings.has(r.id);
      if (phonemeFilter === 'flagged') {
        const v = audit[r.key]?.verdict;
        return v === 'soften' || v === 'replace';
      }
      return true;
    });

    const groups = new Map<string, PhonemeRow[]>();
    for (const row of visible) {
      const list = groups.get(row.unitLabel) ?? [];
      list.push(row);
      groups.set(row.unitLabel, list);
    }

    if (groups.size === 0) {
      const empty = document.createElement('p');
      empty.className = 'sa-meta';
      empty.textContent = 'No phonemes match this filter yet.';
      body.appendChild(empty);
      return;
    }

    for (const [unitLabel, rows] of groups) {
      const sec = document.createElement('div');
      sec.className = 'sa-section';
      const title = document.createElement('span');
      title.textContent = `${unitLabel} (${rows.length})`;
      sec.appendChild(title);
      body.appendChild(sec);

      const grid = document.createElement('div');
      grid.className = 'sa-grid';

      for (const r of rows) {
        const card = document.createElement('div');
        const isRec = recordingId === r.id;
        card.className = `sa-card${isRec ? ' recording' : ''}`;

        const top = document.createElement('div');
        top.className = 'sa-row';
        const left = document.createElement('div');
        left.style.cssText = 'display:flex;align-items:center;gap:10px;flex:1;min-width:190px;';
        const tile = document.createElement('span');
        tile.className = 'sa-grapheme';
        tile.textContent = r.grapheme;
        const info = document.createElement('div');
        const ipaTag = r.guide ? `<span class="sa-ipa">${escapeHtml(r.guide.ipa)}</span> ` : '';
        const titleLine = r.guide ? escapeHtml(r.guide.soundName) : r.text ? `"${escapeHtml(r.text)}"` : '(phoneme)';
        const currentClipMeta = r.audioUrl
          ? `game plays: ${voiceOfUrl(r.audioUrl)} · device words: "${escapeHtml(r.text ?? '')}"`
          : r.text
            ? `current TTS: "${escapeHtml(r.text)}"`
            : 'no clip yet';
        info.innerHTML = `<div class="sa-sound-name">${ipaTag}${titleLine}</div><div class="sa-meta">id: <code>${escapeHtml(r.id)}</code> · mouth: ${escapeHtml(r.mouth)} · ${currentClipMeta}</div>`;
        left.append(tile, info);

        const badges = document.createElement('div');
        badges.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px;justify-content:flex-end;';
        const srcBadge = document.createElement('span');
        srcBadge.className = `sa-badge ${r.audioUrl ? 'sa-badge-ogg' : r.text ? 'sa-badge-tts' : 'sa-badge-miss'}`;
        srcBadge.textContent = r.audioUrl ? `🎙 ${voiceOfUrl(r.audioUrl)} .ogg` : r.text ? '🤖 Web Speech' : '⚠️ No Clip';
        badges.appendChild(srcBadge);
        if (isRedo(r) || isNew(r)) {
          const todoBadge = document.createElement('span');
          todoBadge.className = `sa-badge ${isDone(r) ? 'sa-badge-ogg' : 'sa-badge-miss'}`;
          todoBadge.dataset.testid = `sa-todo-${r.id}`;
          todoBadge.textContent = isDone(r) ? '✅ Done' : isNew(r) ? '🆕 Not recorded yet' : '🔁 Record again';
          badges.appendChild(todoBadge);
        }
        if (r.isAlternate) {
          const altBadge = document.createElement('span');
          altBadge.className = 'sa-badge sa-badge-alt';
          altBadge.textContent = '🔀 Alt Sound';
          badges.appendChild(altBadge);
        }
        if (r.isSchwaFlagged) {
          const warn = document.createElement('span');
          warn.className = 'sa-badge sa-badge-warn';
          warn.textContent = '⚠️ Schwa tail';
          badges.appendChild(warn);
        }
        top.append(left, badges);
        card.appendChild(top);
        const why = redoWhy[r.id] ?? listenWhy[r.id];
        if (why) {
          const whyLine = document.createElement('div');
          whyLine.className = isRedo(r) ? 'sa-avoid' : 'sa-tip';
          whyLine.textContent = `${isRedo(r) ? (isDone(r) ? '✅ Recorded again. Was: ' : '🔁 Record again: ') : '👂 Listen: '}${why}`;
          card.appendChild(whyLine);
        }
        if (r.guide?.sameAs) {
          const same = document.createElement('div');
          same.className = 'sa-meta';
          same.textContent = `Same sound as "${getPhoneticGuide(r.guide.sameAs)?.grapheme ?? r.guide.sameAs}", already recorded: no take needed.`;
          card.appendChild(same);
        }

        if (r.guide) {
          const exRow = document.createElement('div');
          exRow.className = 'sa-examples';
          exRow.innerHTML = `<span style="font-weight:700;color:#9db5dc;">As in:</span> ${r.guide.examples
            .map((w) => `<span class="sa-ex-chip">${formatExampleWord(w)}</span>`)
            .join(' ')}`;
          card.appendChild(exRow);

          const how = document.createElement('div');
          how.className = 'sa-tip';
          how.textContent = `How to say: ${r.guide.howToSay}`;
          card.appendChild(how);

          const avoid = document.createElement('div');
          avoid.className = 'sa-avoid';
          avoid.textContent = `Avoid: ${r.guide.avoid}`;
          card.appendChild(avoid);

          if (r.guide.multiSoundNote) {
            const multi = document.createElement('div');
            multi.className = 'sa-multi';
            multi.textContent = `🔀 ${r.guide.multiSoundNote}`;
            card.appendChild(multi);
          }
        }

        const controls = document.createElement('div');
        controls.className = 'sa-row';
        controls.style.justifyContent = 'flex-start';

        const btnPlay = document.createElement('button');
        btnPlay.type = 'button';
        btnPlay.className = 'sa-btn sa-btn-play';
        btnPlay.textContent = r.audioUrl ? `▶ Play ${voiceOfUrl(r.audioUrl)}` : '▶ Play TTS';
        btnPlay.disabled = !r.audioUrl && !r.text;
        btnPlay.addEventListener('click', () => {
          ensureUnlocked();
          if (r.audioUrl) playClipUrl(r.audioUrl);
          else if (r.text) speakBrowser(r.text);
        });

        // The game plays another voice now: Leda's clip stays one tap away to compare.
        const ledaUrl = r.ledaUrl && r.ledaUrl !== r.audioUrl ? r.ledaUrl : null;
        const btnLeda = document.createElement('button');
        btnLeda.type = 'button';
        btnLeda.className = 'sa-btn';
        btnLeda.textContent = '▶ Leda (before)';
        btnLeda.addEventListener('click', () => {
          ensureUnlocked();
          if (ledaUrl) playClipUrl(ledaUrl);
        });

        const btnRec = document.createElement('button');
        btnRec.type = 'button';
        btnRec.className = `sa-btn sa-btn-rec${isRec ? ' active' : ''}`;
        btnRec.textContent = isRec ? '⏹ Stop Rec' : '🎙 Record Mine';
        btnRec.dataset.testid = `sa-rec-${r.id}`;
        btnRec.addEventListener('click', () => {
          void startOrStopRecording(r.id, () => render());
        });

        const rec = recordings.get(r.id);
        const btnPlayMine = document.createElement('button');
        btnPlayMine.type = 'button';
        btnPlayMine.className = 'sa-btn';
        btnPlayMine.textContent = rec ? `▶ Mine (${(rec.durationMs / 1000).toFixed(1)}s)` : '▶ Mine';
        btnPlayMine.dataset.testid = `sa-mine-${r.id}`;
        btnPlayMine.disabled = !rec;
        btnPlayMine.addEventListener('click', () => {
          if (rec) playClipUrl(rec.url);
        });

        const btnSaveMine = document.createElement('button');
        btnSaveMine.type = 'button';
        btnSaveMine.className = 'sa-btn';
        btnSaveMine.textContent = '⬇';
        btnSaveMine.title = rec ? `Download phoneme-${r.id}.${rec.ext}` : 'Record a clip first';
        btnSaveMine.disabled = !rec;
        btnSaveMine.addEventListener('click', () => {
          if (rec) downloadFile(`phoneme-${r.id}.${rec.ext}`, rec.blob, rec.mime);
        });

        controls.append(btnPlay, ...(ledaUrl ? [btnLeda] : []), btnRec, btnPlayMine, btnSaveMine);
        card.appendChild(controls);

        // Voice Pack Blend Selector (Use Mine / Use Leda / Use Both)
        const voiceRow = document.createElement('div');
        voiceRow.className = 'sa-voice-row';
        const voiceLbl = document.createElement('span');
        voiceLbl.textContent = 'Pack:';
        voiceRow.appendChild(voiceLbl);
        const vpOpts: readonly [VoicePackChoice, string][] = [
          ['mine', '🎙 Use Mine'],
          ['leda', '✨ Use Leda'],
          ['both', '🤝 Keep Both'],
        ];
        const vpBtns: HTMLButtonElement[] = [];
        const curVp = audit[r.key]?.voiceChoice;
        for (const [val, lbl] of vpOpts) {
          const vb = document.createElement('button');
          vb.type = 'button';
          vb.className = `sa-vp${curVp === val ? ' on' : ''}`;
          vb.textContent = lbl;
          vb.addEventListener('click', () => {
            setVoiceChoice(r.key, val);
            const next = audit[r.key]?.voiceChoice;
            vpBtns.forEach((b, i) => {
              b.className = `sa-vp${next === vpOpts[i]![0] ? ' on' : ''}`;
            });
          });
          vpBtns.push(vb);
          voiceRow.appendChild(vb);
        }
        card.appendChild(voiceRow);

        card.appendChild(makeVerdictRow(r.key, card));
        card.appendChild(makeNoteInput(r.key));
        grid.appendChild(card);
      }

      body.appendChild(grid);
    }
  };

  const renderSfx = (): void => {
    const addToneGroup = (title: string, items: { id: string; label: string; desc?: string; tones: readonly Tone[] }[]): void => {
      const sec = document.createElement('div');
      sec.className = 'sa-section';
      sec.textContent = `${title} (${items.length})`;
      body.appendChild(sec);

      const grid = document.createElement('div');
      grid.className = 'sa-grid';
      for (const item of items) {
        const key = `sfx:${item.id}`;
        const card = document.createElement('div');
        card.className = 'sa-card';
        const { summary, hasHarshWave } = summarizeTones(item.tones);

        const top = document.createElement('div');
        top.className = 'sa-row';
        const nameEl = document.createElement('div');
        nameEl.innerHTML = `<div style="font-weight:800;font-size:14.5px;color:#fff8e6;">${item.label}</div><div class="sa-meta">${summary}${item.desc ? ` · ${item.desc}` : ''}</div>`;
        top.appendChild(nameEl);
        if (hasHarshWave) {
          const warn = document.createElement('span');
          warn.className = 'sa-badge sa-badge-warn';
          warn.textContent = '⚡ Buzzy wave';
          top.appendChild(warn);
        }
        card.appendChild(top);

        const btns = document.createElement('div');
        btns.className = 'sa-row';
        btns.style.justifyContent = 'flex-start';
        const pFull = document.createElement('button');
        pFull.type = 'button';
        pFull.className = 'sa-btn sa-btn-play';
        pFull.textContent = '▶ Play';
        pFull.addEventListener('click', () => playTones(item.tones, 1));
        const pCalm = document.createElement('button');
        pCalm.type = 'button';
        pCalm.className = 'sa-btn';
        pCalm.textContent = '🔉 Calm (60%)';
        pCalm.addEventListener('click', () => playTones(item.tones, 0.6));
        btns.append(pFull, pCalm);
        card.appendChild(btns);
        card.appendChild(makeVerdictRow(key, card));
        card.appendChild(makeNoteInput(key));
        grid.appendChild(card);
      }
      body.appendChild(grid);
    };

    // 1. Core Tones
    addToneGroup(
      'Core UI & Village SFX (Tones)',
      Object.entries(Tones).map(([id, tones]) => ({ id: `tone.${id}`, label: `Tones.${id}`, tones })),
    );

    // 2. Animal & Thing Sounds
    addToneGroup(
      'Sound Match Animals & Things (SOUND_THINGS)',
      SOUND_IDS.map((id) => ({
        id: `thing.${id}`,
        label: `${id} ("${SOUND_THINGS[id].caption}")`,
        tones: SOUND_THINGS[id].tones,
      })),
    );

    // 3. Surface Foley & Drums
    const foleyItems: { id: string; label: string; tones: readonly Tone[] }[] = [
      ...(['snow', 'wood', 'ice'] as const).map((s: ToyFoley) => ({
        id: `foley.${s}`,
        label: `Foley: ${s}`,
        tones: foleyTones([s]),
      })),
      { id: 'drum.short', label: 'Drum Hit (short)', tones: drumHit(false) },
      { id: 'drum.long', label: 'Drum Hit (long)', tones: drumHit(true) },
    ];
    addToneGroup('Surface Foley & Drums', foleyItems);

    // 4. Cast Voice Profiles (Web Speech greeting audition)
    const sec = document.createElement('div');
    sec.className = 'sa-section';
    sec.textContent = `Cast Voice Profiles (${Object.keys(CHARACTER_VOICES).length})`;
    body.appendChild(sec);
    const grid = document.createElement('div');
    grid.className = 'sa-grid';
    for (const spec of Object.values(CHARACTER_VOICES)) {
      const key = `voice:${spec.characterId}`;
      const card = document.createElement('div');
      card.className = 'sa-card';
      card.innerHTML = `<div style="font-weight:800;font-size:14.5px;color:#fff8e6;">${spec.characterId} (${spec.role})</div><div class="sa-meta">${spec.greetingStyle} · pitch ${spec.profile.pitch}, rate ${spec.profile.rate}</div>`;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sa-btn sa-btn-play';
      btn.style.alignSelf = 'flex-start';
      btn.textContent = '▶ Test Greeting';
      btn.addEventListener('click', () => {
        speakBrowser(`Hi friend! I am ${spec.characterId}.`, {
          rate: spec.profile.rate,
          pitch: spec.profile.pitch,
        });
      });
      card.appendChild(btn);
      card.appendChild(makeVerdictRow(key, card));
      card.appendChild(makeNoteInput(key));
      grid.appendChild(card);
    }
    body.appendChild(grid);
  };

  const stopMusicPreview = (): void => {
    if (activeMusicAudio) {
      activeMusicAudio.pause();
      activeMusicAudio.currentTime = 0;
      activeMusicAudio = null;
    }
    activeMusicTrack = null;
  };

  const renderMusicAndToys = (): void => {
    // 1. Background Music Loops
    const secMusic = document.createElement('div');
    secMusic.className = 'sa-section';
    secMusic.textContent = 'Background Music Loops (Ogg)';
    body.appendChild(secMusic);

    const volRow = document.createElement('div');
    volRow.className = 'sa-filters';
    const presets: readonly [string, number][] = [
      ['In-Game (9%)', MUSIC_VOLUME.game],
      ['Dusk (15%)', MUSIC_VOLUME.dusk],
      ['Walking (22%)', MUSIC_VOLUME.walk],
      ['Half (50%)', 0.5],
      ['Full (100%)', 1.0],
    ];
    for (const [label, v] of presets) {
      const p = document.createElement('button');
      p.type = 'button';
      p.className = `sa-pill${Math.abs(musicVol - v) < 0.005 ? ' active' : ''}`;
      p.textContent = label;
      p.addEventListener('click', () => {
        musicVol = v;
        if (activeMusicAudio) activeMusicAudio.volume = v;
        render();
      });
      volRow.appendChild(p);
    }
    body.appendChild(volRow);

    const tracks: readonly { id: Track; title: string; desc: string }[] = [
      { id: 'home', title: 'Home Village (home.ogg)', desc: 'Celesta & felt piano · Ramble Hollow snowy village' },
      { id: 'shore', title: 'Shell Shore (shore.ogg)', desc: 'Ukulele & marimba · Eastern beach tile' },
      { id: 'indoors', title: 'Indoors / Cabins (indoors.ogg)', desc: 'Short cozy snowy piece · Reading cabins & painted rooms' },
    ];
    const mGrid = document.createElement('div');
    mGrid.className = 'sa-grid';
    for (const t of tracks) {
      const key = `music:${t.id}`;
      const card = document.createElement('div');
      card.className = 'sa-card';
      const playing = activeMusicTrack === t.id;
      card.innerHTML = `<div style="font-weight:800;font-size:15px;color:#fff8e6;">${t.title}</div><div class="sa-meta">${t.desc}</div>`;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `sa-btn ${playing ? 'sa-btn-rec' : 'sa-btn-play'}`;
      btn.style.alignSelf = 'flex-start';
      btn.textContent = playing ? '⏹ Stop Loop' : '▶ Play Loop';
      btn.addEventListener('click', () => {
        if (activeMusicTrack === t.id) {
          stopMusicPreview();
          render();
          return;
        }
        stopMusicPreview();
        const a = new Audio(MUSIC_FILES[t.id]);
        a.loop = true;
        a.volume = musicVol;
        activeMusicAudio = a;
        activeMusicTrack = t.id;
        void a.play().catch(() => showToast(`Could not play ${MUSIC_FILES[t.id]}`));
        render();
      });
      card.appendChild(btn);
      card.appendChild(makeVerdictRow(key, card));
      card.appendChild(makeNoteInput(key));
      mGrid.appendChild(card);
    }
    body.appendChild(mGrid);

    // 2. Interactive Musical Toys Pad
    const secToys = document.createElement('div');
    secToys.className = 'sa-section';
    const secTitle = document.createElement('span');
    secTitle.textContent = 'Interactive Village Musical Toys (Pentatonic C5–E6 & Xylophone)';
    const calmToggle = document.createElement('button');
    calmToggle.type = 'button';
    calmToggle.className = `sa-pill${toysCalm ? ' active' : ''}`;
    calmToggle.textContent = toysCalm ? 'Calm Mode: ON' : 'Calm Mode: OFF';
    calmToggle.addEventListener('click', () => {
      toysCalm = !toysCalm;
      render();
    });
    secToys.append(secTitle, calmToggle);
    body.appendChild(secToys);

    const addToyPad = (voice: ToyVoice, title: string, surfaces: readonly ToyFoley[]): void => {
      const card = document.createElement('div');
      card.className = 'sa-card';
      card.style.marginBottom = '12px';
      const head = document.createElement('div');
      head.className = 'sa-row';
      head.innerHTML = `<strong style="color:#fff8e6;">${title}</strong>`;
      const runBtn = document.createElement('button');
      runBtn.type = 'button';
      runBtn.className = 'sa-btn sa-btn-play';
      runBtn.textContent = voice === 'marimba' ? '🌰 Play Acorn Run' : '🌙 Play Dusk Bell Run';
      runBtn.addEventListener('click', () => {
        const degs = voice === 'marimba' ? [7, 5, 4, 2, 0] : [4, 2, 0];
        playTones(toyRun(voice, degs, voice === 'marimba' ? 140 : 180, { calm: toysCalm }));
      });
      head.appendChild(runBtn);
      card.appendChild(head);

      const keys = document.createElement('div');
      keys.className = 'sa-keys';
      PENTA.forEach((hz, deg) => {
        const k = document.createElement('button');
        k.type = 'button';
        k.className = 'sa-key';
        k.innerHTML = `${PENTA_NAMES[deg]}<br><span style="font-size:10px;font-weight:600;color:#a8c3ef;">${Math.round(hz)}Hz</span>`;
        k.addEventListener('click', () => {
          const n = toyNote(voice, deg, surfaces, { calm: toysCalm });
          if (n.foley.length) playTones(n.foley);
          playTones(n.body);
          if (n.partial.length) playTones(n.partial);
        });
        keys.appendChild(k);
      });
      card.appendChild(keys);
      card.appendChild(makeVerdictRow(`toy:${voice}`, card));
      card.appendChild(makeNoteInput(`toy:${voice}`));
      body.appendChild(card);
    };

    addToyPad('marimba', 'Chime Footbridge & Acorn Xylophone (Marimba + Wood)', ['wood']);
    addToyPad('celesta', 'Hanging Icicles & Sun/Moon Bell (Celesta + Ice)', ['ice']);

    // Music Pond 8-Bar Major Xylophone
    const pondCard = document.createElement('div');
    pondCard.className = 'sa-card';
    pondCard.innerHTML = '<strong style="color:#fff8e6;">Music Pond 8-Bar Major Scale (C5–C6)</strong>';
    const pondKeys = document.createElement('div');
    pondKeys.className = 'sa-keys';
    MAJOR_NAMES.forEach((name, idx) => {
      const k = document.createElement('button');
      k.type = 'button';
      k.className = 'sa-key';
      k.textContent = name;
      k.addEventListener('click', () => playTones(barNote(idx)));
      pondKeys.appendChild(k);
    });
    pondCard.appendChild(pondKeys);
    pondCard.appendChild(makeVerdictRow('toy:music-pond-bars', pondCard));
    pondCard.appendChild(makeNoteInput('toy:music-pond-bars'));
    body.appendChild(pondCard);
  };

  const renderExport = (): void => {
    const md = buildReportMarkdown();
    const actions = document.createElement('div');
    actions.className = 'sa-filters';

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'sa-btn sa-btn-gold';
    copyBtn.textContent = '📋 Copy Markdown Report';
    copyBtn.addEventListener('click', () => {
      void navigator.clipboard?.writeText(md).then(
        () => showToast('Copied Markdown report to clipboard!'),
        () => showToast('Copy failed — use Download .md instead'),
      );
    });

    const dlMdBtn = document.createElement('button');
    dlMdBtn.type = 'button';
    dlMdBtn.className = 'sa-btn sa-btn-play';
    dlMdBtn.textContent = '⬇ Download Report (.md)';
    dlMdBtn.addEventListener('click', () => {
      downloadFile(`ramble-hollow-sound-audit-${Date.now()}.md`, md, 'text/markdown;charset=utf-8');
      showToast('Downloaded Markdown report');
    });

    const dlJsonBtn = document.createElement('button');
    dlJsonBtn.type = 'button';
    dlJsonBtn.className = 'sa-btn';
    dlJsonBtn.textContent = '⬇ Download JSON';
    dlJsonBtn.addEventListener('click', () => {
      const payload = {
        exportedAt: new Date().toISOString(),
        audit,
        recordedPhonemes: [...recordings.values()].map((r) => ({
          id: r.id,
          filename: `phoneme-${r.id}.${r.ext}`,
          mime: r.mime,
          durationMs: r.durationMs,
          recordedAt: r.recordedAt,
        })),
      };
      downloadFile(`ramble-hollow-sound-audit-${Date.now()}.json`, JSON.stringify(payload, null, 2), 'application/json');
      showToast('Downloaded JSON report');
    });

    const dlClipsBtn = document.createElement('button');
    dlClipsBtn.type = 'button';
    dlClipsBtn.className = 'sa-btn';
    dlClipsBtn.id = 'sa-download-clips';
    dlClipsBtn.textContent = `⬇ Download All My Clips as one zip (${recordings.size})`;
    dlClipsBtn.disabled = recordings.size === 0;
    dlClipsBtn.addEventListener('click', () => {
      void downloadAllClipsZip();
    });

    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'sa-btn sa-btn-rec';
    clearBtn.textContent = '🗑 Clear Saved Ratings';
    clearBtn.addEventListener('click', () => {
      if (!window.confirm('Clear all saved Keep / Soften / Replace ratings and notes?')) return;
      for (const k of Object.keys(audit)) delete audit[k];
      saveAuditState(audit);
      render();
      showToast('Cleared sound audit ratings');
    });

    actions.append(copyBtn, dlMdBtn, dlJsonBtn, dlClipsBtn, clearBtn);
    body.appendChild(actions);

    const pre = document.createElement('pre');
    pre.className = 'sa-pre';
    pre.textContent = md;
    body.appendChild(pre);
  };

  const render = (): void => {
    updateStatsBar();
    renderTabs();
    body.innerHTML = '';
    if (activeTab === 'phonemes') renderPhonemes();
    else if (activeTab === 'sfx') renderSfx();
    else if (activeTab === 'music') renderMusicAndToys();
    else renderExport();
  };

  render();

  // Bring back the clips saved in this browser, then keep saving each new one.
  void (async () => {
    const st = await clipStoreReady;
    if (st) {
      try {
        const saved = await st.all();
        for (const c of saved) {
          if (recordings.has(c.id)) continue;
          recordings.set(c.id, { id: c.id, blob: c.blob, url: URL.createObjectURL(c.blob), mime: c.mime, ext: c.ext, durationMs: c.durationMs, recordedAt: c.recordedAt });
        }
        if (saved.length) showToast(`Brought back ${saved.length} saved clip(s)`);
      } catch {
        // Unreadable store: new clips still try to save.
      }
      void askToKeepStorage();
    }
    root.dataset.clipStore = clipStore ? 'ready' : 'none';
    render();
  })();
}
