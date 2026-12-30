// @vitest-environment node
/**
 * No data lost on the upgrade (founder, 12-20): the Voice Studio's IndexedDB went from version 1
 * (takes keyed `<line id>#<words hash>`, marks keyed by line id in `marks`) to version 2 (voice sets).
 * A v1 database, made exactly the way the v1 store made it, must open with every take as the founder's
 * recorded take (not missing, not "words changed") and every mark as his, and the v1 data must stay.
 * When it cannot open, the studio is told why, and the rescue read still gets everything out.
 */
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { LINES } from '../../src/content';
import { textHash } from '../../src/core/voicePack';
import { auditLineId, FOUNDER_VOICE, isRecorded, planAuditImport, planExport, TakeIndex, voiceOf, type LineMark, type TakeRecord } from '../../src/core/voiceStudio';
import { DB_NAME, DB_VERSION, openTakeStore, readSoundAuditClips, rescueTakes, SOUND_AUDIT_DB, TakeStore } from '../../src/ui/voiceStudio/voiceStudioStore';

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

/** The v1 store's own upgrade (git show origin/dev:src/ui/voiceStudio/voiceStudioStore.ts before voice sets). */
async function seedV1(factory: IDBFactory, takes: object[], marks: object[], version = 1): Promise<void> {
  const open = factory.open(DB_NAME, version);
  open.onupgradeneeded = () => {
    const db = open.result;
    db.createObjectStore('takes', { keyPath: 'key' }).createIndex('id', 'id');
    db.createObjectStore('marks', { keyPath: 'id' });
  };
  const db = await req(open);
  const tx = db.transaction(['takes', 'marks'], 'readwrite');
  for (const t of takes) tx.objectStore('takes').put(t);
  for (const m of marks) tx.objectStore('marks').put(m);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

const recordable = [...LINES.values()].filter((l) => !l.text.includes('{'));
/** 160 founder takes, the way v1 saved them: no `voice`, key `<id>#<hash>`, the bytes say which line. */
function v1Takes(n = 160) {
  return recordable.slice(0, n).map((l, i) => {
    const hash = textHash(l.text);
    return {
      key: `${l.id}#${hash}`,
      id: l.id,
      hash,
      text: l.text,
      blob: new Blob([new TextEncoder().encode(`take ${l.id}`)], { type: 'audio/wav' }),
      mime: 'audio/wav',
      ext: 'wav',
      durationMs: 900 + i,
      recordedAt: new Date(Date.UTC(2026, 11, 19, 12, 0, i)).toISOString(),
    };
  });
}
function v1Marks(n = 40): LineMark[] {
  return recordable.slice(0, n).map((l, i) => ({ id: l.id, verdict: i % 3 === 0 ? 'redo' : 'keep', note: i % 2 ? `note ${i}` : undefined, updatedAt: '2026-12-19T13:00:00.000Z' }));
}

describe('the Voice Studio store: v1 → v2 upgrade keeps every take and mark (founder voice)', () => {
  it('every v1 take comes back as the founder’s recorded take, with its own bytes, and no "words changed"', async () => {
    const factory = new IDBFactory();
    const seeded = v1Takes();
    await seedV1(factory, seeded, v1Marks());
    const opened = await openTakeStore(factory);
    expect(opened.error).toBeNull();
    const store = opened.store!;
    const all = await store.allTakes();
    expect(all).toHaveLength(seeded.length);
    expect(await store.countTakes()).toBe(seeded.length);
    expect(new Set(all.map((t) => t.key))).toEqual(new Set(seeded.map((t) => t.key)));
    expect(all.every((t) => voiceOf(t) === FOUNDER_VOICE)).toBe(true);

    const founder = TakeIndex.forVoice(all, FOUNDER_VOICE);
    for (const t of seeded) {
      const line = LINES.get(t.id)!;
      expect(founder.stateOf(line), t.id).toBe('recorded');
      expect(founder.takeFor(line)?.key).toBe(t.key);
      expect(new TextDecoder().decode(await founder.takeFor(line)!.blob.arrayBuffer())).toBe(`take ${t.id}`);
    }
    // And the export still has them all (plus lines with the same words, which share a take).
    const plan = planExport(LINES, founder, new Map(), FOUNDER_VOICE, new Date());
    expect(plan.manifest.lines.map((l) => l.id)).toEqual(expect.arrayContaining(seeded.map((t) => t.id)));
    expect(plan.files).toHaveLength(new Set(seeded.map((t) => t.hash)).size);
    store.close();
  });

  it('every v1 mark comes back as the founder’s, and the v1 marks store is kept as it was', async () => {
    const factory = new IDBFactory();
    const marks = v1Marks();
    await seedV1(factory, v1Takes(10), marks);
    const store = (await openTakeStore(factory)).store!;
    const back = await store.allMarks();
    expect(back).toHaveLength(marks.length);
    for (const m of marks) {
      const b = back.find((x) => x.id === m.id)!;
      expect(b.voice).toBe(FOUNDER_VOICE);
      expect([b.verdict, b.note ?? undefined]).toEqual([m.verdict, m.note]);
    }
    store.close();
    // Nothing from v1 deleted: the old store is still there, full.
    const raw = await req(factory.open(DB_NAME));
    expect(raw.version).toBe(DB_VERSION);
    expect([...raw.objectStoreNames].sort()).toEqual(['marks', 'takes', 'voiceMarks']);
    expect(await req(raw.transaction('marks').objectStore('marks').count())).toBe(marks.length);
    raw.close();
  });

  it('opening twice changes nothing; a new founder take of a v1 line replaces it, other voices leave it alone', async () => {
    const factory = new IDBFactory();
    const seeded = v1Takes(20);
    await seedV1(factory, seeded, v1Marks(5));
    (await openTakeStore(factory)).store!.close();
    const store = (await openTakeStore(factory)).store!;
    expect(await store.countTakes()).toBe(20);
    expect(await store.allMarks()).toHaveLength(5);
    const first = seeded[0]!;
    await store.putTake({ ...first, key: `reader2:${first.id}#${first.hash}`, voice: 'reader2', recordedAt: '2026-12-20T09:00:00.000Z' });
    expect(await store.countTakes()).toBe(21);
    await store.putTake({ ...first, recordedAt: '2026-12-20T10:00:00.000Z' });
    const all = await store.allTakes();
    expect(all).toHaveLength(21);
    expect(all.find((t) => t.key === first.key)!.recordedAt).toBe('2026-12-20T10:00:00.000Z');
    store.close();
  });

  it('a v1 take of words that have changed since is still kept and shows "words changed" (as in v1)', async () => {
    const factory = new IDBFactory();
    const line = recordable[0]!;
    const old = { ...v1Takes(1)[0]!, hash: textHash('older words'), key: `${line.id}#${textHash('older words')}`, text: 'older words' };
    await seedV1(factory, [old], []);
    const store = (await openTakeStore(factory)).store!;
    const idx = TakeIndex.forVoice(await store.allTakes(), FOUNDER_VOICE);
    expect(idx.stateOf(line)).toBe('stale');
    expect(isRecorded(idx.stateOf(line))).toBe(false);
    store.close();
  });

  it('when it cannot open (a newer version on this device) it says why, and the rescue read still has everything', async () => {
    const factory = new IDBFactory();
    await seedV1(factory, v1Takes(12), v1Marks(4), 3);
    const opened = await openTakeStore(factory);
    expect(opened.store).toBeNull();
    expect(opened.error?.name).toBe('VersionError');
    expect(await TakeStore.open(factory)).toBeNull();
    const r = (await rescueTakes(factory))!;
    expect(r.version).toBe(3);
    expect(r.takes).toHaveLength(12);
    expect(r.marks).toHaveLength(4);
    expect(r.marks.every((m) => m.voice === FOUNDER_VOICE)).toBe(true);
  });

  it('no IndexedDB at all is "missing", not an error; the rescue read never makes a database', async () => {
    expect(await openTakeStore(undefined)).toEqual({ store: null, error: null, missing: true });
    const factory = new IDBFactory();
    expect(await rescueTakes(factory)).toBeNull();
    expect((await factory.databases()).map((d) => d.name)).not.toContain(DB_NAME);
  });

  it('another tab holding v1 open: it says so, and opens once that tab lets go', async () => {
    const factory = new IDBFactory();
    await seedV1(factory, v1Takes(3), []);
    const old = await req(factory.open(DB_NAME, 1)); // the old page: no onversionchange
    let blocked = 0;
    const pending = openTakeStore(factory, { onBlocked: () => blocked++ });
    await new Promise((r) => setTimeout(r, 20));
    expect(blocked).toBe(1);
    old.close();
    const opened = await pending;
    expect(await opened.store!.countTakes()).toBe(3);
    opened.store!.close();
  });
});

describe('the Sound Audit clips, read only', () => {
  it('no Sound Audit database: none, and it is not made (the audit makes it at its own version)', async () => {
    const factory = new IDBFactory();
    expect(await readSoundAuditClips(factory)).toEqual([]);
    expect((await factory.databases()).map((d) => d.name)).not.toContain(SOUND_AUDIT_DB);
  });

  it('reads the clips the Sound Audit saved', async () => {
    const factory = new IDBFactory();
    const open = factory.open(SOUND_AUDIT_DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore('clips', { keyPath: 'id' });
    const db = await req(open);
    const tx = db.transaction('clips', 'readwrite');
    tx.objectStore('clips').put({ id: 'sh', blob: new Blob([new Uint8Array([1, 2])], { type: 'audio/webm' }), mime: 'audio/webm', ext: 'webm', durationMs: 800, recordedAt: '2026-12-19T10:00:00.000Z' });
    tx.objectStore('clips').put({ id: 'empty', blob: new Blob([]), mime: 'audio/webm', ext: 'webm', durationMs: 0, recordedAt: '2026-12-19T10:00:00.000Z' });
    await new Promise<void>((resolve) => (tx.oncomplete = () => resolve()));
    db.close();
    const clips = await readSoundAuditClips(factory);
    expect(clips.map((c) => c.id)).toEqual(['sh']);
    // Still at the audit's own version.
    expect((await factory.databases()).find((d) => d.name === SOUND_AUDIT_DB)?.version).toBe(1);
  });
});

describe('bringing Sound Audit clips in as founder takes (planAuditImport)', () => {
  const line = LINES.get(auditLineId('sh'))!;
  const take = (recordedAt: string, text = line.text): TakeRecord => ({ key: `${line.id}#${textHash(text)}`, id: line.id, hash: textHash(text), text, blob: new Blob([]), mime: 'audio/wav', ext: 'wav', durationMs: 500, recordedAt });
  const clip = (id: string, recordedAt = '2026-12-19T10:00:00.000Z') => ({ id, recordedAt });

  it('maps a row id to its phoneme line, and says what it would do', () => {
    expect(line).toBeDefined();
    const none = planAuditImport([clip('sh'), clip('no-such-sound')], LINES, new TakeIndex([]));
    expect(none.map((p) => [p.clip.id, p.action, p.line?.id ?? null])).toEqual([
      ['sh', 'add', 'letters.phoneme.sh'],
      ['no-such-sound', 'no-line', null],
    ]);
    // A newer studio take stays; an older one is replaced; a take of old words counts as none.
    expect(planAuditImport([clip('sh')], LINES, new TakeIndex([take('2026-12-20T00:00:00.000Z')]))[0]!.action).toBe('have');
    expect(planAuditImport([clip('sh')], LINES, new TakeIndex([take('2026-12-18T00:00:00.000Z')]))[0]!.action).toBe('newer');
    expect(planAuditImport([clip('sh')], LINES, new TakeIndex([take('2026-12-20T00:00:00.000Z', 'old words')]))[0]!.action).toBe('add');
    // Brought in once (the take keeps the clip's time): the second plan has nothing to bring.
    expect(planAuditImport([clip('sh')], LINES, new TakeIndex([take('2026-12-19T10:00:00.000Z')]))[0]!.action).toBe('have');
  });
});
