import { describe, expect, it } from 'vitest';
import { PAINTED_PLACES } from '../../src/core/lantern/places';
import { findStudio, openStudios, STUDIOS, studioRoom, studioSearchText, studiosIn, studiosOf, studioStands } from '../../src/core/lantern/studioList';
import { CLOSED_STUDIOS } from '../../src/core/lantern/studios';
import { CLAY_HUT_OPEN } from '../../src/core/lantern/clay';
import { findWorld, zonesOf } from '../../src/core/worlds';

/*
 * Triage t-110: the founder could not find the train table his daughter had played. Its one way in
 * was a sign in Cloud Meadow that nothing else knew about. Every studio a place opens from a sign is
 * now in one list, which the sign, the grown-ups' Jump list and the map's place card all read.
 */
describe('the one list of studios', () => {
  it('names each studio once, with a sign of its own', () => {
    expect(new Set(STUDIOS.map((s) => s.id)).size).toBe(STUDIOS.length);
    expect(new Set(STUDIOS.map((s) => s.sign)).size).toBe(STUDIOS.length);
    expect(new Set(STUDIOS.map((s) => s.name)).size).toBe(STUDIOS.length);
    for (const s of STUDIOS) {
      expect(s.name.trim(), s.id).not.toBe('');
      for (const w of s.words) expect(w, `${s.id} "${w}"`).toBe(w.toLowerCase().trim());
    }
  });

  it('holds every studio that has a switch, open or closed', () => {
    const ids = STUDIOS.map((s) => s.id);
    for (const closed of CLOSED_STUDIOS) expect(ids, closed).toContain(closed);
    expect(ids).toContain('clay');
    expect([...ids].sort()).toEqual(['band', 'bouquet', 'clay', 'greenhouse', 'jeweler', 'journal', 'kitchen', 'kites', 'lantern-craft', 'mailroom', 'origami', 'quilt', 'sandcastle', 'stargazer', 'theater', 'toymaker', 'train', 'weather']);
  });

  it('puts each studio in a painted place, which is a room of a world', () => {
    for (const s of STUDIOS) {
      expect(PAINTED_PLACES.some((p) => p.id === s.placeId), `${s.id} in ${s.placeId}`).toBe(true);
      const room = studioRoom(s)!;
      const world = findWorld(room.worldId)!;
      expect(zonesOf(world).some((z) => z.id === room.zoneId), `${s.id} in ${room.worldId}/${room.zoneId}`).toBe(true);
    }
    expect(studioRoom(findStudio('train')!)).toEqual({ worldId: 'calm', zoneId: 'main' });
    expect(studioRoom({ ...findStudio('train')!, placeId: 'nowhere' })).toBeUndefined();
  });

  it('leads only to the studios whose signs stand: a closed one is in no place, no world and no search', () => {
    expect(openStudios().map((s) => s.id).sort()).toEqual(['band', 'bouquet', 'greenhouse', 'journal', 'lantern-craft', 'origami', 'sandcastle', 'stargazer', 'train']);
    for (const closed of CLOSED_STUDIOS) expect(studioStands(closed), closed).toBe(false);
    expect(studioStands('clay')).toBe(CLAY_HUT_OPEN);
    const reachable = new Set([...STUDIOS.flatMap((s) => studiosIn(s.placeId)), ...STUDIOS.flatMap((s) => studiosOf(studioRoom(s)!.worldId))].map((s) => s.id));
    expect([...reachable].sort()).toEqual(openStudios().map((s) => s.id).sort());
  });

  it('finds the train table in Cloud Meadow, by the words a grown-up would type', () => {
    expect(studiosIn('cloud-meadow-sky').map((s) => s.id)).toEqual(['train']);
    expect(studiosOf('calm').map((s) => s.id)).toEqual(['train', 'band', 'stargazer']);
    expect(studiosOf('calm', 'main').map((s) => s.id)).toEqual(['train']);
    expect(studiosOf('calm', 'music-pond').map((s) => s.id)).toEqual(['band', 'stargazer']);
    expect(studiosOf('shore')).toEqual([]);
    const text = studioSearchText(findStudio('train')!);
    for (const typed of ['train', 'choo', 'choo choo', 'choo-choo', 'choochoo', 'railway', 'tracks']) expect(text, typed).toContain(typed);
    expect(findStudio('nope')).toBeUndefined();
  });
});
