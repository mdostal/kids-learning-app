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
import { VOICE_SET_RE } from './voicePack';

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
