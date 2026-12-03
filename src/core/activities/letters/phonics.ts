/**
 * Letter sounds and the voice question (docs/plan/activities.md, founder
 * question 2). A bare sound ("mmm", "buh") needs a recorded voice: the
 * device's text-to-speech says it poorly. Until every sound line has a
 * recorded clip, the activities that lean on bare sounds (SP-03 letter
 * sounds, SP-04 first sound, SP-16 blend it) stay at their lowest level.
 *
 * The check is data, not a flag: add "audio" to every letters.phoneme.* line
 * in content/lines/letters.json and the full levels open by themselves.
 */

import letterLines from '../../../../content/lines/letters.json';
import { ALPHABET } from './words';

/** The activities that wait for recorded sounds before they go past level 1. */
export const SOUND_ACTIVITIES = ['letter-sounds', 'first-sound', 'blend-it'] as const;
export type SoundActivity = (typeof SOUND_ACTIVITIES)[number];

/** Letters with a sound line (every letter of the alphabet). */
export const PHONEME_LETTERS: readonly string[] = ALPHABET;

/** The line id that says a letter's bare sound ("Mmm."). */
export function phonemeId(letter: string): string {
  return `letters.phoneme.${letter.toLowerCase()}`;
}

type Lines = Record<string, { text: string; audio?: string }>;

/** True when every letter's sound line has a recorded clip. */
export function soundsRecorded(lines: Lines = letterLines.lines as Lines): boolean {
  return PHONEME_LETTERS.every((l) => Boolean(lines[`phoneme.${l}`]?.audio));
}

export function isSoundActivity(kind: string): kind is SoundActivity {
  return (SOUND_ACTIVITIES as readonly string[]).includes(kind);
}

/**
 * How many levels an activity may use: all of them, except the sound
 * activities, which stay at level 1 until the sounds are recorded.
 */
export function playableLevels(kind: string, levels: number, recorded = soundsRecorded()): number {
  return isSoundActivity(kind) && !recorded ? Math.min(1, levels) : levels;
}
