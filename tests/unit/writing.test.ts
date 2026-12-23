import { describe, expect, it } from "vitest";
import gamesLines from "../../content/lines/games.json";
import writingLines from "../../content/lines/writing.json";
import levels from "../../content/writing/levels.json";
import { seededRng } from "../../src/core/activities/rules";
import {
  PATH_BOX,
  PATH_NAMES,
  CURSIVE_MOVES,
  warmUpPath,
  type PathName,
  SHAPES,
  shapeStrokes,
  glyphStrokes,
  LETTER_AT,
  PARTNER_AT,
  CORNER_AT,
  CORNER_SCALE,
  linesUnder,
  STROKE_NUMBER,
  strokeGap,
  strokeNumberSpots,
  arrowSpots,
  arrowsFor,
  ARROWS,
} from "../../src/core/activities/writing/geometry";
import {
  writingLevel,
  type WritingActivity,
} from "../../src/core/activities/writing/levels";
import {
  PathFollower,
  pathLength,
  resample,
  type Point,
} from "../../src/core/activities/writing/trace";
import {
  FIRST_LETTERS,
  FreeLetters,
  LetterPartners,
  LETTERS_ROUND_MOST,
  lettersNoWordHolds,
  lettersUpTo,
  LOWER_SETS,
  PrintLetters,
  PrintLower,
  PrintUpper,
  SHAPE_BECOMES,
  TRACE_WORDS,
  tracedLetters,
  TraceNumbers,
  TraceShapes,
  UPPER_SETS,
  wordWeights,
  type TraceActivity,
} from "../../src/core/activities/writing/tracing";
import { CursiveWarmUp, WarmUpLines } from "../../src/core/activities/writing/warmup";
import { GAME_HEIGHT, GAME_WIDTH } from "../../src/core/layout";
import { kindSkills } from "../../src/core/skills";
import { tutorialFor } from "../../src/core/tutorials";

const ACTS = Object.keys(levels).filter(
  (k) => k !== "about",
) as WritingActivity[];
const reversed = (s: Point[]): Point[] => [...s].reverse();
const away = (s: Point[]): Point[] => s.map((p) => ({ x: p.x + 300, y: p.y }));

/** Plays one item through, tracing each stroke or writing them all. */
function playItem(a: TraceActivity) {
  if (a.item.kind === "free") return a.write(a.item.strokes);
  let out = a.trace(a.due!);
  while (!out.roundDone) out = a.trace(a.due!);
  return out;
}

function playAll(a: TraceActivity) {
  let out = playItem(a);
  while (!out.done) {
    expect(a.nextItem()).toBe(true);
    out = playItem(a);
  }
  return out;
}

describe("Doodle Path levels (content/writing/levels.json)", () => {
  it("has three levels per activity, tightening each level", () => {
    for (const act of ACTS) {
      const all = levels[act] as {
        target: number;
        corridor: number;
        start: number;
      }[];
      expect(
        all.map((l) => l.target),
        act,
      ).toEqual([96, 80, 64]);
      for (let i = 1; i < all.length; i++) {
        expect(all[i].corridor, act).toBeLessThan(all[i - 1].corridor);
        expect(all[i].start, act).toBeLessThan(all[i - 1].start);
      }
    }
  });

  it("keeps every corridor and start dot at least as wide as the level's touch target (band A 96, B 80, C 64)", () => {
    for (const act of ACTS)
      for (const l of levels[act] as {
        target: number;
        corridor: number;
        start: number;
      }[]) {
        expect(l.corridor * 2, act).toBeGreaterThanOrEqual(l.target);
        expect(l.start * 2, act).toBeGreaterThanOrEqual(l.target);
      }
  });

  it("picks level 1 for Easy, the last for Hard, and clamps a level number", () => {
    expect(writingLevel("trace-numbers", "easy").target).toBe(96);
    expect(writingLevel("trace-numbers", "hard").target).toBe(64);
    expect(writingLevel("trace-numbers", "easy", 2).target).toBe(80);
    expect(writingLevel("trace-numbers", "easy", 9).target).toBe(64);
  });
});

