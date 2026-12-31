/**
 * The startup arrival over Ramble Hollow (docs/plan/arrival-clip-and-exit-moments.md §2–§4).
 *
 * - `3d` (Rich): a muted pre-rendered tilt-shift clip plays in a `<video>` over the canvas. Its last
 *   frames hold still on the landing frame, which is exactly what the map shows at that moment, so a
 *   150 ms fade of the video is the whole cut: the only change is the live characters appearing.
 * - `lite`: 4 precached WebP layers zoom in with parallax over 0.9 s and end on the same frame. This
 *   is also where a clip that cannot start in 300 ms goes (`lite-fallback`), from frame 0.
 * - `reduced` (prefers-reduced-motion): a short fade in on the landing frame.
 *
 * All three then move the camera from the landing frame to the guide's saved spot (a 0.4 s pan, or a
 * cut under reduced motion) and only then call `onLand`. Characters are never in the clip, so one clip
 * serves every save. No Three.js: the clip was rendered offline (tools/arrival/).
 */
import Phaser from 'phaser';
import { ARRIVAL, arrivalPath, clampCentre, LITE_LAYERS, liteLayerAt, panPath, type ArrivalState, type Pt } from '../../core/lantern/arrival';
import type { QualityTier } from '../../core/lantern/quality';
import { markState } from '../../services';
import { playClip, releaseClip, type ClipControl } from './arrivalClip';
import { onPageChange, pageRect } from '../../ui/stayWide';

export interface FlyInOptions {
  readonly tier: QualityTier;
  /** The guide's saved spot in painting pixels: where the arrival ends. */
  readonly heroMapPt: Pt;
  /** World pixels per painting pixel (`HOME_MAP.scale`). */
  readonly mapScale: number;
  /** Calm, or the device asks for less motion. Defaults to the `prefers-reduced-motion` media query. */
  readonly reducedMotion?: boolean;
  /** The clip fades in this long over what is on screen (the boot screen's view is its first frame: 0). */
  readonly fadeInMs?: number;
  /** Called at the end of the pan, once the camera rests on the guide, so characters can cheer. */
  readonly onLand?: () => void;
  /** Called once the arrival's own first picture is on screen (or it turns out there is none), so whatever covered the map can go. */
  readonly onShown?: () => void;
  /** Called once the arrival is completely finished and cleaned up (also after `cancel`). */
  readonly onDone?: () => void;
}

export interface FlyInHandle {
  cancel(): void;
}

/** Above the map and its signs, below nothing that matters during the arrival. */
const LAYER_DEPTH = 9000;
/** Above everything on the map that takes a tap. */
const COVER_DEPTH = 1_000_000;

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Make sure every Lite layer is a texture; false when one is missing or slow (it is precached, so slow means missing). */
function loadLiteLayers(scene: Phaser.Scene): Promise<boolean> {
  const loads = LITE_LAYERS.map(
    (l) =>
      new Promise<boolean>((done) => {
        if (scene.textures.exists(l.key)) return done(true);
        const img = new Image();
        img.onload = () => {
          if (!scene.textures.exists(l.key)) scene.textures.addImage(l.key, img);
          done(true);
        };
        img.onerror = () => done(false);
        img.src = l.file;
      }),
  );
  return Promise.race([
    Promise.all(loads).then((ok) => ok.every(Boolean)),
    new Promise<boolean>((done) => window.setTimeout(() => done(false), ARRIVAL.stallMs)),
  ]);
}

