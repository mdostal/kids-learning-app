import { describe, expect, it } from 'vitest';
import { LINES } from '../../src/content';
import { SOUND_STONES } from '../../src/core/activities/letters/readingPath';
import { UNITS } from '../../src/core/activities/letters/phonemeLadder';
import { buildCatalog, type Line } from '../../src/core/lines';
import {
  addStudioVoice,
  advance,
  back,
  coverage,
  currentLine,
  firstNeeding,
  gameAreas,
  isVowelTailed,
  loadSessions,
  loadStudioVoices,
  MAX_SESSIONS,
  newSession,
  noteOutcome,
  phonicsGroupAt,
  phonicsSection,
  redoIds,
  rerun,
  resumeSession,
  saveSession,
  sectionKey,
  sectionLabel,
  sectionLines,
  sessionKey,
  sessionProgress,
  voiceSetName,
  type SectionContext,
  type SectionSpec,
} from '../../src/core/voiceSections';
import { matchesSearch, TakeIndex, type LineMark, type TakeRecord } from '../../src/core/voiceStudio';
import { textHash } from '../../src/core/voicePack';

function memoryStore() {
  const data = new Map<string, string>();
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
}

const take = (id: string, text: string, voice = 'founder'): TakeRecord => ({
  key: `${voice}:${id}`,
  voice,
  id,
  hash: textHash(text),
  text,
  blob: new Blob(['x']),
  mime: 'audio/wav',
  ext: 'wav',
  durationMs: 500,
  recordedAt: '2026-12-20T10:00:00.000Z',
});

describe('the Phonics section (teaching order)', () => {
  const p = phonicsSection(LINES);
  const ids = p.items.map((i) => i.id);

  it('goes unit by unit, SATPIN first, then the tricky words, then the reading path talk', () => {
    expect(ids[0]).toBe('letters.phoneme.s');
    expect(ids.slice(0, 4)).toEqual(['letters.phoneme.s', 'letters.sound.s', 'letters.phoneme.a', 'letters.sound.a']);
    expect(p.groups.map((g) => g.id).slice(0, UNITS.length)).toEqual(UNITS.map((u) => u.id));
    const order = p.items.map((i) => i.group);
    const firstOf = (g: string) => order.indexOf(g);
    for (let u = 1; u < UNITS.length; u++) expect(firstOf(UNITS[u]!.id)).toBeGreaterThan(firstOf(UNITS[u - 1]!.id));
    expect(firstOf('tricky')).toBeGreaterThan(firstOf('u9'));
    expect(firstOf('path')).toBeGreaterThan(firstOf('tricky'));
    expect(p.items.at(-1)!.group).toBe('path');
  });

  it('has every line once: every sound line, the words the units teach, every tricky word', () => {
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of LINES.keys()) if (id.startsWith('letters.phoneme.')) expect(ids, id).toContain(id);
    for (const u of UNITS) for (const w of u.words) if (LINES.has(`words.${w}`)) expect(ids).toContain(`words.${w}`);
    for (const id of LINES.keys()) if (id.startsWith('words.sight.')) expect(ids, id).toContain(id);
    for (const id of LINES.keys()) if (id.startsWith('letters.path.')) expect(ids, id).toContain(id);
    // Held and bounced takes sit with their sound.
    expect(ids.indexOf('letters.phoneme.sh.long')).toBe(ids.indexOf('letters.phoneme.sh') + 1);
  });

  it('lists the unit words that have no line yet, instead of dropping them silently', () => {
    for (const n of p.noLine) {
      expect(LINES.has(`words.${n.word}`)).toBe(false);
      expect(UNITS.find((u) => u.id === n.group)!.words).toContain(n.word);
    }
  });

  it('a sound with no line of its own says its first letter (ck, qu…), as the Reading Cabin does', () => {
    const cat = buildCatalog({ 'x/letters.json': { lines: { 'phoneme.c': { text: 'Kuh.' }, 'phoneme.q': { text: 'Kwuh.' } } } });
    const ids2 = phonicsSection(cat).items.map((i) => i.id);
    expect(ids2).toEqual(['letters.phoneme.c', 'letters.phoneme.q']);
  });

  it('flags a sound still said with "uh"', () => {
    expect(isVowelTailed('Tuh.')).toBe(true);
    expect(isVowelTailed('Kwuh.')).toBe(true);
    expect(isVowelTailed('Chuh, chuh, chuh.')).toBe(true);
    expect(isVowelTailed('Sss.')).toBe(false);
    expect(isVowelTailed('Aah.')).toBe(false);
  });
});