describe("Doodle Path layout", () => {
  it("stroke-order numbers lie beside their stroke: on no line of the letter, on no other number, inside the panel", () => {
    // Before this rule the "2" of a capital E sat on the stem, under the start star.
    const glyphs = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
    let numbered = 0;
    // Every size and place a traced letter is shown at (content/writing/levels.json; partners at 3.2).
    const shown = [
      ...[5, 4, 3.5, 3.2].map((k) => ({ at: LETTER_AT, k })),
      { at: PARTNER_AT.capital, k: 3.2 },
      { at: PARTNER_AT.small, k: 3.2 },
    ];
    for (const style of ["print", "cursive"] as const)
      for (const ch of style === "print" ? `${glyphs}0123456789` : glyphs)
        for (const { at, k } of shown) {
          if (k === 5 && /[a-z]/.test(ch)) continue; // small letters are never shown that big
          const strokes = glyphStrokes(ch, at, k, style);
          const spots = strokeNumberSpots(strokes);
          expect(spots).toHaveLength(strokes.length);
          if (strokes.length < 2) continue;
          numbered++;
          spots.forEach((p, i) => {
            const name = `${style} ${ch} x${k} at ${at.x} number ${i + 1}`;
            expect(strokeGap(p, strokes), name).toBeGreaterThanOrEqual(
              STROKE_NUMBER.clear,
            );
            // Beside its own start: the usual way off, or a little nearer when it is tucked under the banner.
            const off = Math.hypot(
              p.x - strokes[i][0].x,
              p.y - strokes[i][0].y,
            );
            expect(off, name).toBeGreaterThanOrEqual(STROKE_NUMBER.clear);
            expect(off, name).toBeLessThanOrEqual(STROKE_NUMBER.away + 0.001);
            expect(p.y, name).toBeGreaterThanOrEqual(STROKE_NUMBER.top);
            for (const o of spots.slice(0, i))
              expect(
                Math.hypot(o.x - p.x, o.y - p.y),
                name,
              ).toBeGreaterThanOrEqual(STROKE_NUMBER.apart);
            expect(
              p.x > 60 + 16 &&
                p.x < GAME_WIDTH - 60 - 16 &&
                p.y > 230 + 16 &&
                p.y < GAME_HEIGHT - 30 - 16,
              name,
            ).toBe(true);
            // A stroke with free room on its first side keeps its number there (most letters do not move).
            const a = strokes[i][0];
            const b = strokes[i][Math.min(strokes[i].length - 1, 3)];
            const ang = Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2;
            const first = {
              x: a.x + Math.cos(ang) * STROKE_NUMBER.away,
              y: Math.max(
                STROKE_NUMBER.top,
                a.y + Math.sin(ang) * STROKE_NUMBER.away,
              ),
            };
            const free =
              strokeGap(first, strokes) >= STROKE_NUMBER.clear &&
              spots
                .slice(0, i)
                .every(
                  (o) =>
                    Math.hypot(o.x - first.x, o.y - first.y) >=
                    STROKE_NUMBER.apart,
                );
            if (free) expect(p, name).toEqual(first);
          });
        }
    expect(numbered).toBeGreaterThan(200);
  });

  it("keeps every path, shape and letter on the screen, inside the panel, with room for the bug and its home", () => {
    const inPanel = (p: Point, pad = 0) =>
      p.x >= 60 + pad &&
      p.x <= GAME_WIDTH - 60 - pad &&
      p.y >= 230 + pad &&
      p.y <= GAME_HEIGHT - 30 - pad;
    for (const n of PATH_NAMES)
      for (const p of warmUpPath(n)) expect(inPanel(p, 48), n).toBe(true);
    for (const s of SHAPES)
      for (const p of shapeStrokes(s, { x: 440, y: 520 }, 300).flat())
        expect(inPanel(p, 24), s).toBe(true);
    for (const ch of "LTIEFHAKMNVWXYZBCDGJOPQRSU0123456789")
      for (const p of glyphStrokes(ch, LETTER_AT, 5).flat())
        expect(inPanel(p, 24), ch).toBe(true);
    for (const p of glyphStrokes("20", LETTER_AT, 4).flat())
      expect(inPanel(p, 24)).toBe(true);
    for (const ch of "abcdefghijklmnopqrstuvwxyz") {
      for (const p of glyphStrokes(ch, LETTER_AT, 4).flat())
        expect(inPanel(p, 24), ch).toBe(true);
      for (const p of glyphStrokes(ch, PARTNER_AT.small, 3.2).flat())
        expect(inPanel(p, 24), `small ${ch}`).toBe(true);
      for (const p of glyphStrokes(ch, CORNER_AT, CORNER_SCALE).flat())
        expect(inPanel(p, 24), `corner ${ch}`).toBe(true);
    }
    for (const ch of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") {
      for (const p of glyphStrokes(ch, PARTNER_AT.capital, 3.2).flat())
        expect(inPanel(p, 24), `capital ${ch}`).toBe(true);
      for (const p of glyphStrokes(ch, LETTER_AT, 3.5).flat())
        expect(inPanel(p, 24), ch).toBe(true);
    }
    // The partners sit side by side without touching.
    const right = Math.max(
      ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").flatMap((ch) =>
        glyphStrokes(ch, PARTNER_AT.capital, 3.2)
          .flat()
          .map((p) => p.x),
      ),
    );
    const left = Math.min(
      ..."abcdefghijklmnopqrstuvwxyz".split("").flatMap((ch) =>
        glyphStrokes(ch, PARTNER_AT.small, 3.2)
          .flat()
          .map((p) => p.x),
      ),
    );
    expect(left - right).toBeGreaterThan(64);
    expect(PATH_BOX.left).toBeGreaterThan(60 + 96);
  });
});

