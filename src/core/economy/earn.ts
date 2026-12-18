/**
 * What earns hearts and stars (PANT-2640 plan section 2), in one table so
 * balancing is a one-file change. Hearts come from helping friends and
 * stories; stars still come from finishing activities (`Progress.complete`),
 * plus a bonus star the first time a friend gets a cocoa delivery.
 *
 * Plain TypeScript, no Phaser.
 */

export type EarnReason = 'delivery' | 'delivery-first' | 'story-beat' | 'story-keepsake' | 'meet-friend' | 'activity-replay' | 'trail-keepsake';

export const EARN: Record<EarnReason, { hearts: number; stars: number }> = {
  /** A finished cocoa delivery. */
  delivery: { hearts: 3, stars: 0 },
  /** On top of `delivery`, the first time this friend gets cocoa. */
  'delivery-first': { hearts: 0, stars: 1 },
  /** A story beat moves forward (replays too). */
  'story-beat': { hearts: 1, stars: 0 },
  /** On top of `story-beat`, the first time a story's keepsake is earned. */
  'story-keepsake': { hearts: 2, stars: 0 },
  /** Meeting a friend for the first time. */
  'meet-friend': { hearts: 1, stars: 0 },
  /** Finishing an activity already finished before (the first finish is its star). */
  'activity-replay': { hearts: 1, stars: 0 },
  /** Finishing a Learning Trail stepping-stone chapter. */
  'trail-keepsake': { hearts: 2, stars: 0 },
};

/** Hearts stop at this: two digits on the HUD, and three times the hearts catalog. */
export const HEART_CAP = 99;
/** Bonus stars stop at this (only deliveries pay them). */
export const BONUS_STAR_CAP = 999;
/** Each treat kind waits in the pocket at most this many times. */
export const POCKET_CAP = 3;

/**
 * Founder question 1, shipped behind a default: two jars (hearts buy friendship and world things,
 * stars buy keepsakes), or one jar holding both for the youngest. The data is the same either way.
 */
export type Jars = 'two' | 'one';
export const JARS: Jars = 'two';
