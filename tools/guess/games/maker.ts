/*
 * Guess sweep drivers: the making games (src/core/activities/maker). Most have a part that asks
 * (which shape, which size, which thing next) and then free decorating, which ends on the done
 * button. The children play the part that asks; the driver decorates and taps done for her, since
 * nothing there is judged.
 */

import { BLOCK_HOUSE_LEVELS, BlockHouse, BLOCKS, SLOTS } from '../../../src/core/activities/maker/house';
import { HOUSE_LEVELS, TABLE_LEVELS, WINDOW_LEVELS, windowNight } from '../../../src/core/activities/maker/levels';
import { Quilt, QUILT_COLORS, QUILT_LEVELS } from '../../../src/core/activities/maker/quilt';
import { related, ROOM_LEVELS, RoomDirections, spotFor } from '../../../src/core/activities/maker/room';
import { SEASON_TREE, SeasonTree, SEASONS } from '../../../src/core/activities/maker/season';
import { KWANZAA_SYMBOLS, ShapeBuild, SNOW_LEVELS, SnowStack, SymbolOrder } from '../../../src/core/activities/maker/steps';
import { shuffle } from '../../../src/core/activities/rules';
import { Menorah } from '../../../src/core/hanukkah/menorah';
import { answer, react, row, type Driver, type Mark, type NotPlayed, type Pick, type Seat } from '../types';
import { menorahPicks } from './holidays';

/**
 * A seat in two parts: `asks` lists the picks while the game still asks; when it gives none, one
 * tap of the done button is left (DecorateEngine.tapDone). `record`: that tap is noted as a round
 * right first time (the views built on the block board).
 */
function thenDone(asks: () => Pick[], record = false): Seat {
  let over = false;
  return {
    picks() {
      if (over) return [];
      const picks = asks();
      if (picks.length) return picks;
      return [
        {
          right: true,
          tap(): Mark[] {
            over = true;
            return record ? [{ via: 'note', result: 'first' }, { via: 'finish' }] : [{ via: 'finish' }];
          },
        },
      ];
    },
  };
}

export const gingerbread: Driver = {
  open(level, mode, rng) {
    const b = HOUSE_LEVELS[level].build ? new ShapeBuild(mode, rng) : null;
    // `more`: the house is built, not the game.
    return thenDone(() => (b && !b.built ? b.tray.map((s) => ({ right: s === b.want, tap: () => answer(b.choose(s), true) })) : []));
  },
};

export const kwanzaaTable: Driver = {
  open(level, mode, rng) {
    const o = TABLE_LEVELS[level].named ? new SymbolOrder(mode, rng) : null;
    // A thing already on the table stays in the tray, faded, and a tap on it is a wrong try (KwanzaaTableView.choose).
    return thenDone(() => (o && !o.complete ? KWANZAA_SYMBOLS.map((s) => ({ right: s === o.want, tap: () => answer(o.choose(s), true) })) : []));
  },
};

export const snowFriend: Driver = {
  open(level, mode, rng) {
    const s = new SnowStack(mode, SNOW_LEVELS[level], rng);
    // The view shuffles where a friend's snowballs lie (SnowFriendView); so does the driver, by her own seed.
    const lie = s.friends.map((_, f) => shuffle(rng, s.balls.filter((b) => b.friend === f)));
    return thenDone(() => {
      if (s.phase === 'stack') return lie[s.friend].filter((b) => !b.stacked).map((b) => ({ right: b === s.next, tap: () => answer(s.stack(b.id), true) }));
      if (s.phase === 'taller') return s.friends.map((_, f) => ({ right: f === s.taller, tap: () => answer(s.pickTaller(f), true) }));
      return [];
    });
  },
};

