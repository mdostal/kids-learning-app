/**
 * The Lantern cast: the guide, the first five core-spot residents (Family A,
 * docs/lantern/cast.md & docs/lantern/world-lore.md), Nubbin redrawn as the
 * first friend, and visiting forest/meadow friends.
 *
 * Every member shares the one "round-creature" body plan in src/lantern/rig.ts
 * and is recognizable by silhouette and one main color.
 */
import type { CastSkin } from '../../lantern/rig';

export type EyeStyle = 'bead' | 'large';
export type CastRole = 'guide' | 'friend';
export type CastFamily = 'A' | 'B';

export interface CastMember {
  readonly id: CastSkin;
  readonly name: string;
  readonly role: CastRole;
  readonly family: CastFamily;
  /** True for the five Family A original creatures who live in the core spot. */
  readonly coreResident: boolean;
  /** True for Nubbin, redrawn from the old guide as the first friend the child meets. */
  readonly isFirstFriend?: boolean;
  /** Founder decision: a mix of bead-eye and large-eye creatures. */
  readonly eyeStyle: EyeStyle;
  /** One distinct main color per character (hex). */
  readonly mainColor: string;
  /** Recognizable silhouette feature (distinct per character). */
  readonly silhouette: string;
  /** Distinct voice id for this character (PANT-2146). */
  readonly voiceId: string;
}

export const GUIDE_ID: CastSkin = 'lantern';
export const FIRST_FRIEND_ID: CastSkin = 'nubbin';

export const CAST: readonly CastMember[] = [
  {
    id: 'lantern',
    name: 'Lantern Sprite',
    role: 'guide',
    family: 'A',
    coreResident: true,
    eyeStyle: 'bead',
    mainColor: '#F2C14E',
    silhouette: 'twin glowing antennae and knit teal scarf',
    voiceId: 'voice.lantern',
  },
  {
    id: 'nubbin',
    name: 'Nubbin',
    role: 'friend',
    family: 'A',
    coreResident: false,
    isFirstFriend: true,
    eyeStyle: 'large',
    mainColor: '#E09145',
    silhouette: 'long floppy plush ears and cozy head tuft',
    voiceId: 'voice.nubbin',
  },
  {
    id: 'wick',
    name: 'Wick',
    role: 'friend',
    family: 'A',
    coreResident: false,
    eyeStyle: 'bead',
    mainColor: '#B93E4A',
    silhouette: 'twin glowing antennae, cozy bead eyes, and cranberry knit scarf',
    voiceId: 'voice.wick',
  },
  {
    id: 'glim',
    name: 'Glim',
    role: 'friend',
    family: 'A',
    coreResident: false,
    eyeStyle: 'bead',
    mainColor: '#2F7D57',
    silhouette: 'twin glowing antennae, cozy bead eyes, and pine-green knit scarf',
    voiceId: 'voice.glim',
  },
  {
    id: 'pipkin',
    name: 'Pipkin',
    role: 'friend',
    family: 'A',
    coreResident: false,
    eyeStyle: 'large',
    mainColor: '#7C4D9E',
    silhouette: 'twin glowing antennae, warm look-around eyes, and plum knit scarf',
    voiceId: 'voice.pipkin',
  },
  {
    id: 'puff',
    name: 'Cloud Puff',
    role: 'friend',
    family: 'A',
    coreResident: true,
    eyeStyle: 'large',
    mainColor: '#89CFF0',
    silhouette: 'big round ears, whipped-cream swirl tuft, and cotton-cloud tail',
    voiceId: 'voice.puff',
  },
  {
    id: 'sprout',
    name: 'Leaf Sprout',
    role: 'friend',
    family: 'A',
    coreResident: true,
    eyeStyle: 'bead',
    mainColor: '#7ED6A7',
    silhouette: 'twin leaf ears and curly berry tail',
    voiceId: 'voice.sprout',
  },
  {
    id: 'plum',
    name: 'Pom-Pom Plum',
    role: 'friend',
    family: 'A',
    coreResident: true,
    eyeStyle: 'large',
    mainColor: '#B388EB',
    silhouette: 'three crown pom-poms and fluffy swirl tail',
    voiceId: 'voice.plum',
  },
  {
    id: 'pip',
    name: 'Coral Pip',
    role: 'friend',
    family: 'A',
    coreResident: true,
    eyeStyle: 'bead',
    mainColor: '#F4978E',
    silhouette: 'stubby horn-ears and speckled cream tummy',
    voiceId: 'voice.pip',
  },
  {
    id: 'bramble',
    name: 'Bramble',
    role: 'friend',
    family: 'B',
    coreResident: false,
    eyeStyle: 'bead',
    mainColor: '#D96B27',
    silhouette: 'pointed fox ears and big white-tipped bushy tail',
    voiceId: 'voice.bramble',
  },
  {
    id: 'panda',
    name: 'Rocket Panda',
    role: 'friend',
    family: 'B',
    coreResident: false,
    eyeStyle: 'large',
    mainColor: '#2E3440',
    silhouette: 'round panda ears and stitched red-and-silver toy rocket backpack',
    voiceId: 'voice.panda',
  },
  {
    id: 'ember',
    name: 'Ember',
    role: 'friend',
    family: 'B',
    coreResident: false,
    eyeStyle: 'large',
    mainColor: '#E86A24',
    silhouette: 'tiny curved plush horns, felt dragon wings, and golden flame-tuft tail',
    voiceId: 'voice.ember',
  },
] as const;

/** The first five residents of the core spot (Family A original creatures). */
export const CORE_RESIDENTS: readonly CastMember[] = CAST.filter((m) => m.coreResident);

/** All non-guide friends in the cast. */
export const FRIENDS: readonly CastMember[] = CAST.filter((m) => m.role === 'friend');

export function findCastMember(id: string): CastMember | undefined {
  return CAST.find((m) => m.id === id);
}
