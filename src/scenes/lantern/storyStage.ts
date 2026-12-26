import Phaser from 'phaser';
import { line } from '../../content';
import { sewingOpen, GARDEN_STORY, MOUNDS, SHELL_STORY, SOUP_STORY, beatDone, heldProp, nextBeat, storyOpen, type Story } from '../../core/lantern/stories';
import { STORY_PROP_FRAME, STORY_PROPS_KEY } from '../../core/lantern/assets';
import { HOME_HOUSES, HOME_MAP, toScreen, type Pt, type TrailNode } from '../../core/lantern/homeMap';
import { dayOf } from '../../core/progress';
import { Tones } from '../../core/sound';
import type { PuppetView } from '../../puppet/phaser/PuppetView';
import { markState, services } from '../../services';
import type { DevEditableObject } from './devMapOverlay';
import { heartBurst } from './heartBurst';
import { storyPicture } from './storyPictures';
import { thereAndBack } from '../steady';

const DEPTH = 31000;
type Actor = PuppetView | Phaser.GameObjects.Image;

/** Home-map stories with a waiting friend. All interactive pictures are rebuilt
 * from the saved step. Only the current finger and short effects are transient. */
export class StoryStage {
  private layer: Phaser.GameObjects.Layer;
  private carry?: Phaser.GameObjects.Image;
  private press?: { id: number; last: Pt; distance: number; act: () => void; rub: boolean; at: Pt; radius: number };
  private crab?: Phaser.GameObjects.Image;
  private readonly home: Pt;
  private readonly propOverrides = new Map<string, Pt>();
  private devPreview = false;
  private finishing = false;
  waiting = false;

