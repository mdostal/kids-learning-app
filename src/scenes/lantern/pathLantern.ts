import Phaser from 'phaser';
import { PATH_LANTERN, pathStoneX } from '../../core/layout';
import { reducedMotion } from '../../core/motion';
import { Palette } from '../../core/palette';
import { Tones } from '../../core/sound';
import { markState, services } from '../../services';
import { FOCUS } from '../../core/mirrorLayout';
import { mirror } from '../../ui/a11yMirrors';

const DEPTH = 46_000;

/** A small red paper lantern with a warm glow, drawn round (0, 0). */
export function drawLantern(g: Phaser.GameObjects.Graphics, x: number, y: number, s = 1): void {
  g.fillStyle(Palette.flame, 0.35).fillCircle(x, y + 2 * s, 26 * s);
  g.fillStyle(Palette.woodDark, 1).fillRoundedRect(x - 10 * s, y - 30 * s, 20 * s, 8 * s, 3 * s);
  g.lineStyle(3 * s, Palette.woodDark, 1).strokeCircle(x, y - 36 * s, 5 * s);
  g.fillStyle(Palette.berry, 1).fillRoundedRect(x - 16 * s, y - 23 * s, 32 * s, 44 * s, 12 * s);
  g.fillStyle(Palette.flameCore, 1).fillRoundedRect(x - 9 * s, y - 15 * s, 18 * s, 28 * s, 7 * s);
  g.fillStyle(Palette.flame, 1).fillEllipse(x, y + 2 * s, 8 * s, 14 * s);
  g.fillStyle(Palette.woodDark, 1).fillRoundedRect(x - 10 * s, y + 20 * s, 20 * s, 7 * s, 3 * s);
}

/** A small five-point star round (x, y), outer radius r. */
function fillStar(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number): void {
  const pts: Phaser.Math.Vector2[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.45;
    pts.push(new Phaser.Math.Vector2(x + Math.cos(a) * rr, y + Math.sin(a) * rr));
  }
  g.fillPoints(pts, true);
}

/** How many stones the pill shows, how many are lit, and whether today's path is new to the child playing now. */
function stones(scene: Phaser.Scene): { done: number; goal: number; fresh: boolean } {
  const { learning, progress } = services(scene);
  if (!learning) return { done: 0, goal: 4, fresh: false };
  const { done, goal } = learning.chapterProgress(progress.child.id);
  return { done, goal, fresh: learning.pathIsNew(progress.child.id) };
}

/**
 * Today's path's lantern, bottom right of the home map: a gold pill with a
 * lantern and a stone per stop of today's path, the done ones lit with a star,
 * so a child sees how far along today's path they are without a number or a
 * clock. It glows softly only while there is a path the child hasn't opened
 * yet (a still glow with Calm or reduced motion). Tapping it opens today's
 * path, which shows the stops and starts nothing by itself (triage t-035).
 * Hidden while a grown-up has locked play to one place.
 */
export function addPathLantern(scene: Phaser.Scene): void {
  const { openTrail, areaLock, sound } = services(scene);
  if (!openTrail) return;
  const L = PATH_LANTERN;
  const g = scene.add.graphics();
  // The "something new" glow: a soft gold halo round the pill, behind it.
  const halo = scene.add.graphics();
  halo.fillStyle(Palette.flame, 0.22).fillRoundedRect(-L.width / 2 - 16, -L.height / 2 - 16, L.width + 32, L.height + 32, L.height / 2 + 16);
  halo.fillStyle(Palette.sun, 0.4).fillRoundedRect(-L.width / 2 - 8, -L.height / 2 - 8, L.width + 16, L.height + 16, L.height / 2 + 8);
  halo.setVisible(false);
  let glowTween: Phaser.Tweens.Tween | null = null;
  const container = scene.add
    .container(L.x, L.y, [halo, g])
    .setSize(L.width, L.height)
    .setScrollFactor(0)
    .setDepth(DEPTH)
    .setName('path-lantern')
    .setInteractive({ useHandCursor: true });
  let shown = '';
  const glow = (on: boolean) => {
    const still = reducedMotion(services(scene).progress.child.calm);
    halo.setVisible(on);
    if (!on || still) {
      glowTween?.stop();
      glowTween = null;
      halo.setAlpha(on ? 0.85 : 0);
    } else if (!glowTween) {
      halo.setAlpha(0.35);
      glowTween = scene.tweens.add({ targets: halo, alpha: 1, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    markState('pathLanternGlow', on ? (still ? 'still' : 'on') : 'off');
  };
  const draw = () => {
    const { done, goal, fresh } = stones(scene);
    const key = `${done}/${goal}/${fresh ? 'new' : 'seen'}`;
    if (key === shown) return;
    shown = key;
    glow(fresh);
    const w = L.width;
    const h = L.height;
    g.clear();
    g.fillStyle(Palette.woodDark, 0.3).fillRoundedRect(-w / 2, -h / 2 + 6, w, h, h / 2);
    g.fillStyle(Palette.sun, 1).fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    g.lineStyle(4, Palette.sunDark, 1).strokeRoundedRect(-w / 2 + 2, -h / 2 + 2, w - 4, h - 4, h / 2 - 2);
    drawLantern(g, L.lantern.dx, 4, 1);
    for (let i = 0; i < goal; i++) {
      const x = pathStoneX(i, goal);
      const lit = i < done;
      if (lit) g.fillStyle(Palette.flame, 0.45).fillCircle(x, 0, L.stone.r + 5);
      g.fillStyle(lit ? Palette.gold : Palette.cream, 1).fillCircle(x, 0, L.stone.r);
      g.lineStyle(3, lit ? Palette.goldDark : Palette.sunDark, 1).strokeCircle(x, 0, L.stone.r);
      // A done stop's stone carries its star, the same star as on the path's sheet.
      if (lit) {
        g.fillStyle(Palette.white, 1);
        fillStar(g, x, 0, L.stone.r - 3);
      }
      // The path between the stones, as footprints of dots.
      if (i < goal - 1) {
        const nx = pathStoneX(i + 1, goal);
        g.fillStyle(i < done - 1 ? Palette.goldDark : Palette.sunDark, 0.8);
        g.fillCircle((x + nx) / 2, 0, 2.5);
      }
    }
    markState('pathLantern', `${done}/${goal}`);
  };
  const sync = () => {
    const show = !areaLock.locked;
    container.setVisible(show);
    if (show) {
      container.setInteractive({ useHandCursor: true });
      shown = '';
      draw();
    } else {
      container.disableInteractive();
      glow(false);
      shown = '';
    }
  };
  sync();
  const offLock = areaLock.onChange(sync);
  // The path's stones change while it is open over the map; look again now and then (cheap: it redraws only on a change).
  const timer = scene.time.addEvent({ delay: 1000, loop: true, callback: draw });
  scene.events.on(Phaser.Scenes.Events.RESUME, draw);

  container.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
    if (!container.visible) return;
    sound.play(Tones.tap);
    if (!reducedMotion(services(scene).progress.child.calm) && !scene.tweens.isTweening(container)) {
      scene.tweens.add({ targets: container, scale: 0.92, duration: 70, yoyo: true, ease: 'Quad.easeOut', onComplete: () => container.setScale(1) });
    }
    openTrail();
  });
  mirror(scene, container, {
    label: "Today's path",
    order: FOCUS.home + 5,
    hint: "Shows today's few games, one per stop; nothing starts until one is picked.",
  });
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    offLock();
    timer.remove();
    glowTween?.stop();
    scene.events.off(Phaser.Scenes.Events.RESUME, draw);
  });
}
