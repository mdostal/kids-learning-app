/**
 * The boot screen's progress (C6; founder playtest 2026-12-05: "loading bar and whatnot is
 * needed"). The guide by his frosty window is plain HTML in index.html (tools/boot/), so it moves from the
 * first paint, before any script has loaded; this clears the panes and lights the lanterns as the game loads.
 *
 * Loading happens in steps, each with its share: the game's script (done once main.ts
 * runs), the art (BootScene's loader) and the world round the guide (the home scene's loader).
 * It never goes back and reads 1 only when the first place is on screen.
 */
export const BOOT_STEPS = {
  script: [0, 0.1],
  art: [0.1, 0.5],
  world: [0.5, 0.95],
} as const satisfies Record<string, readonly [number, number]>;

export type BootStep = keyof typeof BOOT_STEPS;

export class BootProgress {
  private value = 0;
  private finished = false;

  /** `show` gets every new value, 0 to 1, and is told when the boot is done. */
  constructor(private readonly show: (value: number, done: boolean) => void) {}

  get progress(): number {
    return this.value;
  }

  get done(): boolean {
    return this.finished;
  }

  /** A step is `fraction` (0 to 1) of the way through. Ignored once the boot is done, so a later reload of a scene does not touch the bar. */
  step(name: BootStep, fraction: number): void {
    const [from, to] = BOOT_STEPS[name];
    const f = Number.isFinite(fraction) ? Math.min(1, Math.max(0, fraction)) : 0;
    this.set(from + (to - from) * f);
  }

  /** The first place is on screen: the bar fills and the boot screen goes. */
  finish(): void {
    if (this.finished) return;
    this.value = 1;
    this.finished = true;
    this.show(1, true);
  }

  private set(v: number): void {
    // Two decimals: what the page shows, and small loader steps do not flood it.
    const rounded = Math.round(v * 100) / 100;
    if (this.finished || rounded <= this.value) return;
    this.value = rounded;
    this.show(rounded, false);
  }
}

/** More small pictures than this missing at once is a network that is gone, not a file that is. */
const FEW = 3;

/**
 * Whether the game may open although these files did not come (t-130). Never without one a child cannot do without,
 * and never while many are missing. A few small ones: only when loading the page again has not helped.
 */
export function mayOpenWithout(missing: readonly string[], needed: (key: string) => boolean, triedAgain: boolean): boolean {
  if (missing.length === 0) return true;
  return triedAgain && missing.length <= FEW && !missing.some(needed);
}
