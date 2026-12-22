/**
 * The Ramble Hollow cast: 12 named plushie friends across 9 distinct species.
 *
 * Every resident has both a Personal Name (e.g. Luma, Nubbin, Mallow, Fern)
 * and a Creature Species (e.g. Lantern Sprite, Lop-Eared Bunny, Cloud Puff,
 * Leaf Sprout) so multiple residents of the same species can live across the
 * hollow while our launch 12 are the specific friends the child meets first.
 *
 * Every member shares the one "round-creature" body plan in src/lantern/rig.ts
 * and is recognizable by silhouette and one main color.
 */
import type { CastSkin } from '../../lantern/rig';

export type EyeStyle = 'bead' | 'large';
export type CastRole = 'guide' | 'friend';
export type CastFamily = 'A' | 'B';
export type CastGroup = 'lantern_sprites' | 'hollow_spirits' | 'meadow_woodland';

export type SpeciesId =
  | 'lantern_sprite'
  | 'lop_bunny'
  | 'cloud_puff'
  | 'leaf_sprout'
  | 'pom_pom_sprite'
  | 'coral_critter'
  | 'red_fox'
  | 'panda_cub'
  | 'hearth_dragon';

export interface SpeciesSpec {
  readonly id: SpeciesId;
  readonly singular: string;
  readonly plural: string;
  readonly tagline: string;
  readonly homeBiome: string;
}

export const SPECIES_CATALOG: Readonly<Record<SpeciesId, SpeciesSpec>> = {
  lantern_sprite: {
    id: 'lantern_sprite',
    singular: 'Lantern Sprite',
    plural: 'Lantern Sprites',
    tagline: 'Warm golden plush sprites whose twin glowing antennae brighten whenever a friend discovers something new.',
    homeBiome: 'Cobblestone Plaza & Village Trails',
  },
  lop_bunny: {
    id: 'lop_bunny',
    singular: 'Lop-Eared Bunny',
    plural: 'Lop-Eared Bunnies',
    tagline: 'Soft-hearted meadow bunnies with long floppy plush ears and cozy head tufts who love welcoming neighbors.',
    homeBiome: 'East Plaza Meadow & Maker Barn',
  },
  cloud_puff: {
    id: 'cloud_puff',
    singular: 'Cloud Puff',
    plural: 'Cloud Puffs',
    tagline: 'Marshmallow-soft sky bears with big round ears, whipped-cream swirl tufts, and bouncy cotton-cloud tails.',
    homeBiome: 'Cloud Meadow & Dress-Up House',
  },
  leaf_sprout: {
    id: 'leaf_sprout',
    singular: 'Leaf Sprout',
    plural: 'Leaf Sprouts',
    tagline: 'Curious garden sprites with stitched twin leaf ears and curly berry tails who tend seeds and letters.',
    homeBiome: 'Letter Garden & Whisper Woods',
  },
  pom_pom_sprite: {
    id: 'pom_pom_sprite',
    singular: 'Pom-Pom Sprite',
    plural: 'Pom-Pom Sprites',
    tagline: 'Musical, giggly plush sprites crowned with three fluffy pom-poms and a swirl tail who love rhythm and dress-up.',
    homeBiome: 'Music Pond & Dress-Up House',
  },
  coral_critter: {
    id: 'coral_critter',
    singular: 'Coral Critter',
    plural: 'Coral Critters',
    tagline: 'Tiny coastal plush critters with stubby rounded horn-ears and speckled cream tummies who collect smooth pebbles.',
    homeBiome: 'Shell Shore & Dress-Up House',
  },
  red_fox: {
    id: 'red_fox',
    singular: 'Red Fox',
    plural: 'Red Foxes',
    tagline: 'Playful woodland plush foxes with dark-tipped pointed ears and fluffy white-tipped tails who scout every forest trail.',
    homeBiome: 'Whispering Pine Trail',
  },
  panda_cub: {
    id: 'panda_cub',
    singular: 'Panda Cub',
    plural: 'Panda Cubs',
    tagline: 'Round-eared cream-and-charcoal plush pandas with big imaginations who love snowy meadows, tinkering, and stargazing.',
    homeBiome: 'West Snow Meadow',
  },
  hearth_dragon: {
    id: 'hearth_dragon',
    singular: 'Hearth Dragon',
    plural: 'Hearth Dragons',
    tagline: 'Gentle, huggable plush dragons with curved horns, soft felt wings, and flame-tuft tails from sunlit Ember Canyon.',
    homeBiome: 'South Meadow Clearing & Ember Canyon',
  },
};