describe("WR-01 Warm-up lines", () => {
  it("moves the ladybug along with the finger and takes it home (a point per path, the star once)", () => {
    const a = new WarmUpLines("easy", seededRng(1));
    expect(a.paths).toHaveLength(3);
    for (let r = 0; r < a.rounds; r++) {
      expect(a.down(a.path[0]).verdict).toBe("ignored");
      let out = a.move(a.path[0]);
      for (const p of resample(a.path, 200))
        if (out.verdict !== "right") out = a.move(p);
      expect(out.verdict).toBe("right");
      expect(out.roundDone).toBe(true);
      expect(out.done).toBe(r === a.rounds - 1);
      if (r < a.rounds - 1) expect(a.nextPath()).toBe(true);
    }
    expect(a.points).toBe(3);
    expect(a.star).toBe(true);
    expect(a.nextPath()).toBe(false);
    expect(a.down(a.home).verdict).toBe("ignored");
  });

  it("never fails a round when the finger leaves the path: the bug waits at the edge", () => {
    const a = new WarmUpLines("easy", seededRng(2));
    const pts = resample(a.path, 100);
    a.down(pts[0]);
    for (const p of pts.slice(0, 40)) a.move(p);
    // The finger slides off the path (the bug may come a last step with it while it is still on).
    const left = a.bug;
    expect(a.move({ x: left.x, y: left.y + 200 }).verdict).toBe("ignored");
    const waiting = a.bug;
    expect(Math.hypot(waiting.x - left.x, waiting.y - left.y)).toBeLessThan(a.reach);
    expect(a.move({ x: waiting.x + 60, y: waiting.y + 260 }).verdict).toBe(
      "ignored",
    );
    expect(a.bug).toEqual(waiting);
    a.up();
    // Back on the bug: it carries on.
    expect(a.down(waiting).verdict).toBe("ignored");
    let out = a.move(waiting);
    for (const p of pts.slice(40)) if (out.verdict !== "right") out = a.move(p);
    expect(out.verdict).toBe("right");
    expect(a.hints.tries).toBe(0);
  });

  it("starting away from the ladybug says the hint, then glows it", () => {
    const a = new WarmUpLines("easy", seededRng(3));
    expect(a.down(a.home)).toMatchObject({ verdict: "wrong", hint: "say" });
    expect(a.down(a.home)).toMatchObject({ verdict: "wrong", hint: "show" });
    expect(a.points).toBe(0);
  });

  // Founder, 2026-12-23: "give a bit more flex on the start, let them have a little buffer around
  // the lady bug". On the narrow levels the catch area was smaller than the ladybug's own picture.
  it("picks the ladybug up from anywhere on its picture and a little around it, on every level", () => {
    for (const level of [1, 2, 3]) {
      const a = new WarmUpLines("easy", seededRng(4), level);
      const edge = a.flier / 2;
      expect(a.grab, `level ${level}`).toBeGreaterThanOrEqual(edge + 40);
      expect(a.reach, `level ${level}`).toBeGreaterThan(edge);
      for (const [dx, dy] of [[edge, 0], [-edge, 0], [0, edge], [0, -edge], [edge + 40, 0], [0, -(edge + 40)]])
        expect(a.down({ x: a.bug.x + dx, y: a.bug.y + dy }).verdict, `level ${level} at ${dx},${dy}`).toBe("ignored");
      expect(a.hints.tries).toBe(0);
      a.up();
    }
  });

  it("a finger on the edge of the ladybug or the kite pulls it all the way home, on either side, on every path", () => {
    for (const make of [
      (level: number, seed: number) => new WarmUpLines("easy", seededRng(seed), level),
      (level: number, seed: number) => new CursiveWarmUp("easy", seededRng(seed), level),
    ]) {
      for (const level of [1, 2, 3]) {
        const paths = (make(level, 1).config.paths as string[]).length;
        for (const sign of [1, -1]) {
          const seen = new Set<string>();
          // Every path of the level comes up over a few seeds.
          for (let seed = 1; seed <= 40 && seen.size < paths; seed++) {
            const a = make(level, seed);
            for (let r = 0; r < a.rounds; r++) {
              seen.add(a.names[r]);
              // The finger keeps to one side of the path, as far out as the edge of the picture.
              const side = sign * (a.flier / 2 - 4);
              const pts = resample(a.path, 300);
              const beside = pts.map((p, k) => {
                const from = pts[Math.max(0, k - 1)];
                const to = pts[Math.min(pts.length - 1, k + 1)];
                const d = Math.hypot(to.x - from.x, to.y - from.y) || 1;
                return { x: p.x - ((to.y - from.y) / d) * side, y: p.y + ((to.x - from.x) / d) * side };
              });
              expect(a.down(beside[0]).verdict, a.names[r]).toBe("ignored");
              let out = a.move(beside[0]);
              for (const p of beside) if (out.verdict !== "right") out = a.move(p);
              expect(out.verdict, `level ${level} ${a.names[r]} side ${sign}`).toBe("right");
              a.nextPath();
            }
          }
          expect(seen.size, `level ${level}: every path was tried`).toBe(paths);
        }
      }
    }
  });

  it("a finger near the ladybug but not on it gets no hint, and moves it only once it is on it", () => {
    const a = new WarmUpLines("easy", seededRng(6), 3);
    const start = a.bug;
    // Behind the ladybug (the path leads the other way), off its picture but inside the room around it.
    const on = resample(a.path, 200)[1];
    const back = Math.hypot(on.x - start.x, on.y - start.y);
    const away = a.reach + 20;
    const near = { x: start.x - ((on.x - start.x) / back) * away, y: start.y - ((on.y - start.y) / back) * away };
    expect(away).toBeLessThan(a.grab);
    expect(a.down(near).verdict).toBe("ignored");
    a.move({ x: near.x + 3, y: near.y + 3 });
    expect(a.bug).toEqual(start);
    expect(a.hints.tries).toBe(0);
    // Sliding onto it, without lifting: it comes along.
    const pts = resample(a.path, 200);
    let out = a.move(start);
    for (const p of pts) if (out.verdict !== "right") out = a.move(p);
    expect(out.verdict).toBe("right");
  });

  it("a finger that went down far away can slide onto the ladybug and pull it, without lifting", () => {
    const a = new WarmUpLines("easy", seededRng(7));
    expect(a.down(a.home).verdict).toBe("wrong");
    const pts = resample(a.path, 200);
    let out = a.move(pts[0]);
    for (const p of pts) if (out.verdict !== "right") out = a.move(p);
    expect(out.verdict).toBe("right");
  });

  it("keeps the ladybug with a fast finger: far-apart points still take it home", () => {
    for (const level of [1, 2, 3]) {
      const a = new WarmUpLines("easy", seededRng(8), level);
      // Points two corridors apart along the path: further than the bug looks ahead for one point.
      const pts = resample(a.path, Math.ceil(a.follower.length / (a.config.corridor * 2)));
      const alone = new PathFollower(a.path, a.config.corridor);
      for (const p of pts) alone.feed(p);
      expect(alone.share, `level ${level} ${a.names[0]}, point by point`).toBeLessThan(0.2);
      a.down(pts[0]);
      let out = a.move(pts[0]);
      for (const p of pts) if (out.verdict !== "right") out = a.move(p);
      expect(out.verdict, `level ${level} ${a.names[0]}`).toBe("right");
    }
  });

  it("cutting straight across the page still does not take the ladybug or the kite home on a bent path", () => {
    const names = [...PATH_NAMES, ...CURSIVE_MOVES].filter((n) => !["straight", "slope-down", "slope-up"].includes(n));
    expect(names.length).toBeGreaterThan(12);
    for (const name of names) {
      const path = warmUpPath(name as PathName);
      for (const [corridor, reach] of [[56, 56], [46, 52], [36, 52]]) {
        const f = new PathFollower(path, corridor, reach);
        f.feedAll([path[0], path[path.length - 1]]);
        expect(f.share, name).toBeLessThan(0.4);
      }
    }
  });

  // Founder, 2026-12-23: the "start at the green dot" words "don't make sense once they've gotten
  // a little ways in ... and they don't know what to do".
  it("says where the ladybug waits when the child keeps drawing without it: as help, not a wrong try", () => {
    const a = new WarmUpLines("easy", seededRng(10));
    const pts = resample(a.path, 100);
    a.down(pts[0]);
    for (const p of pts.slice(0, 30)) a.move(p);
    expect(a.lost).toBe(false);
    // Off the path and away down the page, 4 px at a time: the bug waits.
    const left = a.bug;
    const off = (n: number) => ({ x: left.x, y: left.y + n * 4 });
    let n = 1;
    for (; n <= 50; n++) a.move(off(n));
    // 200 px so far: not yet.
    expect(a.lost).toBe(false);
    const waiting = a.bug;
    for (; n <= 90; n++) a.move(off(n));
    expect(a.bug).toEqual(waiting);
    // Due, and it stays due until the view has said it (the view may be keeping a gap after a hint).
    expect(a.lost).toBe(true);
    a.move(off(n++));
    expect(a.lost).toBe(true);
    expect(a.hints.tries).toBe(0);
    a.toldLost();
    expect(a.lost).toBe(false);
    // Said: not again for twice as far.
    for (let k = 0; k < 110; k++) a.move(off(n++));
    expect(a.lost).toBe(false);
    for (let k = 0; k < 20; k++) a.move(off(n++));
    expect(a.lost).toBe(true);
    // Back on the bug, it moves: no longer lost.
    a.move(waiting);
    for (const p of pts.slice(30, 50)) a.move(p);
    expect(a.lost).toBe(false);
  });

  it("a finger that stays on the ladybug is never told it is lost: wiggling on it, or lifted", () => {
    const a = new WarmUpLines("easy", seededRng(11));
    const pts = resample(a.path, 100);
    a.down(pts[0]);
    for (const p of pts.slice(0, 40)) a.move(p);
    // Step back onto the filled path (the bug never goes back), then 1,000 px of wiggling on the picture.
    const bug = a.bug;
    const back = pts[36];
    for (let k = 0; k < 100; k++) a.move({ x: back.x, y: back.y + (k % 2 ? 5 : -5) });
    expect(a.bug).toEqual(bug);
    expect(a.lost).toBe(false);
    // Off the bug and drawing: lost. Lifted: no finger, so nothing to tell.
    for (let k = 1; k <= 80; k++) a.move({ x: bug.x, y: bug.y + 200 + k * 4 });
    expect(a.lost).toBe(true);
    a.up();
    expect(a.lost).toBe(false);
  });

  it("a finger that went down far away has just had the hint: the help waits for twice as much drawing", () => {
    const a = new WarmUpLines("easy", seededRng(12));
    const far = { x: a.home.x, y: a.home.y + 120 };
    expect(a.down(far).verdict).toBe("wrong");
    for (let k = 1; k <= 100; k++) a.move({ x: far.x - k * 4, y: far.y });
    expect(a.lost).toBe(false);
    for (let k = 101; k <= 125; k++) a.move({ x: far.x - k * 4, y: far.y });
    expect(a.lost).toBe(true);
  });

  it("the ladybug's words are about the ladybug, not the green dot it started on", () => {
    for (const id of ["warm-up-lines.intro", "warm-up-lines.again"]) {
      const text = (writingLines.lines as Record<string, { text: string }>)[id].text;
      expect(text, id).toMatch(/ladybug/i);
      expect(text, id).not.toMatch(/green dot/i);
    }
    expect(tutorialFor("warm-up-lines").steps[0].caption).toMatch(/ladybug/i);
    expect(tutorialFor("cursive-warm-up").steps[0].caption).toMatch(/kite/i);
    // The words of the "?" button too (said before the card).
    const ask = (gamesLines.lines as Record<string, { text: string }>)["do.warm-up-lines"].text;
    expect(ask).toMatch(/ladybug/i);
    expect(ask).not.toMatch(/from start/i);
  });

  it("generates each level from the seed: L1 straight, L2 curves and slants, L3 zigzags and loops", () => {
    for (const [level, pool] of [
      [1, ["straight", "slope-down", "slope-up"]],
      [2, ["hill", "wave", "slant", "valley"]],
      [3, ["zigzag", "loops", "spring", "loop-wave"]],
    ] as const) {
      const a = new WarmUpLines("easy", seededRng(7), level);
      const b = new WarmUpLines("easy", seededRng(7), level);
      expect(a.names).toEqual(b.names);
      expect(a.names).toHaveLength(3);
      for (const n of a.names) expect(pool).toContain(n);
    }
    expect(
      new WarmUpLines("easy", seededRng(1), 3).config.corridor,
    ).toBeLessThan(new WarmUpLines("easy", seededRng(1), 1).config.corridor);
  });
});

