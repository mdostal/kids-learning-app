/**
 * Hybrid Layered 2.5D ISO + On-Demand 3D Cinematic Village Fly-In (Lantern Hollow).
 *
 * How the hybrid architecture works:
 * - Everyday gameplay runs on the fast, rock-solid 2.5D Phaser isometric diorama
 *   (60 fps on every tablet, tiny memory footprint, 100% WebGL + Canvas parity).
 * - In `Rich` quality mode on WebGL-capable devices, tapping "3D Swoop" (or opening
 *   with `?swoop=1`) dynamically imports Three.js on demand, mounts a miniature 3D
 *   sculpted Lantern Hollow diorama (curved snow valley terrain textured with the
 *   actual village painting, 3D upright snowy pine canopy, 3D upright plushie Lantern,
 *   Wick & Nubbin waving in the plaza, glowing warm cottage halos, chimney smoke puffs,
 *   and 3D swirling snow), flies the perspective camera down from the pine ridge into
 *   the exact isometric hero angle, cross-fades seamlessly onto live 2.5D gameplay,
 *   and immediately disposes every GPU resource.
 * - In `Lite` mode (or on non-WebGL / low-RAM devices), Three.js is NEVER downloaded
 *   or initialized; instead, a zero-cost Phaser 2.5D camera crane-in runs cleanly.
 */
import type Phaser from 'phaser';
import { LANTERN_ASSET_ROOT } from '../../core/lantern/assets';
import { PLUSH_FRAME } from '../../core/lantern/plushSprites';
import type { QualityTier } from '../../core/lantern/quality';

export interface FlyInOptions {
  readonly tier: QualityTier;
  /** Current hero position in painting pixels so startup arrival gently favors the hero's spot. */
  readonly heroMapPt?: { readonly x: number; readonly y: number };
  /** When true (e.g. Replay Intro button), always showcase the 3D Ramble Hollow village swoop in Rich mode. */
  readonly forceVillage?: boolean;
  /** Optional plush variant for Nubbin during the 3D swoop (e.g. 'mittens'). */
  readonly nubbinVariant?: 'mittens' | 'winter' | null;
  /** Called right as the camera lands into the live 2.5D village so characters can cheer. */
  readonly onLand?: () => void;
  /** Called once the fly-in overlay is completely finished and cleaned up. */
  readonly onDone?: () => void;
}

export interface FlyInHandle {
  cancel(): void;
}

const TILE_W = 1376;
const TILE_H = 768;
const PLANE_W = 17.92;
const PLANE_D = 10.0;

/** Convert Lantern Hollow painting pixel coords (0..1376, 0..768) to 3D diorama world (x, z). */
function paintToWorld(px: number, py: number): { x: number; z: number } {
  const u = px / TILE_W;
  const v = py / TILE_H;
  return {
    x: (u - 0.5) * PLANE_W,
    z: (v - 0.5) * PLANE_D,
  };
}

/** Gentle snow-bowl elevation for the 3D terrain so ridges rise around the cozy plaza hollow. */
function valleyHeight(x: number, z: number): number {
  const plaza = paintToWorld(720, 560);
  const dx = (x - plaza.x) / 8.5;
  const dz = (z - plaza.z) / 5.5;
  const bowl = Math.min(1.5, (dx * dx + dz * dz) * 0.52);
  // Extra snowy ridge rise along the northern horizon behind the cottages
  const northRidge = z < -1.8 ? Math.pow((-1.8 - z) / 3.4, 1.6) * 0.95 : 0;
  return bowl + northRidge;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/** Zero-Three.js 2.5D fallback glide for `Lite` quality or Canvas-only devices. */
function runLiteGlide(scene: Phaser.Scene, opts: FlyInOptions): FlyInHandle {
  const cam = scene.cameras.main;
  const startZoom = cam.zoom;
  cam.setZoom(startZoom * 0.72);
  const tween = scene.tweens.add({
    targets: cam,
    zoom: startZoom,
    duration: 1550,
    ease: 'Cubic.easeOut',
    onComplete: () => {
      opts.onLand?.();
      opts.onDone?.();
    },
  });
  return {
    cancel() {
      tween.stop();
      cam.setZoom(startZoom);
      opts.onDone?.();
    },
  };
}

/** Create a soft warm radial sprite texture in memory for 3D cottage glows & snow halos. */
function makeGlowCanvas(inner: string, mid: string, outer: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0, inner);
    g.addColorStop(0.45, mid);
    g.addColorStop(1, outer);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  }
  return c;
}