describe('game areas and coverage (the bare-minimum bars)', () => {
  const areas = gameAreas(LINES);

  it('Letters & phonics first, then the reading path (its talk and every sound on its stones), then each lines file', () => {
    expect(areas[0]!.id).toBe('phonics');
    expect(areas[1]!.id).toBe('path');
    expect(areas.slice(2).every((a) => a.id.startsWith('file:'))).toBe(true);
    const path = new Set(areas[1]!.ids);
    expect(path.has('letters.path.intro')).toBe(true);
    for (const s of Object.values(SOUND_STONES).flat(2)) {
      const base = `letters.phoneme.${s.replace('_', '')}`;
      expect(path.has(LINES.has(base) ? base : `letters.phoneme.${s[0]}`), s).toBe(true);
    }
    // Lines with the child's name are never counted (the device always says them).
    for (const a of areas) for (const id of a.ids) expect(LINES.get(id)!.text.includes('{'), id).toBe(false);
  });

  it('counts recorded and kept', () => {
    const state = { a: 'kept', b: 'recorded', c: 'none' } as const;
    expect(coverage(['a', 'b', 'c'], (id) => state[id as keyof typeof state])).toEqual({ total: 3, recorded: 2, kept: 1 });
  });
});

describe('sections', () => {
  const lines: Line[] = [
    { id: 'guide.a', text: 'Hello!' },
    { id: 'guide.b', text: 'Bye now.' },
    { id: 'guide.name', text: 'Hi {name}!' },
    { id: 'letters.phoneme.t', text: 'Tuh.' },
    { id: 'letters.phoneme.s', text: 'Sss.' },
    { id: 'letters.sound.s', text: 'S, like sun.' },
  ];
  const catalog = new Map(lines.map((l) => [l.id, l]));
  const takes = new TakeIndex([take('guide.a', 'Hello!'), { ...take('guide.b', 'Old words.'), recordedAt: '2026-12-01T00:00:00.000Z' }]);
  const marks = new Map<string, LineMark>([['letters.phoneme.t', { id: 'letters.phoneme.t', verdict: 'redo' }]]);
  const shipped = { kore: new Set(['letters.phoneme.s']) } as Record<string, Set<string>>;
  const ctx: SectionContext = {
    catalog,
    phonics: phonicsSection(catalog),
    stateOf: (l) => takes.stateOf(l),
    markOf: (id) => marks.get(id),
    hasVoice: (v, l) => (v === 'founder' ? takes.stateOf(l) === 'recorded' : !!shipped[v]?.has(l.id)),
    matches: matchesSearch,
  };
  const ids = (spec: SectionSpec) => sectionLines(spec, ctx).map((l) => l.id);

  it('phonics in teaching order; a lines file; marked redo; changed since recorded; missing in a voice; a search', () => {
    expect(ids({ kind: 'phonics' })).toEqual(['letters.phoneme.s', 'letters.sound.s', 'letters.phoneme.t']);
    expect(ids({ kind: 'phonics', group: 'u1' })).toEqual(['letters.phoneme.s', 'letters.sound.s', 'letters.phoneme.t']);
    expect(ids({ kind: 'file', file: 'guide' })).toEqual(['guide.a', 'guide.b']); // never the {name} line
    expect(ids({ kind: 'redo' })).toEqual(['letters.phoneme.t']);
    expect(ids({ kind: 'stale' })).toEqual(['guide.b']);
    expect(ids({ kind: 'missing', voice: 'founder' })).toEqual(['guide.b', 'letters.phoneme.t', 'letters.phoneme.s', 'letters.sound.s']);
    expect(ids({ kind: 'missing', voice: 'kore' })).not.toContain('letters.phoneme.s');
    expect(ids({ kind: 'search', query: 'sun' })).toEqual(['letters.sound.s']);
    expect(ids({ kind: 'search', query: '  ' })).toEqual([]);
  });

  it('keys and labels stay put for the same section', () => {
    expect(sectionKey({ kind: 'search', query: ' Sun ' })).toBe(sectionKey({ kind: 'search', query: 'sun' }));
    expect(sessionKey('founder', { kind: 'phonics', group: 'u1' })).toBe('founder|phonics:u1');
    expect(sessionKey('grandma', { kind: 'phonics', group: 'u1' })).not.toBe(sessionKey('founder', { kind: 'phonics', group: 'u1' }));
    expect(sectionLabel({ kind: 'missing', voice: 'kore' })).toBe('Missing in kore');
    expect(sectionLabel({ kind: 'phonics', group: 'u1' }, ctx.phonics)).toMatch(/^Phonics · Unit 1/);
  });
});