describe("WR-02 Trace shapes", () => {
  it("L1 traces a circle and a cross; L2 a square and a triangle; L3 traces and draws again", () => {
    expect(
      new TraceShapes("easy", seededRng(1), 1).items.map((i) => i.label).sort(),
    ).toEqual(["circle", "cross"]);
    expect(
      new TraceShapes("easy", seededRng(1), 2).items.map((i) => i.label).sort(),
    ).toEqual(["square", "triangle"]);
    const l3 = new TraceShapes("easy", seededRng(5), 3);
    expect(l3.items.map((i) => i.kind)).toEqual([
      "trace",
      "free",
      "trace",
      "free",
    ]);
    expect(l3.items[1].at.x).toBeGreaterThan(l3.items[0].at.x);
    expect(
      new TraceShapes("easy", seededRng(5), 3).items.map((i) => i.label),
    ).toEqual(l3.items.map((i) => i.label));
    for (const s of SHAPES) expect(SHAPE_BECOMES[s]).toBeTruthy();
  });

  it("plays to its star once, with a point per stroke", () => {
    const a = new TraceShapes("easy", seededRng(1), 1);
    expect(playAll(a)).toMatchObject({ verdict: "right", done: true });
    expect(a.points).toBe(3); // circle 1 stroke, cross 2
    expect(a.trace(a.item.strokes[0]).verdict).toBe("ignored");
  });

  it("a circle traced the wrong way round gives the direction hint, then the glow", () => {
    const a = new TraceShapes("easy", seededRng(1), 1);
    while (a.item.label !== "circle") a.nextItem();
    expect(a.trace(reversed(a.due!))).toMatchObject({
      verdict: "wrong",
      hint: "say",
    });
    expect(a.why).toBe("direction");
    expect(a.trace(reversed(a.due!))).toMatchObject({
      verdict: "wrong",
      hint: "show",
    });
  });

  it("drawn again freely, only the outline counts", () => {
    const a = new TraceShapes("easy", seededRng(2), 3);
    playItem(a);
    a.nextItem();
    expect(a.item.kind).toBe("free");
    expect(a.write(a.item.strokes.map(reversed)).verdict).toBe("right");
  });
});

describe("WR-03 to WR-05 Print capitals", () => {
  it("uses each set: straight lines, slants, curves", () => {
    expect(UPPER_SETS["print-upper-lines"]).toBe("LTIEFH");
    expect(UPPER_SETS["print-upper-slants"]).toBe("AKMNVWXYZ");
    expect(UPPER_SETS["print-upper-curves"]).toBe("BCDGJOPQRSU");
    for (const set of Object.keys(UPPER_SETS) as (keyof typeof UPPER_SETS)[])
      for (const level of [1, 2, 3]) {
        const a = new PrintUpper(set, "easy", seededRng(11), level);
        for (const it of a.items) expect(lettersUpTo(set)).toContain(it.label);
        expect(a.items.some((it) => UPPER_SETS[set].includes(it.label))).toBe(
          true,
        );
        expect(a.items.map((i) => i.label)).toEqual(
          new PrintUpper(set, "easy", seededRng(11), level).items.map(
            (i) => i.label,
          ),
        );
      }
  });

  it("L1 big model 3 letters, L2 4 letters, L3 dotted then once with no model", () => {
    const l1 = new PrintUpper("print-upper-lines", "easy", seededRng(1), 1);
    expect(l1.items).toHaveLength(3);
    expect(l1.config.lead).toBe(true);
    expect(
      new PrintUpper("print-upper-lines", "easy", seededRng(1), 2).items,
    ).toHaveLength(4);
    const l3 = new PrintUpper("print-upper-lines", "easy", seededRng(1), 3);
    expect(l3.items.map((i) => `${i.kind}:${i.model}`)).toEqual([
      "trace:dotted",
      "free:dotted",
      "trace:dotted",
      "free:dotted",
    ]);
    expect(l3.items[0].label).toBe(l3.items[1].label);
  });

  it("stamps each finished letter onto the banner and earns the star once", () => {
    const a = new PrintUpper("print-upper-curves", "easy", seededRng(3), 3);
    expect(a.banner).toEqual([]);
    playItem(a);
    expect(a.banner).toEqual([]); // traced, not yet written freely
    a.nextItem();
    playItem(a);
    expect(a.banner).toEqual([a.items[0].label]);
    a.nextItem();
    expect(playAll(a).done).toBe(true);
    expect(a.banner).toHaveLength(2);
    expect(a.write(a.item.strokes).verdict).toBe("ignored");
  });

  it("the wrong end gives the direction hint; a later stroke first gives the order hint; then the glow", () => {
    const a = new PrintUpper("print-upper-lines", "easy", seededRng(1), 2);
    while (a.item.label !== "T" && a.nextItem());
    const fresh = new PrintUpper("print-upper-lines", "easy", seededRng(1), 2);
    const t = a.item.label === "T" ? a : fresh;
    expect(t.item.label).toBe("T");
    expect(t.trace(reversed(t.due!))).toMatchObject({
      verdict: "wrong",
      hint: "say",
    });
    expect(t.why).toBe("direction");
    expect(t.trace(t.item.strokes[1])).toMatchObject({
      verdict: "wrong",
      hint: "show",
    });
    expect(t.why).toBe("order");
    expect(t.trace(t.due!)).toMatchObject({
      verdict: "right",
      roundDone: false,
    });
    expect(t.trace(t.due!)).toMatchObject({
      verdict: "right",
      roundDone: true,
    });
    expect(t.hints.tries).toBe(0);
  });

  it("a line away from the dot is the start hint, a tap is nothing", () => {
    const a = new PrintUpper("print-upper-slants", "easy", seededRng(4), 1);
    expect(a.trace(away(a.due!)).verdict).toBe("wrong");
    expect(a.why).toBe("start");
    expect(a.trace([a.due![0], a.due![0]]).verdict).toBe("ignored");
  });

  it('free writing: another letter is "not yet" (hint, then glow), the right one is right', () => {
    const a = new PrintUpper("print-upper-lines", "easy", seededRng(1), 3);
    playItem(a);
    a.nextItem();
    const other = a.item.label === "L" ? "H" : "L";
    expect(a.write(glyphStrokes(other, LETTER_AT, 4))).toMatchObject({
      verdict: "wrong",
      hint: "say",
    });
    expect(a.write(glyphStrokes(other, LETTER_AT, 4))).toMatchObject({
      verdict: "wrong",
      hint: "show",
    });
    expect(a.write(a.item.strokes)).toMatchObject({
      verdict: "right",
      roundDone: true,
      done: false,
    });
  });
});

