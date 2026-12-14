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
export type BeatTrigger = 'tapFriend' | 'tapThing' | 'tapProp' | 'reachFriend';

export const BEAT_TRIGGERS: readonly BeatTrigger[] = ['tapFriend', 'tapThing', 'tapProp', 'reachFriend'];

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
  /** How many taps on the thing it takes (`tapThing`); the earlier ones just play the usual reaction. */
  taps?: number;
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
  friend: FriendId;
  /** The world tile the whole story is played on. */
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
export const MITTEN_STORY: Story = {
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
};

/** Every story, in the order a child meets them. */
export const STORIES: readonly Story[] = [MITTEN_STORY];

export const STORY_IDS: readonly string[] = STORIES.map((s) => s.id);

/** Every line a story says, for the line catalog check. */
export const STORY_LINES: readonly string[] = STORIES.flatMap((s) => s.beats.map((b) => b.line));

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
export function beatDone(beat: StoryBeat, event: { trigger: BeatTrigger; thing?: string; tapCount?: number }): boolean {
  if (beat.trigger === 'reachFriend') return event.trigger === 'reachFriend' || event.trigger === 'tapFriend';
  if (event.trigger !== beat.trigger) return false;
  if (beat.trigger !== 'tapThing') return true;
  return event.thing === beat.thing && (event.tapCount ?? 1) >= (beat.taps ?? 1);
}