describe('sessions: run, rerun, redo only', () => {
  const at = (m: number) => new Date(Date.UTC(2026, 11, 20, 10, m));
  const lines = ['a', 'b', 'c', 'd'].map((id) => ({ id }));

  it('runs line by line, notes what happened, and can step back', () => {
    let s = newSession({ kind: 'redo' }, 'founder', lines, 'Marked redo', at(0));
    expect(currentLine(s)).toBe('a');
    s = noteOutcome(s, 'a', 'accepted', at(1));
    s = advance(s, at(1));
    expect(currentLine(s)).toBe('b');
    s = advance(s, at(2)); // b skipped
    expect(s.outcomes.b).toBe('skipped');
    s = noteOutcome(s, 'c', 'redo', at(3));
    s = back(s, at(3));
    expect(currentLine(s)).toBe('b');
    s = advance(advance(advance(s, at(4)), at(4)), at(4));
    expect(currentLine(s)).toBeNull();
    expect(advance(s, at(5))).toBe(s);
    expect(sessionProgress(s)).toEqual({ done: 4, total: 4, redo: 1, kept: 1, finished: true });
  });

  it('reruns the whole section, or just the lines marked redo (in the run, or in the studio since)', () => {
    let s = newSession({ kind: 'file', file: 'guide' }, 'founder', lines, 'Lines: guide', at(0));
    s = noteOutcome(s, 'b', 'redo', at(1));
    s = noteOutcome(s, 'c', 'kept', at(1));
    expect(redoIds(s)).toEqual(['b']);
    expect(redoIds(s, (id) => id === 'd')).toEqual(['b', 'd']);
    const again = rerun(s, redoIds(s, (id) => id === 'd'), at(2));
    expect(again.order).toEqual(['b', 'd']);
    expect(again.round).toBe(2);
    expect(again.outcomes).toEqual({});
    expect(currentLine(again)).toBe('b');
    const full = rerun(again, ['a', 'b', 'c', 'd', 'e'], at(3));
    expect(full.round).toBe(3);
    expect(full.order).toHaveLength(5);
  });

  it('remembers each session per voice set and section, newest first, and keeps at most MAX_SESSIONS', () => {
    const store = memoryStore();
    expect(loadSessions(store)).toEqual([]);
    const a = newSession({ kind: 'redo' }, 'founder', lines, 'x', at(0));
    const b = newSession({ kind: 'redo' }, 'grandma', lines, 'x', at(1));
    saveSession(store, a);
    saveSession(store, b);
    expect(loadSessions(store).map((s) => s.voice)).toEqual(['grandma', 'founder']);
    saveSession(store, advance(a, at(2)));
    expect(loadSessions(store)).toHaveLength(2);
    expect(loadSessions(store)[0]!.at).toBe(1);
    for (let i = 0; i < MAX_SESSIONS + 5; i++) saveSession(store, newSession({ kind: 'search', query: `q${i}` }, 'founder', lines, 'x', at(10 + i)));
    expect(loadSessions(store)).toHaveLength(MAX_SESSIONS);
    store.setItem('kla.voiceStudio.sessions.v1', '{not json');
    expect(loadSessions(store)).toEqual([]);
  });
});