export const hanukkahWindow: Driver = {
  open(level, mode, rng) {
    const l = WINDOW_LEVELS[level];
    const m = l.candles ? new Menorah(mode, rng, { nights: [windowNight(l, rng)], place: true, ordered: l.ordered }) : null;
    // `more` on a candle: the last one ends the menorah, not the game (HanukkahWindowView.tapHolder).
    return thenDone(() => (m && m.phase !== 'finished' ? menorahPicks(m, (fb, shamash) => react(fb, !shamash)) : []));
  },
};

export const buildHouse: Driver = {
  open(level, mode, rng) {
    const h = new BlockHouse(mode, rng, BLOCK_HOUSE_LEVELS[level]);
    return thenDone(() => {
      if (h.phase === 'card') return row(BLOCKS, h.wantBlock!, (b) => h.choose(b)).map((p) => ({ ...p, tap: () => more(p.tap()) }));
      if (h.phase === 'place') return row(SLOTS, h.step!.slot, (s) => h.put(s)).map((p) => ({ ...p, tap: () => more(p.tap()) }));
      return [];
    }, true);
  },
};

/** The same marks, said with `more`: this part is over, not the game. */
function more(marks: Mark[]): Mark[] {
  return marks.map((m) => (m.via === 'answer' ? { ...m, more: true } : m));
}

/** The four places a direction can mean, beside the thing it names. */
const RELS = ['next-to', 'under', 'on', 'above'] as const;

export const myRoom: Driver = {
  open(level, mode, rng) {
    const r = new RoomDirections(mode, rng, ROOM_LEVELS[level]);
    return thenDone(() => {
      const d = r.direction;
      const a = d && r.anchor(d);
      if (!d || !a) {
        // Nothing more is asked: she puts things about the room until the done button opens.
        for (let i = 0; !r.canFinish && i < 12; i++) r.board.place('room-ball', 200 + i * 40, 700);
        return [];
      }
      // A room has no row of answers: she can put the thing anywhere. Here she puts it in one of
      // the four places the directions can mean (next to, under, on, above the thing named), and
      // the rules say whether it is the place asked for.
      return RELS.map((rel) => {
        const at = spotFor({ ...d, rel }, a);
        return {
          right: related(d.rel, at, a),
          tap() {
            const out = r.check(d.kind, at.x, at.y);
            if (out.verdict === 'right') r.board.place(d.kind, at.x, at.y);
            return answer(out, true);
          },
        };
      });
    }, true);
  },
};

export const seasonTree: Driver = {
  open(_level, mode, rng) {
    // The view takes the season from the date; the trays are alike, so one season stands for all.
    const t = new SeasonTree(mode, rng, SEASONS[0]);
    const at = { x: SEASON_TREE.cx, y: SEASON_TREE.cy };
    // She hangs things on the tree until the done button opens, then taps it.
    return thenDone(() => {
      if (t.canFinish) return [];
      return t.tray.map((kind) => ({
        right: t.belongs(kind),
        tap() {
          const out = t.check(kind, at.x, at.y);
          if (out.verdict === 'right') t.board.place(kind, at.x, at.y);
          return answer(out, true);
        },
      }));
    }, true);
  },
};

export const patternQuilt: Driver = {
  open(level, mode, rng) {
    const q = new Quilt(mode, rng, QUILT_LEVELS[level]);
    return {
      picks() {
        if (q.done) return [];
        const i = q.next;
        const want = q.want(i);
        // No row to copy (the free quilt and the mirror quilt): any colour on the next square is right.
        if (!want) return [{ right: true, tap: () => answer(q.paint(i)) }];
        return QUILT_COLORS.map((c) => ({
          right: c === want,
          tap() {
            q.pick(c);
            return answer(q.paint(i));
          },
        }));
      },
    };
  },
};

export const trimTree: NotPlayed = {
  why: 'free',
  reason: 'no ornament she hangs is judged at any level: the goal card only keeps the done button back (TrimTreeView gives DecorateEngine no rules), and the game writes no round',
};

export const stickerScene: NotPlayed = {
  why: 'free',
  reason: 'she puts stickers where she likes; nothing is judged (StickerSceneView gives DecorateEngine no rules)',
};
