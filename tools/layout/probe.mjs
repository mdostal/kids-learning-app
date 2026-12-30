/*
 * The part of the layout sweep that runs inside the game's page (tools/layout/sweep.mjs, docs/dev.md "Layout sweep").
 *
 * `installLayoutProbe` is handed to Playwright's `addInitScript` after the tap sweep's probe
 * (tools/taps/probe.mjs), whose geometry it reuses through `window.__tapProbe.geom` and whose list of tappable
 * things (`__tapProbe.list()`: real hit areas, who gets a tap) it measures. It must stay self-contained: no
 * imports, no names from outside the function.
 *
 * `window.__layoutProbe.measure(opts)` looks at what is on the page now and returns `{ items, findings }`:
 *
 *   Phaser (all in design px, 1180 x 820; scaled to the page for crops):
 *   - texts: every visible Text, with the panel it sits on (the smallest panel under its middle);
 *   - panels: every filled shape a Graphics draws (rounded rects, circles, rects), Rectangles, NineSlices and
 *     pictures whose texture says panel / card / plate / button...;
 *   - things: every tappable thing from the tap probe; "chrome" is the top bar (the ui scene), the guide's
 *     medallion and today's path's lantern, which stay put over everything.
 *   A thing drawn under an opaque panel, or under a dimmed backdrop of a scene above, is not looked at; a tap zone
 *   counts where it sits in the draw order (a card drawn after it covers it), and a thing a whole-screen catcher
 *   takes the taps of is covered by something modal. Text centred with an icon beside it is centred as one group.
 *
 *   The checks (each finding has a `kind`):
 *   - off-centre      text, a button or a panel within 4..24 px of its panel's middle (so meant to be centred)
 *                     but not on it; a short panel's label too high or low; a sheet near the screen's middle
 *   - row-off-centre  a row of like buttons whose span is not centred on its panel
 *   - uneven-gaps     a row of three or more like buttons with gaps that differ by more than 4 px
 *   - text-overflow   text that reaches past its panel's edge
 *   - text-clipped    text wider than its fixed width or its wrap width (a word too long), so it is cut or sticks out
 *   - text-overlap    two texts on top of each other
 *   - off-screen      a tappable thing, a text or a picture a child taps that is partly off the 1180 x 820 screen
 *   - under-chrome    a tappable thing, text or such a picture under (or over) the top bar's buttons, the
 *                     medallion or the lantern
 *   - hit-overlap     two tappable things whose hit areas overlap
 *   - panel-overlap   two sibling panels of about one size that overlap
 *
 *   DOM (the grown-ups area and its gate, today's path, captions, the update bar), in CSS px:
 *   - dom-off-centre  a dialog or card near the window's middle but not on it
 *   - dom-overflow    an element whose content is cut off (overflow hidden) or text past its box
 *   - dom-h-scroll    a sideways scrollbar (or a page wider than the window)
 *   - dom-scroll      a box that scrolls up and down (kept as info: a long list may scroll)
 *   - dom-off-screen  a button or text partly outside the window
 *   - dom-small       a button, link, tab or field under 44 px a side
 *   - dom-text-overlap texts on top of each other
 *   - dom-under-chrome a non-modal overlay's button or text over the top bar's buttons
 *
 * Every finding has `boxes` (page px) for the crop, the `scene`, the names of what it is about, and `home: true`
 * when it is about the home map's own art (signs, games, critters, houses): those are reported, never moved here.
 */
