import { existsSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import LEDA from '../../content/voice/leda.json';
import { LINES } from '../../src/content';
import { FreeDraw } from '../../src/core/activities/calm/draw';
import { HOLD_MS } from '../../src/core/gate';
import { MAX_PICTURES, memoryBackend, Pictures, type PaintMark, type PictureBackend, type SavedPicture } from '../../src/core/pictures';
import { Progress } from '../../src/core/progress';
import { textHash, withVoicePack } from '../../src/core/voicePack';
import { ParentArea } from '../../src/parent/parentArea';

/*
 * The child's last drawing hangs on the easel (ow-11; .pHive/epics/open-world/docs/west-design.md section 13, H1).
 * What needs a browser is in tests/e2e/easel.spec.ts.
 *
 * The contract both files are written to:
 *
 *   src/core/pictures.ts, class Pictures
 *     save(activity, scene, pieces, paint, by?: string)
 *         `by` is the id of the child who is playing (progress.child.id; the shelf itself is one for the whole
 *         device). With it, a 'calm/free-draw' picture is also that child's last drawing, whether or not the shelf
 *         had room. The answer still speaks of the shelf: a full one says { ok: false, reason: 'full' }.
 *     last(child: string): Promise<{ id: string; marks: PaintMark[] } | null>
 *         the child's last drawing; null when there is none, when it is damaged and when the device will not read.
 *         Every drawing has an id of its own, also one the shelf had no room for (no space or colon in it).
 *     forget(child: string): Promise<void>     empties the slot (as phonics.forget and learning.store.forget do)
 *     remove(id)                               as today, and empties the slot that holds this very picture
 *   PictureBackend is all / get / put / delete: get reads one row by its id. The slot is one more row of the same store ('kla-pictures', version 1,
 *     which an older build can still open), its strokes under the key `marks` as PaintMark[], at any depth.
 *     It is never listed or counted as a picture of the shelf.
 *   #game data-easel      'none' (a blank sheet), or '<id>:x,y x,y x,y x,y': the drawing that hangs there and where the
 *                         corners of the WHOLE paper of free draw (PAPER, 780 x 545, not the marks' own box) lie:
 *                         top left, top right, bottom right, bottom left, in the map pixels of data-home-games.
 *                         Written once the whole drawing is up.
 *   content/lines/lantern.json     'here.easel', with its clip in the Leda voice
 */

const DRAW = 'calm/free-draw';

/** The methods this story adds, said by name when they are not there yet. */
function slot(p: Pictures): Pick<Pictures, 'last' | 'forget'> {
  expect(typeof p.last, 'Pictures.last(child)').toBe('function');
  expect(typeof p.forget, 'Pictures.forget(child)').toBe('function');
  return p;
}

/** A drawing made in the game, told apart by where it starts. */
function drawing(x: number): { marks: PaintMark[] } {
  const d = new FreeDraw('easy');
  d.down(x, 100, 'pen', 0.4);
  d.move(x + 60, 140, 'pen', 0.9);
  d.up();
  return d.snapshot();
}

function shelf(backend: PictureBackend = memoryBackend()): Pictures {
  let t = 1000;
  return new Pictures(backend, () => t++);
}

async function fill(p: Pictures): Promise<void> {
  for (let i = 0; i < MAX_PICTURES; i++) await p.save('christmas/trim-the-tree', {}, []);
  expect(await p.isFull()).toBe(true);
}

describe('the slot of the last drawing (AC1)', () => {
  let pictures: Pictures;
  beforeEach(() => (pictures = shelf()));

  it('is empty until the child has drawn, then holds the drawing exactly as it was', async () => {
    expect(await slot(pictures).last('c1')).toBeNull();
    const d = drawing(100);
    const saved = await pictures.save(DRAW, { name: 'drawing' }, [], d, 'c1');
    expect(saved.ok).toBe(true);
    const last = await pictures.last('c1');
    expect(last?.marks).toEqual(d.marks);
    expect(last?.id).toMatch(/^[^\s:]+$/);
  });

  it('is written over by the next drawing, which is a new picture with an id of its own', async () => {
    slot(pictures);
    await pictures.save(DRAW, {}, [], drawing(100), 'c1');
    const first = await pictures.last('c1');
    await pictures.save(DRAW, {}, [], drawing(300), 'c1');
    const second = await pictures.last('c1');
    expect(second?.marks).toEqual(drawing(300).marks);
    expect(second?.id).not.toBe(first?.id);
  });

  it('is written when the shelf of 30 is full, and the shelf still says it is full and keeps its 30', async () => {
    slot(pictures);
    await fill(pictures);
    expect(await pictures.save(DRAW, {}, [], drawing(100), 'c1')).toEqual({ ok: false, reason: 'full' });
    const first = await pictures.last('c1');
    expect(first?.marks).toEqual(drawing(100).marks);
    await pictures.save(DRAW, {}, [], drawing(300), 'c1');
    const second = await pictures.last('c1');
    expect(second?.marks).toEqual(drawing(300).marks);
    expect(second?.id, 'a new picture, though neither is on the shelf').not.toBe(first?.id);
    expect(await pictures.count()).toBe(MAX_PICTURES);
  });

  it('takes no place on the shelf: it is not listed, not counted and does not fill it', async () => {
    slot(pictures);
    for (let i = 0; i < MAX_PICTURES - 1; i++) await pictures.save('christmas/trim-the-tree', {}, []);
    await pictures.save(DRAW, {}, [], drawing(100), 'c1');
    expect(await pictures.last('c1')).not.toBeNull();
    const all = await pictures.list();
    expect(all).toHaveLength(MAX_PICTURES);
    expect(all.filter((p) => p.activity === DRAW)).toHaveLength(1);
  });

  it('is one per child: a drawing never shows for another child on the device', async () => {
    slot(pictures);
    await pictures.save(DRAW, {}, [], drawing(100), 'c1');
    expect(await pictures.last('c2')).toBeNull();
    await pictures.save(DRAW, {}, [], drawing(300), 'c2');
    expect((await pictures.last('c1'))?.marks).toEqual(drawing(100).marks);
    expect((await pictures.last('c2'))?.marks).toEqual(drawing(300).marks);
  });

  it('holds free drawings only: a colored page after it changes nothing', async () => {
    slot(pictures);
    await pictures.save(DRAW, {}, [], drawing(100), 'c1');
    await pictures.save('calm/coloring', { name: 'fish' }, [], { page: 'fish', fills: { a: 'red' } }, 'c1');
    await pictures.save('writing/greeting-card', { front: 'winter' }, [], { marks: drawing(500).marks }, 'c1');
    expect((await pictures.last('c1'))?.marks).toEqual(drawing(100).marks);
  });

  it('a drawing from before this story, which names no child, hangs for nobody', async () => {
    slot(pictures);
    await pictures.save(DRAW, {}, [], drawing(100));
    expect(await pictures.last('c1')).toBeNull();
    expect(await pictures.last(pictures.child)).toBeNull();
  });
});

describe('emptying the slot (AC2)', () => {
  let pictures: Pictures;
  beforeEach(() => (pictures = shelf()));

  it('removing that picture from the shelf empties it; removing another one does not', async () => {
    slot(pictures);
    await pictures.save(DRAW, {}, [], drawing(100), 'c1');
    await pictures.save(DRAW, {}, [], drawing(300), 'c1');
    await pictures.save(DRAW, {}, [], drawing(500), 'c2');
    const [ofC2, newer, older] = await pictures.list();
    await pictures.remove(older!.id);
    expect((await pictures.last('c1'))?.marks, 'an older drawing went').toEqual(drawing(300).marks);
    await pictures.remove(newer!.id);
    expect(await pictures.last('c1')).toBeNull();
    expect((await pictures.last('c2'))?.marks, 'the other child keeps hers').toEqual(drawing(500).marks);
    expect((await pictures.list()).map((p) => p.id)).toEqual([ofC2!.id]);
  });

  it('a drawing the shelf had no room for stays when older pictures are removed to make room', async () => {
    slot(pictures);
    await pictures.save(DRAW, {}, [], drawing(100), 'c1');
    const old = (await pictures.list(DRAW))[0]!;
    while (!(await pictures.isFull())) await pictures.save('christmas/trim-the-tree', {}, []);
    await pictures.save(DRAW, {}, [], drawing(300), 'c1');
    await pictures.remove(old.id);
    expect((await pictures.last('c1'))?.marks).toEqual(drawing(300).marks);
  });

  it('forgetting a child empties that slot alone, and leaves the shelf as it is', async () => {
    slot(pictures);
    await pictures.save(DRAW, {}, [], drawing(100), 'c1');
    await pictures.save(DRAW, {}, [], drawing(300), 'c2');
    await pictures.forget('c2');
    expect(await pictures.last('c2')).toBeNull();
    expect((await pictures.last('c1'))?.marks).toEqual(drawing(100).marks);
    expect(await pictures.count()).toBe(2);
    await expect(pictures.forget('c9'), 'a child who never drew').resolves.toBeUndefined();
  });
});

describe('a damaged slot counts as empty (AC2)', () => {
  /** Put something else wherever a row keeps its marks. */
  const spoil = (v: unknown, broken: unknown): unknown => {
    if (Array.isArray(v)) return v.map((x) => spoil(x, broken));
    if (!v || typeof v !== 'object') return v;
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'marks' ? broken : spoil(x, broken)]));
  };
  const mark = { kind: 'stroke', tool: 'crayon', color: 'red', widths: [8], points: [1, 2] };
  const WAYS: [string, unknown][] = [
    ['no marks at all', undefined],
    ['words where the marks were', 'broken'],
    ['a point with no y', [mark, { ...mark, points: [1, 2, 3] }]],
    ['a point that is no number', [{ ...mark, points: [1, Number.NaN] }]],
    ['a mark cut short', [mark, null]],
  ];

  it.each(WAYS)('%s', async (_name, broken) => {
    const backend = memoryBackend();
    const pictures = shelf(backend);
    slot(pictures);
    await pictures.save(DRAW, {}, [], drawing(100), 'c1');
    expect(await pictures.last('c1'), 'before the damage').not.toBeNull();
    const onShelf = new Set((await pictures.list()).map((p) => p.id));
    const own = ((await backend.all()) as SavedPicture[]).filter((row) => !onShelf.has(row.id));
    expect(own, 'the slot is a row of its own').toHaveLength(1);
    await backend.put(spoil(own[0], broken) as SavedPicture);
    expect(await pictures.last('c1')).toBeNull();
    expect(await pictures.list(), 'the shelf is not harmed').toHaveLength(1);
    // The next drawing hangs as if nothing had happened.
    await pictures.save(DRAW, {}, [], drawing(300), 'c1');
    expect((await pictures.last('c1'))?.marks).toEqual(drawing(300).marks);
  });
});

