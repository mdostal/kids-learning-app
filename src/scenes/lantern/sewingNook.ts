import Phaser from 'phaser';
import { line } from '../../content';
import type { Hotspot } from '../../core/lantern/places';
import { PLUSH_FRAME } from '../../core/lantern/plushSprites';
import { BUTTON_STORY, heldProp, nextBeat, beatDone } from '../../core/lantern/stories';
import { Tones } from '../../core/sound';
import { markState, services } from '../../services';
import { heartBurst } from './heartBurst';
import { storyPicture } from './storyPictures';

/** Only the pictures and hint timer are transient. The save owns each stitch. */
export function sewingNook(scene: Phaser.Scene, spots: Readonly<Record<string, Hotspot>>, refreshPaw: () => void) {
  const { progress, sound, lines } = services(scene);
  const calm = progress.child.calm;
  const layer = scene.add.container(0, 0).setDepth(890);
  const tray = spots['boot-tray'],
    basket = spots['sewing-basket'],
    mirror = spots.mirror;
  let timer: Phaser.Time.TimerEvent | undefined;
  let ring: Phaser.GameObjects.Arc | undefined;
  let pressed: { id: number; at: Hotspot } | undefined;

  function picture(key: string, at: Hotspot, size: number, dx = 0, dy = 0) {
    const art = storyPicture(scene, key, size).setPosition(at.x + dx, at.y + dy);
    layer.add(art);
    return art;
  }

  function hint(at: Hotspot) {
    if (ring) return;
    ring = scene.add.circle(at.x, at.y, 62, 0xffea89, 0.12).setStrokeStyle(5, 0xfff4ab);
    layer.addAt(ring, 0);
    if (!calm) scene.tweens.add({ targets: ring, scale: 1.12, alpha: 0.55, duration: 800, yoyo: true, repeat: -1 });
  }

  function bunny(at: Hotspot, reflection: boolean, worn: boolean, twirl: boolean) {
    const scale = reflection ? 0.49 : 0.65;
    const atlas = scene.textures.exists('lantern.plush.nubbin.mittens') ? 'lantern.plush.nubbin.mittens' : 'lantern.plush.nubbin';
    const body = scene.add.image(0, 0, atlas, PLUSH_FRAME.idle);
    const vest = storyPicture(scene, 'vest', 112).setPosition(0, 66);
    const button = storyPicture(scene, 'button', 40).setPosition(0, 72).setVisible(worn);
    const actor = scene.add.container(at.x, at.y - (reflection ? 4 : 38), [body, vest, button]).setScale(scale);
    layer.add(actor);
    if (reflection) actor.setAlpha(0.9);
    if (!twirl) return actor;
    const direction = reflection ? -1 : 1;
    if (calm) {
      body.setFrame(PLUSH_FRAME.cheer);
      scene.tweens.add({ targets: actor, angle: direction * 4, duration: 420, yoyo: true });
    } else {
      const poses = [PLUSH_FRAME.walkA, PLUSH_FRAME.walkBack, PLUSH_FRAME.walkB, PLUSH_FRAME.cheer];
      poses.forEach((frame, i) =>
        scene.time.delayedCall(i * 145, () => {
          body.setFrame(frame).setFlipX(i > 1 !== reflection);
          vest.setVisible(i !== 1);
          button.setVisible(i !== 1);
          actor.setAngle(direction * [8, 0, -9, 0][i]);
        }),
      );
      scene.tweens.add({ targets: actor, scaleX: scale * 0.68, duration: 145, yoyo: true, repeat: 1 });
      scene.tweens.add({ targets: actor, y: actor.y - (reflection ? 8 : 28), delay: 435, duration: 240, yoyo: true, ease: 'Sine.easeOut' });
    }
    return actor;
  }

  // The door also opens on a later day. Visiting the shop alone must not reset the story.
  let replay = !nextBeat(BUTTON_STORY, progress.storyProgress('button'));
  function draw() {
    timer?.remove();
    if (ring) scene.tweens.killTweensOf(ring);
    ring = undefined;
    layer.removeAll(true);
    const save = progress.storyProgress('button');
    const n = replay ? 0 : (save?.beat ?? 0),
      step = save?.step ?? 0;
    const beat = nextBeat(BUTTON_STORY, replay ? undefined : save);
    markState('storyButton', n + '/5' + (step ? ':' + step : '') + (save?.keepsake ? ':kept' : ''));
    refreshPaw();
    picture('mirror', mirror, 204);
    const friend = bunny(spots.nubbin, false, n >= 4, !beat);
    if (n >= 4) bunny(mirror, true, true, !beat);
    if (!n) {
      layer.add(scene.add.circle(949, 543, 38, 0xfffae6).setStrokeStyle(4, 0xc18744));
      picture('button', spots.nubbin, 55, -91, -57);
    }
    picture(n < 2 ? 'snow' : 'boots', tray, 139);
    if (n >= 2 || step) layer.add(scene.add.ellipse(tray.x - 31, tray.y + 36, 32, 19, 0x778895).setStrokeStyle(3, 0x453b45));
    if (n === 2) {
      const found = picture('button', tray, 68, 23, 5);
      if (!calm) scene.tweens.add({ targets: found, y: found.y - 24, duration: 160, yoyo: true });
    }
    picture('sewing', basket, 118);
    if (n === 3 && step) {
      picture('button', basket, 65, 0, -12);
      const thread = scene.add.graphics().lineStyle(5, 0x256c66);
      if (step >= 2) thread.lineBetween(-8, -20, 8, -5);
      if (step >= 3) thread.lineBetween(8, -20, -8, -5);
      const needle = scene.add.rectangle(17, -42, 6, 64, 0xfff4db).setStrokeStyle(2, 0x625152).setAngle(30);
      layer.add(scene.add.container(basket.x, basket.y, [thread, needle]));
      scene.tweens.add({ targets: needle, x: 4, y: -18, duration: 165, yoyo: true });
    }
    if (!beat) {
      heartBurst(scene, { x: friend.x, y: friend.y - 64 }, calm ? 3 : 6, 900);
      const gift = storyPicture(scene, 'button', 78).setPosition(friend.x, friend.y).setDepth(901);
      scene.tweens.add({ targets: gift, x: 70, y: 75, scale: 0.12, alpha: 0, duration: 1100, onComplete: () => gift.destroy() });
      return;
    }
    const goal = spots[beat.target!];
    if (n === 1 && !step) {
      scene.tweens.add({ targets: friend, angle: calm ? -4 : -10, duration: 240, yoyo: true });
      const clue = picture('button', spots.nubbin, 32, 0, 8);
      scene.tweens.add({
        targets: clue,
        x: tray.x,
        y: tray.y - 42,
        alpha: 0,
        duration: calm ? 350 : 950,
        onComplete: () => clue.destroy(),
      });
    }
    timer = scene.time.delayedCall(8000, () => hint(goal));
    for (const [id, at] of Object.entries(spots)) {
      const zone = scene.add.zone(at.x, at.y, at.width, at.height).setInteractive({ useHandCursor: true });
      layer.add(zone);
      zone.on('pointerdown', (p: Phaser.Input.Pointer) => {
        pressed = { id: p.id, at };
      });
      if (id === 'boot-tray' && beat.trigger === 'rub') {
        zone.on('pointermove', (p: Phaser.Input.Pointer) => {
          if (pressed?.id !== p.id || pressed.at !== at || !p.isDown || calm) return;
          const snow = scene.add.circle(p.x, p.y, 5, 0xffffff).setDepth(891);
          scene.tweens.add({ targets: snow, y: p.y - 20, alpha: 0, duration: 250, onComplete: () => snow.destroy() });
        });
      }
      zone.on('pointerup', (p: Phaser.Input.Pointer) => {
        if (pressed?.id !== p.id || pressed.at !== at) return;
        pressed = undefined;
        if (at !== goal) {
          if (!calm) scene.tweens.add({ targets: friend, angle: 5, yoyo: true, duration: 120 });
          sound.play(Tones.oops);
          hint(goal);
          return;
        }
        const held = heldProp(progress.child.stories ?? {});
        if ((beat.trigger === 'tapProp' || beat.trigger === 'bringTo') && held && held.story !== 'button') {
          lines.say(line('lantern.story.paws-full'));
          return;
        }
        if (replay) {
          progress.replayStory('button');
          replay = false;
        }
        const done = beatDone(beat, { trigger: beat.trigger, target: id, tapCount: step + 1 });
        if (done) progress.advanceStory('button');
        else progress.stepStory('button');
        const spoken = done ? beat.line : beat.countLines?.[step];
        if (spoken) lines.say(line(spoken));
        sound.play(n === 4 ? Tones.sparkle : n === 3 && done ? Tones.pop : Tones.tap);
        draw();
      });
    }
  }
  draw();
}
