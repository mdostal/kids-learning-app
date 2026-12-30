/**
 * Which look the app wears.
 *
 * `lantern` is the painted isometric look (docs/lantern). It is the game, and it
 * is what every device opens (founder, 2026-12-05 and 2026-12-12). `classic` is
 * the first flat look (docs/art). It is released on its own as Ramble Hollow
 * Classic and is not a choice in this app: no device is ever left in it.
 *
 * `?look=classic` in the address still shows the flat screens for that one
 * launch, because the tester walks and most browser specs drive them. Nothing
 * is remembered: the next launch without it is the painted look again. A choice
 * saved by an earlier build (`kla.look.v1`) is removed on launch, so a device
 * that was switched to the flat look comes back by itself.
 *
 * Inside the painted look, a place that has no painted inside yet still opens
 * as its flat screen (triage t-009 is painting them).
 */

export type Look = 'classic' | 'lantern';

export const LOOKS: readonly Look[] = ['classic', 'lantern'];
export const DEFAULT_LOOK: Look = 'lantern';
/** Where earlier builds saved the look. Only ever removed now. */
export const OLD_LOOK_KEY = 'kla.look.v1';
/**
 * The name of a page global the browser specs set before the app starts (tests/e2e/test.ts), to begin a spec
 * in the flat screens. It lives for one page load and is never stored, so it cannot leave a device anywhere.
 */
export const TEST_LOOK_GLOBAL = '__klaTestLook';

/**
 * A page global the tap sweep (tools/taps/sweep.mjs) sets before the app starts: when it is there, the game is
 * also put on `window.__klaGame` so the sweep can list every tappable object. Like the look pin, it lives for
 * one page load and only a test browser sets it; a child's device never has it.
 */
export const TEST_GAME_GLOBAL = '__klaTapSweep';

type LookStore = Pick<Storage, 'removeItem'>;

export function parseLook(value: string | null | undefined): Look | null {
  return LOOKS.find((look) => look === value) ?? null;
}

/**
 * The look for this launch: the address bar, then the specs' pin, then the
 * painted look. Nothing is saved. A store that throws (private windows) is
 * treated as empty.
 */
export function resolveLook(search: string, store: LookStore | null, pin?: unknown): Look {
  try {
    store?.removeItem(OLD_LOOK_KEY);
  } catch {
    // Nothing to forget.
  }
  return parseLook(new URLSearchParams(search).get('look')) ?? parseLook(typeof pin === 'string' ? pin : null) ?? DEFAULT_LOOK;
}
