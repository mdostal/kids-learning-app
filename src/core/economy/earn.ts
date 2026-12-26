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

/**
 * What the two counters mean, in words for a grown-up (the grown-ups' area, Progress). Built from the
 * table above so it stays true when the numbers change. `shop` says what each kind buys
 * (src/core/economy/catalog.ts gives it from the shop's own list).
 */
export function tokensExplained(shop: { hearts: readonly string[]; stars: readonly string[] }): { stars: string; hearts: string; spend: string } {
  const n = (count: number): string => `${count} ${count === 1 ? 'heart' : 'hearts'}`;
  const list = (words: readonly string[]): string => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`);
  return {
    stars: 'A star is for learning: one for each game finished for the first time, and one the first time each friend gets a cocoa delivery.',
    hearts:
      `A heart is for kindness and for coming back: ${n(EARN['activity-replay'].hearts)} for playing a finished game again, ` +
      `${n(EARN['meet-friend'].hearts)} for meeting a new friend, ${n(EARN['story-beat'].hearts)} for each step of a story ` +
      `(${EARN['story-keepsake'].hearts} more the first time its keepsake is earned), ${n(EARN.delivery.hearts)} for bringing a friend cocoa ` +
      `and ${n(EARN['trail-keepsake'].hearts)} for finishing a chapter of today's path. The jar holds up to ${HEART_CAP}.`,
    spend:
      `Both are spent at the Cozy Shop inside the house: hearts on ${list(shop.hearts)}; stars on ${list(shop.stars)}. ` +
      'Nothing costs money, and a wrong answer never takes one away.',
  };
}
