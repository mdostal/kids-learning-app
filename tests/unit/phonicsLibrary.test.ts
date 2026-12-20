// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { SOUNDS as LADDER } from '../../src/core/activities/letters/phonemeLadder';
import { ALTERNATE_PHONEMES, getPhoneticGuide } from '../../src/core/phoneticGuide';
// @ts-expect-error: plain .mjs tool, no types
import { chooseTakes, soundRecord } from '../../tools/voice/build-phonics-library.mjs';
// @ts-expect-error: plain .mjs tool, no types
import { LIBRARY, orderOf, publicText, SOUNDS, TEACHING_ORDER } from '../../tools/voice/phonics-library-catalog.mjs';

interface Entry {
  key: string;
  kind: string;
  takes: string[];
  spellings: string[];
}
const library = LIBRARY as Entry[];

describe('the open phonics library catalog', () => {
  it('has 25 consonant and 21 vowel sounds, each key once, each take a real Sound Audit row', () => {
    const core = (SOUNDS as Entry[]).filter((s) => s.kind === 'consonant' || s.kind === 'vowel');
    expect(core.filter((s) => s.kind === 'consonant')).toHaveLength(25);
    expect(core.filter((s) => s.kind === 'vowel')).toHaveLength(21);
    expect(new Set(library.map((s) => s.key)).size).toBe(library.length);
    for (const s of library) for (const t of s.takes) expect(getPhoneticGuide(t), `${s.key}: take ${t} is not a sound`).toBeDefined();
  });

  it('uses every ladder sound and every new library sound, and no sound twice', () => {
    const used = library.flatMap((s) => s.takes);
    expect(new Set(used).size).toBe(used.length);
    const wanted = [...LADDER.map((s) => s.id), 'b.bounce', 'sh.long', 'ch.bounce', ...ALTERNATE_PHONEMES.filter((a) => !a.sameAs).map((a) => a.id)];
    expect([...used].sort()).toEqual([...wanted].sort());
  });

  it('teaches in the game ladder order, then the added sounds', () => {
    expect((TEACHING_ORDER as string[]).slice(0, LADDER.length)).toEqual(LADDER.map((s) => s.id));
    const k = library.find((s) => s.key === 'k')!;
    expect(orderOf(k)).toBe((TEACHING_ORDER as string[]).indexOf('c'));
  });

  it('keeps the game out of the words it publishes', () => {
    expect(publicText('Do NOT say "aah" (what the old Leda clip says), and do NOT say Long A.')).toBe('Do NOT say "aah", and do NOT say Long A.');
    expect(publicText('Do NOT say Short OO here — that is recorded separately under "oo.short".')).toBe('Do NOT say Short OO here.');
    expect(publicText('Partner to Unit 2 Hard G.')).toBe('Partner to Hard G.');
    for (const s of library) {
      const r = soundRecord({ entry: s, take: null, status: 'missing' }, getPhoneticGuide, null);
      for (const text of [r.name, r.howToSay, r.avoid]) expect(text, s.key).not.toMatch(/Leda|Unit \d|recorded separately/);
    }
  });
});

describe('which take a library sound uses', () => {
  const k = library.find((s) => s.key === 'k')!;
  const have = (ids: Record<string, boolean>) => new Map(Object.entries(ids).map(([id, fresh]) => [id, { path: `${id}.ogg`, fresh }]));

  it('skips a take waiting on a re-take for a good one of the same sound', () => {
    const [p] = chooseTakes([k], have({ k: false, c: false }), new Set(['k']), new Set());
    expect(p).toMatchObject({ take: 'c', status: 'ok' });
  });

  it('uses the re-take once it comes, and ships a flawed take marked redo rather than nothing', () => {
    expect(chooseTakes([k], have({ k: true, c: false }), new Set(['k']), new Set())[0]).toMatchObject({ take: 'k', status: 'ok' });
    const o = library.find((s) => s.key === 'short-o')!;
    expect(chooseTakes([o], have({ o: false }), new Set(['o']), new Set())[0]).toMatchObject({ take: 'o', status: 'redo' });
    expect(chooseTakes([o], have({}), new Set(), new Set())[0]).toMatchObject({ take: null, status: 'missing' });
  });

  it('marks a take to check by ear until a new one replaces it', () => {
    const a = library.find((s) => s.key === 'short-a')!;
    expect(chooseTakes([a], have({ a: false }), new Set(), new Set(['a']))[0].status).toBe('listen');
    expect(chooseTakes([a], have({ a: true }), new Set(), new Set(['a']))[0].status).toBe('ok');
  });
});