describe('a device that refuses', () => {
  it('to read: the slot is empty, and nothing throws', async () => {
    const refuse = () => Promise.reject(new Error('refused'));
    const pictures = shelf({ all: refuse, get: refuse, put: refuse, delete: refuse });
    expect(await slot(pictures).last('c1')).toBeNull();
  });

  it('to write anything: the slot stays empty', async () => {
    const pictures = shelf({ ...memoryBackend(), put: () => Promise.reject(new Error('no room')) });
    slot(pictures);
    await pictures.save(DRAW, {}, [], drawing(100), 'c1').catch(() => undefined); // the game goes on either way (calm/kit.ts)
    expect(await pictures.last('c1')).toBeNull();
  });

  it.each([1, 2])('one of the two writes (number %i): the other is still made, and the answer about the shelf is true', async (nth) => {
    const backend = memoryBackend();
    let writes = 0;
    const pictures = shelf({ ...backend, put: (p) => (++writes === nth ? Promise.reject(new Error('no room')) : backend.put(p)) });
    slot(pictures);
    const answer = await pictures.save(DRAW, {}, [], drawing(100), 'c1').catch(() => null);
    const listed = await pictures.count();
    const hangs = (await pictures.last('c1')) !== null;
    expect(writes, 'the shelf and the slot are written one after the other').toBe(2);
    expect({ listed, hangs }).toEqual(listed === 1 ? { listed: 1, hangs: false } : { listed: 0, hangs: true });
    expect(answer?.ok ?? false, 'said to be saved').toBe(listed === 1);
  });
});

