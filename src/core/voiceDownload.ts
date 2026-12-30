/**
 * Saving a second voice for offline (a proposal, switched OFF: OFFLINE_VOICE_DOWNLOAD).
 *
 * Only the default voice is in the first-visit install (≤ 55 MB); a full second voice set (~19 MB)
 * would not fit. With the switch on, a grown-up, behind the gate, can pick "Save for offline" on a
 * confirmed voice that is not in the install: the page asks the service worker (public/sw-update.js,
 * `KLA_SAVE_VOICE`) to download that voice's packs from this same site once, with a progress line,
 * into its own cache. From then on the voice plays fully offline, cut out of its packs like the
 * default one. Nothing is sent: it is the same kind of download as the install, one time, never
 * during play, and only when a grown-up asks. No code here talks to the network itself.
 *
 * Which sets are saved is remembered on this device (`kla.voice.saved.v1`).
 */
import { BASE_VOICE, VOICE_SET_RE } from './voicePack';

/** The switch. Off until the founder confirms the one-time download (PR "Voice Studio 2"). */
export const OFFLINE_VOICE_DOWNLOAD = false;

export const SAVED_VOICES_KEY = 'kla.voice.saved.v1';
export const SAVE_VOICE_MESSAGE = 'KLA_SAVE_VOICE';

type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** The switch for this launch: OFFLINE_VOICE_DOWNLOAD, or `?voiceDownload=1` on a dev/preview host. */
export function voiceDownloadOn(search: string, devHost: boolean): boolean {
  return OFFLINE_VOICE_DOWNLOAD || (devHost && new URLSearchParams(search).get('voiceDownload') === '1');
}

export function savedVoices(store: Store | null): Set<string> {
  try {
    const raw = JSON.parse(store?.getItem(SAVED_VOICES_KEY) ?? '[]') as unknown;
    return new Set(Array.isArray(raw) ? raw.filter((v): v is string => typeof v === 'string' && VOICE_SET_RE.test(v)) : []);
  } catch {
    return new Set();
  }
}

export function markVoiceSaved(store: Store | null, voice: string): void {
  try {
    store?.setItem(SAVED_VOICES_KEY, JSON.stringify([...savedVoices(store), voice].sort()));
  } catch {
    // Not remembered: the clips are still in the cache.
  }
}

/** What the service worker says back while it saves a voice. */
export type SaveMessage = { type: 'progress'; done: number; total: number } | { type: 'done'; ok: boolean; error?: string };

/** The part of a service worker container this needs (a stand-in in the tests). */
export interface WorkerLink {
  readonly controller: { postMessage(message: unknown, transfer: Transferable[]): void } | null;
}

/**
 * Asks the service worker to save a voice set's packs for offline. `onProgress` hears (packs done, packs
 * in all). Resolves true once every pack is saved; false when there is no service worker (a dev server,
 * the store app) or the download failed (offline, say).
 */
export function saveVoiceOffline(link: WorkerLink | null, voice: string, onProgress: (done: number, total: number) => void, store: Store | null): Promise<boolean> {
  const worker = link?.controller;
  if (!worker || !VOICE_SET_RE.test(voice)) return Promise.resolve(false);
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = (e: MessageEvent<SaveMessage>) => {
      const m = e.data;
      if (m?.type === 'progress') onProgress(m.done, m.total);
      else if (m?.type === 'done') {
        channel.port1.close();
        if (m.ok) markVoiceSaved(store, voice);
        resolve(m.ok);
      }
    };
    try {
      worker.postMessage({ type: SAVE_VOICE_MESSAGE, voice }, [channel.port2]);
    } catch {
      resolve(false);
    }
  });
}

/**
 * Later clips of the default voice (content/voice-later.json, scripts/voice-sets.mjs).
 *
 * The first download has a size limit, so the voice's newer clips are packed apart and stay out of the
 * install. Once the game is saved, the page asks the service worker for them with the same message a
 * second voice uses (`KLA_SAVE_VOICE`, the name `leda-later`): the worker fetches those packs from this
 * same site into their own cache, a pack at a time, and from then on plays those lines from the device.
 * It is asked at each launch (a pack already saved is not fetched again), needs no tap, and nothing
 * waits for it: until a pack has arrived its lines are spoken by the device. No code here talks to the
 * network itself.
 */
export const LATER_SUFFIX = '-later';
export const laterPacks = (voice: string): string => `${voice}${LATER_SUFFIX}`;

/** The part of a service worker container fetchLaterClips needs (a stand-in in the tests). */
export interface ReadyLink {
  readonly ready: Promise<{ readonly active: { postMessage(message: unknown, transfer: Transferable[]): void } | null }>;
}

/** With no word from the worker for this long, the later clips are taken to have ended (the browser stopped it). */
const SILENT_MS = 120_000;

/**
 * Asks the service worker, once it is in charge, to fetch the default voice's later clips. True when it was asked.
 * `over` is called once, when they have arrived, failed, or are not coming: the background packs start after it (src/core/packs.ts).
 */
export async function fetchLaterClips(link: ReadyLink | null, voice: string = BASE_VOICE, over: () => void = () => undefined): Promise<boolean> {
  try {
    const worker = link && (await link.ready).active;
    if (!worker) {
      over();
      return false;
    }
    const { port1, port2 } = new MessageChannel();
    const end = () => {
      clearTimeout(timer);
      port1.close();
      over();
    };
    let timer = setTimeout(end, SILENT_MS);
    port1.onmessage = (e: MessageEvent<SaveMessage>) => {
      clearTimeout(timer);
      if (e.data.type === 'done') end();
      else timer = setTimeout(end, SILENT_MS);
    };
    worker.postMessage({ type: SAVE_VOICE_MESSAGE, voice: laterPacks(voice) }, [port2]);
    return true;
  } catch {
    over();
    return false;
  }
}
