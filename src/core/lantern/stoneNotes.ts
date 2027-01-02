/**
 * The stepping stones over the sea sound under the guide's feet (ow-23): one soft note after the other, each higher than
 * the one before, from the shore he leaves to the shore he comes to, whichever way he goes. There are about thirty stones
 * and he passes three to five a second, so not every stone has a note: each crossing is cut into a few equal stretches.
 *
 * Pure data and maths (no Phaser, no sound). Points are in the painting's own pixels.
 */

import type { Pt } from './homeMap';

export interface StoneCrossing {
  id: string;
  /** The water's edge on both sides: each crossing runs from west to east all the way. */
  from: number;
  to: number;
  /** The strip of water the stones lie in. */
  top: number;
  bottom: number;
  /** How many notes from shore to shore, no more than the eight of the scale. */
  notes: number;
}

export const STONE_CROSSINGS: readonly StoneCrossing[] = [
  // From the land of the stage to the first island.
  { id: 'first', from: 7180, to: 7925, top: 540, bottom: 720, notes: 8 },
  // From the first island to the second, steeply up.
  { id: 'second', from: 8762, to: 9015, top: 80, bottom: 310, notes: 5 },
  // From the second island to the hamlet.
  { id: 'hamlet', from: 7830, to: 8450, top: -400, bottom: -220, notes: 8 },
];

export interface StoneNote {
  crossing: string;
  /** Scale degree: how many notes it is away from where he stepped onto the stones. */
  note: number;
}

/** Follows his feet, frame by frame. */
export class StoneSteps {
  private on: StoneCrossing | null = null;
  private first = 0;
  private last = 0;

  /** His feet are here now (null: off the ground). The note that begins, or nothing. */
  step(feet: Pt | null): StoneNote | null {
    const c = feet && STONE_CROSSINGS.find((s) => feet.x >= s.from && feet.x < s.to && feet.y >= s.top && feet.y <= s.bottom);
    if (!c || !feet) {
      this.on = null;
      return null;
    }
    const at = Math.floor(((feet.x - c.from) / (c.to - c.from)) * c.notes);
    if (this.on === c && at === this.last) return null;
    if (this.on !== c) this.first = at;
    this.on = c;
    this.last = at;
    return { crossing: c.id, note: Math.abs(at - this.first) };
  }
}