/** The area open past its gate, for two children; c2 is playing. */
function openArea(pictures: Pictures) {
  const q = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector<T>(`#parent ${sel}`);
  document.body.innerHTML = '<div id="game"></div>';
  const data = new Map<string, string>();
  const progress = new Progress({ getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) });
  expect(progress.addChild('owl')).toBe('c2');
  progress.selectChild('c2');
  const sound = { muted: false, locked: false, setMuted: vi.fn(), setLocked: vi.fn() };
  let t = 0;
  const area = new ParentArea(document.getElementById('game')!, { progress, sound, now: () => t, rng: () => 0.3, onClose: vi.fn(), pictures });
  area.open();
  const hold = q('.p-hold')!;
  hold.dispatchEvent(new Event('pointerdown', { bubbles: true }));
  t += HOLD_MS;
  hold.dispatchEvent(new Event('pointerup', { bubbles: true }));
  const sum = q('.p-sum')!.textContent!.match(/\d+/g)!.map(Number).reduce((a, b) => a + b, 0);
  for (const d of String(sum)) [...document.querySelectorAll<HTMLButtonElement>('#parent .p-num-key')].find((k) => k.textContent === d)!.click();
  expect(area.unlocked).toBe(true);
  return { progress };
}

describe("the grown-ups' area (AC2)", () => {
  const q = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector<T>(`#parent ${sel}`);

  it('Remove beside that picture takes it off the easel', async () => {
    const pictures = shelf();
    slot(pictures);
    await pictures.save(DRAW, {}, [], drawing(100), 'c2');
    const [p] = await pictures.list();
    openArea(pictures);
    q('[data-tab="device"]')!.click();
    await vi.waitFor(() => expect(q(`[data-picture="${p!.id}"]`)).not.toBeNull());
    expect(await pictures.last('c2'), 'before').not.toBeNull();
    q(`[data-picture="${p!.id}"]`)!.click();
    await vi.waitFor(async () => expect(await pictures.last('c2')).toBeNull());
  });

  it('removing a child empties that slot, so the next child, who gets the same id, starts with a blank sheet', async () => {
    const pictures = shelf();
    slot(pictures);
    await pictures.save(DRAW, {}, [], drawing(100), 'c1');
    await pictures.save(DRAW, {}, [], drawing(300), 'c2');
    const { progress } = openArea(pictures);
    q('.p-remove-child')!.click(); // asks first
    expect((await pictures.last('c2'))?.marks, 'one tap removes nothing').toEqual(drawing(300).marks);
    q('.p-remove-child')!.click();
    expect(progress.children.map((c) => c.id)).toEqual(['c1']);
    await vi.waitFor(async () => expect(await pictures.last('c2')).toBeNull());
    expect((await pictures.last('c1'))?.marks).toEqual(drawing(100).marks);
    expect(progress.addChild('owl')).toBe('c2');
    expect(await pictures.last('c2')).toBeNull();
  });
});

