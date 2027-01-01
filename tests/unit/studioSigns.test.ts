import type Phaser from 'phaser';
import { beforeEach, expect, it, vi } from 'vitest';
import { markState, type Services } from '../../src/services';
import { addStudioSign, type AddSpot } from '../../src/scenes/lantern/studioSign';
import { STUDIO_SIGNS } from '../../src/scenes/lantern/studioSigns';
import { findStudio, STUDIOS } from '../../src/core/lantern/studioList';

/*
 * PANT-2846: the Lantern studio signs share one helper (studioSign.ts). Each keeps the spot, name
 * and studio it had before, and tapping it pauses the world, opens the studio and resumes the
 * world when the studio closes. Since triage t-110 the signs are one table (studioSigns.ts), one
 * for each studio in the list of studios (src/core/lantern/studioList.ts), and the six that had
 * code of their own (train, clay, quilt, lantern craft, jeweler, origami) go through the helper too.
 */
vi.mock('phaser', () => ({ default: { Scenes: { Events: { RESUME: 'resume', SHUTDOWN: 'shutdown' } } } }));
vi.mock('../../src/services', () => ({ markState: vi.fn() }));
const { opened, opener } = vi.hoisted(() => {
  const opened: { studio: string; resume: () => void; close: () => void }[] = [];
  const opener = (studio: string) => vi.fn((_svc: unknown, resume: () => void) => {
    const close = vi.fn();
    opened.push({ studio, resume, close });
    return close;
  });
  return { opened, opener };
});
vi.mock('../../src/ui/bouquet', () => ({ openBouquet: opener('bouquet') }));
vi.mock('../../src/ui/stargazer', () => ({ openStargazer: opener('stargazer') }));
vi.mock('../../src/ui/bandJam', () => ({ openBandJam: opener('band') }));
vi.mock('../../src/ui/clay', () => ({ openClayHut: opener('clay') }));
vi.mock('../../src/ui/greenhouse', () => ({ openGreenhouse: opener('greenhouse') }));
vi.mock('../../src/ui/jeweler', () => ({ openJeweler: opener('jeweler') }));
vi.mock('../../src/ui/sandcastle', () => ({ openSandcastle: opener('sandcastle') }));
vi.mock('../../src/ui/kitchen', () => ({ openKitchen: opener('kitchen') }));
vi.mock('../../src/ui/kites', () => ({ openKiteWorkshop: opener('kites') }));
vi.mock('../../src/ui/lanternCraft', () => ({ openLanternCraft: opener('lantern-craft') }));
vi.mock('../../src/ui/mailroom', () => ({ openMailroom: opener('mailroom') }));
vi.mock('../../src/ui/origami', () => ({ openOrigami: opener('origami') }));
vi.mock('../../src/ui/quilt', () => ({ openQuiltStudio: opener('quilt') }));
vi.mock('../../src/ui/theater', () => ({ openPuppetTheater: opener('theater') }));
vi.mock('../../src/ui/fieldJournal', () => ({ openFieldJournal: opener('journal') }));
vi.mock('../../src/ui/toymaker', () => ({ openToymaker: opener('toymaker') }));
vi.mock('../../src/ui/train', () => ({ openTrainTable: opener('train') }));
vi.mock('../../src/ui/weather', () => ({ openWeatherConductor: opener('weather') }));

/** [the sign's name, its studio, where it hangs, where the walker stands, its picture's size]: as each was before the one table. */
const signs: [string, string, { x: number; y: number }, { x: number; y: number }, [number, number]][] = [
  ['stargazer', 'stargazer', { x: 720, y: 110 }, { x: 720, y: 715 }, [170, 130]],
  ['band-jam', 'band', { x: 600, y: 300 }, { x: 600, y: 700 }, [170, 130]],
  ['greenhouse', 'greenhouse', { x: 560, y: 170 }, { x: 560, y: 700 }, [170, 130]],
  ['garden-kitchen', 'kitchen', { x: 770, y: 170 }, { x: 770, y: 720 }, [170, 130]],
  ['kite-workshop', 'kites', { x: 900, y: 175 }, { x: 900, y: 745 }, [170, 130]],
  ['post-office', 'mailroom', { x: 780, y: 130 }, { x: 800, y: 700 }, [170, 130]],
  ['theater', 'theater', { x: 420, y: 165 }, { x: 420, y: 700 }, [150, 124]],
  ['field-journal', 'journal', { x: 330, y: 215 }, { x: 330, y: 720 }, [140, 120]],
  ['toymaker', 'toymaker', { x: 600, y: 165 }, { x: 600, y: 700 }, [170, 130]],
  ['weather-conductor', 'weather', { x: 600, y: 195 }, { x: 600, y: 745 }, [170, 104]],
  ['train-table', 'train', { x: 200, y: 230 }, { x: 200, y: 660 }, [170, 130]],
  ['clay-hut', 'clay', { x: 680, y: 255 }, { x: 680, y: 760 }, [170, 130]],
  ['quilt-studio', 'quilt', { x: 775, y: 190 }, { x: 760, y: 700 }, [150, 150]],
  ['lantern-craft', 'lantern-craft', { x: 1060, y: 250 }, { x: 1050, y: 780 }, [150, 170]],
  ['jeweler', 'jeweler', { x: 590, y: 230 }, { x: 590, y: 700 }, [170, 130]],
  ['sandcastle', 'sandcastle', { x: 830, y: 240 }, { x: 830, y: 700 }, [170, 130]],
  ['origami-bench', 'origami', { x: 720, y: 170 }, { x: 720, y: 690 }, [150, 120]],
  ['bouquet-bar', 'bouquet', { x: 390, y: 175 }, { x: 390, y: 690 }, [170, 104]],
];