describe("Print letters trace real words", () => {
  const sets = Object.keys(TRACE_WORDS) as (keyof typeof TRACE_WORDS)[];
  const own = (set: (typeof sets)[number]): string =>
    ({ ...UPPER_SETS, ...LOWER_SETS })[set];

  it("every word uses letters taught so far, at least one of its own set, and no letter twice", () => {
    for (const set of sets)
      for (const word of TRACE_WORDS[set]) {
        const letters = [...word];
        for (const ch of letters)
          expect(lettersUpTo(set), `${word} in ${set}`).toContain(ch);
        expect(
          letters.some((ch) => own(set).includes(ch)),
          `${word} has a letter of ${set}`,
        ).toBe(true);
        expect(new Set(letters).size, `${word} repeats a letter`).toBe(
          letters.length,
        );
        expect(word.length).toBeGreaterThanOrEqual(2);
        expect(word.length).toBeLessThanOrEqual(4);
      }
    expect(lettersUpTo("print-upper-slants")).toBe("LTIEFHAKMNVWXYZ");
    expect(lettersUpTo("print-lower-c")).toBe("cadgoq");
  });

  it(
    "a level traces a word as long as its rounds, or a letters round that starts with the letters no word holds",
    () => {
    for (const set of sets)
      for (const level of [1, 2, 3]) {
        const rounds = levels[set][level - 1].rounds;
        const fits = TRACE_WORDS[set].filter((w) => w.length === rounds);
        const missing = lettersNoWordHolds(set, rounds);
        let wordRounds = 0;
        for (let seed = 1; seed <= 60; seed++) {
          const a = new PrintLetters(set, "easy", seededRng(seed), level);
          expect(playAll(a).done).toBe(true);
          expect(a.banner, `${set} L${level}`).toHaveLength(rounds);
          if (a.word !== null) {
            wordRounds++;
            expect(fits, `${set} L${level}`).toContain(a.word);
            expect(a.banner.join("")).toBe(a.word);
            continue;
          }
          // A letters round only happens when a word round would leave letters out.
          expect(
            fits.length === 0 || missing.length > 0,
            `${set} L${level} seed ${seed}`,
          ).toBe(true);
          for (const ch of a.banner) expect(own(set)).toContain(ch);
          expect(new Set(a.banner).size).toBe(rounds);
          if (fits.length > 0)
            for (const ch of a.banner.slice(
              0,
              Math.min(missing.length, rounds),
            ))
              expect(missing).toContain(ch);
        }
        if (fits.length === 0) expect(wordRounds).toBe(0);
        else if (missing.length === 0)
          expect(wordRounds, `${set} L${level} is all words`).toBe(60);
        else
          expect(wordRounds, `${set} L${level} has words`).toBeGreaterThan(0);
      }
  },
    20_000,
  );

  it("every letter of every set gets real practice at every level: at least one play in twenty", () => {
    const plays = 1000;
    for (const set of sets)
      for (const level of [1, 2, 3]) {
        const seen = new Map<string, number>();
        for (let seed = 1; seed <= plays; seed++)
          for (const ch of new Set(
            new PrintLetters(set, "easy", seededRng(seed), level).items.map(
              (it) => it.label,
            ),
          ))
            seen.set(ch, (seen.get(ch) ?? 0) + 1);
        for (const ch of own(set))
          expect(
            (seen.get(ch) ?? 0) / plays,
            `${ch} in ${set} L${level}`,
          ).toBeGreaterThanOrEqual(0.05);
      }
  });

  it("a level with words is a letters round at most one play in four", () => {
    expect(LETTERS_ROUND_MOST).toBe(0.25);
    for (const set of sets)
      for (const level of [1, 2, 3]) {
        const rounds = levels[set][level - 1].rounds;
        if (!TRACE_WORDS[set].some((w) => w.length === rounds)) continue;
        let lettersRounds = 0;
        for (let seed = 1; seed <= 1000; seed++)
          if (
            new PrintLetters(set, "easy", seededRng(seed), level).word === null
          )
            lettersRounds++;
        expect(lettersRounds / 1000, `${set} L${level}`).toBeLessThanOrEqual(
          0.3,
        );
      }
  });

  it("each letter of the set has an equal say in which word comes up", () => {
    const weights = wordWeights("print-lower-rest", 3);
    const total = weights.reduce((sum, w) => sum + w.weight, 0);
    // z is only in zip, so zip carries the whole of z's vote: at least one word round in six.
    expect(
      weights.find((w) => w.word === "zip")!.weight / total,
    ).toBeGreaterThanOrEqual(1 / 6 - 1e-9);
    expect(total).toBeCloseTo(6, 9);
    for (const set of sets)
      for (const length of [2, 3, 4])
        for (const w of wordWeights(set, length))
          expect(w.weight, `${w.word} in ${set}`).toBeGreaterThan(0);
  });

  it("letters no word holds are the ones left out of every word of that length", () => {
    expect(lettersNoWordHolds("print-upper-lines", 3)).toEqual([]);
    expect(lettersNoWordHolds("print-upper-slants", 2)).toEqual(
      expect.arrayContaining(["Z", "X", "K", "V"]),
    );
    expect(lettersNoWordHolds("print-lower-c", 4).sort()).toEqual(
      [...LOWER_SETS["print-lower-c"]].sort(),
    );
  });

  it("every capital set has a word for every level; a set with no word of that length is always a letters round", () => {
    for (const set of Object.keys(UPPER_SETS) as (keyof typeof UPPER_SETS)[])
      for (const level of levels[set])
        expect(
          TRACE_WORDS[set].some((w) => w.length === level.rounds),
          `${set} ${level.rounds}`,
        ).toBe(true);
    for (let seed = 1; seed <= 20; seed++) {
      const a = new PrintLower("print-lower-c", "easy", seededRng(seed), 2);
      expect(a.word).toBeNull();
      for (const it of a.items)
        expect(LOWER_SETS["print-lower-c"]).toContain(it.label);
    }
  });

  it("every word has its own spoken line, and no word a small child should not be handed", () => {
    const all = sets.flatMap((set) => [...TRACE_WORDS[set]]);
    for (const word of all) {
      const w = word.toLowerCase();
      expect(
        (writingLines.lines as Record<string, { text: string }>)[`word.${w}`]
          ?.text,
        word,
      ).toBe(`${w[0].toUpperCase()}${w.slice(1)}! You wrote the word ${w}.`);
    }
    const spoken = Object.keys(writingLines.lines).filter((k) =>
      k.startsWith("word."),
    );
    expect(spoken.sort()).toEqual(
      [...new Set(all.map((w) => `word.${w.toLowerCase()}`))].sort(),
    );
    for (const word of [
      "no",
      "NO",
      "lazy",
      "LAZY",
      "lit",
      "LIT",
      "jail",
      "JAIL",
      "cut",
      "CUT",
      "AX",
      "ax",
      "gun",
      "GUN",
      "hit",
      "HIT",
      "die",
      "DIE",
      "kill",
      "KILL",
      "hate",
      "HATE",
      "fat",
      "FAT",
      "dumb",
    ])
      expect(all, word).not.toContain(word);
  });

  it("different seeds give different words", () => {
    const seen = new Set(
      Array.from(
        { length: 30 },
        (_, seed) =>
          new PrintUpper("print-upper-curves", "easy", seededRng(seed + 1), 1)
            .word,
      ),
    );
    expect(seen.size).toBeGreaterThan(3);
  });
});

