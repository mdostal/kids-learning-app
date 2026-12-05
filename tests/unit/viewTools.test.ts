import { describe, expect, it } from 'vitest';
import { DEFAULT_VIEW, parseView, stepView, TILT_STEPS, TOOLS_KEY, toolsOn, VIEW_KEY, ViewSetting, ZOOM_STEPS } from '../../src/core/viewTools';

function memStore(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
}

describe('view tools', () => {
  it('the panel shows only with ?tools=1, the choice is remembered, and ?tools=0 turns it off', () => {
    const store = memStore();
    expect(toolsOn('', store)).toBe(false);
    expect(toolsOn('?look=lantern', store)).toBe(false);
    expect(toolsOn('?look=lantern&tools=1', store)).toBe(true);
    expect(store.m.get(TOOLS_KEY)).toBe('1');
    expect(toolsOn('', store)).toBe(true);
    expect(toolsOn('?tools=0', store)).toBe(false);
    expect(toolsOn('', store)).toBe(false);
    expect(toolsOn('?tools=yes', store)).toBe(false);
    // A store that throws (private windows) still lets the address decide.
    const broken = { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('no'); } };
    expect(toolsOn('?tools=1', broken)).toBe(true);
    expect(toolsOn('', broken)).toBe(false);
    expect(toolsOn('', null)).toBe(false);
  });

  it('zoom and tilt step through their lists and stop at the ends', () => {
    let v = DEFAULT_VIEW;
    v = stepView(v, 'zoom', -1);
    expect(v).toEqual({ zoom: 0.9, tilt: 1 });
    for (let i = 0; i < 20; i++) v = stepView(v, 'zoom', -1);
    expect(v.zoom).toBe(ZOOM_STEPS[0]);
    for (let i = 0; i < 20; i++) v = stepView(v, 'zoom', 1);
    expect(v.zoom).toBe(ZOOM_STEPS[ZOOM_STEPS.length - 1]);
    v = stepView(DEFAULT_VIEW, 'tilt', 1);
    expect(v).toEqual({ zoom: 1, tilt: 1.1 });
    for (let i = 0; i < 20; i++) v = stepView(v, 'tilt', -1);
    expect(v.tilt).toBe(TILT_STEPS[0]);
  });

  it('a saved view is read back on a step, and anything odd falls back to normal', () => {
    expect(parseView(JSON.stringify({ zoom: 1.3, tilt: 0.9 }))).toEqual({ zoom: 1.3, tilt: 0.9 });
    expect(parseView(JSON.stringify({ zoom: 1.31, tilt: 5 }))).toEqual({ zoom: 1.3, tilt: TILT_STEPS[TILT_STEPS.length - 1] });
    expect(parseView(null)).toEqual(DEFAULT_VIEW);
    expect(parseView('not json')).toEqual(DEFAULT_VIEW);
    expect(parseView(JSON.stringify({ zoom: 'big' }))).toEqual(DEFAULT_VIEW);
  });

  it('the setting is kept on the device and tells the scene when it changes', () => {
    const store = memStore({ [VIEW_KEY]: JSON.stringify({ zoom: 0.7, tilt: 1.2 }) });
    const setting = new ViewSetting(store);
    expect(setting.get()).toEqual({ zoom: 0.7, tilt: 1.2 });
    const seen: unknown[] = [];
    const off = setting.onChange((v) => seen.push(v));
    setting.set({ zoom: 1.5, tilt: 1 });
    expect(seen).toEqual([{ zoom: 1.5, tilt: 1 }]);
    expect(JSON.parse(store.m.get(VIEW_KEY) ?? '{}')).toEqual({ zoom: 1.5, tilt: 1 });
    off();
    setting.set(DEFAULT_VIEW);
    expect(seen).toHaveLength(1);
  });
});
