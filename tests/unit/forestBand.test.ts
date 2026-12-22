import { describe, expect, it } from 'vitest';
import {
  BAND_MEMBERS,
  BAND_SONGS,
  FOREST_BAND_CENTER,
  FOREST_BAND_ENTER_R,
  FOREST_BAND_LEAVE_R,
  isInBandCircle,
  notesAtStep,
  type BandMemberId,
} from '../../src/core/lantern/forestBand';

describe('Forest Music Circle (Whisper Woods woodland band)', () => {
  it('defines 3 woodland musicians and 3 harmonious 16-step songs with valid pentatonic degrees', () => {
    expect(BAND_MEMBERS.map((m) => m.id)).toEqual(['owlet', 'mouse', 'chick']);
    expect(BAND_SONGS.length).toBe(3);

    for (const song of BAND_SONGS) {
      expect(song.stepMs).toBeGreaterThanOrEqual(250);
      for (const m of BAND_MEMBERS) {
        const track = song.tracks[m.id];
        expect(track).toHaveLength(16);
        for (const deg of track) {
          if (deg !== null) {
            expect(deg).toBeGreaterThanOrEqual(0);
            expect(deg).toBeLessThanOrEqual(7);
          }
        }
      }
    }
  });

  it('notesAtStep respects muted/active members and wraps step indices cleanly', () => {
    const song = BAND_SONGS[0]!;
    const all = new Set<BandMemberId>(['owlet', 'mouse', 'chick']);
    const step0 = notesAtStep(song, 0, all);
    expect(step0.map((n) => n.member.id)).toEqual(['mouse', 'chick']);
    expect(notesAtStep(song, 16, all)).toEqual(step0);

    const onlyOwlet = new Set<BandMemberId>(['owlet']);
    expect(notesAtStep(song, 0, onlyOwlet)).toEqual([]);
    expect(notesAtStep(song, 1, onlyOwlet).map((n) => n.member.id)).toEqual(['owlet']);
  });

  it('triggers autoplay proximity enter/leave cleanly and supports Dev Map Editor offsets', () => {
    expect(isInBandCircle(FOREST_BAND_CENTER)).toBe(true);
    expect(isInBandCircle({ x: FOREST_BAND_CENTER.x + FOREST_BAND_ENTER_R - 10, y: FOREST_BAND_CENTER.y })).toBe(true);
    expect(isInBandCircle({ x: FOREST_BAND_CENTER.x + FOREST_BAND_LEAVE_R + 20, y: FOREST_BAND_CENTER.y })).toBe(false);

    // Shifted via Dev Map Editor
    const shifted = { x: 100, y: -50 };
    expect(isInBandCircle({ x: FOREST_BAND_CENTER.x + 100, y: FOREST_BAND_CENTER.y - 50 }, shifted)).toBe(true);
  });
});