  constructor(private scene: Phaser.Scene, private hero: PuppetView, private pip: PuppetView,
    private busy: () => boolean, private syncFriends: () => void) {
    this.home = { x: pip.x, y: pip.y };
    this.layer = scene.add.layer().setDepth(DEPTH);
    // Measure travel on the painting, including a back-and-forth scrub. Keep
    // the whole stroke on one target even when the finger crosses a neighbour.
    const track = (p: Phaser.Input.Pointer) => {
      const press = this.press;
      if (!press || press.id !== p.id) return;
      const pos = scene.cameras.main.getWorldPoint(p.x, p.y);
      const length = Math.hypot(pos.x - press.last.x, pos.y - press.last.y);
      const inside = Math.hypot(pos.x - press.at.x, pos.y - press.at.y) <= press.radius;
      if (inside && length > 0) {
        const previous = press.distance;
        press.distance += length / HOME_MAP.scale;
        if (press.rub && Math.floor(previous / 18) !== Math.floor(press.distance / 18)) {
          const fleck = scene.add.circle(pos.x, pos.y, 6, 0xfff7dd).setDepth(DEPTH + 1);
          scene.tweens.add({ targets: fleck, y: pos.y - 24, alpha: 0, duration: 250, onComplete: () => fleck.destroy() });
        }
      }
      press.last = pos;
      return inside;
    };
    scene.input.on('pointermove', track);
    scene.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      const press = this.press;
      if (!press || press.id !== p.id) return;
      const inside = track(p);
      this.press = undefined;
      if (!this.busy() && ((inside && press.distance < 30) || (press.rub && press.distance >= 60))) press.act();
    });
    scene.input.on('pointerupoutside', (p: Phaser.Input.Pointer) => {
      if (this.press?.id === p.id) this.press = undefined;
    });
    const cancel = () => { this.press = undefined; };
    scene.events.on('pause', cancel);
    scene.events.once('shutdown', () => scene.events.off('pause', cancel));
  }

  private get progress() { return services(this.scene).progress; }

  /** Show story props in Dev Map Editor so soup & shell props can be positioned at any time. */
  setDevMode(editing: boolean): void {
    if (this.devPreview === editing) return;
    this.devPreview = editing;
    this.sync();
  }

  private propPt(id: string, fallback: Pt): Pt {
    return this.propOverrides.get(id) ?? fallback;
  }

  /** Dev-mode editable handles for Soup Story & Shell Story interactive props. */
  getDevObjects(savedProps?: Readonly<Record<string, Pt>>): DevEditableObject[] {
    const specs: { id: string; label: string; pt: Pt; radius: number }[] = [
      ...GARDEN_STORY.turnips.map((pt, i) => ({ id: `story-turnip-${i}`, label: `Story Turnip ${i + 1}`, pt, radius: 30 })),
      { id: 'story-barrel', label: 'Story Wash Barrel', pt: GARDEN_STORY.barrel, radius: 42 },
      { id: 'story-pot', label: 'Story Soup Pot', pt: GARDEN_STORY.pot, radius: 44 },
      ...MOUNDS.map((pt, i) => ({ id: `story-mound-${i}`, label: `Shell Sand Mound ${i + 1}`, pt, radius: 36 })),
      { id: 'story-crab', label: 'Shell Story Crab', pt: SHELL_STORY.waitAt, radius: 42 },
    ];
    return specs.map((s) => {
      const initial = savedProps?.[s.id] ?? this.propPt(s.id, s.pt);
      const handle: DevEditableObject = {
        id: s.id,
        kind: 'prop',
        label: s.label,
        pt: { x: initial.x, y: initial.y },
        radius: s.radius,
        moveTo: (pt) => {
          this.propOverrides.set(s.id, { x: pt.x, y: pt.y });
          handle.pt = { x: pt.x, y: pt.y };
          this.sync();
        },
      };
      if (savedProps?.[s.id]) this.propOverrides.set(s.id, { x: savedProps[s.id]!.x, y: savedProps[s.id]!.y });
      return handle;
    });
  }

  tick(): void {
    this.carry?.setPosition(this.hero.x + this.hero.facing * 38, this.hero.y - 48);
  }

  private hit(at: Pt, radius: number, act: () => void, rub = false): void {
    const zone = this.scene.add.zone(at.x, at.y, radius*2, radius*2).setInteractive({ useHandCursor: true });
    this.layer.add(zone);
    zone.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.busy() || this.finishing || (this.press && this.press.id !== p.id)) return;
      const last = this.scene.cameras.main.getWorldPoint(p.x, p.y);
      this.press = { id: p.id, last, distance: 0, act, rub, at, radius: radius + 24 * HOME_MAP.scale };
    });
  }

  private hint(at: Pt, radius: number): void {
    const ring = this.scene.add.circle(at.x, at.y, radius, 0xffeb91, .12).setStrokeStyle(5, 0xfff6b2, .95);
    this.layer.add(ring);
    ring.setVisible(false);
    const timer = this.scene.time.delayedCall(8000, () => ring.setVisible(true));
    ring.once('destroy', () => timer.remove());
    if (!this.progress.child.calm) {
      const pulse = this.scene.tweens.add({ targets: ring, scale: 1.13, alpha: .55, duration: 800, yoyo: true, repeat: -1 });
      ring.once('destroy', () => pulse.stop());
    }
  }

  sync(): void {
    this.press = undefined;
    this.layer.removeAll(true);
    const saves = this.progress.child.stories ?? {};
    const held = heldProp(saves);
    this.carry = undefined;
    if (held && held.story !== 'mitten') {
      this.carry = storyPicture(this.scene, held.key, 66);
      this.layer.add(this.carry);
      this.tick();
    }
    markState('storyCarry', held?.key ?? '');
    if (sewingOpen(saves, dayOf(new Date()))) {
      const door = toScreen(HOME_HOUSES.find(h => h.id === 'house')!);
      const y = door.y - 62;
      this.layer.add([this.scene.add.circle(door.x, y, 37, 0xfffae6).setStrokeStyle(4, 0xc18744),
        storyPicture(this.scene, 'button', 55).setPosition(door.x, y),
        this.scene.add.triangle(door.x, y+43, 0,0, 24,0, 12,14, 0xfffae6)]);
    }
    if (this.devPreview) {
      // Draw preview thumbnails for all story props while Dev Map Editor is active
      GARDEN_STORY.turnips.forEach((pt, i) => {
        const at = toScreen(this.propPt(`story-turnip-${i}`, pt));
        this.layer.add(storyPicture(this.scene, 'muddy', 65).setPosition(at.x, at.y).setAlpha(0.85));
      });
      const barrelAt = toScreen(this.propPt('story-barrel', GARDEN_STORY.barrel));
      this.layer.add(storyPicture(this.scene, 'barrel', 98).setPosition(barrelAt.x, barrelAt.y).setAlpha(0.85));
      const potAt = toScreen(this.propPt('story-pot', GARDEN_STORY.pot));
      this.layer.add(storyPicture(this.scene, 'pot', 105).setPosition(potAt.x, potAt.y).setAlpha(0.85));
      MOUNDS.forEach((pt, i) => {
        const at = toScreen(this.propPt(`story-mound-${i}`, pt));
        this.layer.add(storyPicture(this.scene, 'mound', 84).setPosition(at.x, at.y).setAlpha(0.85));
      });
      const crabAt = toScreen(this.propPt('story-crab', SHELL_STORY.waitAt));
      this.layer.add(storyPicture(this.scene, 'crab', 112).setPosition(crabAt.x, crabAt.y).setAlpha(0.85));
      return;
    }
    for (const story of [SOUP_STORY, SHELL_STORY]) {
      const p = saves[story.id];
      const beat = p?.beat ?? 0, step = p?.step ?? 0;
      const state = beat + '/' + story.beats.length + (step ? ':'+step : '') + (p?.keepsake ? ':kept' : '');
      markState(story === SOUP_STORY ? 'storySoup' : 'storyShell', state);
      if (!storyOpen(story, saves)) continue;
      const done = !nextBeat(story, p);
      const replay = done && p?.day !== dayOf(new Date());
      const soup = story === SOUP_STORY;
      const waitPt = soup ? story.waitAt : this.propPt('story-crab', story.waitAt);
      const at = toScreen(waitPt);
      const face = { x: at.x, y: at.y - (soup ? 72 : 0) };
      if (soup) {
        this.waiting = !done || replay || this.finishing;
        const pos = this.waiting ? at : this.home;
        this.pip.setPosition(pos.x, pos.y).setDepth(pos.y);
        this.syncFriends();
      } else {
        this.crab = storyPicture(this.scene, done ? 'snug' : 'crab', 112).setPosition(at.x, at.y);
        this.layer.add(this.crab);
      }
      if (done && !replay) continue;
      const friend = () => {
        if (replay) this.progress.replayStory(story.id);
        this.act(story, 'friend', face);
      };
      if (!beat || replay || beat === story.beats.length - 1) {
        const bubble = { x: at.x + (soup ? 0 : 70), y: face.y - (soup ? 115 : 94) };
        this.layer.add([this.scene.add.circle(bubble.x, bubble.y, 39, 0xfffcf0).setStrokeStyle(4, 0xe19b51),
          storyPicture(this.scene, story.prop, 60).setPosition(bubble.x, bubble.y)]);
        this.hit(bubble, 43, friend);
        this.hint(face, 65);
      }
      this.hit(face, 66, friend);
      if (!beat || replay) continue;
      if (soup) {
        if (beat === 1) GARDEN_STORY.turnips.forEach((pt, i) => {
          if (!((p?.picked ?? 0) & (1 << i))) this.object(story, 'turnips', this.propPt(`story-turnip-${i}`, pt), 'muddy', 65, true, i);
        });
        if (beat <= 3) {
          this.object(story, 'barrel', this.propPt('story-barrel', GARDEN_STORY.barrel), 'barrel', 98, beat === 2);
          this.object(story, 'pot', this.propPt('story-pot', GARDEN_STORY.pot), beat === 3 && step ? 'potOpen' : 'pot', 105, beat === 3);
        }
      } else {
        MOUNDS.forEach((pt, i) => {
          if (i === 2 && beat === 3) return;
          const buried = beat === 1 && step <= i;
          this.object(story, beat === 1 ? 'mounds' : i === 2 ? 'spiral' : 'wrong', this.propPt(`story-mound-${i}`, pt),
            buried ? 'mound' : 'spiral', buried ? 84 : [34, 96, 66][i], beat === 1 ? step === i : i === 2);
        });
      }
    }
  }

  private object(story: Story, target: string, pt: Pt, key: string, size: number, active: boolean, index?: number) {
    const at = toScreen(pt);
    if (active) this.hint(at, size/2 + 3);
    const image = storyPicture(this.scene, key, size).setPosition(at.x, at.y);
    this.layer.add(image);
    this.hit(at, Math.max(42, size/2 + 8), () => {
      if (!this.act(story, target, at, index)) {
        this.wiggle(image);
        if (target === 'wrong' && this.crab) this.wiggle(this.crab);
      }
    }, target === 'barrel' || target === 'mounds');
  }

  /** The stirring ladle, its bowl at (0, 0) and the handle up to the right: painted, else drawn. */
  private ladle(): Phaser.GameObjects.Image | Phaser.GameObjects.Graphics {
    if (this.scene.textures.exists(STORY_PROPS_KEY)) {
      return this.scene.add.image(0, 0, STORY_PROPS_KEY, STORY_PROP_FRAME.ladle).setDisplaySize(68, 68).setOrigin(0.3, 0.8);
    }
    const ladle = this.scene.add.graphics();
    ladle.lineStyle(8, 0x803e26).lineBetween(0,0,26,-52);
    ladle.fillStyle(0xb67039).fillEllipse(0,0,38,22).fillStyle(0xffce57).fillEllipse(0,-3,29,11);
    return ladle;
  }

  private wiggle(actor: Actor) {
    thereAndBack(this.scene, actor, { angle: this.progress.child.calm ? 4 : 12 }, { repeat: 1, duration: 110 });
  }

  arrive(node: TrailNode) {
    for (const story of [SOUP_STORY, SHELL_STORY]) {
      const p = this.progress.storyProgress(story.id);
      const beat = nextBeat(story, p);
      if (beat?.node !== node || this.busy() || this.finishing) continue;
      if (beat.trigger === 'reachFriend') this.act(story, 'friend', toScreen(story.waitAt));
      if (beat.trigger === 'bringTo' && !p?.step) this.act(story, 'pot', toScreen(GARDEN_STORY.pot));
    }
  }

  private act(story: Story, target: string, at: Pt, index?: number): boolean {
    const { progress, sound, lines } = services(this.scene);
    const p = progress.storyProgress(story.id);
    const beat = nextBeat(story, p);
    if (!beat) return false;
    const step = p?.step ?? 0;
    const held = heldProp(progress.child.stories ?? {});
    if ((beat.target ?? 'friend') !== target) {
      sound.play(Tones.oops);
      if (target === 'pot' && beat.target === 'barrel') this.scatter(toScreen(GARDEN_STORY.barrel), 0xb5faff);
      return false;
    }
    if ((beat.trigger === 'tapProp' || beat.trigger === 'bringTo') && held && held.story !== story.id) {
      lines.say(line('lantern.story.paws-full'));
      return false;
    }
    const done = beatDone(beat, { trigger: beat.trigger, target: beat.target, tapCount: step + 1 });
    if (done) progress.advanceStory(story.id);
    else progress.stepStory(story.id, index);
    const spoken = done ? beat.line : beat.countLines?.[step];
    if (spoken) lines.say(line(spoken));
    const soup = story === SOUP_STORY;
    this.finishing = beat.trigger === 'reachFriend';
    this.sync();
    const actor = soup ? this.pip : this.crab!;
    sound.play(this.finishing ? Tones.sparkle : Tones.tap);
    if (this.finishing) this.payoff(actor, soup);
    else if (target === 'friend') {
      if (soup) this.pip.puppet.play('shiver');
      this.wiggle(actor);
    } else {
      const source = target === 'mounds' ? toScreen(MOUNDS[step]) : at;
      this.scatter(source, target === 'barrel' ? 0xb5faff : target === 'turnips' ? 0x985a38 : 0xffe5a0);
      if (target === 'pot' && step) {
        const ladle = this.ladle().setDepth(DEPTH+2).setPosition(at.x, at.y-8);
        this.scene.tweens.chain({ targets: ladle, tweens: [
          { x: at.x-24, angle: -35, duration: 180 },
          { x: at.x+22, angle: 25, duration: 270 },
          { x: at.x, y: at.y-(done ? 65 : 8), angle: done ? 60 : 0, duration: 220 },
        ], onComplete: () => ladle.destroy() });
        if (!done) return true;
      }
      if (target === 'barrel' || target === 'turnips' || target === 'pot') {
        const key = target === 'barrel' ? 'clean' : target === 'turnips' ? 'muddy' : done ? 'bowl' : 'clean';
        const item = storyPicture(this.scene, key, 60).setPosition(at.x, at.y).setDepth(DEPTH+1);
        thereAndBack(this.scene, item, { y: at.y-75, angle: 25 }, { duration: 360, ease: 'Quad.easeOut', onComplete: () => item.destroy() });
      }
    }
    return true;
  }

  private scatter(pt: Pt, color: number) {
    for (let i=0; i<(this.progress.child.calm ? 3 : 9); i++) {
      const dot = this.scene.add.circle(pt.x, pt.y, 4+i%5, color).setDepth(DEPTH+2);
      const dx = (Math.random()-.5)*150;
      this.scene.tweens.chain({ targets: dot, tweens: [
        { x: pt.x+dx/2, y: pt.y-50-Math.random()*42, duration: 220, ease: 'Quad.easeOut' },
        { x: pt.x+dx, y: pt.y+12, alpha: 0, duration: 340, ease: 'Quad.easeIn' },
      ], onComplete: () => dot.destroy() });
    }
  }

  private payoff(actor: Actor, soup: boolean) {
    const calm = this.progress.child.calm;
    const dir = actor.x < this.hero.x ? -1 : 1;
    this.hero.facing = dir;
    this.hero.puppet.play('cheer');
    if (soup) this.pip.puppet.play('cheer');
    const x = this.hero.x + dir * 88, y = this.hero.y - (soup ? 0 : 53);
    const at = { x: x-dir*42, y: this.hero.y-67 };
    const gift = storyPicture(this.scene, soup ? 'bowl' : 'spiral', 70).setPosition(this.hero.x, this.hero.y-46).setDepth(DEPTH+3);
    this.scene.tweens.add({targets: gift, ...at, duration: 360, hold: soup ? 450 : 0, onComplete: () => {
      this.scene.tweens.add({targets: gift, x: this.scene.cameras.main.scrollX+72, y: this.scene.cameras.main.scrollY+70,
        scale: .1, alpha: .3, duration: 600, ease: 'Sine.easeIn', onComplete: () => gift.destroy()});
    }});
    thereAndBack(this.scene, this.hero, { angle: dir*(calm ? 4 : 10) }, { delay: 320, duration: 300, hold: 400 });
    this.scene.tweens.chain({ targets: actor, tweens: [
      { x, y, duration: 350, ease: 'Sine.easeOut' },
      // steady-ok: a step of the payoff's tweens.chain (its onStart work, then `angle: 0`); `finishing` keeps a second payoff from starting
      { angle: -dir*(calm ? 4 : 15), y: y-(soup ? 0 : 25), duration: soup ? 320 : 130, yoyo: true, repeat: soup ? 0 : 2,
        onStart: () => {
          if (!soup) {
            this.hero.puppet.play('wave');
            this.scatter(at, 0xc2fff5);
            services(this.scene).sound.play(Tones.clap);
          }
          heartBurst(this.scene, {x: at.x, y: at.y-90}, calm ? 3 : 6, DEPTH+5, soup ? [0xffc67b,0xffefa9] : [0x42cfbf,0x94e6fc]);
        } },
      { angle: 0, duration: 500 },
    ], onComplete: () => { this.finishing = false; this.sync(); } });
  }
}
