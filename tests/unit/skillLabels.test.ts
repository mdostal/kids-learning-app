import { describe, expect, it } from 'vitest';
import { ACTIVITY_KINDS, allActivities, WORLDS } from '../../src/core/worlds';
import { GAME_LIST } from '../../src/core/gameList';
import { kindSkillLabel, SKILLS } from '../../src/core/skills';
import { findPlace, isOpen, PLACES } from '../../src/core/places';
import { HOME_MAP, HOME_PLAYS, HOME_SPOTS } from '../../src/core/lantern/homeMap';
import { readFileSync } from 'node:fs';
import { keepInView, labelOverlaps, SKILL_LABEL, spreadLabels } from '../../src/scenes/skillLabel';

/*
 * Playtest check C7: every place and every one of its games carries a big,
 * scannable label saying what it teaches ("Learning to write", "Counting",
 * "Letter sounds"). The scenes draw them (src/scenes/skillLabel.ts); these
 * tests hold the words present, short, and in step with the places and games.
 */

const words = (s: string) => s.trim().split(/\s+/);

describe('skill labels (C7)', () => {
  it('every skill has a tag of one to four words, starting with a capital, no full stop', () => {
    for (const [id, s] of Object.entries(SKILLS)) {
      expect(s.tag, id).toMatch(/^[A-Z]/);
      expect(s.tag, id).not.toMatch(/\.$/);
      expect(words(s.tag).length, id).toBeLessThanOrEqual(4);
      expect(s.tag.length, id).toBeLessThanOrEqual(22);
    }
  });

  it('every game has a skill label: its own skill tag', () => {
    for (const kind of ACTIVITY_KINDS) {
      expect(kindSkillLabel(kind), kind).toBe(SKILLS[GAME_LIST[kind].skill].tag);
    }
  });

  it('labels name the skills the playtest asked for', () => {
    expect(SKILLS['pre-writing'].tag).toBe('Learning to write');
    expect(SKILLS.count.tag).toBe('Counting');
    expect(SKILLS['letter-sounds'].tag).toBe('Letter sounds');
    expect(findPlace('writing')?.skill).toBe('Learning to write');
  });

  it('every place has a skill line of two to four words', () => {
    for (const p of PLACES) {
      expect(p.skill, p.id).toMatch(/^[A-Z]/);
      expect(words(p.skill).length, p.id).toBeGreaterThanOrEqual(2);
      expect(words(p.skill).length, p.id).toBeLessThanOrEqual(4);
      expect(p.skill.length, p.id).toBeLessThanOrEqual(24);
    }
    // Two places with the same words would not tell a grown-up which is which.
    expect(new Set(PLACES.map((p) => p.skill)).size).toBe(PLACES.length);
  });

  it('every signpost on the home map that leads to a place has that place\'s label', () => {
    for (const s of HOME_SPOTS) {
      if (!s.placeId) continue;
      expect(findPlace(s.placeId)?.skill, s.id).toBeTruthy();
    }
  });

  it('every game in every world, and every open place, gets a label', () => {
    for (const w of WORLDS) {
      expect(findPlace(w.id)?.skill, w.id).toBeTruthy();
      for (const a of allActivities(w)) if (a.kind) expect(kindSkillLabel(a.kind), `${w.id}/${a.id}`).toBeTruthy();
    }
    expect(PLACES.filter(isOpen).length).toBe(WORLDS.length);
  });

  it('home map game labels fit between neighbouring signs, and no word is too long to wrap', () => {
    const S = SKILL_LABEL.homeGame;
    const widest = S.wrap + S.padX * 2;
    for (const play of HOME_PLAYS) {
      const world = WORLDS.find((w) => w.id === play.placeId)!;
      play.games.forEach((g, i) => {
        const kind = allActivities(world).find((a) => a.id === g.activityId)!.kind!;
        // Ten letters of bold 20 px fit the 104 px wrap; a longer word would spill past it.
        for (const word of words(kindSkillLabel(kind))) expect(word.length, `${play.placeId}/${g.activityId}`).toBeLessThanOrEqual(10);
        const next = play.games[i + 1];
        // Signs in one row (a sign moved up or down the path in Dev Mode stands in no row with it).
        if (next && Math.abs(next.at.y - g.at.y) * HOME_MAP.scale < 120) expect(Math.abs(next.at.x - g.at.x) * HOME_MAP.scale, `${play.placeId}/${g.activityId}`).toBeGreaterThanOrEqual(widest);
      });
    }
  });

  it('spreadLabels moves touching labels apart and leaves fixed ones where they are', () => {
    const boxes = [
      { x: 0, y: 100, width: 200, height: 40 },
      { x: 50, y: 120, width: 200, height: 40 },
      { x: 60, y: 150, width: 100, height: 30, fixed: true },
      { x: 600, y: 100, width: 100, height: 30 },
    ];
    expect(labelOverlaps(boxes)).toBe(2);
    const dy = spreadLabels(boxes);
    expect(dy[2]).toBe(0);
    expect(dy[3]).toBe(0);
    expect(labelOverlaps(boxes.map((b, i) => ({ ...b, y: b.y + dy[i]! })))).toBe(0);
    // a fixed label on top pushes the other one down
    const under = spreadLabels([{ x: 0, y: 0, width: 100, height: 30, fixed: true }, { x: 0, y: 20, width: 100, height: 30 }]);
    expect(under).toEqual([0, 18]);
  });

  // ui-redo slice 1: labels were cut off under the top bar and ran off the right edge, and far ones were see-through on snow.
  it('keepInView shifts a label just enough to lie inside the safe area, and leaves one that fits alone', () => {
    const safe = { left: 10, top: 128, right: 1170, bottom: 810 };
    expect(keepInView({ x: 500, y: 300, width: 120, height: 30 }, safe)).toEqual({ dx: 0, dy: 0 });
    expect(keepInView({ x: 500, y: 20, width: 120, height: 30 }, safe)).toEqual({ dx: 0, dy: 108 }); // under the top bar
    expect(keepInView({ x: 1100, y: 300, width: 120, height: 30 }, safe)).toEqual({ dx: -50, dy: 0 }); // off the right edge
    expect(keepInView({ x: -40, y: 800, width: 120, height: 30 }, safe)).toEqual({ dx: 50, dy: -20 });
    // Too big to fit: the top-left corner stays in, so the first words show.
    expect(keepInView({ x: -40, y: 0, width: 2000, height: 900 }, safe)).toEqual({ dx: 50, dy: 128 });
  });

  it('draws solid tags, and home labels are either showing or gone, kept on screen without moving their spot', () => {
    const label = readFileSync('src/scenes/skillLabel.ts', 'utf8');
    expect(label).toMatch(/fillStyle\(Palette\.cream, 1\)/);
    const home = readFileSync('src/scenes/lantern/HomeScene.ts', 'utf8');
    expect(home).not.toMatch(/Linear\(0\.95, 0\.24/); // the old see-through fade
    expect(home).toMatch(/const to = near \? 1 : 0;/);
    expect(home).toMatch(/nudgeSkillLabel\(l\.view, safe\)/);
    expect(home).toMatch(/top: view\.y \+ \(TOP_BAND \+ LABEL_EDGE\) \/ zoom/);
  });
});
