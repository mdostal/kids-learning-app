/**
 * How the tools go somewhere from the picture map, the way a child does. The browser tests do the
 * same in tests/e2e/helpers.ts (openMap, tapMapPlace).
 *
 * The spots come from the game's own layout file, so a change to the top bar or the map moves the
 * tools' presses with it. Until 2026-12-24 the founder's-eye pass and the deploy check each had the
 * old spots copied in as numbers; after the top bar was rearranged they pressed empty snow and failed
 * on every place, on dev and on production alike, while the game was fine.
 *
 * `io` is what a tool already has:
 *   press({ x, y })  a press at a design-pixel spot (1180 x 820), by mouse or by finger
 *   attr(name)       the value of data-<name> on #game, or null
 *   pause(ms)        wait
 */
import { HUD, MAP_PINS } from '../src/core/layout.ts';

export { HUD, MAP_PINS };

async function waitAttr(io, name, test, ms) {
  const end = Date.now() + ms;
  for (;;) {
    const v = await io.attr(name);
    if (test(v)) return v;
    if (Date.now() > end) throw new Error(`timed out waiting for data-${name} (last: ${v})`);
    await io.pause(100);
  }
}

/** Open the picture map from the top bar and wait until its sheet has risen (the pins are in place then). */
export async function openMap(io, ms = 30_000) {
  await io.press(HUD.map);
  await waitAttr(io, 'map', (v) => v === '1', ms);
  await waitAttr(io, 'map-sheet', (v) => v === 'open', ms);
}

/**
 * A pin's spot on the open map. The game says where its pins are (`data-map-pins`, "id:x,y ..."): on the painted
 * map each sign has one, read off the painting. A build from before that has one pin per place, at MAP_PINS.
 */
async function pinSpot(io, place) {
  const said = await io.attr('map-pins');
  if (!said) return MAP_PINS[place];
  const [x, y] = (said.split(' ').find((p) => p.startsWith(`${place}:`))?.split(':')[1] ?? '').split(',').map(Number);
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : undefined;
}

/** With the map open: press a place's pin, wait for its card, press the card's go button, wait for the map to close. */
export async function goFromMap(io, place, ms = 30_000) {
  const pin = await pinSpot(io, place);
  if (!pin) throw new Error(`no map pin for "${place}"`);
  await io.press(pin);
  await waitAttr(io, 'map-rooms', (v) => (v ?? '').startsWith(`${place}:`), ms);
  await waitAttr(io, 'map-card-sheet', (v) => v === 'open', ms);
  const [x, y] = ((await io.attr('map-peek-visit')) ?? '').split(',').map(Number);
  if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error(`the map card for "${place}" has no go button (data-map-peek-visit)`);
  await io.press({ x, y });
  await waitAttr(io, 'map', (v) => v === '0', ms);
}
