import { describe, expect, it } from 'vitest';
import { LINES } from '../../src/content';
import { ACTIVITY_AREA, ACTIVITY_BAR, ACTIVITY_NAME, HUD, QUESTION_NOTE } from '../../src/core/layout';
import { POINTS } from '../../src/scenes/activities/letters/layout';
import { readFileSync } from 'node:fs';
import { ACTIVITY_KINDS, allActivities, gameArt, gameAskLine, gameDoLine, gameNameLine, WORLDS, zonesOf } from '../../src/core/worlds';
import { GAME_LIST, gameCard, gamePicture, gameSkills } from '../../src/core/gameList';
import { KINDS, kindSkills, SKILLS } from '../../src/core/skills';
import { STICKER_TEX } from '../../src/scenes/stickers';
import GAMES_FILE from '../../content/lines/games.json';

const nameOf = (kind: (typeof ACTIVITY_KINDS)[number]) => LINES.get(gameNameLine(kind))?.text;

describe('game names (W21b)', () => {
  it('every game has a name, and every name belongs to a game', () => {
    for (const kind of ACTIVITY_KINDS) expect(nameOf(kind), kind).toBeTruthy();
    const named = [...LINES.keys()].filter((id) => id.startsWith('games.name.')).map((id) => id.slice('games.name.'.length));
    expect(named.sort()).toEqual([...ACTIVITY_KINDS].sort());
  });

  it('every game says what it asks: two to five words, not just its name again, and it fits the plate', () => {
    const n = ACTIVITY_NAME;
    const room = n.maxWidth - n.art - 56;
    const asked = [...LINES.keys()].filter((id) => id.startsWith('games.ask.')).map((id) => id.slice('games.ask.'.length));
    expect(asked.sort()).toEqual([...ACTIVITY_KINDS].sort());
    for (const kind of ACTIVITY_KINDS) {
      const ask = LINES.get(gameAskLine(kind))!.text;
      expect(ask, kind).toMatch(/^[A-Z][A-Za-z', -]*[.?]$/);
      expect(ask.split(' ').length, ask).toBeGreaterThanOrEqual(2);
      expect(ask.split(' ').length, ask).toBeLessThanOrEqual(5);
      // Not the name again, even with "a" and "the" put in or left out.
      const bare = (t: string) => t.replace(/[.?]$/, '').toLowerCase().split(' ').filter((w) => w !== 'a' && w !== 'the').join(' ');
      expect(bare(ask), kind).not.toBe(bare(nameOf(kind)!));
      expect(room / (ask.length * n.askFont * 0.56), ask).toBeGreaterThanOrEqual(0.9);
    }
  });

  it('a name is two to four words, starts with a capital and ends with a full stop', () => {
    for (const kind of ACTIVITY_KINDS) {
      const name = nameOf(kind)!;
      expect(name, kind).toMatch(/^[A-Z][A-Za-z' -]*\.$/);
      expect(name.split(' ').length, name).toBeGreaterThanOrEqual(2);
      expect(name.split(' ').length, name).toBeLessThanOrEqual(4);
    }
  });

  it('the name plate at its widest stays clear of the map button and the lock, and no name has to shrink much to fit', () => {
    const n = ACTIVITY_NAME;
    const button = 48; // half a top bar button
    expect(n.x - n.maxWidth / 2 - n.border).toBeGreaterThanOrEqual(HUD.map.x + button);
    expect(n.x + n.maxWidth / 2 + n.border).toBeLessThanOrEqual(HUD.grownUp.x - button);
    // Below it is the panel's bar row (88 px buttons, and some games' own tools 96 px high).
    expect(n.y + n.height / 2 + n.border).toBeLessThanOrEqual(ACTIVITY_BAR.easy.y - 48);
    // In the hub the cloud button is there too.
    expect(n.hubX - n.maxWidth / 2 - n.border).toBeGreaterThanOrEqual(HUD.breathe.x + button);
    expect(n.hubX + n.maxWidth / 2 + n.border).toBeLessThanOrEqual(HUD.grownUp.x - button);
    // About 0.56 of the font size per letter, bold; a wider font is drawn smaller (ActivityScene.addNamePlate).
    const room = n.maxWidth - n.art - 56;
    for (const kind of ACTIVITY_KINDS) {
      const name = nameOf(kind)!.replace(/\.$/, '');
      expect(room / (name.length * n.font * 0.56), name).toBeGreaterThanOrEqual(0.85);
    }
  });

  it('no two games on one screen share a name', () => {
    for (const w of WORLDS)
      for (const z of zonesOf(w)) {
        const names = z.activities.filter((a) => a.kind).map((a) => nameOf(a.kind!));
        expect(new Set(names).size, `${w.id}/${z.id}: ${names.join(' | ')}`).toBe(names.length);
      }
  });

  it("a game's picture is the art of the sticker its spot gives", () => {
    for (const w of WORLDS) for (const z of zonesOf(w)) for (const a of z.activities) expect(gameArt(w.id, a.id), `${w.id}/${a.id}`).toBe(a.sticker);
    expect(gameArt('nowhere', 'nothing')).toBeUndefined();
    expect(gameArt('writing', 'nothing')).toBeUndefined();
  });
});

describe('the one list of every game (W21b): picture, name, skill, what you do', () => {
  const spots = WORLDS.flatMap((w) => zonesOf(w).flatMap((z) => z.activities.filter((a) => a.kind).map((a) => ({ world: w.id, spot: a, kind: a.kind! }))));

  it('lists every game once, and nothing that is not a game', () => {
    expect(Object.keys(GAME_LIST).sort()).toEqual([...ACTIVITY_KINDS].sort());
    // Every game in the list is played somewhere (a world's spot, or the season tree in the hub), and every spot's game is in the list.
    const played = new Set<string>(spots.map((s) => s.kind));
    played.add('season-tree');
    expect([...played].sort()).toEqual([...ACTIVITY_KINDS].sort());
    expect(spots.some((s) => s.kind === 'season-tree')).toBe(false);
  });

  it("every game's picture is a sticker art, and it is the sticker each of its spots gives", () => {
    for (const kind of ACTIVITY_KINDS) {
      const g = GAME_LIST[kind];
      expect(STICKER_TEX[g.picture], kind).toBeTruthy();
      for (const art of Object.values(g.pictureIn ?? {})) expect(STICKER_TEX[art!], kind).toBeTruthy();
    }
    for (const s of spots) expect(gamePicture(s.kind, s.world), `${s.world}/${s.spot.id}`).toBe(s.spot.sticker);
    // A world named under pictureIn really has that game.
    for (const kind of ACTIVITY_KINDS)
      for (const world of Object.keys(GAME_LIST[kind].pictureIn ?? {}))
        expect(spots.some((s) => s.kind === kind && s.world === world), `${kind} in ${world}`).toBe(true);
  });

  it('every game practises a skill the report knows, and a second one is not the first again', () => {
    for (const kind of ACTIVITY_KINDS) {
      const g = GAME_LIST[kind];
      expect(SKILLS[g.skill], `${kind}: ${g.skill}`).toBeTruthy();
      if (g.also) {
        expect(SKILLS[g.also], `${kind}: ${g.also}`).toBeTruthy();
        expect(g.also, kind).not.toBe(g.skill);
      }
      expect(kindSkills(kind)).toEqual(gameSkills(kind));
    }
    // Every skill has a game that practises it.
    for (const id of Object.keys(SKILLS)) expect(ACTIVITY_KINDS.some((k) => gameSkills(k).includes(id)), id).toBe(true);
  });

  it('every game says what you do: one spoken sentence of 20 words or fewer, not its name again', () => {
    const dos = [...LINES.keys()].filter((id) => id.startsWith('games.do.')).map((id) => id.slice('games.do.'.length));
    expect(dos.sort()).toEqual([...ACTIVITY_KINDS].sort());
    for (const kind of ACTIVITY_KINDS) {
      const does = LINES.get(gameDoLine(kind))!.text;
      expect(does, kind).toMatch(/^[A-Z][^.?!]*[.!]$/);
      const words = does.split(/\s+/).length;
      expect(words, does).toBeGreaterThanOrEqual(4);
      expect(words, does).toBeLessThanOrEqual(20);
      expect(does.toLowerCase(), kind).not.toBe(nameOf(kind)!.toLowerCase());
    }
  });

  it('a game card brings picture, name, ask, what you do and skills together from the one file', () => {
    const card = gameCard('coloring', 'kwanzaa');
    expect(card.picture).toBe('unity-cup');
    expect(gameCard('coloring').picture).toBe('snowman');
    for (const kind of ACTIVITY_KINDS) {
      const c = gameCard(kind);
      expect(c.name, kind).toBe(nameOf(kind)!.replace(/\.$/, ''));
      expect(c.ask, kind).toBe(LINES.get(gameAskLine(kind))!.text);
      expect(c.does, kind).toBe(LINES.get(gameDoLine(kind))!.text);
      expect(c.skills, kind).toEqual(gameSkills(kind));
      expect([c.nameLine, c.askLine, c.doLine]).toEqual([gameNameLine(kind), gameAskLine(kind), gameDoLine(kind)]);
    }
  });

  it('every activity in every world has a view, a list entry, a name, an ask and level data (nothing closed)', () => {
    const src = readFileSync(new URL('../../src/scenes/activities/ActivityScene.ts', import.meta.url), 'utf8');
    const views = src.slice(src.indexOf('const VIEWS'), src.indexOf('export class ActivityScene'));
    expect(views.length).toBeGreaterThan(100);
    for (const w of WORLDS)
      for (const a of allActivities(w)) {
        const where = `${w.id}/${a.id}`;
        expect(a.kind, where).toBeTruthy();
        const kind = a.kind!;
        expect(GAME_LIST[kind], where).toBeTruthy();
        expect(LINES.get(gameNameLine(kind))?.text, where).toBeTruthy();
        expect(LINES.get(gameAskLine(kind))?.text, where).toBeTruthy();
        expect(KINDS[kind].levels, where).toBeGreaterThan(0);
        expect(views.includes(`${kind}:`) || views.includes(`'${kind}':`), where).toBe(true);
      }
  });

  it('the list is the only place a game gets its skill or name (KINDS keeps only levels)', () => {
    for (const kind of ACTIVITY_KINDS) expect(Object.keys(KINDS[kind]), kind).toEqual(['levels']);
    // One file: the lines and the list sit together.
    expect(Object.keys(GAMES_FILE)).toEqual(expect.arrayContaining(['lines', 'games']));
  });
});

describe('the "how many?" note in the bar row', () => {
  const { bar, barAt, border } = QUESTION_NOTE;
  const edge = border / 2;

  it('sits between Easy / Hard and the points, clear of both', () => {
    expect(barAt.x - bar.w / 2 - edge).toBeGreaterThanOrEqual(ACTIVITY_BAR.hard.x + 48 + 24);
    // The points are a star (about 30 px to each side of its middle) and a number to its right.
    expect(barAt.x + bar.w / 2 + edge).toBeLessThanOrEqual(POINTS.x - 30 - 24);
  });

  it("sits under the game's name plate and above the play area", () => {
    const n = ACTIVITY_NAME;
    expect(barAt.y - bar.h / 2 - edge).toBeGreaterThan(n.y + n.height / 2 + n.border);
    expect(barAt.y + bar.h / 2 + edge).toBeLessThanOrEqual(ACTIVITY_AREA.top);
  });

  it('has a picture, an "is" sign and an answer box that sit side by side inside the card, in both sizes', () => {
    const N = QUESTION_NOTE;
    for (const size of [N.big, bar]) {
      const k = size.w / N.big.w;
      const picture = Math.min(size.h - 32, N.picture * k);
      // Left to right: card edge, picture, bars, box, card edge, with a little air between each.
      expect(-N.pictureDx * k - picture / 2).toBeGreaterThanOrEqual(-size.w / 2 + 8);
      expect(-N.pictureDx * k + picture / 2).toBeLessThanOrEqual(-N.barsDx * k - 4);
      expect((-N.barsDx + N.barsW) * k).toBeLessThanOrEqual(N.boxDx * k - size.box / 2 - 4);
      expect(N.boxDx * k + size.box / 2).toBeLessThanOrEqual(size.w / 2 - 8);
      expect(size.box).toBeLessThanOrEqual(size.h - 16);
    }
  });
});

describe('signs that show the task (PANT-2044)', () => {
  // Founder playtest 2026-12-05: a kite on a tracing game says nothing about tracing.
  const TRACING = new Set(['pre-writing', 'print-upper', 'print-lower', 'write-numerals', 'cursive-strokes', 'cursive-lower', 'cursive-upper', 'cursive-joins']);
  const games = Object.entries(GAMES_FILE.games) as [string, { picture: string; skill: string }][];

  it('every tracing game shows a tracing card, and only tracing games do', () => {
    for (const [kind, g] of games) {
      const traces = TRACING.has(g.skill) || kind === 'letter-partners';
      expect(g.picture.startsWith('trace-'), `${kind} shows ${g.picture}`).toBe(traces);
    }
  });

  it('no two tracing games show the same card', () => {
    const cards = games.filter(([, g]) => g.picture.startsWith('trace-')).map(([, g]) => g.picture);
    expect(new Set(cards).size).toBe(cards.length);
  });
});
