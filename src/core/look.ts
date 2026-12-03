/**
 * Which look the app wears.
 *
 * `classic` is the flat look that ships today (docs/art). `lantern` is the
 * painted storybook look being built place by place (docs/lantern). The
 * classic look stays the default until home base is finished; the new one is
 * switched on with `?look=lantern` and stays on for that device until
 * `?look=classic`.
 *
 * The choice is saved under its own key, apart from a child's progress, so
 * switching looks never touches stars, stickers or levels.
 */

export type Look = 'classic' | 'lantern';

export const LOOKS: readonly Look[] = ['classic', 'lantern'];
export const DEFAULT_LOOK: Look = 'classic';
export const LOOK_KEY = 'kla.look.v1';

type LookStore = Pick<Storage, 'getItem' | 'setItem'>;

export function parseLook(value: string | null | undefined): Look | null {
  return LOOKS.find((look) => look === value) ?? null;
}

/**
 * The look for this launch: the address bar wins (and is remembered), then
 * the remembered choice, then the default. A store that throws (private
 * windows) is treated as empty.
 */
export function resolveLook(search: string, store: LookStore | null): Look {
  const asked = parseLook(new URLSearchParams(search).get('look'));
  if (asked) {
    try {
      store?.setItem(LOOK_KEY, asked);
    } catch {
      // Not remembered; the address still decides this launch.
    }
    return asked;
  }
  try {
    return parseLook(store?.getItem(LOOK_KEY)) ?? DEFAULT_LOOK;
  } catch {
    return DEFAULT_LOOK;
  }
}
