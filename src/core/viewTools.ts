/**
 * View tools: a small corner panel for trying how the painted world is framed
 * (zoom in and out, and a flatter or steeper look). Founder, 2026-12-05: for us
 * to test and get feedback for now; it may become a setting children use later.
 *
 * Off unless `?tools=1` is in the address. That choice is remembered on the
 * device (so a tablet can be handed to a child), and `?tools=0` turns it off.
 * The view itself is one small value on the device. Nothing here is about a
 * child and nothing is sent anywhere.
 */

export const TOOLS_KEY = 'kla.tools.v1';
export const VIEW_KEY = 'kla.view.v1';

export interface View {
  /** Camera zoom: below 1 shows more of the world, above 1 comes in closer. */
  readonly zoom: number;
  /** Up-and-down stretch on top of the zoom: below 1 squashes (more side-on), above 1 stretches (more top-down). */
  readonly tilt: number;
}

export const DEFAULT_VIEW: View = { zoom: 1, tilt: 1 };
export const ZOOM_STEPS: readonly number[] = [0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.15, 1.3, 1.5, 1.75, 2];
export const TILT_STEPS: readonly number[] = [0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.35];

type Store = { getItem(key: string): string | null; setItem(key: string, value: string): void };

/** Whether the panel shows: the address wins and is remembered, then the remembered choice. */
export function toolsOn(search: string, store: Store | null): boolean {
  const asked = new URLSearchParams(search).get('tools');
  if (asked === '1' || asked === '0') {
    try {
      store?.setItem(TOOLS_KEY, asked);
    } catch {
      // Not remembered; the address still decides this launch.
    }
    return asked === '1';
  }
  try {
    return store?.getItem(TOOLS_KEY) === '1';
  } catch {
    return false;
  }
}

/** The nearest allowed step to a value. */
function snap(steps: readonly number[], v: number): number {
  let best = steps[0];
  for (const s of steps) if (Math.abs(s - v) < Math.abs(best - v)) best = s;
  return best;
}

/** A saved view, with anything odd replaced by the default and every value on a step. */
export function parseView(raw: string | null | undefined): View {
  try {
    const v = JSON.parse(raw ?? 'null') as Partial<View> | null;
    const zoom = typeof v?.zoom === 'number' && Number.isFinite(v.zoom) ? snap(ZOOM_STEPS, v.zoom) : 1;
    const tilt = typeof v?.tilt === 'number' && Number.isFinite(v.tilt) ? snap(TILT_STEPS, v.tilt) : 1;
    return { zoom, tilt };
  } catch {
    return DEFAULT_VIEW;
  }
}

/** One step of zoom or tilt in a direction, stopping at the ends. */
export function stepView(view: View, what: keyof View, dir: 1 | -1): View {
  const steps = what === 'zoom' ? ZOOM_STEPS : TILT_STEPS;
  const i = steps.indexOf(snap(steps, view[what]));
  const next = steps[Math.max(0, Math.min(steps.length - 1, i + dir))];
  return { ...view, [what]: next };
}

/** The view, kept on the device, with listeners for the scene that shows it. */
export class ViewSetting {
  private view: View;
  private readonly listeners = new Set<(v: View) => void>();

  constructor(private readonly store: Store | null) {
    let raw: string | null;
    try {
      raw = store?.getItem(VIEW_KEY) ?? null;
    } catch {
      raw = null;
    }
    this.view = parseView(raw);
  }

  get(): View {
    return this.view;
  }

  set(view: View): void {
    this.view = { zoom: snap(ZOOM_STEPS, view.zoom), tilt: snap(TILT_STEPS, view.tilt) };
    try {
      this.store?.setItem(VIEW_KEY, JSON.stringify(this.view));
    } catch {
      // Kept for this launch only.
    }
    for (const fn of this.listeners) fn(this.view);
  }

  onChange(fn: (v: View) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
}

/** The one view setting for this launch; the home scene reads it and the panel changes it. */
let shared: ViewSetting | null = null;
export function viewSetting(store: Store | null = null): ViewSetting {
  shared ??= new ViewSetting(store);
  return shared;
}
