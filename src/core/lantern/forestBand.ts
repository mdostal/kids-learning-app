/**
 * Pure data & harmony patterns for the Whisper Woods Forest Music Circle.
 *
 * Three woodland friends (Owlet on celesta chimes, Mouse on acorn marimba,
 * Chick on soft woodblock/bass) gather around the Acorn Xylophone clearing in
 * Whisper Woods (`(640, -325)`), autoplaying gentle pentatonic songs together
 * whenever the player walks into the clearing — and kids can tap any musician
 * to toggle them in/out or jam along on the xylophone logs!
 *
 * Pure data/math (no Phaser), unit-testable.
 */

import type { Critter } from '../activities/finds/everywhere';
import type { ToyFoley, ToyVoice } from './foleyToys';
import type { Pt } from './homeMap';

export type BandMemberId = 'owlet' | 'mouse' | 'chick';

export interface BandMemberDef {
  readonly id: BandMemberId;
  readonly name: string;
  readonly critter: Critter;
  /** Position in home-map painting pixels around the Acorn Xylophone clearing. */
  readonly at: Pt;
  readonly voice: ToyVoice;
  readonly foley: readonly ToyFoley[];
  readonly noteColor: string;
}

export interface BandSong {
  readonly id: string;
  readonly title: string;
  /** Milliseconds between 8th-note steps (slower in calm mode). */
  readonly stepMs: number;
  /** Scale degrees (0..7 of PENTA) or null for a rest, per band member (same step length). */
  readonly tracks: Readonly<Record<BandMemberId, readonly (number | null)[]>>;
}

/** Center of the Whisper Woods Forest Music Circle (painting px, centered on Acorn Xylophone). */
export const FOREST_BAND_CENTER: Pt = { x: 635, y: -330 };

/** Proximity radii (painting px) for auto-starting and auto-pausing the Forest Music Circle. */
export const FOREST_BAND_ENTER_R = 230;
export const FOREST_BAND_LEAVE_R = 340;

/** The Conductor Stump (tap to switch song or toggle jam) in painting px. */
export const FOREST_BAND_STUMP: Pt = { x: 500, y: -342 };

export const BAND_MEMBERS: readonly BandMemberDef[] = [
  {
    id: 'owlet',
    name: 'Owlet Chimes',
    critter: 'owlet',
    at: { x: 562, y: -378 },
    voice: 'celesta',
    foley: ['ice'],
    noteColor: '#ffe07a',
  },
  {
    id: 'mouse',
    name: 'Mouse Marimba',
    critter: 'mouse',
    at: { x: 656, y: -380 },
    voice: 'marimba',
    foley: ['wood'],
    noteColor: '#ffad7a',
  },
  {
    id: 'chick',
    name: 'Chick Woodblock',
    critter: 'chick',
    at: { x: 528, y: -292 },
    voice: 'marimba',
    foley: ['wood'],
    noteColor: '#a7f3d0',
  },
];

export const BAND_SONGS: readonly BandSong[] = [
  {
    id: 'pinecone-waltz',
    title: 'Pinecone Waltz',
    stepMs: 380,
    tracks: {
      mouse: [0, null, 2, 4, 5, null, 4, 2, 3, null, 4, 5, 4, null, 2, 0],
      owlet: [null, 5, null, 7, null, 7, 5, null, null, 6, null, 7, null, 5, null, 5],
      chick: [0, null, null, 2, 0, null, null, 2, 1, null, null, 3, 0, null, 2, null],
    },
  },
  {
    id: 'firefly-lullaby',
    title: 'Firefly Lullaby',
    stepMs: 460,
    tracks: {
      mouse: [4, null, 2, null, 0, null, 2, 4, 5, null, 4, null, 2, null, 0, null],
      owlet: [7, null, null, 5, null, 4, null, 7, 7, null, null, 6, 5, null, 4, null],
      chick: [0, null, null, null, 2, null, null, null, 0, null, null, null, 2, null, 0, null],
    },
  },
  {
    id: 'acorn-jig',
    title: 'Acorn Jig',
    stepMs: 310,
    tracks: {
      mouse: [0, 2, 4, 5, 4, 2, 4, null, 5, 7, 5, 4, 2, 4, 0, null],
      owlet: [null, null, 5, null, 7, null, 5, 4, null, null, 7, null, 5, null, 5, 7],
      chick: [0, null, 0, null, 2, null, 2, null, 0, null, 3, null, 2, null, 0, null],
    },
  },
];

export interface BandStepNote {
  readonly member: BandMemberDef;
  readonly degree: number;
}

/** Collect all notes sounding on `stepIndex` for a song, filtered by active (unmuted) members. */
export function notesAtStep(
  song: BandSong,
  stepIndex: number,
  activeMembers: ReadonlySet<BandMemberId>,
): BandStepNote[] {
  const out: BandStepNote[] = [];
  for (const member of BAND_MEMBERS) {
    if (!activeMembers.has(member.id)) continue;
    const track = song.tracks[member.id];
    if (!track || track.length === 0) continue;
    const degree = track[((stepIndex % track.length) + track.length) % track.length];
    if (degree !== null && degree !== undefined) {
      out.push({ member, degree });
    }
  }
  return out;
}

/** True when `pt` (painting px) is inside the Forest Music Circle entry radius. */
export function isInBandCircle(pt: Pt, offset: Pt = { x: 0, y: 0 }, radius = FOREST_BAND_ENTER_R): boolean {
  const cx = FOREST_BAND_CENTER.x + offset.x;
  const cy = FOREST_BAND_CENTER.y + offset.y;
  return Math.hypot(pt.x - cx, pt.y - cy) <= radius;
}
