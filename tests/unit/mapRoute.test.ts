import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HUD, MAP_PINS } from '../../src/core/layout';
import { goFromMap, HUD as toolHud, MAP_PINS as toolPins, openMap } from '../../scripts/map-route.mjs';

// The release tools press the map button and a place's pin. They once had those spots copied in as
// numbers; the top bar was rearranged, the tools pressed empty snow, and the founder's-eye pass and
// the deploy check failed on every place while the game was fine (2026-12-24).
describe('the release tools take the map route from the game layout', () => {
  it('uses the layout file itself for the spots', () => {
    expect(toolHud).toBe(HUD);
    expect(toolPins).toBe(MAP_PINS);
  });

  it.each(['scripts/founders-eye.mjs', 'scripts/deploy-check.mjs'])('%s has no map spot of its own', (file) => {
    const src = readFileSync(file, 'utf8');
    expect(src).toContain("from './map-route.mjs'");
    expect(src).not.toMatch(/MAP_BUTTON|mapButton|makerOnMap|function mapSpot/);
  });

  it('opens the map, presses the pin, then the card\'s go button, in that order', async () => {
    const state: Record<string, string> = { map: '0' };
    const presses: { x: number; y: number }[] = [];
    const io = {
      press: async (p: { x: number; y: number }) => {
        presses.push(p);
        if (p === HUD.map) Object.assign(state, { map: '1', 'map-sheet': 'open' });
        else if (p === MAP_PINS.maker) Object.assign(state, { 'map-rooms': 'maker:1', 'map-card-sheet': 'open', 'map-peek-visit': '900,700' });
        else state.map = '0';
      },
      attr: async (name: string) => state[name] ?? null,
      pause: async () => undefined,
    };
    await openMap(io, 500);
    await goFromMap(io, 'maker', 500);
    expect(presses).toEqual([HUD.map, MAP_PINS.maker, { x: 900, y: 700 }]);
  });

  it('presses the pin where the game says it is, when the game says', async () => {
    const state: Record<string, string> = { map: '1', 'map-pins': 'letters:246,681 sounds:113,626' };
    const presses: { x: number; y: number }[] = [];
    const io = {
      press: async (p: { x: number; y: number }) => {
        presses.push(p);
        if (presses.length === 1) Object.assign(state, { 'map-rooms': 'sounds:main', 'map-card-sheet': 'open', 'map-peek-visit': '900,700' });
        else state.map = '0';
      },
      attr: async (name: string) => state[name] ?? null,
      pause: async () => undefined,
    };
    await goFromMap(io, 'sounds', 500);
    expect(presses).toEqual([{ x: 113, y: 626 }, { x: 900, y: 700 }]);
    await expect(goFromMap(io, 'mail', 50)).rejects.toThrow(/no map pin for "mail"/);
  });

  it('says what it was waiting for when the map does not open', async () => {
    const io = { press: async () => undefined, attr: async () => null, pause: async () => undefined };
    await expect(openMap(io, 50)).rejects.toThrow(/data-map \(last: null\)/);
  });
});
