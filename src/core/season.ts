/**
 * Which season the hub's seasonal tree shows (BD-10, story K16). It follows
 * the device date (seasonOf); a grown-up can pick another season in the
 * grown-up area, for instance where the seasons run the other way round.
 * The pick is one value on this device ("kla.season"), never sent anywhere.
 */

import type { KeyValueStore } from './sound';
import { seasonOf, SEASONS, type Season } from './activities/maker/season';

export const SEASON_KEY = 'kla.season';
export type SeasonChoice = 'auto' | Season;
export const SEASON_CHOICES: readonly SeasonChoice[] = ['auto', ...SEASONS];

export class SeasonSetting {
  private value: SeasonChoice;

  constructor(private readonly store: KeyValueStore | null) {
    const saved = store?.getItem(SEASON_KEY) ?? null;
    this.value = SEASON_CHOICES.includes(saved as SeasonChoice) ? (saved as SeasonChoice) : 'auto';
  }

  /** "auto" (the device date) or the season a grown-up picked. */
  get choice(): SeasonChoice {
    return this.value;
  }

  set(choice: SeasonChoice): void {
    if (!SEASON_CHOICES.includes(choice)) return;
    this.value = choice;
    try {
      this.store?.setItem(SEASON_KEY, choice);
    } catch {
      // Storage blocked: the pick lasts until the app closes.
    }
  }

  /** The season to show on this date. */
  season(date: Date): Season {
    return this.value === 'auto' ? seasonOf(date) : this.value;
  }
}