describe("WR-07 to WR-10 Print small letters", () => {
  it("uses each set: c-letters, straight down, humps, the rest", () => {
    expect(LOWER_SETS).toEqual({
      "print-lower-c": "cadgoq",
      "print-lower-down": "litjuykf",
      "print-lower-humps": "hnmrbp",
      "print-lower-rest": "esvwxz",
    });
    expect(Object.values(LOWER_SETS).join("").split("").sort().join("")).toBe(
      "abcdefghijklmnopqrstuvwxyz",
    );
    for (const set of Object.keys(LOWER_SETS) as (keyof typeof LOWER_SETS)[])
      for (const level of [1, 2, 3]) {
        const a = new PrintLower(set, "easy", seededRng(5), level);
        for (const it of a.items) expect(lettersUpTo(set)).toContain(it.label);
        expect(a.items.some((it) => LOWER_SETS[set].includes(it.label))).toBe(
          true,
        );
        expect(a.items.map((i) => i.label)).toEqual(
          new PrintLower(set, "easy", seededRng(5), level).items.map(
            (i) => i.label,
          ),
        );
      }
  });

  it("L1 big model 3 letters and the star leads, L2 4 letters, L3 dotted then once with no model", () => {
    const l1 = new PrintLower("print-lower-c", "easy", seededRng(1), 1);
    expect(l1.items.map((i) => `${i.kind}:${i.model}`)).toEqual([
      "trace:solid",
      "trace:solid",
      "trace:solid",
    ]);
    expect(l1.config.lead).toBe(true);
    const l2 = new PrintLower("print-lower-c", "easy", seededRng(1), 2);
    expect(l2.items).toHaveLength(4);
    expect(l2.config.lead).toBe(false);
    expect(l2.tolerance.corridor).toBeLessThan(l1.tolerance.corridor);
    const l3 = new PrintLower("print-lower-c", "hard", seededRng(1));
    expect(l3.items.map((i) => `${i.kind}:${i.model}`)).toEqual([
      "trace:dotted",
      "free:dotted",
      "trace:dotted",
      "free:dotted",
    ]);
    expect(l3.items[0].label).toBe(l3.items[1].label);
  });

  it("puts every small letter on handwriting lines from L1, capitals stay without them", () => {
    for (const set of Object.keys(LOWER_SETS) as (keyof typeof LOWER_SETS)[])
      for (const it of new PrintLower(set, "easy", seededRng(2), 1).items) {
        const l = it.lines!;
        expect(l, it.label).toBeDefined();
        expect(l.top).toBeLessThan(l.mid);
        expect(l.mid).toBeLessThan(l.base);
        const ys = it.strokes.flat().map((p) => p.y);
        // Every small letter reaches the middle line and sits on the base; tails go below it.
        expect(Math.min(...ys), it.label).toBeLessThanOrEqual(l.mid + 2);
        expect(Math.min(...ys), it.label).toBeGreaterThanOrEqual(l.top - 2);
        expect(Math.max(...ys), it.label).toBeGreaterThanOrEqual(l.base - 2);
      }
    expect(
      new PrintUpper("print-upper-lines", "easy", seededRng(1), 1).items[0]
        .lines,
    ).toBeUndefined();
  });

  it("tails of g, j, p, q and y go below the base line; the rest stay on it", () => {
    for (const ch of "abcdefghijklmnopqrstuvwxyz") {
      const s = glyphStrokes(ch, LETTER_AT, 4);
      const lines = linesUnder(ch, LETTER_AT, 4);
      const low = Math.max(...s.flat().map((p) => p.y));
      if ("gjpqy".includes(ch))
        expect(low, ch).toBeGreaterThan(lines.base + 20);
      else expect(low, ch).toBeLessThanOrEqual(lines.base + 2);
    }
  });

  it("stamps each letter onto the banner, earns the star once, and the hint ladder works as for capitals", () => {
    const a = new PrintLower("print-lower-humps", "easy", seededRng(3), 1);
    expect(a.trace(reversed(a.due!))).toMatchObject({
      verdict: "wrong",
      hint: "say",
    });
    expect(a.why).toBe("direction");
    expect(a.trace(away(a.due!))).toMatchObject({
      verdict: "wrong",
      hint: "show",
    });
    expect(a.why).toBe("start");
    expect(a.points).toBe(0);
    playItem(a);
    expect(a.banner).toEqual([a.items[0].label]);
    expect(a.hints.tries).toBe(0);
    a.nextItem();
    expect(playAll(a).done).toBe(true);
    expect(a.star).toBe(true);
    expect(a.points).toBe(a.items.reduce((n, it) => n + it.strokes.length, 0));
    expect(a.trace(a.item.strokes[0]).verdict).toBe("ignored");
  });

  it("free writing takes the dot of an i as a tap, and a tap alone is nothing", () => {
    // The first seed whose Hard word has an i ("it", "if").
    let a = new PrintLower("print-lower-down", "hard", seededRng(1));
    for (let seed = 1; seed < 50 && !a.word?.includes("i"); seed++)
      a = new PrintLower("print-lower-down", "hard", seededRng(seed));
    while (a.item.label !== "i" && a.nextItem());
    if (a.item.label !== "i") return expect.fail("no seed has an i at L3");
    playItem(a);
    a.nextItem();
    const [stem, dot] = a.item.strokes;
    expect(a.write([[dot[0]]]).verdict).toBe("ignored");
    expect(a.write([stem])).toMatchObject({ verdict: "wrong", hint: "say" });
    expect(a.write([stem, [dot[0]]])).toMatchObject({
      verdict: "right",
      roundDone: true,
    });
  });

  it("tracing takes a tap on the dot of an i or a j, even with no slide; a tap away from it is nothing", () => {
    for (const ch of ["i", "j"]) {
      // The first seed whose Easy round has this letter.
      let a = new PrintLower("print-lower-down", "easy", seededRng(1));
      for (let seed = 1; seed < 50; seed++) {
        a = new PrintLower("print-lower-down", "easy", seededRng(seed));
        while (a.item.label !== ch && a.nextItem());
        if (a.item.label === ch) break;
      }
      if (a.item.label !== ch) return expect.fail(`no seed has a traced ${ch}`);
      const [stem, dot] = a.item.strokes;
      expect(a.trace(stem).verdict).toBe("right");
      expect(a.trace([{ x: dot[0].x + 200, y: dot[0].y }]).verdict).toBe(
        "ignored",
      );
      expect(a.trace([{ x: dot[0].x + 3, y: dot[0].y - 2 }])).toMatchObject({
        verdict: "right",
        roundDone: true,
      });
    }
  });
});

