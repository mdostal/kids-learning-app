/**
 * Stories: small errands a friend needs help with, told in pictures and played
 * by walking and tapping around the home map (PANT-1809, built in PANT-2382).
 *
 * The rules every story follows and Story 1 in full are in
 * `docs/lantern/stories.md`. A story has 3 to 5 beats, no fail state and no
 * timer; the beat a child reached is saved with their progress
 * (`Progress.stories`), and the ending gives one keepsake sticker for the
 * "Stories" page of the sticker book.
 *
 * Pure data and maths (no Phaser), like `worldThings.ts`. Points are in the
 * painting's own pixels. `tests/unit/stories.test.ts` checks that every thing,
 * junction and friend a beat names exists on the map, so a map change can't
 * strand a story.
 */

import type { FriendId } from './friends';
import type { Pt, TrailNode } from './homeMap';

/**
 * What moves a beat on:
 * - `tapFriend`: the child taps the story's friend.
 * - `tapThing`: the child taps a world thing (`WORLD_THINGS`), `taps` times in all.
 * - `tapProp`: the child taps the story's prop where it lies.
 * - `reachFriend`: the guide gets to the friend (walked there, or the friend was tapped).
 */
export type BeatTrigger = 'tapFriend' | 'tapThing' | 'tapProp' | 'reachFriend' | 'rub' | 'bringTo' | 'tapSpot' | 'tapTuft';

export const BEAT_TRIGGERS: readonly BeatTrigger[] = ['tapFriend', 'tapThing', 'tapProp', 'reachFriend', 'rub', 'bringTo', 'tapSpot', 'tapTuft'];

/**
 * What the friend does when a beat is done, on the shared rig:
 * - `shiver`: a shivery wiggle, showing a bare paw.
 * - `cheer`: puts the prop on, claps both paws and plays its greeting.
 * - `seat`: sits behind the guide on the sled for the ride.
 */
export type FriendMoment = 'shiver' | 'cheer' | 'seat';

/** Where the story's prop is after a beat: lying on the snow, or carried in the guide's paw (`hold`). */
export type PropPlace = { lie: Pt } | 'hold' | 'worn';

export interface StoryBeat {
  trigger: BeatTrigger;
  /** The world thing tapped (`tapThing` only): an id from `WORLD_THINGS`. */
  thing?: string;
  /** Counted actions, including washes, brushes and stirs. */
  taps?: number;
  countLines?: readonly string[];
  target?: string;
  /** The trail junction the guide stands on for this beat. */
  node: TrailNode;
  /** The guide's line when the beat is done (8 words or fewer). */
  line: string;
  /** What the friend does when the beat is done. */
  moment?: FriendMoment;
  /** Where the prop is once the beat is done; missing means unchanged. */
  prop?: PropPlace;
  /** The picture in the friend's bubble while this beat waits ('prop' shows the story's prop). */
  bubble?: 'prop';
}

export interface Story {
  /** Unique id, saved in the child's record. */
  id: string;
  /** The friend who needs help. */
  friend: FriendId | 'crab';
  after?: string;
  waitAt?: Pt;
  /** Painted place id when the story plays inside a painted place instead of on the home map. */
  placeId?: string;
  /** The world tile the whole story is played on (or the place's home tile). */
  tile: { col: number; row: number };
  /** The story's prop: a texture key for the picture that lies on the snow and rides in the guide's paw. */
  prop: string;
  /** The keepsake sticker earned at the end: a texture key for the "Stories" page. */
  keepsake: string;
  /** What the guide names once during the ending (spoken, never tested). */
  learning: string;
  beats: readonly StoryBeat[];
}

/** Where the mitten lies under the west firs once the second shake knocks it down. */
export const MITTEN_DROP: Pt = { x: 250, y: 745 };

/** Story 1: Nubbin's Missing Mitten (docs/lantern/stories.md). */
export const MITTEN_STORY = {
  id: 'mitten',
  friend: 'nubbin',
  tile: { col: 0, row: 0 },
  prop: 'lantern.story.mitten',
  keepsake: 'lantern.sticker.mitten-pair',
  learning: 'a pair',
  beats: [
    // 1. Chilly friend: Nubbin by the plaza with one mitten on.
    { trigger: 'tapFriend', node: 'plaza', line: 'lantern.story.mitten.1', moment: 'shiver', bubble: 'prop' },
    // 2. Where did it go? The firs drop the mitten on the second shake.
    { trigger: 'tapThing', thing: 'firs-west', taps: 2, node: 'sledHill', line: 'lantern.story.mitten.2', prop: { lie: MITTEN_DROP }, bubble: 'prop' },
    // 3. Pick it up: the guide carries it.
    { trigger: 'tapProp', node: 'sledHill', line: 'lantern.story.mitten.3', prop: 'hold', bubble: 'prop' },
    // 4. Give it back: a pair of mittens.
    { trigger: 'reachFriend', node: 'plaza', line: 'lantern.story.mitten.4', moment: 'cheer', prop: 'worn' },
    // 5. Warm and happy: ride the sled together.
    { trigger: 'tapThing', thing: 'sled', taps: 1, node: 'sledHill', line: 'lantern.story.mitten.5', moment: 'seat' },
  ],
} satisfies Story;