describe("the grown-ups' area: reset, and a drawing the shelf had no room for", () => {
  const q = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector<T>(`#parent ${sel}`);

  it("resetting a child's progress empties that child's slot only, after the second tap, and My pictures keeps what it has", async () => {
    const pictures = shelf();
    await pictures.save(DRAW, {}, [], drawing(100), 'c1');
    await pictures.save(DRAW, {}, [], drawing(300), 'c2');
    openArea(pictures);
    const reset = () => q('.p-reset:not(.p-remove-child)')!;
    reset().click();
    expect(reset().textContent).toContain('off the easel');
    expect(await pictures.last('c2')).not.toBeNull();
    reset().click();
    await vi.waitFor(async () => expect(await pictures.last('c2')).toBeNull());
    expect((await pictures.last('c1'))?.marks, "the other child's drawing stays").toEqual(drawing(100).marks);
    expect(await pictures.count()).toBe(2);
  });

  it('a drawing that is on the easel only has its own line and its own Remove', async () => {
    const pictures = shelf();
    await fill(pictures);
    await pictures.save(DRAW, {}, [], drawing(100), 'c2');
    const { id } = (await pictures.last('c2'))!;
    openArea(pictures);
    q('[data-tab="device"]')!.click();
    await vi.waitFor(() => expect(q('.p-easel li')).not.toBeNull());
    expect(q('.p-easel')!.hidden).toBe(false);
    expect(q('.p-easel p')!.textContent).toBe('On the easel in the orchard, but not in the list above, because the list was full:');
    expect(q('.p-easel li span')!.textContent).toBe('Drawing by Owl');
    expect(q('.p-picture-count')!.textContent, 'not counted').toContain('30 of 30');
    q(`.p-easel [data-picture="${id}"]`)!.click();
    await vi.waitFor(() => expect(q('.p-easel')!.hidden).toBe(true));
    expect(await pictures.last('c2')).toBeNull();
    expect(await pictures.count()).toBe(MAX_PICTURES);
  });

  it('a drawing that is on the shelf as well is listed once', async () => {
    const pictures = shelf();
    await pictures.save(DRAW, {}, [], drawing(100), 'c2');
    openArea(pictures);
    q('[data-tab="device"]')!.click();
    await vi.waitFor(() => expect(document.querySelectorAll('#parent [data-picture]')).toHaveLength(1));
    expect(await pictures.offShelf()).toEqual([]);
    expect(q('.p-easel')!.hidden).toBe(true);
  });
});

