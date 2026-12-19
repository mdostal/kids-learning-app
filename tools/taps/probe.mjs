/*
 * The part of the tap sweep that runs inside the game's page (tools/taps/sweep.mjs, docs/dev.md "Tap sweep").
 *
 * `installTapProbe` is handed to Playwright's `addInitScript`, so it must stay self-contained: no imports, no
 * names from outside the function. Before the app starts it:
 *   - sets `window.__klaTapSweep`, which makes src/main.ts put the Phaser game on `window.__klaGame`;
 *   - counts every sound that starts (Web Audio sources, <audio>/<video> play, speech) with its time;
 *   - counts DOM changes outside the game canvas;
 *   - notes every tween as it is made, so a tap can be asked "did anything near you start to move?".
 *
 * Then `window.__tapProbe` answers the sweep:
 *   - `list()`   every interactive object and every picture that looks tappable, with its place on the page,
 *                its real hit area (found by asking Phaser's own hit test on a grid), who would really get a tap
 *                at its middle, and how much of its picture a tap would land on;
 *   - `state()`  what can be seen changing: running scenes, the #game data-* markers, sound and DOM counters;
 *   - `tweensNear(box, since)`  how many tweens started since `since` on objects inside `box` (page px).
 */
export function installTapProbe(opts) {
  const w = window;
  w.__klaTapSweep = true;
  const o = Object.assign({ tappable: '' }, opts || {});
  /** Words in a texture or object name that say "a child will tap this": a sign, treasure, friend, critter, toy... */
  const TAPPABLE = new RegExp(o.tappable || '(^|[^a-z])(sign|gamesign|treasure|friend|critter|plush|ambient|cast|toy|chest|gift|present|door|item|animal|owl|owlet|fox|bunny|rabbit|bear|hedgehog|penguin|bird|chick|mouse|moose|reindeer|sled|snowman|sticker|button|puppet|drum|bell|kettle|basket|shell|star)', 'i');
  const now = () => performance.now();

  // ---- sounds ----------------------------------------------------------------------------------------
  const sounds = [];
  const note = (kind) => sounds.push({ kind, at: now() });
  try {
    const S = w.AudioScheduledSourceNode && w.AudioScheduledSourceNode.prototype;
    if (S && S.start) {
      const start = S.start;
      S.start = function (...a) {
        note(this.constructor && this.constructor.name === 'OscillatorNode' ? 'tone' : 'buffer');
        return start.apply(this, a);
      };
    }
  } catch {
    /* no Web Audio */
  }
  try {
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (...a) {
      note(this.tagName === 'VIDEO' ? 'video' : 'clip');
      return play.apply(this, a);
    };
  } catch {
    /* no media */
  }
  // Speech: the real synth if there is one, counted on the way through.
  try {
    if (w.speechSynthesis && w.speechSynthesis.speak) {
      const speak = w.speechSynthesis.speak.bind(w.speechSynthesis);
      w.speechSynthesis.speak = (u) => {
        note('speech');
        return speak(u);
      };
    }
  } catch {
    /* no speech */
  }

  // ---- DOM changes outside the canvas ------------------------------------------------------------------
  const dom = [];
  const watchDom = () => {
    const mo = new MutationObserver((list) => {
      for (const m of list) {
        const t = m.target;
        if (t && t.id === 'game' && m.type === 'attributes') continue; // the data-* markers are read on their own
        if (t && t.tagName === 'CANVAS') continue;
        dom.push({ at: now(), what: m.type + ':' + ((t && (t.id || t.className)) || (t && t.tagName) || '?').toString().slice(0, 40) });
      }
    });
    mo.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
  };
  if (document.documentElement) watchDom();
  else document.addEventListener('DOMContentLoaded', watchDom);

  // ---- tweens ------------------------------------------------------------------------------------------
  const tweenSeen = new WeakSet();
  const tweens = []; // { at, targets }
  const pollTweens = () => {
    const game = w.__klaGame;
    if (game && game.scene) {
      for (const scene of game.scene.scenes) {
        const tm = scene.tweens;
        if (!tm || !scene.sys.isActive()) continue;
        const list = typeof tm.getTweens === 'function' ? tm.getTweens() : [];
        for (const t of list) {
          if (tweenSeen.has(t)) continue;
          tweenSeen.add(t);
          const targets = [];
          const collect = (tw) => {
            if (tw && tw.targets) for (const x of tw.targets) targets.push(x);
            if (tw && tw.data) for (const d of tw.data) if (d && d.target) targets.push(d.target);
          };
          collect(t);
          if (t.tweens) for (const c of t.tweens) collect(c); // a chain
          tweens.push({ at: now(), targets, scene: scene.sys.settings.key });
        }
      }
    }
    requestAnimationFrame(pollTweens);
  };
  requestAnimationFrame(pollTweens);

  // ---- geometry --------------------------------------------------------------------------------------
  const ids = new WeakMap();
  let nextId = 1;
  const idOf = (go) => {
    if (!ids.has(go)) ids.set(go, nextId++);
    return ids.get(go);
  };

  /** The affine map from a camera's world point to game (canvas) px, by inverting getWorldPoint. */
  const camMaps = new Map();
  function worldToGame(cam, wx, wy) {
    let m = camMaps.get(cam);
    const key = [cam.scrollX, cam.scrollY, cam.zoomX, cam.zoomY, cam.x, cam.y, cam.rotation, cam.width, cam.height].join(',');
    if (!m || m.key !== key) {
      const p0 = cam.getWorldPoint(0, 0);
      const p1 = cam.getWorldPoint(100, 0);
      const p2 = cam.getWorldPoint(0, 100);
      const a = (p1.x - p0.x) / 100;
      const b = (p1.y - p0.y) / 100;
      const c = (p2.x - p0.x) / 100;
      const d = (p2.y - p0.y) / 100;
      const det = a * d - b * c || 1;
      m = { key, x0: p0.x, y0: p0.y, ia: d / det, ib: -b / det, ic: -c / det, id: a / det };
      camMaps.set(cam, m);
    }
    const dx = wx - m.x0;
    const dy = wy - m.y0;
    return { x: dx * m.ia + dy * m.ic, y: dx * m.ib + dy * m.id };
  }
  function gameToPage(game, gx, gy) {
    const r = game.canvas.getBoundingClientRect();
    return { x: r.left + (gx * r.width) / game.scale.width, y: r.top + (gy * r.height) / game.scale.height };
  }
  function pageToGame(game, px, py) {
    const r = game.canvas.getBoundingClientRect();
    return { x: ((px - r.left) * game.scale.width) / r.width, y: ((py - r.top) * game.scale.height) / r.height };
  }
  /** Page px per design px (the canvas is drawn at 1180 x 820 design px). */
  function designScale(game) {
    return game.canvas.getBoundingClientRect().width / 1180;
  }

  /** The camera that draws a game object (the first one that does not ignore it). */
  function camOf(scene, go) {
    const cams = scene.cameras.cameras;
    for (const cam of cams) if (!(go.cameraFilter & cam.id) && cam.visible !== false) return cam;
    return scene.cameras.main;
  }
  function scrollFactorOf(go) {
    let sfx = go.scrollFactorX ?? 1;
    let sfy = go.scrollFactorY ?? 1;
    let p = go.parentContainer;
    while (p) {
      sfx = p.scrollFactorX ?? sfx;
      sfy = p.scrollFactorY ?? sfy;
      p = p.parentContainer;
    }
    return { sfx, sfy };
  }
  /** A game object's drawn box in page px. */
  function pageBox(game, scene, go) {
    if (typeof go.getBounds !== 'function') return null;
    let b;
    try {
      b = go.getBounds();
    } catch {
      return null;
    }
    const cam = camOf(scene, go);
    const { sfx, sfy } = scrollFactorOf(go);
    const toPage = (x, y) => {
      const g = worldToGame(cam, x - cam.scrollX * sfx + cam.scrollX, y - cam.scrollY * sfy + cam.scrollY);
      return gameToPage(game, g.x, g.y);
    };
    const a = toPage(b.x, b.y);
    const c = toPage(b.x + b.width, b.y + b.height);
    return { x: Math.min(a.x, c.x), y: Math.min(a.y, c.y), w: Math.abs(c.x - a.x), h: Math.abs(c.y - a.y) };
  }

  /** An interactive object's hit area as a page box (its corners through its transform and camera). */
  function hitAreaBox(game, scene, go) {
    const ha = go.input && go.input.hitArea;
    if (!ha) return null;
    let x0;
    let y0;
    let x1;
    let y1;
    if (typeof ha.radius === 'number') {
      x0 = ha.x - ha.radius;
      y0 = ha.y - ha.radius;
      x1 = ha.x + ha.radius;
      y1 = ha.y + ha.radius;
    } else if (typeof ha.width === 'number' && typeof ha.height === 'number') {
      x0 = ha.x;
      y0 = ha.y;
      x1 = ha.x + ha.width;
      y1 = ha.y + ha.height;
      if (typeof ha.radius !== 'number' && ha.type === 1) {
        // An ellipse is kept by its middle.
        x0 = ha.x - ha.width / 2;
        y0 = ha.y - ha.height / 2;
        x1 = ha.x + ha.width / 2;
        y1 = ha.y + ha.height / 2;
      }
    } else if (ha.points && ha.points.length) {
      x0 = Math.min(...ha.points.map((p) => p.x));
      y0 = Math.min(...ha.points.map((p) => p.y));
      x1 = Math.max(...ha.points.map((p) => p.x));
      y1 = Math.max(...ha.points.map((p) => p.y));
    } else return null;
    const ox = go.displayOriginX || 0;
    const oy = go.displayOriginY || 0;
    let m;
    try {
      m = go.getWorldTransformMatrix();
    } catch {
      return null;
    }
    const cam = camOf(scene, go);
    const { sfx, sfy } = scrollFactorOf(go);
    const pts = [
      [x0, y0],
      [x1, y0],
      [x0, y1],
      [x1, y1],
    ].map(([lx, ly]) => {
      const wpt = m.transformPoint(lx - ox, ly - oy, { x: 0, y: 0 });
      const g = worldToGame(cam, wpt.x - cam.scrollX * sfx + cam.scrollX, wpt.y - cam.scrollY * sfy + cam.scrollY);
      return gameToPage(game, g.x, g.y);
    });
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
  }

  /** The middle of a game object in world px (to know it again after the camera moves). */
  function worldMid(go) {
    try {
      const b = go.getBounds();
      if (b.width || b.height) return { x: Math.round(b.centerX), y: Math.round(b.centerY) };
    } catch {
      /* no bounds */
    }
    try {
      const m = go.getWorldTransformMatrix();
      return { x: Math.round(m.tx), y: Math.round(m.ty) };
    } catch {
      return { x: Math.round(go.x || 0), y: Math.round(go.y || 0) };
    }
  }

  function visibleChain(go) {
    let g = go;
    while (g) {
      if (g.visible === false || g.alpha === 0) return false;
      g = g.parentContainer;
    }
    return true;
  }

  let ptr = null;
  function probePointer(game, px, py) {
    if (!ptr) ptr = new game.input.activePointer.constructor(game.input, 99);
    const g = pageToGame(game, px, py);
    ptr.position.set(g.x, g.y);
    ptr.camera = null;
    return ptr;
  }

  /** The running scenes from the top down, as Phaser hands them a tap. */
  function inputScenes(game) {
    return game.scene.getScenes(true, true).filter((s) => s.input && s.input.enabled !== false && s.sys.settings.active && s.sys.settings.visible !== false);
  }

  /**
   * Who gets a tap at page point (px, py): the scene and object Phaser's own rules give it to
   * (the top scene with any interactive object under the finger; in it, the top object by draw order).
   */
  function receiverAt(game, px, py) {
    const pointer = probePointer(game, px, py);
    for (const scene of inputScenes(game)) {
      const ip = scene.input;
      let over;
      try {
        over = ip.hitTestPointer(pointer).slice();
      } catch {
        over = [];
      }
      if (ip._tempZones) ip._tempZones.length = 0;
      if (over.length) {
        const sorted = ip.sortGameObjects(over, pointer);
        return { scene: scene.sys.settings.key, go: sorted[0], all: sorted };
      }
    }
    return null;
  }

  function hitsOne(game, scene, go, px, py) {
    const pointer = probePointer(game, px, py);
    const cam = camOf(scene, go);
    try {
      return game.input.hitTest(pointer, [go], cam, []).length > 0;
    } catch {
      return false;
    }
  }

  function texOf(go) {
    const k = go.texture && go.texture.key;
    if (!k || k === '__DEFAULT' || k === '__MISSING' || k === '__NORMAL') return '';
    const f = go.frame && go.frame.name;
    return f && f !== '__BASE' ? `${k}#${f}` : k;
  }
  function labelOf(go) {
    if (go.type === 'Text' && go.text) return String(go.text).replace(/\s+/g, ' ').slice(0, 40);
    return '';
  }
  /** Every texture a container shows (for naming and the looks-tappable test). */
  function containerTex(go, out = [], depth = 0) {
    if (!go.list || depth > 3) return out;
    for (const c of go.list) {
      const t = texOf(c);
      if (t) out.push(t);
      if (c.list) containerTex(c, out, depth + 1);
    }
    return out;
  }

  function describe(game, scene, go) {
    return {
      id: idOf(go),
      scene: scene.sys.settings.key,
      type: go.type,
      name: go.name || '',
      texture: texOf(go) || containerTex(go).slice(0, 3).join('+'),
      label: labelOf(go),
      depth: Math.round(go.depth || 0),
    };
  }

  const round = (b) => (b ? { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.w), h: Math.round(b.h) } : null);
  const inView = (b, vw, vh) => b && b.x + b.w > 4 && b.y + b.h > 4 && b.x < vw - 4 && b.y < vh - 4;

  /** The real hit area in page px, found on a grid (step `step` page px) over the drawn box and a margin. */
  function hitExtent(game, scene, go, box, step) {
    const m = Math.max(24, step * 3);
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    let n = 0;
    const inside = [];
    // A big object is sampled more coarsely: at most about 60 x 60 cells.
    const s = Math.max(step, Math.ceil(Math.max(box.w, box.h) / 60));
    for (let y = box.y - m; y <= box.y + box.h + m; y += s) {
      for (let x = box.x - m; x <= box.x + box.w + m; x += s) {
        if (hitsOne(game, scene, go, x, y)) {
          n++;
          if (x < x0) x0 = x;
          if (y < y0) y0 = y;
          if (x > x1) x1 = x;
          if (y > y1) y1 = y;
          if (x > 8 && y > 8 && x < innerWidth - 8 && y < innerHeight - 8) inside.push({ x, y });
        }
      }
    }
    if (!n) return null;
    return { x: x0, y: y0, w: x1 - x0 + s, h: y1 - y0 + s, cells: n, inside };
  }

  /** Where a finger taps it: the hit cell on the page nearest the middle of its on-page part. */
  function tapPoint(hit) {
    if (!hit || !hit.inside || !hit.inside.length) return null;
    const xs = hit.inside.map((p) => p.x);
    const ys = hit.inside.map((p) => p.y);
    const mx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const my = (Math.min(...ys) + Math.max(...ys)) / 2;
    let best = hit.inside[0];
    let bd = Infinity;
    for (const p of hit.inside) {
      const d = (p.x - mx) ** 2 + (p.y - my) ** 2;
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    return best;
  }

  /** A glow, shadow, shade or puff: drawn around things, never a thing of its own. */
  const FX = /(^|[.\s-])fx\.|glow|shadow|shade|puff|dimple/i;
  const FX_WORDS = /\S*(fx\.|glow|shadow|shade|puff|dimple)\S*/gi;

  /** A receiver that stays put on the screen (scroll factor 0, or the top bar's own scene) over a scrolling map. */
  function isFixed(r) {
    if (r.scene === 'ui') return true;
    let g = r.go;
    while (g) {
      if (g.scrollFactorX === 0 && g.scrollFactorY === 0) return true;
      g = g.parentContainer;
    }
    return false;
  }

  /** Does `a` belong to `b` (the same object, or one inside the other's container)? */
  function related(a, b) {
    if (!a || !b) return false;
    if (a === b) return true;
    for (let p = a.parentContainer; p; p = p.parentContainer) if (p === b) return true;
    for (let p = b.parentContainer; p; p = p.parentContainer) if (p === a) return true;
    return false;
  }

  function overlap(a, b) {
    const x = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
    const y = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
    return x * y;
  }

  /** Every displayable object of a scene, walking into containers. */
  function allObjects(scene) {
    const out = [];
    const walk = (list, depth) => {
      for (const go of list) {
        out.push(go);
        if (go.list && Array.isArray(go.list) && depth < 4) walk(go.list, depth + 1);
      }
    };
    walk(scene.children.list, 0);
    return out;
  }

  function list() {
    const game = w.__klaGame;
    if (!game) return { error: 'no game on window.__klaGame (is __klaTapSweep set before load?)' };
    const vw = innerWidth;
    const vh = innerHeight;
    const ds = designScale(game);
    const screenArea = vw * vh;
    const step = Math.max(3, Math.round(4 * ds));
    const targets = [];
    const pictures = [];
    const scenes = inputScenes(game);
    for (const scene of scenes) {
      const objs = allObjects(scene);
      const interactive = scene.input._list ? scene.input._list.slice() : [];
      const inSet = new Set(interactive);
      for (const go of objs) {
        if (inSet.has(go)) continue;
        if (!visibleChain(go)) continue;
        if (!['Image', 'Sprite', 'Container', 'Text', 'NineSlice'].includes(go.type)) continue;
        const box = pageBox(game, scene, go);
        if (!box || !inView(box, vw, vh)) continue;
        const area = box.w * box.h;
        if (area < 18 * 18 * ds * ds || area > screenArea * 0.3) continue;
        pictures.push({ go, scene, box, area });
      }
      for (const go of interactive) {
        if (!go.input || !go.input.enabled || !visibleChain(go) || !go.scene) continue;
        const drawn = pageBox(game, scene, go);
        const area = hitAreaBox(game, scene, go);
        const box = area && area.w * area.h > 0 ? area : drawn;
        if (!box || !inView(box, vw, vh)) continue;
        const catchAll = box.w * box.h >= screenArea * 0.6;
        const t = describe(game, scene, go);
        t.box = round(box);
        t.world = worldMid(go);
        t.fixed = isFixed({ scene: scene.sys.settings.key, go });
        t.catchAll = catchAll;
        t.listeners = ['pointerdown', 'pointerup', 'pointerover', 'dragstart'].reduce((n, e) => n + (go.listenerCount ? go.listenerCount(e) : 0), 0);
        const hit = catchAll ? box : hitExtent(game, scene, go, box, step);
        t.hit = round(hit);
        if (!catchAll && (!hit || !hit.inside.length)) continue; // nothing of it can be tapped on this page
        targets.push({ t, go, scene, box, hit });
      }
    }
    // A picture drawn for each target: the non-interactive picture of a thing that best covers the same ground as
    // its hit area (intersection over union), or (for an interactive picture) itself.
    const claimed = new Set();
    for (const tg of targets) {
      const { t, go, hit, box } = tg;
      if (!hit || t.catchAll) continue;
      let pic = null;
      if (['Image', 'Sprite', 'Container', 'Text', 'NineSlice'].includes(go.type) && box.w * box.h > 0) pic = { go, box };
      else {
        let best = 0;
        for (const p of pictures) {
          if (p.scene !== tg.scene) continue;
          const mid = { x: p.box.x + p.box.w / 2, y: p.box.y + p.box.h / 2 };
          const hitMid = { x: hit.x + hit.w / 2, y: hit.y + hit.h / 2 };
          const inside = (pt, b) => pt.x >= b.x && pt.x <= b.x + b.w && pt.y >= b.y && pt.y <= b.y + b.h;
          if (!inside(mid, hit) && !inside(hitMid, p.box)) continue;
          if (p.area > hit.w * hit.h * 9) continue; // a backdrop, not this thing's picture
          // A glow, shadow or puff behind a thing is not its picture.
          const words = `${texOf(p.go)} ${p.go.name || ''} ${p.go.list ? containerTex(p.go).join(' ') : ''}`;
          const fxOnly = FX.test(words) && !TAPPABLE.test(words.replace(FX_WORDS, ''));
          if (fxOnly) continue;
          // Only a picture of a thing (a sign, a friend, a treasure...) or one drawn in the same card as the target:
          // never the painted ground or a map tile behind it.
          const sameCard = !!go.parentContainer && p.go.parentContainer === go.parentContainer;
          if (!sameCard && !TAPPABLE.test(words.replace(FX_WORDS, ''))) continue;
          // The best match covers the same ground: intersection over union.
          const inter = overlap(p.box, hit);
          const ov = inter / (p.area + hit.w * hit.h - inter) + 1e-6;
          if (ov > best) {
            best = ov;
            pic = { go: p.go, box: p.box };
          }
        }
      }
      if (!pic) continue;
      claimed.add(pic.go);
      t.picture = { ...describe(game, tg.scene, pic.go), box: round(pic.box) };
      // How much of the picture a tap lands on this target: a 7 x 7 grid inside the middle 70%.
      let on = 0;
      let n = 0;
      for (let i = 0; i < 7; i++) {
        for (let j = 0; j < 7; j++) {
          const x = pic.box.x + pic.box.w * (0.15 + (0.7 * i) / 6);
          const y = pic.box.y + pic.box.h * (0.15 + (0.7 * j) / 6);
          if (x < 4 || y < 4 || x > vw - 4 || y > vh - 4) continue;
          n++;
          const r = receiverAt(game, x, y);
          // A fixed button over the map (the top bar, today's path's lantern) hides it there on purpose: not counted.
          if (r && !related(r.go, go) && isFixed(r)) {
            n--;
            continue;
          }
          if (r && related(r.go, go)) on++;
        }
      }
      if (n >= 6) t.pictureCoverage = Math.round((on / n) * 100) / 100;
    }
    // Who really gets a tap at each target's middle.
    for (const tg of targets) {
      const { t, go, hit } = tg;
      const vbox = { x: Math.max(8, tg.box.x), y: Math.max(8, tg.box.y), w: 0, h: 0 };
      vbox.w = Math.min(vw - 8, tg.box.x + tg.box.w) - vbox.x;
      vbox.h = Math.min(vh - 8, tg.box.y + tg.box.h) - vbox.y;
      const mid = (!t.catchAll && tapPoint(hit)) || { x: vbox.x + vbox.w / 2, y: vbox.y + vbox.h / 2 };
      const recv = (pt) => {
        const r = receiverAt(game, pt.x, pt.y);
        if (!r) return null;
        const sc = game.scene.getScene(r.scene);
        const rb = pageBox(game, sc, r.go) || hitAreaBox(game, sc, r.go);
        return { ...describe(game, sc, r.go), same: related(r.go, go), catchAll: !!rb && rb.w * rb.h >= screenArea * 0.6, fixed: isFixed(r) };
      };
      // Who gets a tap at the middle of its on-page hit area.
      t.receiver = recv(mid);
      if (t.receiver) t.receiver.underTopBar = mid.y < 120 * ds;
      // A finger taps where it really is: the hit cell nearest that middle which the thing itself would get.
      let at = mid;
      if (!t.catchAll && hit && hit.inside && !(t.receiver && t.receiver.same)) {
        const cells = hit.inside.slice().sort((a, b) => (a.x - mid.x) ** 2 + (a.y - mid.y) ** 2 - ((b.x - mid.x) ** 2 + (b.y - mid.y) ** 2));
        let found = null;
        for (let i = 0; i < cells.length && i < 400; i += 1) {
          const r = recv(cells[i]);
          if (r && r.same) {
            found = cells[i];
            break;
          }
        }
        t.selfSpot = !!found;
        if (found) at = found;
      } else t.selfSpot = true;
      t.tapAt = { x: Math.round(at.x), y: Math.round(at.y) };
      // A page overlay (today's path, the grown-ups' gate) over the game takes the tap first.
      const top = document.elementFromPoint(at.x, at.y);
      t.domCover = top && top !== game.canvas ? String(top.id || top.className || top.tagName).slice(0, 40) : null;
      t.minSide = hit ? Math.round(Math.min(hit.w, hit.h) / ds) : 0; // in design px
    }
    // Pictures that look tappable but nothing interactive (except a whole-screen catcher) takes a tap on them.
    const looks = [];
    for (const p of pictures) {
      if (claimed.has(p.go)) continue;
      if (p.go.parentContainer && claimed.has(p.go.parentContainer)) continue;
      const words = [texOf(p.go), p.go.name || '', ...(p.go.list ? containerTex(p.go) : [])].join(' ');
      if (!TAPPABLE.test(words.replace(FX_WORDS, ''))) continue;
      if (p.go.type === 'Text') continue;
      const vx0 = Math.max(8, p.box.x);
      const vy0 = Math.max(8, p.box.y);
      const vx1 = Math.min(vw - 8, p.box.x + p.box.w);
      const vy1 = Math.min(vh - 8, p.box.y + p.box.h);
      if (vx1 - vx0 < 16 || vy1 - vy0 < 16) continue;
      const mid = { x: (vx0 + vx1) / 2, y: (vy0 + vy1) / 2 };
      const r = receiverAt(game, mid.x, mid.y);
      const catchAll = r ? (() => {
        const sc = game.scene.getScene(r.scene);
        const b = pageBox(game, sc, r.go) || hitAreaBox(game, sc, r.go);
        const hb = hitAreaBox(game, sc, r.go);
        const big = (bb) => !!bb && bb.w * bb.h >= screenArea * 0.6;
        return big(b) || big(hb);
      })() : false;
      if (r && !catchAll) continue;
      // Under a screen that covers the whole game (a game's dimmed backdrop, the book): not this screen's thing.
      if (r && catchAll && r.scene !== p.scene.sys.settings.key) continue;
      const d = describe(game, p.scene, p.go);
      d.box = round(p.box);
      d.world = worldMid(p.go);
      d.tapAt = { x: Math.round(mid.x), y: Math.round(mid.y) };
      const top = document.elementFromPoint(mid.x, mid.y);
      if (top && top !== game.canvas) continue; // under a page overlay
      d.receiver = r ? { ...describe(game, game.scene.getScene(r.scene), r.go), catchAll } : null;
      looks.push(d);
    }
    // Leave out pictures inside a container already listed (a friend drawn in parts is one friend).
    const lookIds = new Set(looks.map((l) => l.id));
    const keep = looks.filter((l) => {
      const go = pictures.find((p) => idOf(p.go) === l.id)?.go;
      for (let p = go && go.parentContainer; p; p = p.parentContainer) if (lookIds.has(idOf(p))) return false;
      return true;
    });
    return {
      scenes: scenes.map((s) => s.sys.settings.key),
      designScale: ds,
      targets: targets.map((x) => x.t),
      looksTappable: keep,
    };
  }

  function state() {
    const game = w.__klaGame;
    const el = document.getElementById('game');
    const data = el ? { ...el.dataset } : {};
    const scenes = game ? game.scene.getScenes(true).map((s) => s.sys.settings.key) : [];
    return { at: now(), scenes, data, sounds: sounds.length, dom: dom.length };
  }

  function soundsSince(t) {
    return sounds.filter((s) => s.at >= t).map((s) => s.kind);
  }
  function domSince(t) {
    return dom.filter((d) => d.at >= t).map((d) => d.what);
  }

  /** Tweens started since `t` whose targets are drawn inside page box `box` (or are the object with id `id`). */
  function tweensNear(box, t, id) {
    const game = w.__klaGame;
    if (!game) return 0;
    let n = 0;
    for (const tw of tweens) {
      if (tw.at < t) continue;
      const scene = game.scene.getScene(tw.scene);
      for (const target of tw.targets) {
        if (!target || typeof target !== 'object' || !target.scene) continue;
        if (id && ids.get(target) === id) {
          n++;
          break;
        }
        const b = pageBox(game, scene, target);
        if (b && overlap(b, box) > 0 && b.w * b.h < innerWidth * innerHeight * 0.5) {
          n++;
          break;
        }
      }
    }
    return n;
  }

  /** The middle of a listed object now (it may have moved with the camera), or null when gone. */
  function whereIs(id) {
    const game = w.__klaGame;
    if (!game) return null;
    for (const scene of inputScenes(game)) {
      for (const go of allObjects(scene)) {
        if (ids.get(go) !== id) continue;
        if (!visibleChain(go) || !go.scene) return null;
        const ha = go.input && go.input.enabled ? hitAreaBox(game, scene, go) : null;
        const b = ha && ha.w * ha.h > 0 ? ha : pageBox(game, scene, go);
        return b ? { x: b.x + b.w / 2, y: b.y + b.h / 2, box: round(b), interactive: !!(go.input && go.input.enabled) } : null;
      }
    }
    return null;
  }

  /** The frame each picture inside page box `box` shows now (a puppet's wave or cheer changes its frame). */
  function frames(box) {
    const game = w.__klaGame;
    const out = {};
    if (!game) return out;
    for (const scene of inputScenes(game)) {
      for (const go of allObjects(scene)) {
        if (go.type !== 'Sprite' && go.type !== 'Image') continue;
        if (!visibleChain(go)) continue;
        const b = pageBox(game, scene, go);
        if (!b || overlap(b, box) <= 0 || b.w * b.h > innerWidth * innerHeight * 0.3) continue;
        out[idOf(go)] = `${go.frame && go.frame.name}`;
      }
    }
    return out;
  }

  /** The geometry above, for other probes that run on the same page (tools/layout/probe.mjs). */
  const geom = { idOf, worldToGame, gameToPage, pageToGame, designScale, camOf, scrollFactorOf, pageBox, hitAreaBox, visibleChain, allObjects, isFixed, related, texOf, describe };

  w.__tapProbe = { list, state, soundsSince, domSince, tweensNear, whereIs, frames, geom, receiverAt: (x, y) => {
    const game = w.__klaGame;
    const r = game && receiverAt(game, x, y);
    return r ? describe(game, game.scene.getScene(r.scene), r.go) : null;
  }, now };
}