// Leave room for the Shell Sort and Rhyme Basket signs on the east beach.
export const GARDEN_STORY = {
  turnips: [{ x: 2110, y: 1040 }, { x: 2180, y: 1030 }, { x: 2250, y: 1040 }],
  barrel: { x: 2346, y: 1118 }, pot: { x: 2126, y: 1338 },
};
export const MOUNDS = [{ x: 2045, y: 560 }, { x: 2118, y: 502 }, { x: 2185, y: 437 }];

export const SOUP_STORY = {
  id: 'soup', after: 'mitten', friend: 'pipkin', waitAt: { x: 2190, y: 1200 },
  tile: { col: 1, row: 1 }, prop: 'bowl', keepsake: 'bowl', learning: 'count to three',
  beats: [
    { trigger: 'tapFriend', node: 'farm', line: 'lantern.story.soup.1', moment: 'shiver' },
    { trigger: 'tapProp', target: 'turnips', taps: 3, node: 'farm', line: 'lantern.story.soup.2',
      countLines: ['lantern.story.soup.count.1', 'lantern.story.soup.count.2'] },
    { trigger: 'rub', target: 'barrel', taps: 3, node: 'farm', line: 'lantern.story.soup.3' },
    { trigger: 'bringTo', target: 'pot', taps: 3, node: 'farm', line: 'lantern.story.soup.4',
      countLines: ['lantern.story.soup.count.3', 'lantern.story.soup.count.4'] },
    { trigger: 'reachFriend', node: 'farm', line: 'lantern.story.soup.5' },
  ],
} satisfies Story;

export const SHELL_STORY = {
  id: 'shell', after: 'soup', friend: 'crab', waitAt: { x: 2340, y: 650 },
  tile: { col: 1, row: 0 }, prop: 'spiral', keepsake: 'spiral', learning: 'compare sizes',
  beats: [
    { trigger: 'tapFriend', node: 'sands', line: 'lantern.story.shell.1' },
    { trigger: 'rub', target: 'mounds', taps: 3, node: 'sands', line: 'lantern.story.shell.2',
      countLines: ['lantern.story.shell.count.1', 'lantern.story.shell.count.2'] },
    { trigger: 'tapProp', target: 'spiral', node: 'sands', line: 'lantern.story.shell.3' },
    { trigger: 'reachFriend', node: 'sands', line: 'lantern.story.shell.4' },
  ],
} satisfies Story;

export const BUTTON_STORY = {
  id: 'button', after: 'shell', friend: 'nubbin',
  tile: { col: 1, row: 1 }, prop: 'button', keepsake: 'button', learning: 'match sizes',
  beats: [
    { trigger: 'tapFriend', target: 'nubbin', node: 'house', line: 'lantern.story.button.1' },
    { trigger: 'rub', target: 'boot-tray', taps: 2, node: 'house', line: 'lantern.story.button.2',
      countLines: ['lantern.story.button.count.1'] },
    { trigger: 'tapProp', target: 'boot-tray', node: 'house', line: 'lantern.story.button.3', prop: 'hold' },
    { trigger: 'bringTo', target: 'sewing-basket', taps: 4, node: 'house', line: 'lantern.story.button.4',
      countLines: ['lantern.story.button.count.2', 'lantern.story.button.count.3', 'lantern.story.button.count.4'], prop: 'worn' },
    { trigger: 'tapSpot', target: 'mirror', node: 'house', line: 'lantern.story.button.5' },
  ],
} satisfies Story;

/** Story 5 (PANT-2656): The Tumbled Star's Cloud Trampoline inside Cloud Meadow's sky archipelago. */
export const STAR_STORY = {
  id: 'star', after: 'button', friend: 'puff', placeId: 'cloud-meadow-sky',
  tile: { col: -1, row: 0 }, prop: 'lantern.story.star', keepsake: 'lantern.sticker.star-kite', learning: 'count to three',
  beats: [
    // 1. Puff sits in the cloud hammock pointing to a little star sunk in the right-hand tuft.
    { trigger: 'tapFriend', target: 'puff', node: 'calm', line: 'lantern.story.star.1', bubble: 'prop' },
    // 2. Three bounces on the right-hand tuft pop the star onto the cloud deck.
    { trigger: 'tapTuft', target: 'tuft-right', taps: 3, node: 'calm', line: 'lantern.story.star.2',
      countLines: ['lantern.story.star.count.1', 'lantern.story.star.count.2'], bubble: 'prop' },
    // 3. Pick up the twinkling star from the deck.
    { trigger: 'tapProp', target: 'star-drop', node: 'calm', line: 'lantern.story.star.3', prop: 'hold', bubble: 'prop' },
    // 4. Tie the star to the arching rainbow kite tether so it rides back up to the sky.
    { trigger: 'tapSpot', target: 'rainbow-kite', node: 'calm', line: 'lantern.story.star.4', prop: 'worn' },
    // 5. Twinkle thank-you from Puff in the hammock -> star-on-a-kite keepsake sticker.
    { trigger: 'reachFriend', target: 'puff', node: 'calm', line: 'lantern.story.star.5', moment: 'cheer' },
  ],
} satisfies Story;