describe('the guide speaks once for a picture (AC4)', () => {
  it('is kept with the picture, and the next one is new again', async () => {
    const backend = memoryBackend();
    await shelf(backend).save(DRAW, {}, [], drawing(100), 'c1');
    const first = (await shelf(backend).last('c1'))!;
    expect(first.told).toBe(false);
    await shelf(backend).told('c1', first.id);
    const pictures = new Pictures(backend, () => 5000); // the app started again
    expect(await pictures.last('c1')).toEqual({ ...first, told: true });
    await pictures.save(DRAW, {}, [], drawing(300), 'c1');
    await pictures.told('c1', first.id);
    expect((await pictures.last('c1'))?.told, 'said about the one before').toBe(false);
  });

  it('never brings back a drawing that is removed at that moment', async () => {
    const pictures = shelf();
    await pictures.save(DRAW, {}, [], drawing(100), 'c1');
    const { id } = (await pictures.last('c1'))!;
    await Promise.all([pictures.told('c1', id), pictures.forget('c1'), pictures.told('c1', id)]);
    expect(await pictures.last('c1')).toBeNull();
  });

  it('is not said again in this visit when the device would not keep that it was said', async () => {
    const backend = memoryBackend();
    let full = false;
    const pictures = shelf({ ...backend, put: (p) => (full ? Promise.reject(new Error('no room')) : backend.put(p)) });
    await pictures.save(DRAW, {}, [], drawing(100), 'c1');
    const { id } = (await pictures.last('c1'))!;
    full = true;
    await pictures.told('c1', id).catch(() => undefined);
    expect((await pictures.last('c1'))?.told, 'the tile went and came back').toBe(true);
    full = false;
    await pictures.save(DRAW, {}, [], drawing(300), 'c1');
    expect((await pictures.last('c1'))?.told, 'the next picture is new').toBe(false);
  });

  it('showing one drawing, or saying so, never reads the whole shelf (30 large ones would stop the walk)', async () => {
    const backend = memoryBackend();
    const all = vi.fn(backend.all);
    const pictures = shelf({ ...backend, all });
    await pictures.save(DRAW, {}, [], drawing(100), 'c1');
    all.mockClear();
    const last = await pictures.last('c1');
    expect(last?.marks).toEqual(drawing(100).marks);
    await pictures.told('c1', last!.id);
    expect((await pictures.last('c1'))?.told).toBe(true);
    expect(await pictures.last('c2')).toBeNull();
    expect(all).not.toHaveBeenCalled();
  });

  it('those who show the easel hear of every change to a slot', async () => {
    const pictures = shelf();
    const heard = vi.fn();
    const off = pictures.onSlotChange(heard);
    await pictures.save('calm/coloring', {}, [], {}, 'c1');
    expect(heard).not.toHaveBeenCalled();
    await pictures.save(DRAW, {}, [], drawing(100), 'c1');
    await pictures.forget('c1');
    expect(heard).toHaveBeenCalledTimes(2);
    off();
    await pictures.save(DRAW, {}, [], drawing(100), 'c1');
    expect(heard).toHaveBeenCalledTimes(2);
  });
});

describe('the line (AC4)', () => {
  it('"Look, your picture!" is there, in the recorded voice', () => {
    const line = LINES.get('lantern.here.easel');
    expect(line?.text).toBe('Look, your picture!');
    const clip = textHash(line!.text);
    expect(withVoicePack(LINES, LEDA, 'x/').get('lantern.here.easel')?.audio).toBe(`x/${clip}.ogg`);
    expect(existsSync(`public/audio/voice/leda/${clip}.ogg`)).toBe(true);
  });
});