describe("WR-11 Letter partners", () => {
  it("pairs a capital with its small letter, side by side on the lines", () => {
    const a = new LetterPartners("easy", seededRng(7), 1);
    expect(a.items).toHaveLength(4);
    for (let i = 0; i < a.items.length; i += 2) {
      const [cap, small] = [a.items[i], a.items[i + 1]];
      expect(small.label).toBe(cap.label.toLowerCase());
      expect(cap.label).toMatch(/^[A-Z]$/);
      expect(cap.at).toEqual(PARTNER_AT.capital);
      expect(small.at).toEqual(PARTNER_AT.small);
      expect(cap.lines?.base).toBe(small.lines?.base);
    }
    expect(new Set(a.items.map((i) => i.label.toUpperCase())).size).toBe(2);
  });

  it("L1 both traced, L2 the capital traced and the small letter free, L3 both free", () => {
    const kinds = (level: number) =>
      new LetterPartners("easy", seededRng(1), level).items.map((i) => i.kind);
    expect(kinds(1)).toEqual(["trace", "trace", "trace", "trace"]);
    expect(kinds(2)).toEqual([
      "trace",
      "free",
      "trace",
      "free",
      "trace",
      "free",
    ]);
    expect(kinds(3)).toEqual(["free", "free", "free", "free", "free", "free"]);
    expect(
      new LetterPartners("easy", seededRng(9), 2).items.map((i) => i.label),
    ).toEqual(
      new LetterPartners("easy", seededRng(9), 2).items.map((i) => i.label),
    );
  });

  it("counts a heart for each pair and earns the star once", () => {
    const a = new LetterPartners("easy", seededRng(2), 2);
    expect(a.capital).toBe(a.items[0].label);
    playItem(a);
    expect(a.pairs).toBe(0);
    a.nextItem();
    expect(a.capital).toBe(a.items[0].label);
    playItem(a);
    expect(a.pairs).toBe(1);
    a.nextItem();
    expect(playAll(a).done).toBe(true);
    expect(a.pairs).toBe(3);
    expect(a.write(a.item.strokes).verdict).toBe("ignored");
  });

  it("writing the capital for the small letter is not yet: hint, then glow", () => {
    // The gentle check ignores size, so C, O, P, S, V, W, X, Y and Z pass for their small letter; pick a seed that starts elsewhere.
    let seed = 1;
    while (
      "COPSVWXYZ".includes(
        new LetterPartners("easy", seededRng(seed), 3).capital,
      )
    )
      seed++;
    const a = new LetterPartners("easy", seededRng(seed), 3);
    a.nextItem(); // the small letter of the first pair
    const cap = glyphStrokes(a.capital, PARTNER_AT.small, 3.2);
    expect(a.write(cap)).toMatchObject({ verdict: "wrong", hint: "say" });
    expect(a.write(cap)).toMatchObject({ verdict: "wrong", hint: "show" });
    expect(a.write(a.item.strokes)).toMatchObject({
      verdict: "right",
      roundDone: true,
    });
  });
});

describe("WR-12 Write it yourself", () => {
  it("asks for letters the child traced at a top level, or the first capitals before any", () => {
    expect(FIRST_LETTERS).toBe("LTIEFH");
    expect(tracedLetters(() => false)).toBe("");
    expect(
      tracedLetters((s) => s === "print-upper-curves" || s === "print-lower-c"),
    ).toBe("BCDGJOPQRSUcadgoq");
    for (const level of [1, 2]) {
      for (const it of new FreeLetters("easy", seededRng(3), level).items)
        expect(FIRST_LETTERS).toContain(it.label);
      for (const it of new FreeLetters("easy", seededRng(3), level, "cadgoq")
        .items)
        expect("cadgoq").toContain(it.label);
    }
  });

  it("L1 3 letters with a tiny model in the corner, L2 4 with none, L3 any letter small or capital", () => {
    const l1 = new FreeLetters("easy", seededRng(1), 1);
    expect(l1.items).toHaveLength(3);
    expect(l1.corner).toBe(true);
    const l2 = new FreeLetters("easy", seededRng(1), 2);
    expect(l2.items).toHaveLength(4);
    expect(l2.corner).toBe(false);
    const l3 = new FreeLetters("hard", seededRng(1));
    expect(l3.corner).toBe(false);
    const seen = new Set<string>();
    for (let seed = 1; seed <= 40; seed++)
      for (const it of new FreeLetters("hard", seededRng(seed)).items)
        seen.add(it.label);
    expect(
      [...seen].some((c) => /[a-z]/.test(c)) &&
        [...seen].some((c) => /[A-Z]/.test(c)),
    ).toBe(true);
    for (const a of [l1, l2, l3])
      for (const it of a.items)
        expect(`${it.kind}:${it.lines ? "lined" : "bare"}`).toBe("free:lined");
    expect(
      new FreeLetters("easy", seededRng(6), 1, "k").items.map((i) => i.label),
    ).toEqual(["k", "k", "k"]);
  });

  it("close enough shines; a wobbly hand still counts", () => {
    const a = new FreeLetters("easy", seededRng(2), 2, "cadgoq");
    const wobbly = a.item.strokes.map((s) =>
      s.map((p, i) => ({ x: p.x + 6 + Math.sin(i) * 4, y: p.y - 5 })),
    );
    expect(a.write(wobbly)).toMatchObject({
      verdict: "right",
      roundDone: true,
      done: false,
    });
    expect(a.modelled).toBe(false);
  });

  it("not yet shows the model (hint, then glow); the third not-yet animates it and the letter counts", () => {
    const a = new FreeLetters("easy", seededRng(1), 1);
    const other = glyphStrokes(
      a.item.label === "L" ? "H" : "L",
      LETTER_AT,
      3.5,
    );
    expect(a.write(other)).toMatchObject({ verdict: "wrong", hint: "say" });
    expect(a.write(other)).toMatchObject({ verdict: "wrong", hint: "show" });
    expect(a.modelled).toBe(false);
    expect(a.write(other)).toMatchObject({
      verdict: "right",
      roundDone: true,
      done: false,
    });
    expect(a.modelled).toBe(true);
    expect(a.why).toBeNull();
    expect(a.points).toBe(1);
    a.nextItem();
    expect(a.modelled).toBe(false);
    expect(a.hints.tries).toBe(0);
    expect(a.write(a.item.strokes).verdict).toBe("right");
    a.nextItem();
    expect(playItem(a)).toMatchObject({ done: true });
    expect(a.star).toBe(true);
    expect(a.write(a.item.strokes).verdict).toBe("ignored");
  });
});