type Add = (scene: Phaser.Scene, svc: Services, addSpot: AddSpot) => () => void;
const put = (studio: string): Add => (scene, svc, addSpot) => addStudioSign(scene, svc, addSpot, findStudio(studio)!, STUDIO_SIGNS[studio]!);

beforeEach(() => {
  opened.length = 0;
  vi.mocked(markState).mockClear();
});

/** A scene's pause and resume wait for the game's next step, as Phaser's do (its scene plugin queues them). */
function fakeScene() {
  let status: 'running' | 'paused' | 'shutdown' = 'running';
  const queue: (() => void)[] = [];
  const image = { setDepth: vi.fn().mockReturnThis(), setName: vi.fn().mockReturnThis() };
  const g = new Proxy({}, { get: () => vi.fn(), set: () => true });
  const hud = { enabled: true };
  const scene = {
    textures: { exists: vi.fn(() => false), createCanvas: vi.fn(() => ({ getContext: () => g, refresh: vi.fn(), get: () => ({ setSize: vi.fn() }) })) },
    add: { image: vi.fn(() => image) },
    input: { enabled: true },
    events: { once: vi.fn(), off: vi.fn() },
    scene: {
      pause: vi.fn(() => queue.push(() => { if (status === 'running') status = 'paused'; })),
      resume: vi.fn(() => queue.push(() => { if (status === 'paused') status = 'running'; })),
      isPaused: () => status === 'paused',
      isActive: () => status === 'running',
      manager: { getScene: () => ({ input: hud }) },
    },
  };
  const step = (): void => queue.splice(0).forEach((op) => op());
  const shutdown = (): void => { status = 'shutdown'; };
  return { scene, image, hud, step, shutdown, status: () => status };
}

it('has a sign for every studio in the list, and no sign without a studio', () => {
  expect(Object.keys(STUDIO_SIGNS).sort()).toEqual(STUDIOS.map((s) => s.id).sort());
  expect(signs.map(([, studio]) => studio).sort()).toEqual(STUDIOS.map((s) => s.id).sort());
  expect(new Set(Object.values(STUDIO_SIGNS).map((s) => s.key)).size).toBe(STUDIOS.length);
});

it.each(signs)('the %s sign keeps its spot and opens its studio over a paused world', (name, studio, at, stand, [w, h]) => {
  const { scene, image, hud } = fakeScene();
  const svc = { sound: { play: vi.fn() } } as unknown as Services;
  const addSpot = vi.fn<AddSpot>();
  const open = put(studio)(scene as unknown as Phaser.Scene, svc, addSpot);
  expect(findStudio(studio)!.sign).toBe(name);
  expect(scene.textures.createCanvas).toHaveBeenCalledWith(expect.stringMatching(/^lantern\./), w, h);

  expect(scene.textures.createCanvas).toHaveBeenCalledOnce();
  expect(scene.add.image).toHaveBeenCalledWith(at.x, at.y, expect.stringMatching(/^lantern\./));
  expect(image.setName).toHaveBeenCalledWith(name);
  const [img, standAt, action] = addSpot.mock.calls[0];
  expect(img).toBe(image);
  expect(standAt).toEqual(stand);
  // What the sign does is handed back, so a child sent straight to the studio has it opened the same way.
  expect(open).toBe(action);

  action();
  expect(scene.scene.pause).toHaveBeenCalled();
  expect(hud.enabled).toBe(false);
  expect(svc.sound.play).toHaveBeenCalled();
  expect(markState).toHaveBeenLastCalledWith('studio', studio);
  expect(opened.map(o => o.studio)).toEqual([studio]);
  // Leaving the scene closes the studio.
  expect(scene.events.once).toHaveBeenCalledWith('shutdown', opened[0].close);

  opened[0].resume();
  expect(markState).toHaveBeenLastCalledWith('studio', 'none');
  expect(scene.events.off).toHaveBeenCalledWith('shutdown', opened[0].close);
  expect(hud.enabled).toBe(true);
  expect(scene.scene.resume).toHaveBeenCalled();
});

it('a studio closed in the frame it opened in still gives the world back (the pause had not yet come)', () => {
  const { scene, step, status } = fakeScene();
  put('train')(scene as unknown as Phaser.Scene, { sound: { play: vi.fn() } } as unknown as Services, vi.fn())();
  opened[0].resume();
  step();
  expect(status()).toBe('running');
});

it('a studio closed by its scene shutting down does not wake the scene', () => {
  const { scene, step, shutdown } = fakeScene();
  put('train')(scene as unknown as Phaser.Scene, { sound: { play: vi.fn() } } as unknown as Services, vi.fn())();
  step();
  shutdown();
  opened[0].resume();
  expect(scene.scene.resume).not.toHaveBeenCalled();
});

it('draws a sign texture only once per game', () => {
  const { scene } = fakeScene();
  scene.textures.exists.mockReturnValue(true);
  put('kites')(scene as unknown as Phaser.Scene, { sound: { play: vi.fn() } } as unknown as Services, vi.fn());
  expect(scene.textures.createCanvas).not.toHaveBeenCalled();
});
