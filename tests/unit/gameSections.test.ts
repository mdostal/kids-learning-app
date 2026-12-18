import { describe, expect, it } from 'vitest';
import {
  ALL_CATALOG_GAMES,
  GAME_SECTIONS,
  gamesInSection,
  isGameSectionId,
  pickSurpriseGame,
  sectionOfActivity,
} from '../../src/core/gameSections';
import { allActivities, WORLDS } from '../../src/core/worlds';

describe('gameSections catalog', () => {
  it('covers 100% of every playable activity across all worlds with zero duplicates', () => {
    const worldActs = WORLDS.flatMap((w) => allActivities(w).filter((a) => a.kind).map((a) => `${w.id}:${a.id}`));
    const catalogActs = ALL_CATALOG_GAMES.map((g) => `${g.worldId}:${g.activityId}`);
    expect(catalogActs.length).toBe(worldActs.length);
    expect(new Set(catalogActs).size).toBe(worldActs.length);
    for (const key of worldActs) expect(catalogActs).toContain(key);
  });

  it('populates every subject section and valid sub-track', () => {
    for (const sec of GAME_SECTIONS) {
      const list = gamesInSection(sec.id);
      expect(list.length).toBeGreaterThan(0);
      const trackIds = new Set(sec.tracks.map((t) => t.id));
      for (const g of list) {
        expect(trackIds.has(g.trackId)).toBe(true);
        expect(sectionOfActivity(g.worldId, g.activityId)).toBe(sec.id);
      }
    }
    expect(isGameSectionId('read')).toBe(true);
    expect(isGameSectionId('math')).toBe(true);
    expect(isGameSectionId('not-a-section')).toBe(false);
  });

  it('places reading/phonics games in Learn to Read and math games in Learn to Math', () => {
    expect(sectionOfActivity('letters', 'find-letter')).toBe('read');
    expect(sectionOfActivity('letters', 'sound-bench')).toBe('read');
    expect(sectionOfActivity('numbers', 'count-tap')).toBe('math');
    expect(sectionOfActivity('writing', 'my-name')).toBe('write');
    expect(sectionOfActivity('christmas', 'tree')).toBe('holidays');
    expect(sectionOfActivity('calm', 'breathing')).toBe('play');
  });

  it('Surprise Me prefers uncompleted games and stays inside the requested section', () => {
    const readGames = gamesInSection('read');
    const last = readGames[readGames.length - 1]!;
    const picked = pickSurpriseGame({
      sectionId: 'read',
      isDone: (w, a) => !(w === last.worldId && a === last.activityId),
      rng: () => 0,
    });
    expect(picked?.worldId).toBe(last.worldId);
    expect(picked?.activityId).toBe(last.activityId);
  });
});