/** Every story, in the order a child meets them. */
export const STORIES: readonly Story[] = [MITTEN_STORY, SOUP_STORY, SHELL_STORY, BUTTON_STORY, STAR_STORY];

export const STORY_IDS: readonly string[] = STORIES.map((s) => s.id);

/** Every line a story says, for the line catalog check. */
export const STORY_LINES: readonly string[] = STORIES.flatMap((s) => s.beats.flatMap((b) => [b.line, ...(b.countLines ?? [])]));

export function isStoryId(id: string): boolean {
  return STORY_IDS.includes(id);
}

export function findStory(id: string): Story | undefined {
  return STORIES.find((s) => s.id === id);
}

/** A story the child has started: how many beats are done, and whether the keepsake is theirs. */
export interface StoryProgress {
  /** Beats done in the current play, 0 to the story's beat count. */
  beat: number;
  /** The keepsake was earned (kept for good; replays don't take it away). */
  keepsake: boolean;
  step?: number;
  plays?: number;
  day?: string;
  /** Three bits preserve which roots were picked in any order. */
  picked?: number;
}

/** The beat waiting for the child, or undefined when the story is finished. */
export function nextBeat(story: Story, p: StoryProgress | undefined): StoryBeat | undefined {
  return story.beats[p?.beat ?? 0];
}

/** Where the prop is with `beatsDone` beats done: the last beat that moved it decides, missing means not out yet. */
export function propPlace(story: Story, beatsDone: number): PropPlace | undefined {
  let at: PropPlace | undefined;
  for (const b of story.beats.slice(0, beatsDone)) if (b.prop !== undefined) at = b.prop;
  return at;
}

/**
 * Whether a tap or arrival moves the waiting beat on. `tapCount` is how many
 * times the beat's thing has been tapped during this beat, this tap included.
 */
export function beatDone(beat: StoryBeat, event: { trigger: BeatTrigger; thing?: string; target?: string; tapCount?: number }): boolean {
  if (beat.trigger === 'reachFriend') return event.trigger === 'reachFriend' || event.trigger === 'tapFriend';
  if (event.trigger !== beat.trigger) return false;
  if (beat.target !== event.target) return false;
  return event.thing === beat.thing && (event.tapCount ?? 1) >= (beat.taps ?? 1);
}

type Saves = Record<string, StoryProgress>;
export function storyOpen(story: Story, saves: Saves): boolean {
  return !story.after || !!saves[story.id] || !!saves[story.after]?.keepsake;
}

/** Derived basket contents, including a partial wash or a pot already filled. */
export function basket(p?: StoryProgress): string | undefined {
  if (!p) return;
  const step = p.step ?? 0;
  if (p.beat === 1 && step) return 'basket' + 'm'.repeat(step);
  if (p.beat === 2) return 'basket' + 'c'.repeat(step) + 'm'.repeat(3 - step);
  if (p.beat === 3 && !step) return 'basketccc';
}

export function heldProp(saves: Saves): { story: string; key: string } | undefined {
  for (const story of STORIES) {
    const p = saves[story.id];
    if (!p) continue;
    if (story === BUTTON_STORY && p.step && nextBeat(story, p)?.trigger === 'bringTo') continue;
    if (story === SOUP_STORY && basket(p)) return { story: story.id, key: basket(p)! };
    if (story.waitAt ? p.beat === story.beats.length - 1 : propPlace(story, p.beat) === 'hold')
      return { story: story.id, key: story.prop };
  }
}

/** Unfinished sewing keeps Nubbin. When both replays are due, the earlier story goes first. */
export function mittenReplayDue(saves: Saves, today: string): boolean {
  const mitten = saves.mitten;
  if (!mitten?.keepsake || nextBeat(MITTEN_STORY, mitten) || mitten.day === today) return false;
  if (!storyOpen(BUTTON_STORY, saves)) return true;
  if (nextBeat(BUTTON_STORY, saves.button)) return false;
  // A legacy mitten without a date should not displace a dated sewing replay.
  return !!mitten.day || saves.button?.day === today;
}

export function sewingOpen(saves: Saves, today?: string): boolean {
  return storyOpen(BUTTON_STORY, saves) && !nextBeat(MITTEN_STORY, saves.mitten)
    && (!!nextBeat(BUTTON_STORY, saves.button) || (!!today && saves.button?.day !== today && !mittenReplayDue(saves, today)));
}
