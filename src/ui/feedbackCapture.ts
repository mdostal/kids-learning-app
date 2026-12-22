/**
 * Browser capture helpers for debug / feedback mode:
 *  - Mini-screenshot capture from Phaser's WebGL or Canvas renderer (via
 *    `game.renderer.snapshot`, which works even when WebGL's preserveDrawingBuffer
 *    is false), downscaled to <= 640px wide JPEG (~25–45 KB each).
 *  - Automatic game context snapshot from `#game` dataset attributes + recent errors.
 */
import type Phaser from 'phaser';
import { ErrorLog, MINI_SHOT_MAX_WIDTH, scaleSize, type FeedbackContext } from '../core/feedback';
import { BUILD } from '../core/update';

const SNAPSHOT_TIMEOUT_MS = 900;
const MINI_JPEG_QUALITY = 0.78;

/** Wait until an HTMLImageElement has decoded dimensions, or resolve false on error. */
function waitImage(img: HTMLImageElement): Promise<boolean> {
  if (img.complete && img.naturalWidth > 0) return Promise.resolve(true);
  return new Promise((resolve) => {
    const done = (ok: boolean) => {
      img.removeEventListener('load', onLoad);
      img.removeEventListener('error', onErr);
      resolve(ok);
    };
    const onLoad = () => done(img.naturalWidth > 0);
    const onErr = () => done(false);
    img.addEventListener('load', onLoad, { once: true });
    img.addEventListener('error', onErr, { once: true });
  });
}

/** Downscale an image or canvas to a compact JPEG data URL for fast IndexedDB storage. */
export function downscaleToJpeg(
  source: CanvasImageSource,
  srcWidth: number,
  srcHeight: number,
  maxWidth = MINI_SHOT_MAX_WIDTH,
  quality = MINI_JPEG_QUALITY,
): string {
  const { width, height } = scaleSize(srcWidth, srcHeight, maxWidth);
  const out = document.createElement('canvas');
  out.width = width;
  out.height = height;
  const ctx = out.getContext('2d');
  if (!ctx) return '';
  ctx.fillStyle = '#bfe8ff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(source, 0, 0, width, height);
  return out.toDataURL('image/jpeg', quality);
}

/** Capture the current Phaser frame as a mini JPEG data URL (works on WebGL and Canvas). */
export async function captureMiniScreenshot(game: Phaser.Game, maxWidth = MINI_SHOT_MAX_WIDTH): Promise<string> {
  const canvas = game.canvas;
  const fallback = (): string => {
    if (!canvas || canvas.width === 0 || canvas.height === 0) return '';
    try {
      return downscaleToJpeg(canvas, canvas.width, canvas.height, maxWidth);
    } catch {
      return '';
    }
  };

  const renderer = game.renderer as { snapshot?: (cb: (snap: HTMLImageElement | Phaser.Display.Color) => void, type?: string) => void } | null;
  if (!renderer?.snapshot) return fallback();

  const shot = await new Promise<HTMLImageElement | null>((resolve) => {
    let settled = false;
    const finish = (img: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(img);
    };
    const timer = window.setTimeout(() => finish(null), SNAPSHOT_TIMEOUT_MS);
    try {
      renderer.snapshot!((result) => {
        if (result instanceof HTMLImageElement) finish(result);
        else finish(null);
      }, 'image/png');
    } catch {
      finish(null);
    }
  });

  if (shot && (await waitImage(shot))) {
    try {
      const encoded = downscaleToJpeg(shot, shot.naturalWidth, shot.naturalHeight, maxWidth);
      if (encoded) return encoded;
    } catch {
      // Fall back to direct canvas draw below.
    }
  }
  return fallback();
}

/** Read automatic debug context from `#game` dataset and window environment. */
export function readGameContext(errors: ErrorLog, host: HTMLElement | null = document.getElementById('game')): FeedbackContext {
  const ds = host?.dataset ?? {};
  return {
    build: ds.build || BUILD,
    url: `${window.location.pathname}${window.location.search}`,
    scene: ds.scene || 'unknown',
    world: ds.world,
    zone: ds.zone,
    worldTile: ds.worldTile,
    activity: ds.activity,
    village: ds.village,
    villageSpot: ds.villageSpot,
    look: ds.look,
    mode: ds.mode,
    renderer: ds.renderer,
    dpr: ds.dpr,
    viewport: `${window.innerWidth}x${window.innerHeight}`,
    stars: ds.stars,
    muted: ds.muted,
    music: ds.music,
    view: ds.view,
    userAgent: navigator.userAgent,
    recentErrors: errors.recent(),
  };
}

/** Attach lightweight in-memory error listeners for feedback capture context. */
export function installErrorLog(log: ErrorLog): () => void {
  const onError = (e: ErrorEvent) => {
    const loc = e.filename ? ` (${e.filename.split('/').pop()}:${e.lineno})` : '';
    log.record(`${e.message || 'Error'}${loc}`);
  };
  const onRejection = (e: PromiseRejectionEvent) => {
    const reason = e.reason instanceof Error ? e.reason.message : String(e.reason ?? 'Unhandled rejection');
    log.record(`Promise: ${reason}`);
  };
  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onRejection);
  return () => {
    window.removeEventListener('error', onError);
    window.removeEventListener('unhandledrejection', onRejection);
  };
}