export function installLayoutProbe() {
  const w = window;
  const W = 1180;
  const H = 820;
  /** Texture or name words that make a picture a panel. */
  const PANEL_WORDS = /(panel|card|plate|sheet|paper|pill|button|btn|tab|frame|board|note|chip|bubble|banner|badge-bg|scroll)/i;
  /** Words that make a picture one a child taps (tools/taps/probe.mjs TAPPABLE, shortened). */
  const TAPPABLE = /(^|[^a-z])(sign|gamesign|treasure|friend|critter|plush|toy|chest|gift|present|door|sticker|button|puppet|star)/i;

  const g = () => w.__tapProbe && w.__tapProbe.geom;

  // ---- geometry: everything in design px -----------------------------------------------------------------
  function canvasRect(game) {
    return game.canvas.getBoundingClientRect();
  }
  function pageToDesign(game, b) {
    const r = canvasRect(game);
    const k = r.width / W;
    return { x: (b.x - r.left) / k, y: (b.y - r.top) / k, w: b.w / k, h: b.h / k };
  }
  function designToPage(game, b) {
    const r = canvasRect(game);
    const k = r.width / W;
    return { x: r.left + b.x * k, y: r.top + b.y * k, w: b.w * k, h: b.h * k };
  }
  const round = (b) => ({ x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.w), h: Math.round(b.h) });
  const area = (b) => Math.max(0, b.w) * Math.max(0, b.h);
  const cx = (b) => b.x + b.w / 2;
  const cy = (b) => b.y + b.h / 2;
  function inter(a, b) {
    const x = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
    const y = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
    return x * y;
  }
  function union(a, b) {
    const x = Math.min(a.x, b.x);
    const y = Math.min(a.y, b.y);
    return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
  }
  function overlapBox(a, b) {
    const x = Math.max(a.x, b.x);
    const y = Math.max(a.y, b.y);
    return { x, y, w: Math.max(0, Math.min(a.x + a.w, b.x + b.w) - x), h: Math.max(0, Math.min(a.y + a.h, b.y + b.h) - y) };
  }
  const contains = (outer, p, pad = 0) => p.x >= outer.x - pad && p.x <= outer.x + outer.w + pad && p.y >= outer.y - pad && p.y <= outer.y + outer.h + pad;
  const containsBox = (o, b, pad = 1) => b.x >= o.x - pad && b.y >= o.y - pad && b.x + b.w <= o.x + o.w + pad && b.y + b.h <= o.y + o.h + pad;
  /** How far `b` reaches past each side of `o` (positive = past). */
  const past = (o, b) => ({ left: o.x - b.x, top: o.y - b.y, right: b.x + b.w - (o.x + o.w), bottom: b.y + b.h - (o.y + o.h) });

  /** A local rect of a game object, through its transform and camera, as a design box. */
  function localToDesign(game, scene, go, x0, y0, x1, y1) {
    const G = g();
    let m;
    try {
      m = go.getWorldTransformMatrix();
    } catch {
      return null;
    }
    const cam = G.camOf(scene, go);
    const { sfx, sfy } = G.scrollFactorOf(go);
    const pts = [
      [x0, y0],
      [x1, y0],
      [x0, y1],
      [x1, y1],
    ].map(([lx, ly]) => {
      const wp = m.transformPoint(lx, ly, { x: 0, y: 0 });
      const gp = G.worldToGame(cam, wp.x - cam.scrollX * sfx + cam.scrollX, wp.y - cam.scrollY * sfy + cam.scrollY);
      return G.gameToPage(game, gp.x, gp.y);
    });
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    return pageToDesign(game, { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) });
  }

  /** The filled and stroked shapes a Graphics draws, each as a local box with its fill alpha (Phaser's command buffer). */
  function graphicsShapes(go) {
    const c = go.commandBuffer;
    if (!c || !c.length) return [];
    const shapes = [];
    let fillAlpha = 1;
    let lineAlpha = 1;
    let tx = 0;
    let ty = 0;
    let sx = 1;
    let sy = 1;
    const stack = [];
    let path = null;
    const addPt = (x, y, r = 0) => {
      if (!path) path = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity, points: 0, arcs: 0 };
      if (r) path.arcs++;
      else path.points++;
      const X = tx + x * sx;
      const Y = ty + y * sy;
      const R = r * Math.max(Math.abs(sx), Math.abs(sy));
      path.x0 = Math.min(path.x0, X - R);
      path.y0 = Math.min(path.y0, Y - R);
      path.x1 = Math.max(path.x1, X + R);
      path.y1 = Math.max(path.y1, Y + R);
    };
    const close = (kind, alpha) => {
      // Many straight points and no arcs: an ellipse or a blob (fillEllipse, fillPoints), a shadow or a shape, not a panel.
      if (path && Number.isFinite(path.x0)) shapes.push({ kind, alpha, x: path.x0, y: path.y0, w: path.x1 - path.x0, h: path.y1 - path.y0, blob: path.arcs === 0 && path.points > 8 });
    };
    for (let i = 0; i < c.length; ) {
      const op = c[i];
      switch (op) {
        case 0: // ARC x y radius start end anticlockwise overshoot
          addPt(c[i + 1], c[i + 2], c[i + 3]);
          i += 8;
          break;
        case 1: // BEGIN_PATH
          path = null;
          i += 1;
          break;
        case 2: // CLOSE_PATH
          i += 1;
          break;
        case 3: // FILL_RECT x y w h
          shapes.push({ kind: 'fill', alpha: fillAlpha, x: tx + c[i + 1] * sx, y: ty + c[i + 2] * sy, w: c[i + 3] * sx, h: c[i + 4] * sy });
          i += 5;
          break;
        case 4: // LINE_TO
        case 5: // MOVE_TO
          addPt(c[i + 1], c[i + 2]);
          i += 3;
          break;
        case 6: // LINE_STYLE width color alpha
          lineAlpha = c[i + 3];
          i += 4;
          break;
        case 7: // FILL_STYLE color alpha
          fillAlpha = c[i + 2];
          i += 3;
          break;
        case 8: // FILL_PATH
          close('fill', fillAlpha);
          i += 1;
          break;
        case 9: // STROKE_PATH
          close('stroke', lineAlpha);
          i += 1;
          break;
        case 10: // FILL_TRIANGLE
        case 11: {
          // STROKE_TRIANGLE
          const xs = [c[i + 1], c[i + 3], c[i + 5]].map((x) => tx + x * sx);
          const ys = [c[i + 2], c[i + 4], c[i + 6]].map((y) => ty + y * sy);
          shapes.push({ kind: op === 10 ? 'fill' : 'stroke', alpha: op === 10 ? fillAlpha : lineAlpha, x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys), triangle: true });
          i += 7;
          break;
        }
        case 14: // SAVE
          stack.push([tx, ty, sx, sy]);
          i += 1;
          break;
        case 15: // RESTORE
          [tx, ty, sx, sy] = stack.pop() || [0, 0, 1, 1];
          i += 1;
          break;
        case 16: // TRANSLATE
          tx += c[i + 1] * sx;
          ty += c[i + 2] * sy;
          i += 3;
          break;
        case 17: // SCALE
          sx *= c[i + 1];
          sy *= c[i + 2];
          i += 3;
          break;
        case 18: // ROTATE (rare in this game; ignored)
          i += 2;
          break;
        case 21: // GRADIENT_FILL_STYLE 4 alphas, 4 colours
          fillAlpha = Math.max(c[i + 1], c[i + 2], c[i + 3], c[i + 4]);
          i += 9;
          break;
        case 22: // GRADIENT_LINE_STYLE width alpha 4 colours
          lineAlpha = c[i + 2];
          i += 7;
          break;
        default:
          // An op this probe does not know: stop rather than misread the rest.
          i = c.length;
      }
    }
    return shapes;
  }

  /** Alpha through the parent chain. */
  function alphaOf(go) {
    let a = 1;
    for (let p = go; p; p = p.parentContainer) a *= p.alpha ?? 1;
    return a;
  }
  /** Does any parent container of `go` (or `go`) scroll with the camera (the home map's own art)? */
  function scrolls(go) {
    const G = g();
    const { sfx, sfy } = G.scrollFactorOf(go);
    return sfx !== 0 || sfy !== 0;
  }
  function hasMask(go) {
    for (let p = go; p; p = p.parentContainer) if (p.mask) return true;
    return false;
  }

  /** The running, visible scenes bottom up, as Phaser draws them. */
  function drawnScenes(game) {
    return game.scene.getScenes(true).filter((s) => s.sys.settings.visible !== false && s.sys.isVisible());
  }

  /** Whether a camera of the scene scrolls (the home map follows the guide). */
  function cameraScrolls(scene) {
    const cam = scene.cameras && scene.cameras.main;
    if (!cam) return false;
    const b = cam._bounds;
    return !!(cam.useBounds && b && (b.width > cam.width + 1 || b.height > cam.height + 1)) || Math.abs(cam.scrollX) > 1 || Math.abs(cam.scrollY) > 1;
  }

  /**
   * Everything drawn now, in draw order: { kind: text|panel|picture, go, scene, box (design), order, ... }.
   * `order` grows with draw order across scenes (scene index, then the depth-sorted list, containers in order).
   */
  function collect(game) {
    const G = g();
    const out = [];
    // Every object's place in the draw order, drawn or not (a tap zone is not drawn, but a card drawn later covers it).
    out.orders = new Map();
    let order = 0;
    drawnScenes(game).forEach((scene, si) => {
      const key = scene.sys.settings.key;
      const camScrolls = cameraScrolls(scene);
      const walk = (list, depth) => {
        const sorted = depth === 0 ? list.slice().sort((a, b) => (a.depth || 0) - (b.depth || 0)) : list;
        for (const go of sorted) {
          order++;
          out.orders.set(G.idOf(go), si * 1e6 + order);
          if (go.visible === false || (go.alpha ?? 1) < 0.05) continue;
          const a = alphaOf(go);
          if (a < 0.05) continue;
          const base = { go, scene: key, sceneIndex: si, order: si * 1e6 + order, alpha: a, name: go.name || '', world: camScrolls && scrolls(go), masked: hasMask(go) };
          if (go.type === 'Container') {
            if (go.list) walk(go.list, depth + 1);
            continue;
          }
          if (go.type === 'Text' && go.text && String(go.text).trim()) {
            const pb = G.pageBox(game, scene, go);
            if (!pb) continue;
            out.push({ ...base, kind: 'text', text: String(go.text).replace(/\s+/g, ' ').trim().slice(0, 60), box: pageToDesign(game, pb), originX: go.originX, originY: go.originY, align: go.style && go.style.align, wrapWidth: go.style && go.style.wordWrapWidth, fixedWidth: go.style && go.style.fixedWidth, fixedHeight: go.style && go.style.fixedHeight, measured: textWidth(go) });
            continue;
          }
          if (go.type === 'Graphics') {
            const shapes = graphicsShapes(go);
            shapes.forEach((s, i) => {
              if (s.w < 2 || s.h < 2) return;
              const box = localToDesign(game, scene, go, s.x, s.y, s.x + s.w, s.y + s.h);
              if (!box) return;
              out.push({ ...base, order: base.order + i / 1000, kind: s.blob ? 'picture' : 'panel', shape: s.kind, triangle: !!s.triangle, opaque: s.kind === 'fill' && s.alpha * a >= 0.9, fillAlpha: s.alpha * a, box, graphics: G.idOf(go), shapeIndex: i });
            });
            continue;
          }
          if (go.type === 'Rectangle' || go.type === 'Arc' || go.type === 'Ellipse' || go.type === 'NineSlice' || go.type === 'Image' || go.type === 'Sprite') {
            const pb = G.pageBox(game, scene, go);
            if (!pb) continue;
            const box = pageToDesign(game, pb);
            const tex = G.texOf(go);
            const words = `${tex} ${go.name || ''}`;
            // A sticker cut from a sheet of stickers (play.sheet.*) is a picture, not a panel.
            const shape = go.type === 'Rectangle' || go.type === 'Arc' || go.type === 'Ellipse';
            const isPanel = shape ? go.isFilled && (go.fillAlpha ?? 1) * a >= 0.3 : go.type === 'NineSlice' || (PANEL_WORDS.test(words) && !/sticker|\.sheet\./i.test(words));
            const opaque = shape ? go.isFilled && (go.fillAlpha ?? 1) * a >= 0.9 : isPanel && a >= 0.9;
            out.push({ ...base, kind: isPanel ? 'panel' : 'picture', texture: tex, opaque, fillAlpha: shape ? (go.fillAlpha ?? 1) * a : a, box, tappableArt: TAPPABLE.test(words), round: go.type === 'Arc' || go.type === 'Ellipse' });
          }
        }
      };
      walk(scene.children.list, 0);
    });
    return out;
  }

  /** The widest line of a Text as drawn, without padding (to compare with its fixed or wrap width). */
  function textWidth(go) {
    try {
      const ctx = go.context;
      if (!ctx || !go.getWrappedText) return null;
      ctx.save();
      ctx.font = go.style._font || ctx.font;
      const lines = go.getWrappedText(go.text);
      const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
      ctx.restore();
      return widest;
    } catch {
      return null;
    }
  }

  /** What is drawn over `it` and hides it: an opaque panel drawn later that covers most of it, or a dim layer of a scene above. */
  function hidden(it, all, dims) {
    for (const d of dims) if (d !== it && d.order > it.order) return 'under a dimmed backdrop';
    for (const p of all) {
      if (p.kind !== 'panel' || !p.opaque || p.order <= it.order || p.go === it.go) continue;
      // A tappable thing is hidden by something much bigger drawn over it (a card), not by its own plate drawn after it.
      if (it.kind === 'thing' && area(p.box) < area(it.box) * 2) continue;
      if (inter(p.box, it.box) >= area(it.box) * 0.85) return `under ${p.scene}:${p.name || p.texture || 'a panel'}`;
    }
    return null;
  }

  /** The panel the item sits on: the last one drawn before it in its scene under point `pt`, and bigger than it. */
  function panelUnder(it, panels, pt) {
    let best = null;
    for (const p of panels) {
      if (p.scene !== it.scene || p.order >= it.order || p.go === it.go) continue;
      if (p.shape === 'stroke' || p.triangle || p.fillAlpha < 0.3) continue;
      if (!contains(p.box, pt)) continue;
      if (area(p.box) <= area(it.box) * 1.15 || p.box.h < it.box.h * 0.8) continue;
      if (area(p.box) > W * H * 0.97) continue;
      if (!best || p.order > best.order) best = p;
    }
    return best;
  }

  function label(it) {
    if (!it) return '';
    if (it.kind === 'text') return `"${it.text}"`;
    return `${it.scene}:${it.name || it.texture || it.type || it.kind}`;
  }

  // ---- the Phaser checks ---------------------------------------------------------------------------------
  function measurePhaser(game, opts) {
    const findings = [];
    const all = collect(game);
    const listing = w.__tapProbe.list();
    const targets = (listing.targets || [])
      // A zone with no name and no handler only stops taps reaching the map under it (the band under the top bar).
      .filter((t) => t.box && !(t.type === 'Zone' && !t.name && t.listeners === 0))
      .map((t) => ({ ...t, kind: 'thing', box: pageToDesign(game, t.box), sceneIndex: drawnScenes(game).findIndex((s) => s.sys.settings.key === t.scene) }));
    // Where each target is drawn: its picture's order if the tap probe matched one, else after its scene's art.
    // A whole-screen catcher (a backdrop that puts a sheet away) is measured against the game, not the window.
    for (let i = targets.length - 1; i >= 0; i--) if (area(targets[i].box) >= W * H * 0.6) targets.splice(i, 1);
    const byId = new Map();
    for (const it of all) byId.set(g().idOf(it.go), it);
    for (const t of targets) {
      const own = byId.get(t.id) || (t.picture && byId.get(t.picture.id));
      t.order = own ? own.order : (all.orders.get(t.id) ?? t.sceneIndex * 1e6 + 9e5);
      t.go = null;
      t.world = !t.fixed && t.scene === 'hub';
    }
    const isChrome = (t) => t.scene === 'ui' || (t.fixed && /walker-switch|path-lantern/.test(t.name));
    const chrome = targets.filter(isChrome);
    const panels = all.filter((x) => x.kind === 'panel');
    const texts = all.filter((x) => x.kind === 'text');
    // Pictures that can be an icon beside a label: an image (not a drawn blob), and not a demo's pointing hand,
    // which moves about over the cards.
    const pictures = all.filter((x) => x.kind === 'picture' && !x.world && x.texture && !/(^|[^a-z])(hand|pointer|finger|cursor)([^a-z]|$)/i.test(x.texture));
    const art = all.filter((x) => x.kind === 'picture' && x.tappableArt && area(x.box) >= 24 * 24);
    // Dim layers: a wide, see-through fill (a game's or a sheet's backdrop), dimming what is under it.
    const dims = panels.filter((p) => area(p.box) >= W * H * 0.6 && p.fillAlpha >= 0.3 && p.fillAlpha < 0.9);
    // Opaque full-screen fills hide whole scenes under them.
    const visible = (it) => !hidden(it, all, dims);
    // A thing a tap at its middle does not reach, that it cannot be reached anywhere, and that a whole-screen catcher
    // takes instead (a tutorial's card over the game, a sheet's backdrop): covered by something modal.
    const modal = (t) => !!t.receiver && !t.receiver.same && t.receiver.catchAll && t.selfSpot === false;
    const vis = {
      texts: texts.filter(visible),
      panels: panels.filter(visible),
      art: art.filter(visible),
      targets: targets.filter((t) => isChrome(t) || (visible(t) && !modal(t))),
    };
    const add = (kind, about, note, extra = {}) => {
      const items = about.filter(Boolean);
      findings.push({
        kind,
        where: 'canvas',
        scene: items[0]?.scene ?? '',
        about: items.map(label),
        note,
        home: items.some((x) => x.world),
        boxes: items.map((x) => round(designToPage(game, x.box))),
        design: items.map((x) => round(x.box)),
        ...extra,
      });
    };

    // Off-centre: text, buttons and panels close to their panel's middle but not on it.
    const near = (d, lo, hi) => Math.abs(d) > lo && Math.abs(d) <= hi;
    for (const t of vis.texts) {
      if (t.world) continue;
      const p = panelUnder(t, vis.panels, { x: cx(t.box), y: cy(t.box) });
      t.panel = p;
      if (!p) continue;
      // A picture right beside the words in the panel (an icon before a label) is centred with them, as one group.
      // (Beside it, not on it: a hand pointing at the word is not an icon.)
      const icons = pictures.filter((q) => q.scene === t.scene && containsBox(p.box, q.box, 2) && q.box.h <= p.box.h * 0.9 && inter(q.box, t.box) === 0 && Math.abs(cy(q.box) - cy(t.box)) <= t.box.h / 2 && Math.min(Math.abs(q.box.x + q.box.w - t.box.x), Math.abs(t.box.x + t.box.w - q.box.x)) <= 24);
      const group = icons.reduce((b, q) => union(b, q.box), t.box);
      const dx = cx(group) - cx(p.box);
      const dy = cy(t.box) - cy(p.box);
      const centredText = t.originX === 0.5 || t.align === 'center';
      // A glyph much narrower than its panel (a "+" in an equation's strip, a stroke's number on the mat) is placed
      // by what it labels, not centred on the panel.
      if (centredText && near(dx, opts.tolerance, 24) && t.box.w < p.box.w * 0.92 && group.w >= p.box.w * 0.12) add('off-centre', [t, p], `text ${Math.round(dx)} px ${dx > 0 ? 'right' : 'left'} of its panel's middle`, { dx: Math.round(dx) });
      const alone = !vis.texts.some((o) => o !== t && !o.world && contains(p.box, { x: cx(o.box), y: cy(o.box) }));
      if (alone && p.box.h <= 140 && t.box.h >= p.box.h * 0.25 && near(dy, opts.tolerance, 16) && Math.abs(dx) <= p.box.w / 2) add('off-centre', [t, p], `label ${Math.round(dy)} px ${dy > 0 ? 'below' : 'above'} its panel's middle`, { dy: Math.round(dy) });
      // Text past its panel's edge.
      const o = past(p.box, t.box);
      const worst = Math.max(o.left, o.right, o.top, o.bottom);
      if (worst > 2) {
        const side = Object.entries(o).sort((a, b) => b[1] - a[1])[0][0];
        add('text-overflow', [t, p], `text reaches ${Math.round(worst)} px past its panel's ${side} edge`);
      }
    }
    for (const t of vis.texts) {
      if (t.world) continue;
      if (t.fixedWidth > 0 && t.measured && t.measured > t.fixedWidth + 1) add('text-clipped', [t], `text is ${Math.round(t.measured)} px wide in a ${t.fixedWidth} px box: it is cut off`);
      else if (t.wrapWidth > 0 && t.measured && t.measured > t.wrapWidth + 2) add('text-clipped', [t], `a word is ${Math.round(t.measured)} px wide, past its ${Math.round(t.wrapWidth)} px wrap`);
    }
    for (const p of vis.panels) {
      if (p.world || p.shape === 'stroke' || p.triangle || p.fillAlpha < 0.5 || area(p.box) < 40 * 30) continue;
      const parent = panelUnder(p, vis.panels, { x: cx(p.box), y: cy(p.box) });
      if (parent && containsBox(parent.box, p.box, 2) && p.box.w < parent.box.w * 0.96) {
        const dx = cx(p.box) - cx(parent.box);
        // A shadow or a face is the same shape a few px off: not a panel of its own.
        const twin = Math.abs(p.box.w - parent.box.w) <= 8 && Math.abs(p.box.h - parent.box.h) <= 8;
        if (!twin && near(dx, opts.tolerance, 24) && p.box.w >= parent.box.w * 0.3) add('off-centre', [p, parent], `panel ${Math.round(dx)} px ${dx > 0 ? 'right' : 'left'} of its parent's middle`, { dx: Math.round(dx) });
      }
      // A sheet (wide panel) near the screen's middle but not on it.
      if (!parent && p.box.w >= W * 0.4 && p.box.w < W * 0.99) {
        const dx = cx(p.box) - W / 2;
        if (near(dx, opts.tolerance, 60)) add('off-centre', [p], `sheet ${Math.round(dx)} px ${dx > 0 ? 'right' : 'left'} of the screen's middle`, { dx: Math.round(dx) });
      }
    }
    for (const t of vis.targets) {
      if (t.world || isChrome(t)) continue;
      const p = panelUnder(t, vis.panels, { x: cx(t.box), y: cy(t.box) });
      if (!p || !containsBox(p.box, t.box, 2) || t.box.w >= p.box.w * 0.9) continue;
      const dx = cx(t.box) - cx(p.box);
      if (near(dx, opts.tolerance, 24) && t.box.w >= p.box.w * 0.3) add('off-centre', [t, p], `button ${Math.round(dx)} px ${dx > 0 ? 'right' : 'left'} of its panel's middle`, { dx: Math.round(dx) });
    }

    // Rows of like buttons: even gaps, centred on their panel.
    const rowsSeen = new Set();
    const cands = vis.targets.filter((t) => !t.world && !isChrome(t) && Math.min(t.box.w, t.box.h) >= 30);
    for (const a of cands) {
      if (rowsSeen.has(a)) continue;
      const row = cands.filter((b) => b.scene === a.scene && Math.abs(cy(b.box) - cy(a.box)) <= 4 && Math.abs(b.box.h - a.box.h) <= a.box.h * 0.25 && Math.abs(b.box.w - a.box.w) <= Math.max(a.box.w, b.box.w) * 0.35);
      if (row.length < 2) continue;
      row.sort((x, y) => x.box.x - y.box.x);
      // Only a row that does not overlap itself (a grid's cells, not stacked things).
      if (row.some((b, i) => i && b.box.x < row[i - 1].box.x + row[i - 1].box.w - 2)) continue;
      row.forEach((b) => rowsSeen.add(b));
      const gaps = row.slice(1).map((b, i) => b.box.x - (row[i].box.x + row[i].box.w));
      // A gap as wide as a button is a hole where one sits off the row (the open tab is raised): not a spacing.
      const widths = row.map((b) => b.box.w).sort((x, y) => x - y);
      const hole = widths[Math.floor(widths.length / 2)] * 0.6;
      const even = gaps.filter((x) => x < hole);
      // Gaps far apart (19 and 154) are things scattered at random that line up, not a row with a spacing slip.
      const spread = even.length >= 2 ? Math.max(...even) - Math.min(...even) : 0;
      const median = even.slice().sort((x, y) => x - y)[Math.floor(even.length / 2)] ?? 0;
      // Only the first or the last gap off, the rest even: a lead or end item set apart on purpose (the guide before the
      // Easy / Hard stars), not a slip.
      const inner = even.slice(1, -1);
      const apart = even.length >= 3 && Math.max(...inner) - Math.min(...inner) <= opts.tolerance && (Math.abs(even[0] - median) > opts.tolerance) !== (Math.abs(even[even.length - 1] - median) > opts.tolerance);
      if (row.length >= 3 && even.length >= 2 && !apart && spread > opts.tolerance && spread <= Math.max(16, median * 0.5)) add('uneven-gaps', row, `gaps of ${gaps.map(Math.round).join(', ')} px between buttons in one row`, { gaps: gaps.map(Math.round) });
      const span = { x: row[0].box.x, y: Math.min(...row.map((b) => b.box.y)), w: row[row.length - 1].box.x + row[row.length - 1].box.w - row[0].box.x, h: Math.max(...row.map((b) => b.box.h)) };
      let p = null;
      for (const q of vis.panels) {
        if (q.scene !== a.scene || q.shape === 'stroke' || q.fillAlpha < 0.5 || !containsBox(q.box, span, 2) || area(q.box) > W * H * 0.97) continue;
        if (!p || area(q.box) < area(p.box)) p = q;
      }
      // Only a deliberate row is meant to be centred: evenly spaced (things scattered at random line up too), or a close pair.
      const deliberate = row.length >= 3 ? even.length === gaps.length && Math.max(...gaps) - Math.min(...gaps) <= opts.tolerance : gaps[0] <= Math.min(...row.map((b) => b.box.w)) * 0.5;
      if (p && deliberate && span.w < p.box.w * 0.95) {
        const dx = cx(span) - cx(p.box);
        if (near(dx, opts.tolerance, 40)) add('row-off-centre', [...row, p], `a row of ${row.length} buttons sits ${Math.round(dx)} px ${dx > 0 ? 'right' : 'left'} of its panel's middle`, { dx: Math.round(dx) });
      }
    }

    // Text on text.
    for (let i = 0; i < vis.texts.length; i++) {
      for (let j = i + 1; j < vis.texts.length; j++) {
        const a = vis.texts[i];
        const b = vis.texts[j];
        const ov = inter(a.box, b.box);
        if (ov < 60 || ov < Math.min(area(a.box), area(b.box)) * 0.15) continue;
        // A drop shadow or an outline is the same words a few px off.
        if (a.text === b.text && Math.abs(a.box.x - b.box.x) <= 6 && Math.abs(a.box.y - b.box.y) <= 6) continue;
        // Where they meet, an opaque panel drawn between them covers the lower one (a card over a game's numbers).
        const meet = overlapBox(a.box, b.box);
        const [lo, hi] = a.order < b.order ? [a, b] : [b, a];
        if (panels.some((p) => p.opaque && p.order > lo.order && p.order < hi.order && containsBox(p.box, meet, 1))) continue;
        add('text-overlap', [a, b], `texts overlap by ${Math.round(ov)} px²`);
      }
    }

    // Off the screen: tappable things, text, and pictures a child taps (the home map's own art scrolls, so not it).
    const offBy = (b) => Math.max(-b.x, -b.y, b.x + b.w - W, b.y + b.h - H);
    for (const it of [...vis.targets, ...vis.texts, ...vis.art]) {
      if (it.world || it.masked) continue;
      const by = offBy(it.box);
      if (by > 2) add('off-screen', [it], `${Math.round(by)} px off the screen`);
    }

    // Under the top bar's buttons, the medallion or the lantern (or over them).
    for (const it of [...vis.targets, ...vis.texts, ...vis.art]) {
      if (it.world || (it.kind === 'thing' && isChrome(it)) || it.scene === 'ui') continue;
      for (const c of chrome) {
        if (it.kind === 'thing' && it.id === c.id) continue;
        const ov = inter(it.box, c.box);
        if (ov < 200 || ov < area(it.box) * 0.1) continue;
        const onTop = it.order > c.order && it.sceneIndex >= c.sceneIndex;
        add('under-chrome', [it, c], `${Math.round((ov / area(it.box)) * 100)}% of it is ${onTop ? 'over' : 'under'} ${c.name || c.texture || 'a top bar button'}`);
      }
    }

    // Tappable things on top of each other (not the chrome: that is under-chrome).
    // Parts of one thing: the same object or picture, or one game's sign, star and skill label (a tap on the
    // label or the star goes to the sign under the finger, so they overlap on purpose).
    const stem = (n) => (n || '').replace(/^(star|activity|skill-label|label|sign|hear|game)-/, '');
    const rel = (a, b) => a.id === b.id || (a.picture && b.picture && a.picture.id === b.picture.id) || (!!stem(a.name) && stem(a.name) !== a.name && stem(a.name) === stem(b.name));
    const plain = vis.targets.filter((t) => !isChrome(t));
    for (let i = 0; i < plain.length; i++) {
      for (let j = i + 1; j < plain.length; j++) {
        const a = plain[i];
        const b = plain[j];
        // Two home map things that overlap are listed too (marked home: the founder arranges those). A game's star and
        // skill label pass a tap to the sign under the finger (t-017), so they do not take ground from a neighbour.
        if (a.scene !== b.scene || rel(a, b) || /^(star|skill-label)-/.test(a.name) || /^(star|skill-label)-/.test(b.name)) continue;
        const ov = inter(a.box, b.box);
        const small = Math.min(area(a.box), area(b.box));
        if (ov < 100 || ov < small * 0.1) continue;
        // One inside the other is a button on a card (the card answers around it): only a partial overlap counts.
        if (containsBox(a.box, b.box, 1) || containsBox(b.box, a.box, 1)) continue;
        add('hit-overlap', [a, b], `hit areas overlap by ${Math.round((ov / small) * 100)}% of the smaller`);
      }
    }

    // Sibling panels of about one size that overlap (cards in a grid, buttons in a row).
    const solid = vis.panels.filter((p) => !p.world && p.shape === 'fill' && !p.triangle && p.fillAlpha >= 0.5 && area(p.box) >= 40 * 30 && area(p.box) < W * H * 0.6);
    for (let i = 0; i < solid.length; i++) {
      for (let j = i + 1; j < solid.length; j++) {
        const a = solid[i];
        const b = solid[j];
        if (a.scene !== b.scene || a.go === b.go || a.go.parentContainer !== b.go.parentContainer) continue;
        const ra = area(a.box) / area(b.box);
        if (ra > 2.5 || ra < 0.4) continue;
        const ov = inter(a.box, b.box);
        const small = Math.min(area(a.box), area(b.box));
        if (ov < small * 0.05 || ov > small * 0.9) continue;
        if (Math.abs(a.box.w - b.box.w) <= 8 && Math.abs(a.box.h - b.box.h) <= 8 && Math.abs(a.box.x - b.box.x) <= 10 && Math.abs(a.box.y - b.box.y) <= 10) continue;
        add('panel-overlap', [a, b], `panels overlap by ${Math.round((ov / small) * 100)}% of the smaller`);
      }
    }

    return {
      findings,
      counts: { texts: vis.texts.length, panels: vis.panels.length, things: vis.targets.length, art: vis.art.length, hiddenTexts: texts.length - vis.texts.length },
      chrome: chrome.map((c) => ({ name: c.name || c.texture, box: round(designToPage(game, c.box)) })),
    };
  }

  // ---- the DOM checks ------------------------------------------------------------------------------------
  function shown(el) {
    for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
      if (e.hidden) return false;
      // The content of a closed <details> keeps a box but is not drawn (only its summary is).
      if (e !== el && e.tagName === 'DETAILS' && !e.open && !el.closest('summary')) return false;
      const cs = getComputedStyle(e);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.05) return false;
      if (cs.clip && cs.clip !== 'auto' && /rect\(0(px)?,? 0(px)?/.test(cs.clip)) return false;
      if (cs.clipPath && /inset\(50%|circle\(0/.test(cs.clipPath)) return false;
    }
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1;
  }
  const rectOf = (el) => {
    const r = el.getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  };
  const nameOf = (el) => {
    const id = el.id ? `#${el.id}` : '';
    const cls = typeof el.className === 'string' && el.className.trim() ? `.${el.className.trim().split(/\s+/).slice(0, 2).join('.')}` : '';
    const txt = (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 30);
    return `${el.tagName.toLowerCase()}${id}${cls}${txt ? ` "${txt}"` : ''}`;
  };
  /** A screen-reader-only mirror of a canvas button (src/ui/a11yMirrors.ts): not drawn, so not looked at. */
  const isMirror = (el) => !!el.closest('#a11y-mirrors, .sr-only');
  const ownText = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
  const interactive = (el) => el.matches('button, a[href], input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab], [role=switch], [role=checkbox]');
  const scrollerOf = (el) => {
    for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (/(auto|scroll)/.test(cs.overflowY + cs.overflowX)) return e;
    }
    return null;
  };
  /** The nearest ancestor that is drawn as a box (a background, a border or a shadow): what text sits on. */
  const boxOf = (el) => {
    for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) {
      const cs = getComputedStyle(e);
      const bg = cs.backgroundColor && !/rgba\(0, 0, 0, 0\)|transparent/.test(cs.backgroundColor);
      if (bg || parseFloat(cs.borderTopWidth) > 0 || cs.boxShadow !== 'none' || cs.backgroundImage !== 'none') return e;
    }
    return null;
  };

  function measureDom(game, opts, chromeBoxes) {
    const findings = [];
    const vw = innerWidth;
    const vh = innerHeight;
    const add = (kind, els, note, extra = {}) =>
      findings.push({ kind, where: 'dom', scene: 'dom', about: els.map(nameOf), note, home: false, boxes: els.map((e) => round(rectOf(e))), ...extra });
    const gameEl = document.getElementById('game');
    const canvas = gameEl && gameEl.querySelector('canvas');
    const els = [...document.body.querySelectorAll('*')].filter((el) => el !== canvas && el !== gameEl && el.id !== 'a11y-captions' && !['SCRIPT', 'STYLE', 'LINK', 'META', 'TEMPLATE', 'NOSCRIPT'].includes(el.tagName) && !el.closest('svg:not(:root) *') && !isMirror(el) && shown(el));
    const de = document.documentElement;
    if (de.scrollWidth > vw + 1) findings.push({ kind: 'dom-h-scroll', where: 'dom', scene: 'dom', about: ['the page'], note: `the page is ${de.scrollWidth - vw} px wider than the window`, home: false, boxes: [{ x: 0, y: 0, w: vw, h: vh }] });
    // Overlay roots: fixed or absolute boxes outside the game (the grown-ups' card, today's path, the bars).
    const roots = els.filter((el) => {
      const cs = getComputedStyle(el);
      return cs.position === 'fixed' || el.getAttribute('role') === 'dialog' || /(^|\s)(p-card|fb-card|trail-card|lt-card|sheet|dialog|modal)(\s|$)/.test(String(el.className));
    });
    for (const el of roots) {
      const r = rectOf(el);
      if (r.w >= vw - 2 && r.h >= vh - 2) continue; // a full-window backdrop
      const ml = r.x;
      const mr = vw - (r.x + r.w);
      const dialogish = el.getAttribute('role') === 'dialog' || /card|sheet|dialog|modal/.test(String(el.className)) || el.id === 'update-bar';
      // Off the middle by half the difference of its margins.
      if (Math.min(ml, mr) > 24 && (Math.abs(ml - mr) / 2 <= Math.max(40, vw * 0.06) || dialogish) && Math.abs(ml - mr) / 2 > opts.tolerance) add('dom-off-centre', [el], `${Math.round((ml - mr) / 2)} px ${ml > mr ? 'right' : 'left'} of the window's middle`);
      const mt = r.y;
      const mb = vh - (r.y + r.h);
      if (dialogish && Math.min(mt, mb) > 8 && Math.abs(mt - mb) / 2 > opts.tolerance && Math.abs(mt - mb) / 2 <= 40) add('dom-off-centre', [el], `${Math.round((mt - mb) / 2)} px ${mt > mb ? 'below' : 'above'} the window's middle`);
    }
    for (const el of els) {
      const cs = getComputedStyle(el);
      const r = rectOf(el);
      // Cut off, or a scrollbar.
      const ox = cs.overflowX;
      const oy = cs.overflowY;
      if (el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0) {
        if (/(hidden|clip)/.test(ox) && cs.textOverflow !== 'ellipsis') add('dom-overflow', [el], `content ${el.scrollWidth - el.clientWidth} px wider than its box is cut off`);
        else if (/(auto|scroll)/.test(ox)) add('dom-h-scroll', [el], `scrolls sideways (${el.scrollWidth - el.clientWidth} px)`);
        else if (cs.textOverflow === 'ellipsis') add('dom-overflow', [el], 'text is cut short with …');
      }
      if (el.scrollHeight > el.clientHeight + 1 && el.clientHeight > 0) {
        if (/(hidden|clip)/.test(oy) && cs.webkitLineClamp && cs.webkitLineClamp !== 'none') add('dom-overflow', [el], `text is cut after ${cs.webkitLineClamp} lines`);
        else if (/(hidden|clip)/.test(oy)) add('dom-overflow', [el], `content ${el.scrollHeight - el.clientHeight} px taller than its box is cut off`);
        else if (/(auto|scroll)/.test(oy)) add('dom-scroll', [el], `scrolls up and down (${el.scrollHeight - el.clientHeight} px more)`, { info: true });
      }
      const inScroller = scrollerOf(el);
      // Off the window.
      if ((interactive(el) || ownText(el)) && !inScroller) {
        const by = Math.max(-r.x, -r.y, r.x + r.w - vw, r.y + r.h - vh);
        if (by > 2) add('dom-off-screen', [el], `${Math.round(by)} px outside the window`);
      }
      // Text or a button past the box it sits on.
      if ((ownText(el) || interactive(el)) && !el.matches('summary')) {
        const host = boxOf(el);
        if (host && host !== el) {
          const hs = getComputedStyle(host);
          const hr = rectOf(host);
          const o = past(hr, r);
          const worst = Math.max(o.left, o.right, o.top, o.bottom);
          if (worst > 2 && !/(auto|scroll)/.test(hs.overflowX + hs.overflowY) && cs.position !== 'absolute' && cs.position !== 'fixed') add('dom-overflow', [el, host], `reaches ${Math.round(worst)} px past its box`);
        }
      }
      // A target a finger can miss.
      if (interactive(el) && !el.disabled) {
        const side = Math.min(r.w, r.h);
        if (side < 44) add('dom-small', [el], `${Math.round(r.w)} x ${Math.round(r.h)} px; a finger needs 44`);
      }
    }
    // Text on text.
    const leaves = els.filter((el) => ownText(el) && !scrollerOf(el));
    for (let i = 0; i < leaves.length; i++) {
      for (let j = i + 1; j < leaves.length; j++) {
        const a = leaves[i];
        const b = leaves[j];
        if (a.contains(b) || b.contains(a)) continue;
        const ra = rectOf(a);
        const rb = rectOf(b);
        const ov = inter(ra, rb);
        if (ov >= 60 && ov >= Math.min(area(ra), area(rb)) * 0.15) add('dom-text-overlap', [a, b], `texts overlap by ${Math.round(ov)} px²`);
      }
    }
    // A bar or bubble over the top bar's buttons (a modal card over everything is meant to cover them).
    const modal = roots.some((el) => {
      const r = rectOf(el);
      return area(r) >= vw * vh * 0.35;
    });
    if (!modal) {
      for (const el of els.filter((e) => interactive(e) || ownText(e))) {
        const r = rectOf(el);
        for (const c of chromeBoxes) {
          const ov = inter(r, c.box);
          if (ov >= 200 && ov >= area(r) * 0.1) add('dom-under-chrome', [el], `${Math.round((ov / area(r)) * 100)}% of it is over ${c.name}`, { chrome: c.name });
        }
      }
    }
    return { findings, counts: { elements: els.length, roots: roots.length } };
  }

  /** A page overlay that covers the game (the grown-ups area's backdrop, today's path): the game under it is not looked at. */
  function domCover(r) {
    const gameEl = document.getElementById('game');
    for (const el of document.body.querySelectorAll('*')) {
      if (el.tagName === 'CANVAS' || el === gameEl || el.id === 'a11y-mirrors' || el.id === 'a11y-captions') continue;
      const cs = getComputedStyle(el);
      if (cs.position !== 'fixed' || !shown(el)) continue;
      const b = el.getBoundingClientRect();
      const covers = Math.max(0, Math.min(b.right, r.right) - Math.max(b.left, r.left)) * Math.max(0, Math.min(b.bottom, r.bottom) - Math.max(b.top, r.top));
      const painted = cs.backgroundColor && !/rgba\(0, 0, 0, 0\)|transparent/.test(cs.backgroundColor);
      if (painted && covers >= r.width * r.height * 0.9) return el.id ? `#${el.id}` : el.className || el.tagName;
    }
    return null;
  }

  function measure(o) {
    const opts = Object.assign({ tolerance: 4 }, o || {});
    const game = w.__klaGame;
    const out = { findings: [], counts: {}, canvas: null };
    let chromeBoxes = [];
    if (game && g()) {
      const r = canvasRect(game);
      out.canvas = { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), scale: Math.round((r.width / W) * 1000) / 1000 };
      if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) out.findings.push({ kind: 'off-screen', where: 'canvas', scene: '', about: ['the game canvas'], note: 'the game is bigger than the window', home: false, boxes: [round({ x: r.left, y: r.top, w: r.width, h: r.height })] });
      const cover = domCover(r);
      if (cover) out.counts = { canvasCoveredBy: cover };
      else {
        const p = measurePhaser(game, opts);
        out.findings.push(...p.findings);
        out.counts = { ...p.counts };
        chromeBoxes = p.chrome;
      }
    }
    const d = measureDom(game, opts, chromeBoxes);
    out.findings.push(...d.findings);
    out.counts = { ...out.counts, ...d.counts };
    return out;
  }

  w.__layoutProbe = { measure };
}