/**
 * Launch the Hybrid Lantern Hollow Village Fly-In.
 * - `rich` tier: lazy-loads Three.js (`import('three')`), preloads every 3D texture
 *   before fading in, and flies a 3.5s 3D aerial swoop across Ramble Hollow.
 * - `lite` tier: runs the instant 2.5D Phaser camera glide with zero 3D overhead.
 */
export function startVillageFlyIn(scene: Phaser.Scene, opts: FlyInOptions): FlyInHandle {
  const heroPt = opts.heroMapPt ?? { x: 765, y: 500 };
  const inHomeTile = heroPt.x >= -80 && heroPt.x <= TILE_W + 80 && heroPt.y >= -80 && heroPt.y <= TILE_H + 80;
  if (opts.tier === 'lite' || (!opts.forceVillage && !inHomeTile) || typeof document === 'undefined') {
    return runLiteGlide(scene, opts);
  }

  let cancelled = false;
  let cleanupFn: (() => void) | null = null;

  const host = scene.game.canvas?.parentElement;
  if (!host) return runLiteGlide(scene, opts);

  void (async () => {
    let THREE: typeof import('three');
    try {
      THREE = await import('three');
    } catch {
      if (!cancelled) runLiteGlide(scene, opts);
      return;
    }
    if (cancelled || !scene.sys.isActive()) return;

    // Mount a crisp temporary overlay wrapper aligned directly over the Phaser canvas
    const rect = scene.game.canvas.getBoundingClientRect();
    const wrapper = document.createElement('div');
    wrapper.setAttribute('data-flyin-3d', 'active');
    Object.assign(wrapper.style, {
      position: 'fixed',
      left: `${rect.left}px`,
      top: `${rect.top}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`,
      zIndex: '40',
      overflow: 'hidden',
      pointerEvents: 'auto',
      cursor: 'pointer',
      opacity: '0',
      transition: 'opacity 320ms ease-out',
      background: 'linear-gradient(180deg, #5d7cb8 0%, #9fc1e8 48%, #e4effa 100%)',
    });

    const badge = document.createElement('div');
    badge.textContent = 'Ramble Hollow · Tap to play';
    Object.assign(badge.style, {
      position: 'absolute',
      left: '50%',
      bottom: '22px',
      transform: 'translateX(-50%)',
      padding: '10px 20px',
      borderRadius: '999px',
      background: 'rgba(30, 42, 74, 0.78)',
      color: '#fff9ed',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '15px',
      fontWeight: '700',
      letterSpacing: '0.02em',
      boxShadow: '0 6px 20px rgba(14, 24, 52, 0.35)',
      pointerEvents: 'none',
      userSelect: 'none',
    });

    let renderer: import('three').WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch {
      if (!cancelled) runLiteGlide(scene, opts);
      return;
    }

    const w = Math.max(320, Math.round(rect.width));
    const h = Math.max(200, Math.round(rect.height));
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    Object.assign(renderer.domElement.style, { width: '100%', height: '100%', display: 'block' });

    wrapper.appendChild(renderer.domElement);
    wrapper.appendChild(badge);
    document.body.appendChild(wrapper);

    const threeScene = new THREE.Scene();
    threeScene.fog = new THREE.FogExp2(0xdceaf9, 0.024);

    const camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 80);

    const loader = new THREE.TextureLoader();
    const disposables: { dispose(): void }[] = [];
    const pendingLoads: Promise<unknown>[] = [];
    const loadTex = (path: string, srgb = true) => {
      let resolveLoad!: () => void;
      pendingLoads.push(new Promise<void>((res) => { resolveLoad = res; }));
      const tex = loader.load(
        path,
        () => resolveLoad(),
        undefined,
        () => resolveLoad(),
      );
      if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
      disposables.push(tex);
      return tex;
    };

    // 0. Seamless winter snow-skirt beneath the terrain so corners NEVER clip to empty void
    const skirtGeo = new THREE.PlaneGeometry(64, 48);
    skirtGeo.rotateX(-Math.PI / 2);
    const skirtMat = new THREE.MeshBasicMaterial({ color: 0xe3edf8 });
    const skirt = new THREE.Mesh(skirtGeo, skirtMat);
    skirt.position.set(0, -0.06, 0);
    threeScene.add(skirt);
    disposables.push(skirtGeo, skirtMat);

    // 1. Sculpted 3D snow valley terrain textured with the actual Ramble Hollow village painting
    const terrainGeo = new THREE.PlaneGeometry(PLANE_W, PLANE_D, 48, 32);
    terrainGeo.rotateX(-Math.PI / 2);
    const posAttr = terrainGeo.attributes.position!;
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      posAttr.setY(i, valleyHeight(x, z));
    }
    terrainGeo.computeVertexNormals();
    const mapTex = loadTex(`${LANTERN_ASSET_ROOT}worlds/winter-isometric-map.jpg`);
    const terrainMat = new THREE.MeshBasicMaterial({ map: mapTex });
    const terrain = new THREE.Mesh(terrainGeo, terrainMat);
    threeScene.add(terrain);
    disposables.push(terrainGeo, terrainMat);

    // 2. 3D Upright snowy pine trees (double-crossed planes for true volumetric 3D depth)
    const spruceTex = loadTex(`${LANTERN_ASSET_ROOT}village/tree-spruce.webp`);
    const firTex = loadTex(`${LANTERN_ASSET_ROOT}village/tree-fir.webp`);
    const spruceMat = new THREE.MeshBasicMaterial({ map: spruceTex, transparent: true, alphaTest: 0.25, side: THREE.DoubleSide });
    const firMat = new THREE.MeshBasicMaterial({ map: firTex, transparent: true, alphaTest: 0.25, side: THREE.DoubleSide });
    disposables.push(spruceMat, firMat);

    const treeSpecs: readonly { px: number; py: number; kind: 'spruce' | 'fir'; h: number }[] = [
      { px: 268, py: 475, kind: 'spruce', h: 2.35 },
      { px: 218, py: 545, kind: 'fir', h: 1.7 },
      { px: 520, py: 256, kind: 'fir', h: 1.55 },
      { px: 968, py: 288, kind: 'spruce', h: 2.25 },
      { px: 912, py: 318, kind: 'fir', h: 1.5 },
      { px: 318, py: 720, kind: 'spruce', h: 2.4 },
      { px: 1210, py: 538, kind: 'spruce', h: 2.3 },
      { px: 1185, py: 690, kind: 'fir', h: 1.75 },
      // Extra horizon ridge pines framing the aerial fly-in vista (clear of cottage roofs)
      { px: 140, py: 240, kind: 'spruce', h: 2.6 },
      { px: 380, py: 150, kind: 'spruce', h: 2.5 },
      { px: 905, py: 145, kind: 'fir', h: 2.0 },
      { px: 1135, py: 165, kind: 'spruce', h: 2.5 },
      { px: 1300, py: 310, kind: 'spruce', h: 2.4 },
      { px: 80, py: 660, kind: 'fir', h: 2.0 },
    ];
    for (const t of treeSpecs) {
      const p = paintToWorld(t.px, t.py);
      const y = valleyHeight(p.x, p.z);
      const ratio = t.kind === 'spruce' ? 200 / 320 : 197 / 250;
      const geo = new THREE.PlaneGeometry(t.h * ratio, t.h);
      const mat = t.kind === 'spruce' ? spruceMat : firMat;
      const group = new THREE.Group();
      const m1 = new THREE.Mesh(geo, mat);
      const m2 = new THREE.Mesh(geo, mat);
      m2.rotation.y = Math.PI / 2.2;
      group.add(m1, m2);
      group.position.set(p.x, y + t.h * 0.46, p.z);
      threeScene.add(group);
      disposables.push(geo);
    }

    // 3. 3D Upright Cohesive Plushie Cast waving in Ramble Hollow Plaza!
    const glowTex = new THREE.CanvasTexture(makeGlowCanvas('rgba(255,222,135,0.88)', 'rgba(255,196,96,0.34)', 'rgba(255,180,70,0)'));
    const shadeTex = new THREE.CanvasTexture(makeGlowCanvas('rgba(52,78,120,0.52)', 'rgba(52,78,120,0.22)', 'rgba(52,78,120,0)'));
    const smokeTex = new THREE.CanvasTexture(makeGlowCanvas('rgba(255,252,248,0.68)', 'rgba(226,236,248,0.28)', 'rgba(220,234,248,0)'));
    const flakeTex = new THREE.CanvasTexture(makeGlowCanvas('rgba(255,255,255,1)', 'rgba(242,248,255,0.85)', 'rgba(255,255,255,0)'));
    disposables.push(glowTex, shadeTex, smokeTex, flakeTex);

    const nubbinFile =
      opts.nubbinVariant === 'winter'
        ? 'plush/nubbin-winter.webp'
        : opts.nubbinVariant === 'mittens'
          ? 'plush/nubbin-mittens.webp'
          : 'plush/nubbin.webp';
    const clampedHeroPx = Math.max(360, Math.min(1020, heroPt.x));
    const clampedHeroPy = Math.max(340, Math.min(620, heroPt.y));

    const castActors: { sprite: import('three').Sprite; baseY: number; phase: number; amp: number }[] = [];
    const castSpecs: readonly { file: string; frame: number; px: number; py: number; h: number; glow: boolean; amp: number }[] = [
      { file: 'plush/lantern.webp', frame: PLUSH_FRAME.talk, px: clampedHeroPx, py: clampedHeroPy, h: 1.55, glow: true, amp: 0.08 },
      { file: nubbinFile, frame: PLUSH_FRAME.talk, px: 920, py: 615, h: 1.4, glow: false, amp: 0.1 },
      { file: 'plush/wick.webp', frame: PLUSH_FRAME.cheer, px: 540, py: 645, h: 1.46, glow: true, amp: 0.13 },
      { file: 'plush/bramble.webp', frame: PLUSH_FRAME.cheer, px: 515, py: 430, h: 1.32, glow: false, amp: 0.11 },
    ];
    for (let i = 0; i < castSpecs.length; i++) {
      const c = castSpecs[i]!;
      const p = paintToWorld(c.px, c.py);
      const y = valleyHeight(p.x, p.z);
      const tex = loadTex(`${LANTERN_ASSET_ROOT}${c.file}`);
      const col = c.frame % 4;
      const row = Math.floor(c.frame / 4);
      tex.repeat.set(0.25, 0.5);
      tex.offset.set(col * 0.25, 1 - (row + 1) * 0.5);
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, alphaTest: 0.1 });
      const sp = new THREE.Sprite(mat);
      sp.scale.set(c.h * (256 / 320), c.h, 1);
      const baseY = y + c.h * 0.48;
      sp.position.set(p.x, baseY, p.z);
      threeScene.add(sp);
      castActors.push({ sprite: sp, baseY, phase: i * 1.9, amp: c.amp });
      disposables.push(mat);

      // Soft snow contact shadow under each 3D plushie
      const sMat = new THREE.MeshBasicMaterial({ map: shadeTex, transparent: true, opacity: 0.72, depthWrite: false });
      const sGeo = new THREE.PlaneGeometry(1.25, 0.72);
      sGeo.rotateX(-Math.PI / 2);
      const shadow = new THREE.Mesh(sGeo, sMat);
      shadow.position.set(p.x + 0.08, y + 0.02, p.z + 0.04);
      threeScene.add(shadow);
      disposables.push(sGeo, sMat);

      if (c.glow) {
        const gMat = new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, opacity: 0.55, depthWrite: false });
        const gGeo = new THREE.PlaneGeometry(2.0, 1.35);
        gGeo.rotateX(-Math.PI / 2);
        const halo = new THREE.Mesh(gGeo, gMat);
        halo.position.set(p.x, y + 0.03, p.z);
        threeScene.add(halo);
        disposables.push(gGeo, gMat);
      }
    }

    // 4. Warm cottage doorway glow halos & drifting 3D chimney smoke puffs
    const smokePuffs: { sprite: import('three').Sprite; origin: { x: number; y: number; z: number }; offset: number }[] = [];
    const cottages = [
      { px: 385, py: 425, chimneyPx: 330, chimneyPy: 295 },
      { px: 715, py: 325, chimneyPx: 750, chimneyPy: 215 },
      { px: 1090, py: 445, chimneyPx: 1120, chimneyPy: 325 },
    ];
    for (const c of cottages) {
      const door = paintToWorld(c.px, c.py);
      const dy = valleyHeight(door.x, door.z);
      const dMat = new THREE.SpriteMaterial({ map: glowTex, transparent: true, opacity: 0.58, depthWrite: false });
      const dSp = new THREE.Sprite(dMat);
      dSp.scale.set(2.4, 1.5, 1);
      dSp.position.set(door.x, dy + 0.5, door.z);
      threeScene.add(dSp);
      disposables.push(dMat);

      const ch = paintToWorld(c.chimneyPx, c.chimneyPy);
      const cy = valleyHeight(ch.x, ch.z);
      for (let k = 0; k < 3; k++) {
        const sMat = new THREE.SpriteMaterial({ map: smokeTex, transparent: true, opacity: 0.42, depthWrite: false });
        const sSp = new THREE.Sprite(sMat);
        sSp.scale.set(0.75, 0.75, 1);
        threeScene.add(sSp);
        smokePuffs.push({ sprite: sSp, origin: { x: ch.x, y: cy + 1.35, z: ch.z }, offset: k / 3 });
        disposables.push(sMat);
      }
    }

    // 5. 3D swirling soft circular winter snowflakes drifting across the swooping lens
    const SNOW_COUNT = 260;
    const snowPositions = new Float32Array(SNOW_COUNT * 3);
    for (let i = 0; i < SNOW_COUNT; i++) {
      snowPositions[i * 3] = (Math.random() - 0.5) * 18;
      snowPositions[i * 3 + 1] = Math.random() * 8.5 + 0.4;
      snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 14 + 2;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));
    const snowMat = new THREE.PointsMaterial({
      map: flakeTex,
      color: 0xffffff,
      size: 0.24,
      transparent: true,
      alphaTest: 0.04,
      opacity: 0.9,
      depthWrite: false,
    });
    const snowPoints = new THREE.Points(snowGeo, snowMat);
    threeScene.add(snowPoints);
    disposables.push(snowGeo, snowMat);

    // Smooth scenic camera waypoints: high snowy pine vista -> sweeping low village bank -> isometric plaza landing
    const heroW = paintToWorld(clampedHeroPx, clampedHeroPy);
    const endX = Math.max(-1.2, Math.min(1.6, heroW.x * 0.45 + 0.38));
    const p0 = new THREE.Vector3(-5.2, 5.8, 9.2);
    const p1 = new THREE.Vector3(1.8, 3.6, 6.6);
    const p2 = new THREE.Vector3(endX, 4.45, 6.1);
    const lookStart = new THREE.Vector3(0.0, 0.2, 0.85);
    const lookEnd = new THREE.Vector3(endX, 0.15, 1.95);
    const curPos = new THREE.Vector3();
    const curLook = new THREE.Vector3();

    const DURATION_MS = 3500;
    const FADE_MS = 450;
    let raf = 0;
    let landed = false;
    let finishing = false;

    const cleanup = (): void => {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      for (const d of disposables) d.dispose();
      renderer.dispose();
      wrapper.remove();
      opts.onDone?.();
    };
    cleanupFn = cleanup;

    const finishEarly = (): void => {
      if (finishing) return;
      finishing = true;
      if (!landed) {
        landed = true;
        opts.onLand?.();
      }
      wrapper.style.transition = `opacity ${FADE_MS}ms ease-out`;
      wrapper.style.opacity = '0';
      window.setTimeout(() => {
        if (!cancelled) cleanup();
      }, FADE_MS + 30);
    };

    wrapper.addEventListener('pointerdown', finishEarly, { once: true });

    // Wait for all 3D textures to decode (up to 2.2s safety cap) BEFORE revealing & starting the swoop!
    await Promise.race([
      Promise.all(pendingLoads),
      new Promise<void>((res) => window.setTimeout(res, 2200)),
    ]);
    if (cancelled || !scene.sys.isActive()) {
      cleanup();
      return;
    }

    // Pre-render the exact opening frame before fading the overlay in so there is ZERO blank/black flash
    camera.position.copy(p0);
    camera.lookAt(lookStart);
    renderer.render(threeScene, camera);

    const startMs = performance.now();
    requestAnimationFrame(() => {
      if (!cancelled && !finishing) wrapper.style.opacity = '1';
    });

    const tick = (now: number): void => {
      if (cancelled) return;
      const elapsed = now - startMs;
      const rawT = Math.min(1, elapsed / DURATION_MS);
      const u = easeInOutCubic(rawT);

      // Quadratic Bezier camera sweep from p0 -> p1 -> p2
      const inv = 1 - u;
      curPos
        .set(0, 0, 0)
        .addScaledVector(p0, inv * inv)
        .addScaledVector(p1, 2 * inv * u)
        .addScaledVector(p2, u * u);
      curLook.lerpVectors(lookStart, lookEnd, u);
      camera.position.copy(curPos);
      camera.lookAt(curLook);

      // Animate waving/cheering plushies in the plaza
      const sec = elapsed / 1000;
      for (const a of castActors) {
        a.sprite.position.y = a.baseY + Math.abs(Math.sin(sec * 3.8 + a.phase)) * a.amp;
      }

      // Animate rising chimney smoke puffs
      for (const s of smokePuffs) {
        const phase = (sec * 0.32 + s.offset) % 1;
        s.sprite.position.set(
          s.origin.x + Math.sin(phase * Math.PI * 2) * 0.25 + phase * 0.4,
          s.origin.y + phase * 1.45,
          s.origin.z,
        );
        const sc = 0.55 + phase * 0.75;
        s.sprite.scale.set(sc, sc, 1);
        (s.sprite.material as import('three').SpriteMaterial).opacity = (1 - phase) * 0.42;
      }

      // Drift 3D snowflakes gently downward
      const arr = snowGeo.attributes.position!.array as Float32Array;
      for (let i = 0; i < SNOW_COUNT; i++) {
        let y = arr[i * 3 + 1]! - 0.028;
        if (y < 0.2) y = 8.6;
        arr[i * 3 + 1] = y;
        arr[i * 3] = arr[i * 3]! + Math.sin(sec * 0.9 + i) * 0.004;
      }
      snowGeo.attributes.position!.needsUpdate = true;

      renderer.render(threeScene, camera);

      if (rawT >= 0.86 && !finishing) {
        finishEarly();
      }
      if (!cancelled) {
        raf = requestAnimationFrame(tick);
      }
    };

    raf = requestAnimationFrame(tick);
  })();

  return {
    cancel() {
      cancelled = true;
      cleanupFn?.();
      cleanupFn = null;
    },
  };
}
