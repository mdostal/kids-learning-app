/**
 * One list of every game (story W21b, PANT-1831), read from one content file,
 * content/lines/games.json. For each game (activity kind):
 *
 * - its picture: the sticker art its sign, name card and header show
 *   (`picture`, with `pictureIn` for a world whose spot of that game gives
 *   another sticker);
 * - its name, two to four words, said by the guide (`games.name.<kind>`);
 * - what it asks, in a few words, for the header (`games.ask.<kind>`);
 * - what you do, one spoken line of 20 words or fewer (`games.do.<kind>`);
 * - the skill it practises (`skill`, and `also` for a second one), ids of
 *   SKILLS in skills.ts.
 *
 * The signs, the name card, the game header and the grown-ups' report all
 * read from here. The unit tests (tests/unit/games.test.ts) hold the list
 * complete and in step with the worlds. Pure data: no DOM, no Phaser.
 */

import { z } from 'zod';
import GAMES_FILE from '../../content/lines/games.json';
import type { ActivityKind, StickerArt } from './worlds';

const Entry = z.strictObject({
  picture: z.string().min(1),
  pictureIn: z.record(z.string(), z.string().min(1)).optional(),
  skill: z.string().min(1),
  also: z.string().min(1).optional(),
});

const File = z.object({
  lines: z.record(z.string(), z.object({ text: z.string() })),
  games: z.record(z.string(), Entry),
});

export interface GameEntry {
  /** The game's picture (a sticker art). */
  picture: StickerArt;
  /** A world whose spot of this game shows another picture (Kwanzaa's coloring page is a unity cup). */
  pictureIn?: Partial<Record<string, StickerArt>>;
  /** The skill it practises (an id in SKILLS). */
  skill: string;
  /** A second skill it feeds. */
  also?: string;
}

const file = File.parse(GAMES_FILE);

/** Every game in the list, by activity kind (the tests check every kind is here, and nothing else). */
export const GAME_LIST = file.games as Readonly<Record<ActivityKind, GameEntry>>;

/** The line that names a game: the guide says it, and the name plate shows its text. */
export function gameNameLine(kind: ActivityKind): string {
  return `games.name.${kind}`;
}

/** The line that says what a game asks, in a few words (the name plate's second line). */
export function gameAskLine(kind: ActivityKind): string {
  return `games.ask.${kind}`;
}

/** The line that says what you do in a game, in one short spoken sentence. */
export function gameDoLine(kind: ActivityKind): string {
  return `games.do.${kind}`;
}

const text = (id: string): string => {
  const t = file.lines[id.slice('games.'.length)]?.text.trim();
  if (!t) throw new Error(`No line "${id}" in content/lines/games.json`);
  return t;
};

/** A game's picture, in a world if given (a world's spot can show its own picture). */
export function gamePicture(kind: ActivityKind, worldId?: string): StickerArt {
  const g = GAME_LIST[kind];
  return (worldId && g.pictureIn?.[worldId]) || g.picture;
}

/** Every skill a game feeds, its own first. */
export function gameSkills(kind: ActivityKind): string[] {
  const g = GAME_LIST[kind];
  return g.also ? [g.skill, g.also] : [g.skill];
}

/** A game's name as written (the spoken line without its full stop), e.g. "Find the letter". */
export function gameName(kind: ActivityKind): string {
  return text(gameNameLine(kind)).replace(/\.$/, '');
}

/** Everything the list says about one game, in one place. */
export interface GameCard {
  kind: ActivityKind;
  picture: StickerArt;
  /** Written name, without the full stop. */
  name: string;
  ask: string;
  /** What you do, as spoken. */
  does: string;
  skills: string[];
  nameLine: string;
  askLine: string;
  doLine: string;
}

export function gameCard(kind: ActivityKind, worldId?: string): GameCard {
  return {
    kind,
    picture: gamePicture(kind, worldId),
    name: gameName(kind),
    ask: text(gameAskLine(kind)),
    does: text(gameDoLine(kind)),
    skills: gameSkills(kind),
    nameLine: gameNameLine(kind),
    askLine: gameAskLine(kind),
    doLine: gameDoLine(kind),
  };
}
