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
  const tray = spots['boot-tray'], basket = spots['sewing-basket'], mirror = spots.mirror;
  let timer: Phaser.Time.TimerEvent | undefined;
  let ring: Phaser.GameObjects.Arc | undefined;
  let pressed: number | undefined;

  function picture(key: string, at: Hotspot, size: number, dx = 0, dy = 0) {
    const art = storyPicture(scene, key, size).setPosition(at.x + dx, at.y + dy);
    layer.add(art);
    return art;
  }

  function hint(at: Hotspot) {
    if (ring) return;
    ring = scene.add.circle(at.x, at.y, 62, 0xffea89, .12).setStrokeStyle(5, 0xfff4ab);
    layer.addAt(ring, 0);
    if (!calm) scene.tweens.add({ targets: ring, scale: 1.12, alpha: .55, duration: 800, yoyo: true, repeat: -1 });
  }

  function bunny(at: Hotspot, reflection: boolean, worn: boolean, twirl: boolean) {
    const scale = reflection ? .49 : .65;
    const atlas = scene.textures.exists('lantern.plush.nubbin.mittens') ? 'lantern.plush.nubbin.mittens' : 'lantern.plush.nubbin';
    const body = scene.add.image(0, 0, atlas, PLUSH_FRAME.idle);
    const vest = storyPicture(scene, 'vest', 112).setPosition(0, 66);
    const button = storyPicture(scene, 'button', 40).setPosition(0, 72).setVisible(worn);
    const actor = scene.add.container(at.x, at.y - (reflection ? 4 : 38), [body, vest, button]).setScale(scale);
    layer.add(actor);
    if (reflection) actor.setAlpha(.9);
    if (!twirl) return actor;
    const direction = reflection ? -1 : 1;
    if (calm) {
      body.setFrame(PLUSH_FRAME.cheer);
      scene.tweens.add({targets: actor, angle: direction*4, duration: 420, yoyo: true});
    } else {
      const poses = [PLUSH_FRAME.walkA, PLUSH_FRAME.walkBack, PLUSH_FRAME.walkB, PLUSH_FRAME.cheer];
      poses.forEach((frame, i) => scene.time.delayedCall(i * 145, () => {
        body.setFrame(frame).setFlipX((i > 1) !== reflection);
        vest.setVisible(i !== 1);
        button.setVisible(i !== 1);
        actor.setAngle(direction * [8, 0, -9, 0][i]);
      }));
      scene.tweens.add({targets: actor, scaleX: scale * .68, duration: 145, yoyo: true, repeat: 1});
      scene.tweens.add({targets: actor, y: actor.y - (reflection ? 8 : 28), delay: 435, duration: 240, yoyo: true, ease: 'Sine.easeOut'});
    }
    return actor;
  }

  function draw() {
    timer?.remove();
    if (ring) scene.tweens.killTweensOf(ring);
    ring = undefined;
    layer.removeAll(true);
    const save = progress.storyProgress('button');
    const n = save?.beat ?? 0, step = save?.step ?? 0;
    const beat = nextBeat(BUTTON_STORY, save);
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
    if (n >= 2 || step) layer.add(scene.add.ellipse(tray.x-31, tray.y+36, 32, 19, 0x778895).setStrokeStyle(3, 0x453b45));
    if (n === 2) picture('button', tray, 68, 23, 5);
    picture('sewing', basket, 118);
    if (n === 3 && step) {
      picture('button', basket, 65, 0, -12);
      const thread = scene.add.graphics().lineStyle(5, 0x256c66);
      if (step >= 2) thread.lineBetween(-8,-20,8,-5);
      if (step >= 3) thread.lineBetween(8,-20,-8,-5);
      const needle = scene.add.rectangle(17,-42,6,64,0xfff4db).setStrokeStyle(2,0x625152).setAngle(30);
      layer.add(scene.add.container(basket.x,basket.y,[thread,needle]));
      scene.tweens.add({targets: needle, x: 4, y: -18, duration: 165, yoyo: true});
    }
    if (!beat) {
      heartBurst(scene, {x: friend.x, y: friend.y-64}, calm ? 3 : 6, 900);
      const gift = storyPicture(scene,'button',78).setPosition(friend.x,friend.y).setDepth(901);
      scene.tweens.add({targets: gift, x: 590, y: 75, scale: .12, alpha: 0, duration: 1100, onComplete: () => gift.destroy()});
      return;
    }
    const goal = spots[beat.target!];
    timer = scene.time.delayedCall(8000, () => hint(goal));
    for (const [id, at] of Object.entries(spots)) {
      const zone = scene.add.zone(at.x,at.y,at.width,at.height).setInteractive({useHandCursor:true});
      layer.add(zone);
      zone.on('pointerdown', (p: Phaser.Input.Pointer) => { pressed = p.id; });
      zone.on('pointerup', (p: Phaser.Input.Pointer) => {
        if (pressed !== p.id) return;
        pressed = undefined;
        if (at !== goal) {
          sound.play(Tones.oops);
          hint(goal);
          return;
        }
        const held = heldProp(progress.child.stories ?? {});
        if (beat.trigger === 'tapProp' && held) {
          lines.say(line('lantern.story.paws-full'));
          return;
        }
        const done = beatDone(beat, {trigger: beat.trigger, target: id, tapCount: step+1});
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
