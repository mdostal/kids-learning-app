/*
 * What the sweeps share about the things on a screen (tools/taps/sweep.mjs, tools/hold/sweep.mjs): which
 * markers say "another screen is open", the page's own buttons, how a thing is named and found again after
 * the screen is drawn afresh, and which things are skipped on purpose.
 *
 * The things in the game itself come from the probe (tools/taps/probe.mjs, `window.__tapProbe.list()`).
 */

/** Markers that change while the guide walks or the world idles: a change in them alone is "walked", not an answer. */
export const WALK_KEYS = new Set(['camX', 'camY', 'guideAt', 'guideYaw', 'walkTarget', 'worldTile', 'lean', 'steps', 'mapHere', 'guideRing']);
export const NOISE_KEYS = new Set(['fps', 'twilight', 'duskObjects', 'duskFx', 'duskMusic', 'bootProgress', 'voices', 'voicesDropped', 'snowfall', 'tiles', 'tilesLarge', 'music', 'forestBand', 'thingsMoving', 'pathLantern']);
/** Markers that mean "another screen is open"; a change in one means the screen must be reached again. */
export const MODAL_KEYS = ['scene', 'card', 'gameCard', 'map', 'mapCardSheet', 'mapCard', 'mapRooms', 'book', 'bookPage', 'bookPlace', 'bookSub', 'bookKind', 'playPage', 'playTrayPlace', 'trail', 'parent', 'activity', 'askCard', 'walkerTray', 'peek', 'shop', 'who', 'tutorial', 'sledRide', 'delivery', 'geo', 'overlay', 'feedback', 'leaving', 'storyCarry', 'exitMoment'];

/** The screen a state is on: its running scenes and what is open. Two states with one signature are one screen. */
export function signature(state) {
  return [state.scenes.slice().sort().join('+'), ...MODAL_KEYS.map((k) => `${k}=${state.data[k] ?? ''}`)].join('|');
}

/** Visible DOM buttons over the game (today's path, the gate, the update bar...), with who would really get a tap. */
export async function listDom(page) {
  return page.evaluate(() => {
    const sel = 'button, [role=button], a[href], input[type=button], input[type=submit], summary, [onclick], [tabindex]:not([tabindex="-1"])';
    const out = [];
    let n = 0;
    for (const el of document.querySelectorAll(sel)) {
      if (el.closest('#game canvas')) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.right < 0 || r.top > innerHeight || r.left > innerWidth) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0 || cs.pointerEvents === 'none') continue;
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      const top = document.elementFromPoint(x, y);
      const label = (el.getAttribute('aria-label') || el.textContent || el.className || el.tagName).toString().replace(/\s+/g, ' ').trim().slice(0, 50);
      const key = `dom-${n++}`;
      el.setAttribute('data-tap-sweep', key);
      out.push({
        dom: true,
        key,
        type: el.tagName.toLowerCase(),
        name: el.id || '',
        label,
        texture: '',
        box: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) },
        hit: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) },
        tapAt: { x: Math.round(x), y: Math.round(y) },
        minSide: Math.round(Math.min(r.width, r.height)),
        covered: top && top !== el && !el.contains(top) ? (top.id || top.className || top.tagName).toString().slice(0, 40) : null,
        disabled: !!el.disabled,
      });
    }
    return out;
  });
}

/** A thing's name for the sweep: what it is and roughly where (a 24 px grid; map things by their place on the map). */
export const thingKey = (t) => `${t.dom ? 'dom' : t.scene}|${t.type}|${t.name}|${t.texture}|${t.label ?? ''}|${t.world ? `${Math.round(t.world.x / 24)},${Math.round(t.world.y / 24)}` : `${Math.round(t.box.x / 24)},${Math.round(t.box.y / 24)}`}`;

/** Things that are dev tools only (never on a kid's device) or catch every tap on purpose. */
export function skipReason(t) {
  if (/^(preview-|dev-|devmap|dev_)/i.test(t.name) || /dev mode|preview/i.test(t.label ?? '')) return 'dev tool';
  if (t.catchAll) return 'whole-screen catcher';
  if (/swipe|scroll|drag-area/i.test(t.name)) return 'a swipe area (a tap goes to what lies on it)';
  if (t.domCover) return `under a page overlay (${t.domCover})`;
  // What shows of it is all under the top bar or a fixed button: the map scrolls, a step of the guide shows it.
  if (t.selfSpot === false && t.receiver && (t.receiver.underTopBar || t.receiver.fixed)) return 'hidden under the top bar or a fixed button';
  // A zone with no handler of its own that only stops taps reaching the map under it (the band under the top bar).
  if (t.type === 'Zone' && !t.name && t.listeners === 0) return 'tap blocker (no handler)';
  if (t.receiver && t.receiver.catchAll && t.receiver.scene !== t.scene) return 'under a screen that covers it';
  if (t.disabled) return 'disabled';
  return null;
}

/**
 * Is thing `t` on the page now? Updates its id, box and tap point when it was drawn again (a reload, or a card
 * that rebuilds itself on every tap). Found by its key, else by its unique name, else by what it is near where it was.
 */
export async function locate(page, t, key) {
  if (t.dom) {
    const r = await page.locator(`[data-tap-sweep="${t.key}"]`).boundingBox().catch(() => null);
    if (r) {
      t.tapAt = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      return true;
    }
    const pool = await listDom(page);
    const same = pool.find((x) => thingKey(x) === key) ?? pool.find((x) => x.label === t.label && x.type === t.type && Math.abs(x.box.x - t.box.x) < 80 && Math.abs(x.box.y - t.box.y) < 80);
    if (!same) return false;
    Object.assign(t, { key: same.key, box: same.box, tapAt: same.tapAt });
    return true;
  }
  if (t.id && (await page.evaluate((id) => window.__tapProbe.whereIs(id), t.id))) return true;
  const again = await page.evaluate(() => window.__tapProbe.list());
  const pool = t.kind === 'looks-tappable' ? again.looksTappable : again.targets;
  const byName = t.name ? pool.filter((x) => x.name === t.name && x.type === t.type) : [];
  const same =
    pool.find((x) => thingKey(x) === key) ??
    (byName.length === 1 ? byName[0] : null) ??
    pool.find((x) => x.type === t.type && x.name === t.name && x.texture === t.texture && (x.label ?? '') === (t.label ?? '') && Math.abs(x.box.x - t.box.x) < 60 && Math.abs(x.box.y - t.box.y) < 60);
  if (!same) return false;
  Object.assign(t, { id: same.id, box: same.box, tapAt: same.tapAt });
  return true;
}
