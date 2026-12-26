import Phaser from 'phaser';
import { line } from '../../content';
import type { Hotspot } from '../../core/lantern/places';
import { PLUSH_FRAME } from '../../core/lantern/plushSprites';
import { STAR_STORY, beatDone, heldProp, nextBeat } from '../../core/lantern/stories';
import { Tones } from '../../core/sound';
import { markState, services } from '../../services';
import { heartBurst } from './heartBurst';
import type { SkyBounce } from './skyBounce';
import { storyPropArt } from '../storyArt';

const STAR_KEY = 'lantern.story.star';
const KITE_KEY = 'lantern.place.cloud-meadow.rainbow-kite';
const KEEPSAKE_KEY = 'lantern.sticker.star-kite';
const PUFF_ATLAS = 'lantern.plush.puff';

/**
 * Story 5: The Tumbled Star's Cloud Trampoline (PANT-2656, plan §5).
 *
 * Played inside Cloud Meadow's open-sky archipelago (`cloud-meadow-sky`).
 * Cloud Puff visits the quilted cloud hammock while the story is unfinished or
 * being replayed, and counts three bounces on the right-hand cloud tuft to pop
 * the fallen star loose and send it home on the rainbow kite tether.
 */
export function tumbledStar(
  scene: Phaser.Scene,
  spots: Readonly<Record<string, Hotspot>>,
  sky: SkyBounce | null,
  refreshPaw: () => void,
): void {
  const { progress, sound, lines } = services(scene);
  const calm = progress.child.calm;
  const layer = scene.add.container(0, 0).setDepth(885);

  const puffAt = spots.puff;
  const tuftAt = spots['tuft-right'];
  const dropAt = spots['star-drop'];
  const kiteAt = spots['rainbow-kite'];
  if (!puffAt || !tuftAt || !dropAt || !kiteAt) return;

  let timer: Phaser.Time.TimerEvent | undefined;
  let ring: Phaser.GameObjects.Arc | undefined;
  let pressed: { id: number; key: string } | undefined;
  let starLift = 0;

  let replay = !nextBeat(STAR_STORY, progress.storyProgress('star'));

  function drawStar(x: number, y: number, size: number, alpha = 1): Phaser.GameObjects.Image | Phaser.GameObjects.Graphics {
    const art = storyPropArt(scene, STAR_KEY, size).setPosition(x, y).setAlpha(alpha);
    layer.add(art);
    return art;
  }

  function showHint(at: Hotspot): void {
    if (ring) return;
    ring = scene.add.circle(at.x, at.y, 64, 0xffea89, 0.14).setStrokeStyle(5, 0xfff4ab);
    layer.addAt(ring, 0);
    if (!calm) {
      scene.tweens.add({ targets: ring, scale: 1.12, alpha: 0.55, duration: 850, yoyo: true, repeat: -1 });
    }
  }

  function advanceWith(trigger: 'tapFriend' | 'tapTuft' | 'tapProp' | 'tapSpot' | 'reachFriend', target: string): boolean {
    const save = progress.storyProgress('star');
    const beat = nextBeat(STAR_STORY, replay ? undefined : save);
    if (!beat) return false;
    const step = replay ? 0 : (save?.step ?? 0);
    const held = heldProp(progress.child.stories ?? {});
    if (beat.trigger === 'tapProp' && held && held.story !== 'star') {
      lines.say(line('lantern.story.paws-full'));
      return false;
    }
    const check = beatDone(beat, { trigger, target, tapCount: step + 1 });
    const matchesBeat =
      (beat.trigger === 'reachFriend' && (trigger === 'reachFriend' || trigger === 'tapFriend') && beat.target === target) ||
      (beat.trigger === trigger && beat.target === target);
    if (!matchesBeat) return false;

    if (replay) {
      progress.replayStory('star');
      replay = false;
    }
    const beatIndex = progress.storyProgress('star')?.beat ?? 0;
    if (check) progress.advanceStory('star');
    else progress.stepStory('star');

    const spoken = check ? beat.line : beat.countLines?.[step];
    if (spoken) lines.say(line(spoken));

    if (beatIndex === 3 && check) launchKiteClimb();
    sound.play(beatIndex === 4 ? Tones.sparkle : check ? Tones.pop : Tones.tap);
    draw();
    return true;
  }

  function launchKiteClimb(): void {
    const kite = scene.textures.exists(KITE_KEY)
      ? scene.add.image(kiteAt.x - 24, kiteAt.y + 40, KITE_KEY).setScale(0.55).setDepth(892)
      : storyPropArt(scene, STAR_KEY, 68).setPosition(kiteAt.x - 24, kiteAt.y + 40).setDepth(892);
    scene.tweens.add({
      targets: kite,
      x: kiteAt.x + 120,
      y: -90,
      angle: 14,
      scale: 0.72,
      duration: calm ? 1500 : 1200,
      ease: 'Sine.easeInOut',
      onComplete: () => kite.destroy(),
    });
  }

  // Listen to real cloud-tuft landings during Beat 2 ("Bounce it loose").
  const offLand = sky?.onLanding((tuftId) => {
    const save = progress.storyProgress('star');
    const beat = nextBeat(STAR_STORY, replay ? undefined : save);
    if (!beat || beat.trigger !== 'tapTuft' || beat.target !== tuftId) return;
    starLift = (save?.step ?? 0) + 1;
    advanceWith('tapTuft', tuftId);
  });
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    offLand?.();
    timer?.remove();
  });

  function draw(): void {
    timer?.remove();
    if (ring) scene.tweens.killTweensOf(ring);
    ring = undefined;
    layer.removeAll(true);

    const save = progress.storyProgress('star');
    const n = replay ? 0 : (save?.beat ?? 0);
    const step = replay ? 0 : (save?.step ?? 0);
    const beat = nextBeat(STAR_STORY, replay ? undefined : save);
    markState('storyStar', `${n}/${STAR_STORY.beats.length}${step ? `:${step}` : ''}${save?.keepsake ? ':kept' : ''}`);
    refreshPaw();

    // Cloud Puff resting in the quilted cloud hammock.
    const frame = !beat || n >= 4 ? PLUSH_FRAME.cheer : PLUSH_FRAME.idle;
    const puff = scene.textures.exists(PUFF_ATLAS)
      ? scene.add.image(puffAt.x, puffAt.y - 6, PUFF_ATLAS, frame).setScale(0.36).setName('story-puff')
      : scene.add.circle(puffAt.x, puffAt.y - 6, 36, 0x89cff0).setStrokeStyle(3, 0x453b45);
    layer.add(puff);
    if (!calm && n === 1 && !step) {
      // steady-ok: puff is made just above and this runs once as the scene is laid out; it ends upright
      scene.tweens.add({ targets: puff, angle: { from: -6, to: 6 }, duration: 240, yoyo: true, repeat: 1, onComplete: () => puff.setAngle(0) });
    }

    // Picture bubble showing the little star while Beats 1..3 wait.
    if (beat?.bubble === 'prop') {
      const bx = puffAt.x - 56;
      const by = puffAt.y - 68;
      const bubble = scene.add.circle(bx, by, 30, 0xfffae6, 0.96).setStrokeStyle(3, 0xd8a060);
      layer.add(bubble);
      const miniStar = drawStar(bx, by, 40);
      if (!calm && n === 2) {
        scene.tweens.add({ targets: [bubble, miniStar], y: '-=6', duration: 750, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      }
    }

    // Beat 1 & Beat 2: the fallen star sits half-sunk inside the right-hand trampoline tuft,
    // rising slightly with each bounce landing until the 3rd bounce pops it onto the deck.
    if (n <= 1) {
      const liftY = step * 14;
      const star = drawStar(tuftAt.x + 28, tuftAt.y - 10 - liftY, 44, n === 0 ? 0.72 : 0.92);
      if (!calm) {
        scene.tweens.add({ targets: star, alpha: { from: 0.65, to: 1 }, scale: '*=1.08', duration: 700, yoyo: true, repeat: -1 });
      }
    }

    // Beat 3: popped free onto the walking deck, twinkling brightly waiting to be picked up.
    if (n === 2) {
      const star = drawStar(dropAt.x, dropAt.y, 56);
      if (!calm) {
        scene.tweens.add({ targets: star, y: dropAt.y - 10, duration: 550, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      }
      if (starLift > 0) {
        starLift = 0;
        heartBurst(scene, { x: dropAt.x, y: dropAt.y - 18 }, calm ? 2 : 5, 700);
      }
    }

    // Beat 5: twinkle thank-you descending from the sky above Puff.
    if (n === 4) {
      const twinkle = drawStar(puffAt.x + 54, puffAt.y - 78, 36, 0.92);
      if (!calm) {
        scene.tweens.add({ targets: twinkle, y: puffAt.y - 62, alpha: 0.45, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      }
    }

    // Finished beat celebration: hearts + keepsake flies to Sticker Book (top-left).
    if (!beat) {
      heartBurst(scene, { x: puffAt.x, y: puffAt.y - 44 }, calm ? 3 : 6, 900);
      const gift = scene.textures.exists(KEEPSAKE_KEY)
        ? scene.add.image(puffAt.x, puffAt.y, KEEPSAKE_KEY).setDisplaySize(76, 76).setDepth(901)
        : drawStar(puffAt.x, puffAt.y, 72);
      scene.tweens.add({
        targets: gift,
        x: 70,
        y: 75,
        scale: 0.14,
        alpha: 0,
        duration: 1100,
        ease: 'Sine.easeInOut',
        onComplete: () => gift.destroy(),
      });
      // Let Puff remain tappable to replay the story while keeping the keepsake.
      const replayZone = scene.add.zone(puffAt.x, puffAt.y, puffAt.width, puffAt.height).setInteractive({ useHandCursor: true }).setName('story-star-replay');
      layer.add(replayZone);
      replayZone.on('pointerup', () => {
        replay = true;
        advanceWith('tapFriend', 'puff');
      });
      return;
    }

    const goal = beat.target ? spots[beat.target] : undefined;
    if (goal) {
      timer = scene.time.delayedCall(8000, () => showHint(goal));
    }

    // Interactive story tap zones ONLY for the active story objects that are not the tuft itself
    // (the tuft hotspot is already wired to SkyBounce in WorldScene, which calls our onLanding hook!).
    const activeZones: { key: string; at: Hotspot; trigger: 'tapFriend' | 'tapProp' | 'tapSpot' | 'reachFriend' }[] = [
      { key: 'puff', at: puffAt, trigger: beat.trigger === 'reachFriend' ? 'reachFriend' : 'tapFriend' },
    ];
    if (n === 2) activeZones.push({ key: 'star-drop', at: dropAt, trigger: 'tapProp' });
    if (n === 3) activeZones.push({ key: 'rainbow-kite', at: kiteAt, trigger: 'tapSpot' });

    for (const z of activeZones) {
      const zone = scene.add
        .zone(z.at.x, z.at.y, z.at.width, z.at.height)
        .setInteractive({ useHandCursor: true })
        .setName(`story-star-${z.key}`);
      layer.add(zone);
      zone.on('pointerdown', (p: Phaser.Input.Pointer) => {
        pressed = { id: p.id, key: z.key };
      });
      zone.on('pointerup', (p: Phaser.Input.Pointer) => {
        if (pressed?.id !== p.id || pressed.key !== z.key) return;
        pressed = undefined;
        if (!advanceWith(z.trigger, z.key)) {
          if (goal) showHint(goal);
          sound.play(Tones.tap);
        }
      });
    }
  }

  draw();
}
