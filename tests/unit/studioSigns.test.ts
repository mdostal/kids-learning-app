import type Phaser from 'phaser';
import { beforeEach, expect, it, vi } from 'vitest';
import { markState, type Services } from '../../src/services';
import type { AddSpot } from '../../src/scenes/lantern/studioSign';
import { addBandSign } from '../../src/scenes/lantern/bandSign';
import { addGreenhouseSign } from '../../src/scenes/lantern/greenhouseSign';
import { addKitchenSign } from '../../src/scenes/lantern/kitchenSign';
import { addKiteSign } from '../../src/scenes/lantern/kiteSign';
import { addMailroomSign } from '../../src/scenes/lantern/mailroomSign';
import { addSandcastleSign } from '../../src/scenes/lantern/sandcastleSign';
import { addTheaterSign } from '../../src/scenes/lantern/theaterSign';
import { addToymakerSign } from '../../src/scenes/lantern/toymakerSign';
import { addWeatherSign } from '../../src/scenes/lantern/weatherSign';

/*
 * PANT-2846: the Lantern studio signs share one helper (studioSign.ts). Each keeps the
 * spot, name and studio it had before, and tapping it pauses the world, opens the studio and
 * resumes the world when the studio closes.
 */
vi.mock('phaser', () => ({ default: { Scenes: { Events: { SHUTDOWN: 'shutdown' } } } }));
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
vi.mock('../../src/ui/bandJam', () => ({ openBandJam: opener('band') }));
vi.mock('../../src/ui/greenhouse', () => ({ openGreenhouse: opener('greenhouse') }));
vi.mock('../../src/ui/kitchen', () => ({ openKitchen: opener('kitchen') }));
vi.mock('../../src/ui/kites', () => ({ openKiteWorkshop: opener('kites') }));
vi.mock('../../src/ui/mailroom', () => ({ openMailroom: opener('mailroom') }));
vi.mock('../../src/ui/sandcastle', () => ({ openSandcastle: opener('sandcastle') }));
vi.mock('../../src/ui/theater', () => ({ openPuppetTheater: opener('theater') }));
vi.mock('../../src/ui/toymaker', () => ({ openToymaker: opener('toymaker') }));
vi.mock('../../src/ui/weather', () => ({ openWeatherConductor: opener('weather') }));

type Add = (scene: Phaser.Scene, svc: Services, addSpot: AddSpot) => void;
const signs: [string, Add, { x: number; y: number }, { x: number; y: number }, string][] = [
  ['band-jam', addBandSign, { x: 600, y: 300 }, { x: 600, y: 700 }, 'band'],
  ['greenhouse', addGreenhouseSign, { x: 560, y: 170 }, { x: 560, y: 700 }, 'greenhouse'],
  ['garden-kitchen', addKitchenSign, { x: 770, y: 170 }, { x: 770, y: 720 }, 'kitchen'],
  ['kite-workshop', addKiteSign, { x: 900, y: 175 }, { x: 900, y: 745 }, 'kites'],
  ['post-office', addMailroomSign, { x: 780, y: 130 }, { x: 800, y: 700 }, 'mailroom'],
  ['sandcastle', addSandcastleSign, { x: 830, y: 240 }, { x: 830, y: 700 }, 'sandcastle'],
  ['theater', addTheaterSign, { x: 420, y: 165 }, { x: 420, y: 700 }, 'theater'],
  ['toymaker', addToymakerSign, { x: 600, y: 165 }, { x: 600, y: 700 }, 'toymaker'],
  ['weather-conductor', addWeatherSign, { x: 600, y: 195 }, { x: 600, y: 745 }, 'weather'],
];

beforeEach(() => {
  opened.length = 0;
  vi.mocked(markState).mockClear();
});

function fakeScene() {
  let paused = false;
  const image = { setDepth: vi.fn().mockReturnThis(), setName: vi.fn().mockReturnThis() };
  const g = new Proxy({}, { get: () => vi.fn(), set: () => true });
  const hud = { enabled: true };
  const scene = {
    textures: { exists: vi.fn(() => false), createCanvas: vi.fn(() => ({ getContext: () => g, refresh: vi.fn(), get: () => ({ setSize: vi.fn() }) })) },
    add: { image: vi.fn(() => image) },
    events: { once: vi.fn(), off: vi.fn() },
    scene: {
      pause: vi.fn(() => { paused = true; }),
      resume: vi.fn(() => { paused = false; }),
      isPaused: () => paused,
      manager: { getScene: () => ({ input: hud }) },
    },
  };
  return { scene, image, hud };
}

it.each(signs)('the %s sign keeps its spot and opens its studio over a paused world', (name, add, at, stand, studio) => {
  const { scene, image, hud } = fakeScene();
  const svc = { sound: { play: vi.fn() } } as unknown as Services;
  const addSpot = vi.fn<AddSpot>();
  add(scene as unknown as Phaser.Scene, svc, addSpot);

  expect(scene.textures.createCanvas).toHaveBeenCalledOnce();
  expect(scene.add.image).toHaveBeenCalledWith(at.x, at.y, expect.stringMatching(/^lantern\./));
  expect(image.setName).toHaveBeenCalledWith(name);
  const [img, standAt, action] = addSpot.mock.calls[0];
  expect(img).toBe(image);
  expect(standAt).toEqual(stand);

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

it('draws a sign texture only once per game', () => {
  const { scene } = fakeScene();
  scene.textures.exists.mockReturnValue(true);
  addKiteSign(scene as unknown as Phaser.Scene, { sound: { play: vi.fn() } } as unknown as Services, vi.fn());
  expect(scene.textures.createCanvas).not.toHaveBeenCalled();
});