export interface CastMember {
  readonly id: CastSkin;
  /** Personal name of this specific resident (e.g. Luma, Nubbin, Mallow, Fern). */
  readonly name: string;
  /** Species identifier in SPECIES_CATALOG so multiple residents can share a species. */
  readonly speciesId: SpeciesId;
  /** Display name of this resident's creature kind (e.g. Lantern Sprite, Leaf Sprout). */
  readonly species: string;
  /** Plural species name (e.g. Lantern Sprites, Leaf Sprouts). */
  readonly speciesPlural: string;
  /** Short storybook description of the creature kind. */
  readonly speciesTagline: string;
  /** Balanced 4/4/4 world grouping for galleries and lore. */
  readonly group: CastGroup;
  /** What makes this individual friend unique among their kind. */
  readonly variantNote: string;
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

function memberWithSpecies(
  base: Omit<CastMember, 'species' | 'speciesPlural' | 'speciesTagline'>,
): CastMember {
  const sp = SPECIES_CATALOG[base.speciesId];
  return {
    ...base,
    species: sp.singular,
    speciesPlural: sp.plural,
    speciesTagline: sp.tagline,
  };
}

export const CAST: readonly CastMember[] = [
  memberWithSpecies({
    id: 'lantern',
    name: 'Luma',
    speciesId: 'lantern_sprite',
    group: 'lantern_sprites',
    variantNote: 'Village Guide · wears a knit teal scarf and lights the cobblestone plaza for every new explorer.',
    role: 'guide',
    family: 'A',
    coreResident: true,
    eyeStyle: 'bead',
    mainColor: '#F2C14E',
    silhouette: 'twin glowing antennae and knit teal scarf',
    voiceId: 'voice.lantern',
  }),
  memberWithSpecies({
    id: 'nubbin',
    name: 'Nubbin',
    speciesId: 'lop_bunny',
    group: 'meadow_woodland',
    variantNote: 'First Friend · wears a matching teal knit scarf gifted by Luma, plus Winter Coat & Mittens outfits.',
    role: 'friend',
    family: 'A',
    coreResident: false,
    isFirstFriend: true,
    eyeStyle: 'large',
    mainColor: '#E09145',
    silhouette: 'long floppy plush ears and cozy head tuft',
    voiceId: 'voice.nubbin',
  }),
  memberWithSpecies({
    id: 'wick',
    name: 'Wick',
    speciesId: 'lantern_sprite',
    group: 'lantern_sprites',
    variantNote: 'Trail Greeter · wears a cranberry-rose knit scarf along the Southwest Snow Trail toward Sled Hill & Counting Cove.',
    role: 'friend',
    family: 'A',
    coreResident: false,
    eyeStyle: 'bead',
    mainColor: '#B93E4A',
    silhouette: 'twin glowing antennae, cozy bead eyes, and cranberry knit scarf',
    voiceId: 'voice.wick',
  }),
  memberWithSpecies({
    id: 'glim',
    name: 'Glim',
    speciesId: 'lantern_sprite',
    group: 'lantern_sprites',
    variantNote: 'Bookworm Buddy · wears a pine-green knit scarf near the Letter Garden & Reading Corner.',
    role: 'friend',
    family: 'A',
    coreResident: false,
    eyeStyle: 'bead',
    mainColor: '#2F7D57',
    silhouette: 'twin glowing antennae, cozy bead eyes, and pine-green knit scarf',
    voiceId: 'voice.glim',
  }),
  memberWithSpecies({
    id: 'pipkin',
    name: 'Pipkin',
    speciesId: 'lantern_sprite',
    group: 'lantern_sprites',
    variantNote: 'Shore Explorer · wears a plum-lavender knit scarf along East Market & the Shell Shore Trail.',
    role: 'friend',
    family: 'A',
    coreResident: false,
    eyeStyle: 'large',
    mainColor: '#7C4D9E',
    silhouette: 'twin glowing antennae, warm look-around eyes, and plum knit scarf',
    voiceId: 'voice.pipkin',
  }),
  memberWithSpecies({
    id: 'puff',
    name: 'Mallow',
    speciesId: 'cloud_puff',
    group: 'hollow_spirits',
    variantNote: 'Dress-Up House Resident (Bench) · sky-blue fur and cream-and-gold scarf; one of the pastel Cloud Puffs.',
    role: 'friend',
    family: 'A',
    coreResident: true,
    eyeStyle: 'large',
    mainColor: '#89CFF0',
    silhouette: 'big round ears, whipped-cream swirl tuft, and cotton-cloud tail',
    voiceId: 'voice.puff',
  }),
  memberWithSpecies({
    id: 'sprout',
    name: 'Fern',
    speciesId: 'leaf_sprout',
    group: 'hollow_spirits',
    variantNote: 'Dress-Up House Resident (Chair) · mint-green fur and sage-gold scarf; one of the garden-tending Leaf Sprouts.',
    role: 'friend',
    family: 'A',
    coreResident: true,
    eyeStyle: 'bead',
    mainColor: '#7ED6A7',
    silhouette: 'twin leaf ears and curly berry tail',
    voiceId: 'voice.sprout',
  }),
  memberWithSpecies({
    id: 'plum',
    name: 'Plum',
    speciesId: 'pom_pom_sprite',
    group: 'hollow_spirits',
    variantNote: 'Dress-Up House Resident (Window Seat) · soft lavender fur and berry-rose scarf; loves music and dress-up.',
    role: 'friend',
    family: 'A',
    coreResident: true,
    eyeStyle: 'large',
    mainColor: '#B388EB',
    silhouette: 'three crown pom-poms and fluffy swirl tail',
    voiceId: 'voice.plum',
  }),
  memberWithSpecies({
    id: 'pip',
    name: 'Pip',
    speciesId: 'coral_critter',
    group: 'hollow_spirits',
    variantNote: 'Dress-Up House Resident (Beside Toy Box) · warm coral-peach fur and mustard-gold scarf; smallest friend in the hollow.',
    role: 'friend',
    family: 'A',
    coreResident: true,
    eyeStyle: 'bead',
    mainColor: '#F4978E',
    silhouette: 'stubby horn-ears and speckled cream tummy',
    voiceId: 'voice.pip',
  }),
  memberWithSpecies({
    id: 'bramble',
    name: 'Bramble',
    speciesId: 'red_fox',
    group: 'meadow_woodland',
    variantNote: 'Forest Trail Scout · ginger-orange fur and forest-green scarf on Whispering Pine Trail, plus Rain Boots outfit.',
    role: 'friend',
    family: 'B',
    coreResident: false,
    eyeStyle: 'bead',
    mainColor: '#D96B27',
    silhouette: 'pointed fox ears and big white-tipped bushy tail',
    voiceId: 'voice.bramble',
  }),
  memberWithSpecies({
    id: 'panda',
    name: 'Rocket',
    speciesId: 'panda_cub',
    group: 'meadow_woodland',
    variantNote: 'Sky Dreamer · wears a golden red-striped scarf and stitched toy rocket backpack in West Snow Meadow.',
    role: 'friend',
    family: 'B',
    coreResident: false,
    eyeStyle: 'large',
    mainColor: '#2E3440',
    silhouette: 'round panda ears and stitched red-and-silver toy rocket backpack',
    voiceId: 'voice.panda',
  }),
  memberWithSpecies({
    id: 'ember',
    name: 'Ember',
    speciesId: 'hearth_dragon',
    group: 'meadow_woodland',
    variantNote: 'Cozy Visiting Dragon · warm amber-and-rust fur and navy scarf in South Meadow Clearing.',
    role: 'friend',
    family: 'B',
    coreResident: false,
    eyeStyle: 'large',
    mainColor: '#E86A24',
    silhouette: 'tiny curved plush horns, felt dragon wings, and golden flame-tuft tail',
    voiceId: 'voice.ember',
  }),
] as const;

/** The first five residents of the core spot (Family A original creatures). */
export const CORE_RESIDENTS: readonly CastMember[] = CAST.filter((m) => m.coreResident);

/** All non-guide friends in the cast. */
export const FRIENDS: readonly CastMember[] = CAST.filter((m) => m.role === 'friend');

export function findCastMember(id: string): CastMember | undefined {
  return CAST.find((m) => m.id === id);
}

export function castMembersBySpecies(speciesId: SpeciesId): readonly CastMember[] {
  return CAST.filter((m) => m.speciesId === speciesId);
}