describe('voice sets he records into', () => {
  it('a typed name becomes a set name; reserved names are refused', () => {
    expect(voiceSetName('Grandma Jo')).toBe('grandma-jo');
    expect(voiceSetName('  Reader 2!! ')).toBe('reader-2');
    expect(voiceSetName('Zoë')).toBe('zoe');
    expect(voiceSetName('Leda')).toBeNull();
    expect(voiceSetName('default')).toBeNull();
    expect(voiceSetName('!!!')).toBeNull();
  });

  it('the founder is always first; new sets are remembered on this device', () => {
    const store = memoryStore();
    expect(loadStudioVoices(store)).toEqual(['founder']);
    addStudioVoice(store, 'grandma');
    addStudioVoice(store, 'grandma');
    expect(loadStudioVoices(store)).toEqual(['founder', 'grandma']);
  });
});

describe('resume: the phonics run opens where he left off (founder, 12-20)', () => {
  const phonics = phonicsSection(LINES);
  const spec: SectionSpec = { kind: 'phonics' };
  const ctxFor = (takes: TakeIndex, marks = new Map<string, LineMark>()): SectionContext => ({
    catalog: LINES,
    phonics,
    stateOf: (l) => takes.stateOf(l),
    markOf: (id) => marks.get(id),
    hasVoice: () => false,
    matches: matchesSearch,
  });
  /** Founder takes for every phonics line of units 1-6, as if he recorded them all. */
  const throughUnit6 = new TakeIndex(
    phonics.items.filter((i) => ['u1', 'u2', 'u3', 'u4', 'u5', 'u6'].includes(i.group)).map((i) => take(i.id, LINES.get(i.id)!.text)),
  );
  const needsIn = (takes: TakeIndex, marks = new Map<string, LineMark>()) => (id: string) => takes.stateOf(LINES.get(id)!) !== 'recorded' || marks.get(id)?.verdict === 'redo';

  it('units 1-6 recorded: the first line still needed is the start of the digraphs unit (u7: sh ch th ng wh)', () => {
    const ids = sectionLines(spec, ctxFor(throughUnit6)).map((l) => l.id);
    const at = firstNeeding(ids, needsIn(throughUnit6));
    expect(phonicsGroupAt(phonics, ids[at]!)).toBe('u7');
    expect(ids[at]).toBe(ids.find((id) => phonics.items.find((i) => i.id === id)?.group === 'u7'));
    const s = newSession(spec, 'founder', ids.map((id) => ({ id })), 'Phonics', new Date('2026-12-20T09:00:00Z'), at);
    expect(currentLine(s)).toBe(ids[at]);
    expect(sessionProgress(s).done).toBe(at);
  });

  it('a line marked redo earlier pulls the start back to it', () => {
    const ids = sectionLines(spec, ctxFor(throughUnit6)).map((l) => l.id);
    const redo = new Map<string, LineMark>([[ids[3]!, { id: ids[3]!, verdict: 'redo' }]]);
    expect(firstNeeding(ids, needsIn(throughUnit6, redo))).toBe(3);
  });

  it('a remembered run moves on past lines recorded since, never back; all done stays put', () => {
    const ids = ['a', 'b', 'c', 'd'];
    const s = newSession(spec, 'founder', ids.map((id) => ({ id })), 'Phonics', new Date('2026-12-20T09:00:00Z'));
    const now = new Date('2026-12-20T10:00:00Z');
    expect(resumeSession(s, (id) => id === 'c', now).at).toBe(2);
    expect(resumeSession({ ...s, at: 3 }, (id) => id === 'a', now).at).toBe(3);
    expect(resumeSession(s, () => false, now)).toBe(s);
    expect(firstNeeding(ids, () => false)).toBe(0);
    expect(newSession(spec, 'founder', [{ id: 'a' }], 'x', now, 9).at).toBe(1);
  });
});
