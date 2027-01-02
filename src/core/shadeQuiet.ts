/**
 * A child taps a sign twice, or more, as quickly as she can: the taps after the one that opened the card fall beside
 * it and closed it again (ow-20, the coast walk). So a tap beside it counts only when it has been open for a moment
 * and she has stopped tapping; never longer than `most`, and the two buttons never wait. In ms.
 */
export const SHADE_QUIET = { open: 700, still: 450, most: 2500 } as const;

/** Whether a tap beside the card means "not now" yet (`SHADE_QUIET`). */
export class ShadeQuiet {
  private last: number;

  constructor(private readonly opened: number) {
    this.last = opened;
  }

  over(now: number): boolean {
    const since = now - this.last;
    this.last = now;
    const open = now - this.opened;
    return open >= SHADE_QUIET.most || (open >= SHADE_QUIET.open && since >= SHADE_QUIET.still);
  }
}
