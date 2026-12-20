/**
 * "Hear my takes in the game" (Voice Studio, dev/preview only).
 *
 * Lazy-loaded by src/main.ts only when `isDevMapAllowed()` and the switch is on, and awaited
 * before the game boots, so his takes are in the catalog before the first line is spoken. The takes
 * are those of the voice set the studio records into now (its voice picker). Each take becomes a
 * blob: URL on this device; nothing is fetched or sent.
 */
import { LINES } from '../../content';
import type { LineCatalog } from '../../core/lines';
import { STUDIO_VOICE_KEY } from '../../core/voiceSections';
import { FOUNDER_VOICE, layerTakes, TakeIndex } from '../../core/voiceStudio';
import { TakeStore } from './voiceStudioStore';

/** A function that layers his takes over the game's voiced catalog (or leaves it as it is if there are none). */
export async function loadTakesOverlay(): Promise<(voiced: LineCatalog) => LineCatalog> {
  const store = await TakeStore.open();
  if (!store) return (voiced) => voiced;
  let voice = FOUNDER_VOICE;
  try {
    voice = localStorage.getItem(STUDIO_VOICE_KEY) ?? FOUNDER_VOICE;
  } catch {
    // The founder's.
  }
  const takes = TakeIndex.forVoice(await store.allTakes(), voice);
  store.close();
  const urls = new Map<string, string>();
  const n = takes.byKey.size;
  (window as unknown as { __voiceStudioTakes?: number }).__voiceStudioTakes = n;
  return (voiced) =>
    layerTakes(voiced, LINES, takes, (t) => {
      let url = urls.get(t.key);
      if (!url) {
        url = URL.createObjectURL(t.blob);
        urls.set(t.key, url);
      }
      return url;
    });
}