export function startVillageFlyIn(scene: Phaser.Scene, opts: FlyInOptions): FlyInHandle {
  const cam = scene.cameras.main;
  const bounds = cam.getBounds();
  const view = { width: cam.width / cam.zoomX, height: cam.height / cam.zoomY };
  const landing = clampCentre({ x: ARRIVAL.landing.x * opts.mapScale, y: ARRIVAL.landing.y * opts.mapScale }, view, bounds);
  const target = clampCentre({ x: opts.heroMapPt.x * opts.mapScale, y: opts.heroMapPt.y * opts.mapScale }, view, bounds);

  let finished = false;
  let cancelled = false;
  const undo: (() => void)[] = [];
  const later = (fn: () => void): void => {
    undo.push(fn);
  };
  const mark = (s: ArrivalState): void => markState('flyIn', s);
  const finish = (landed: boolean): void => {
    if (finished) return;
    finished = true;
    for (const fn of undo.splice(0).reverse()) fn();
    opts.onShown?.();
    if (landed && scene.sys.isActive()) opts.onLand?.();
    opts.onDone?.();
  };

  cam.stopFollow();
  cam.centerOn(landing.x, landing.y);

  // Signs and painted things lie under this until the arrival is over: a tap speeds it up (onSceneTap) and sends nobody walking (t-161).
  const cover = scene.add.zone(cam.width / 2, cam.height / 2, cam.width * 2, cam.height * 2).setScrollFactor(0).setDepth(COVER_DEPTH).setInteractive().setName('arrival-cover');
  const resting = new Set<Phaser.Input.Pointer>();
  cover.on(Phaser.Input.Events.POINTER_DOWN, (p: Phaser.Input.Pointer) => resting.add(p));
  later(() => {
    // The things on the map answer the lift: while a finger still rests here the cover stays, or its lift would fall on one of them.
    const held = (): boolean => [...resting].some((p) => p.isDown);
    if (cancelled || !held()) return cover.destroy();
    const uncover = (): void => {
      scene.input.off(Phaser.Input.Events.POINTER_UP, lifted);
      scene.input.off(Phaser.Input.Events.POINTER_UP_OUTSIDE, lifted);
      scene.events.off(Phaser.Scenes.Events.PAUSE, uncover);
      cover.destroy();
    };
    const lifted = (): void => {
      if (!held()) uncover();
    };
    scene.input.on(Phaser.Input.Events.POINTER_UP, lifted);
    scene.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, lifted);
    // The book or a game opened by another finger: this map hears no lift until it is back.
    scene.events.once(Phaser.Scenes.Events.PAUSE, uncover);
  });

  /** From the landing frame to the guide's spot, then land. */
  const pan = (cut: boolean): void => {
    if (finished) return;
    const path = cut ? null : panPath(landing, target, view.height, bounds, view);
    if (!path) {
      cam.centerOn(target.x, target.y);
      finish(true);
      return;
    }
    const step = { t: 0 };
    const tween = scene.tweens.add({
      targets: step,
      t: 1,
      duration: ARRIVAL.panMs,
      onUpdate: () => {
        const p = path(step.t);
        cam.centerOn(p.x, p.y);
      },
      onComplete: () => {
        cam.centerOn(target.x, target.y);
        finish(true);
      },
    });
    later(() => tween.stop());
  };

  /** Taps during the arrival: the first speeds it up, the next jumps to the end. Never a walk. */
  const onSceneTap = (fn: () => void): void => {
    scene.input.on(Phaser.Input.Events.POINTER_DOWN, fn);
    later(() => scene.input.off(Phaser.Input.Events.POINTER_DOWN, fn));
  };

  const runLite = (state: 'lite' | 'lite-fallback', ready: () => void): void => {
    mark(state);
    void loadLiteLayers(scene).then((ok) => {
      if (finished) return;
      ready();
      if (!ok) {
        pan(false);
        return;
      }
      const w = scene.scale.width;
      const h = scene.scale.height;
      const layers = LITE_LAYERS.map((l, i) => {
        const img = scene.add.image(w / 2, h / 2, l.key).setScrollFactor(0).setDepth(LAYER_DEPTH + i).setDisplaySize(w, h);
        return { img, k: l.k, bokeh: i === LITE_LAYERS.length - 1, base: { x: img.scaleX, y: img.scaleY } };
      });
      const drop = (): void => layers.forEach((l) => l.img.destroy());
      later(drop);
      const step = { t: 0 };
      const draw = (): void => {
        for (const l of layers) {
          const at = liteLayerAt(l.k, step.t, l.bokeh);
          l.img.setScale(l.base.x * at.scale, l.base.y * at.scale).setY(h / 2 + at.dy).setAlpha(at.alpha);
        }
      };
      draw();
      scene.game.events.once(Phaser.Core.Events.POST_RENDER, () => opts.onShown?.());
      let taps = 0;
      const zoom = scene.tweens.add({
        targets: step,
        t: 1,
        duration: ARRIVAL.liteMs,
        onUpdate: draw,
        onComplete: () => {
          step.t = 1;
          draw();
          const fade = scene.tweens.add({
            targets: layers.map((l) => l.img),
            alpha: 0,
            duration: ARRIVAL.cutMs,
            onComplete: () => {
              drop();
              pan(false);
            },
          });
          later(() => fade.stop());
        },
      });
      later(() => zoom.stop());
      onSceneTap(() => {
        if (taps++ === 0) zoom.timeScale = ARRIVAL.fastForward;
        else if (zoom.isPlaying()) zoom.complete();
      });
    });
  };

  const path = arrivalPath(opts.tier, opts.reducedMotion ?? prefersReducedMotion());

  if (path === 'reduced') {
    // Any cover (the boot screen's view) stays until this fade is over, so opening the game never shows its white.
    mark('reduced');
    cam.fadeIn(ARRIVAL.reducedFadeMs, 255, 255, 255);
    const t = scene.time.delayedCall(ARRIVAL.reducedFadeMs, () => pan(true));
    later(() => t.remove());
  } else if (path === 'lite' || typeof document === 'undefined' || !scene.game.canvas?.parentElement) {
    runLite('lite', () => {});
  } else {
    mark('3d');
    const wrapper = document.createElement('div');
    wrapper.setAttribute('data-flyin', 'clip');
    Object.assign(wrapper.style, {
      position: 'fixed',
      zIndex: '40',
      overflow: 'hidden',
      pointerEvents: 'auto',
      opacity: '0',
    });
    // Over the game's canvas, and still over it when the tablet turns in mid-clip.
    const place = (): void => {
      const rect = pageRect(scene.game.canvas);
      for (const side of ['left', 'top', 'width', 'height'] as const) wrapper.style[side] = `${rect[side]}px`;
    };
    place();
    later(onPageChange(place));
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.setAttribute('muted', '');
    video.setAttribute('playsinline', '');
    video.setAttribute('disablepictureinpicture', '');
    Object.assign(video.style, { width: '100%', height: '100%', display: 'block', objectFit: 'cover' });
    video.src = ARRIVAL.clip;
    wrapper.appendChild(video);
    document.body.appendChild(wrapper);
    // Unseen until the clip has a frame to show. Until then the boot screen's grown window, which is a picture
    // of that same first frame, is still up (src/ui/bootScreen.ts).
    let answers = !opts.fadeInMs;
    const show = (): void => {
      if (opts.fadeInMs) wrapper.style.transition = `opacity ${opts.fadeInMs}ms linear`;
      wrapper.style.opacity = '1';
      opts.onShown?.();
      window.setTimeout(() => (answers = true), opts.fadeInMs ?? 0);
    };
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(show);
    else video.addEventListener('timeupdate', show, { once: true });

    let clip: ClipControl | null = null;
    const unmount = (): void => {
      clip?.cancel();
      releaseClip(video);
      wrapper.remove();
    };
    later(unmount);
    wrapper.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      // Until it is all there, a tap was meant for the badge under it: it must not cost the child the flight.
      if (answers) clip?.tap();
    });

    const callbacks = {
      onCut: () => {
        wrapper.style.transition = `opacity ${ARRIVAL.cutMs}ms linear`;
        wrapper.style.opacity = '0';
        const t = window.setTimeout(() => {
          unmount();
          pan(false);
        }, ARRIVAL.cutMs);
        later(() => window.clearTimeout(t));
      },
      // Whatever is up (the clip's last frame, or the boot screen's view) stays until the Lite layers are drawn, so the switch does not show.
      onStuck: () => runLite('lite-fallback', unmount),
    };
    clip = playClip(video, callbacks, undefined, opts.fadeInMs ? ARRIVAL.coveredStallMs : ARRIVAL.stallMs);
  }

  return {
    cancel() {
      cancelled = true;
      finish(false);
    },
  };
}