describe("WR-06 Trace numbers", () => {
  it("feeds both the writing-numerals skill and the numerals skill", () => {
    expect(kindSkills("trace-numbers")).toEqual(
      expect.arrayContaining(["write-numerals", "numerals"]),
    );
  });

  it("L1 traces 0 to 5, L2 0 to 9, L3 writes two numerals freely then traces 10 to 20", () => {
    for (let seed = 1; seed < 20; seed++) {
      for (const it of new TraceNumbers("easy", seededRng(seed), 1).items)
        expect("012345").toContain(it.label);
      const l3 = new TraceNumbers("easy", seededRng(seed), 3);
      expect(l3.items.map((i) => i.kind)).toEqual(["free", "free", "trace"]);
      const teen = Number(l3.items[2].label);
      expect(teen).toBeGreaterThanOrEqual(10);
      expect(teen).toBeLessThanOrEqual(20);
    }
    expect(new TraceNumbers("easy", seededRng(9), 2).items).toHaveLength(4);
    expect(
      new TraceNumbers("easy", seededRng(9), 2).items.map((i) => i.label),
    ).toEqual(
      new TraceNumbers("easy", seededRng(9), 2).items.map((i) => i.label),
    );
  });

  it("counts that many fish for a numeral, and plays to the star", () => {
    const a = new TraceNumbers("easy", seededRng(1), 1);
    expect(a.fish).toBe(Number(a.item.label));
    expect(playAll(a).done).toBe(true);
    expect(a.points).toBeGreaterThanOrEqual(3);
    const l3 = new TraceNumbers("easy", seededRng(1), 3);
    l3.nextItem();
    l3.nextItem();
    expect(l3.fish).toBe(0);
    expect(pathLength(l3.item.strokes.flat())).toBeGreaterThan(0);
  });
});

describe("arrows along the stroke to trace", () => {
  type P = { x: number; y: number };
  const letters = "abcdefghijklmnopqrstuvwxyz";
  const all = `${letters}${letters.toUpperCase()}`;
  const far = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y);
  const length = (st: readonly P[]) => st.slice(1).reduce((n, p, i) => n + far(st[i], p), 0);
  /** What every stroke's arrows must keep to. */
  const check = (st: readonly P[], name: string): number => {
    const spots = arrowSpots(st);
    expect(spots.length, name).toBeLessThanOrEqual(arrowsFor(length(st)));
    if (length(st) > ARROWS.first + ARROWS.tail + 1) expect(spots.length, name).toBeGreaterThanOrEqual(1);
    spots.forEach((a, i) => spots.slice(i + 1).forEach((b) => expect(far(a.tip, b.tip), name).toBeGreaterThanOrEqual(ARROWS.clear)));
    // After the first arrow (always 70 px in, to show which way to set off), none sits on the start dot.
    spots.slice(1).forEach((a) => expect(far(a.tip, st[0]), name).toBeGreaterThanOrEqual(ARROWS.clear));
    return spots.length;
  };

  it("every letter, number and shape at every size: a few arrows on a stroke, none on top of another or on the start dot", () => {
    let strokesSeen = 0;
    let most = 0;
    for (const style of ["print", "cursive"] as const)
      for (const ch of style === "print" ? `${all}0123456789` : all)
        for (const k of [5, 4, 3.5, 3.2]) {
          if (k === 5 && /[a-z]/.test(ch)) continue; // small letters are never shown that big
          for (const st of glyphStrokes(ch, LETTER_AT, k, style)) {
            if (st.length < 2) continue;
            strokesSeen++;
            most = Math.max(most, check(st, `${style} ${ch} x${k}`));
          }
        }
    for (const shape of ["circle", "cross", "square", "triangle"] as const) for (const st of shapeStrokes(shape, { x: 440, y: 520 }, 300)) check(st, shape);
    expect(strokesSeen).toBeGreaterThan(400);
    expect(most).toBeGreaterThanOrEqual(ARROWS.most);
  });

  it("a small joined-up letter gets four arrows at most; a whole joined-up word gets more, about one every 300 px", () => {
    for (const ch of "aegq") for (const st of glyphStrokes(ch, LETTER_AT, 3.2, "cursive")) expect(arrowSpots(st).length, ch).toBeLessThanOrEqual(ARROWS.most);
    for (const word of ["and", "the", "cat", "sun"]) {
      const line = glyphStrokes(word, LETTER_AT, 3, "cursive")[0];
      const n = check(line, word);
      expect(length(line), word).toBeGreaterThan(900);
      // Some may be left out where the line goes back over itself, but not most of them.
      expect(n, word).toBeGreaterThanOrEqual(Math.ceil(arrowsFor(length(line)) * 0.6));
      expect(n, word).toBeGreaterThanOrEqual(3);
    }
  });

  it("a line that goes down and straight back up: the third arrow slides clear of the first", () => {
    const down = Array.from({ length: 21 }, (_, i) => ({ x: 100, y: 100 + i * 10 }));
    const stroke = [...down, ...down.slice(0, -1).reverse()];
    const spots = arrowSpots(stroke);
    // Unmoved, the third arrow (290 px along, on the way back up) would sit 40 px from the first.
    expect(spots).toHaveLength(3);
    check(stroke, "down and up");
  });
});
