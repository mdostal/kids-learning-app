import Phaser from 'phaser';
import { line } from '../../../content';
import { BOOP, HEART_SFX, HUG_SFX, HushSong, LANDMARK_SFX, LANDMARKS, lullaby, noteStem, type Landmark, type LandmarkId } from '../../../core/activities/letters/hush-song';
import { OWLET_ID } from '../../../core/lantern/voices';
import { Palette } from '../../../core/palette';
import { tuneMs } from '../../../core/tune';
import { markState } from '../../../services';
import { Tex } from '../../textures';
import { thereAndBack } from '../../steady';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { tapZone } from '../common';
import { drawLetter, drawWord } from './draw';
import { Points } from './kit';

/** The woods fill the activity area. */
const WOODS = { left: 60, top: 230, right: 1120, bottom: 790 };
const OWLET = { x: 590, y: 400 };
/** Where the freed notes wait above the nest, in lullaby order (brook, pines, chime). */
const SLOTS: Readonly<Record<LandmarkId, { x: number; y: number }>> = {
  brook: { x: 490, y: 300 },
  pines: { x: 590, y: 272 },
  chime: { x: 690, y: 300 },
};
/** Where each landmark stands, and how big its tap area and glow are. */
const SPOTS: Readonly<Record<LandmarkId, { x: number; y: number; w: number; h: number }>> = {
  brook: { x: 240, y: 690, w: 300, h: 120 },
  pines: { x: 940, y: 520, w: 240, h: 260 },
  chime: { x: 250, y: 420, w: 140, h: 190 },
};
/** Rocks and a mushroom: tap them and they only boop. */
const DECOYS: readonly { x: number; y: number; kind: 'rock' | 'mushroom' }[] = [
  { x: 460, y: 730, kind: 'rock' },
  { x: 760, y: 715, kind: 'mushroom' },
  { x: 1040, y: 740, kind: 'rock' },
];
const NOTE_R = 36;

/** What the owlet says when each note comes home (literal ids, for the lines check). */
const THANKS: Readonly<Record<LandmarkId, string>> = {
  brook: line('hush.owlet.thanks.brook'),
  pines: line('hush.owlet.thanks.pines'),
  chime: line('hush.owlet.thanks.chime'),
};

/**
 * Sleepy Owlet's Hush-Song (PANT-2637, docs/plan/phonics-core.md §4): dusk in
 * the pine woods. The owlet can't sleep; tap it, then find the three sounds
 * its song lost: tap a glowing landmark to hear it (b-b-b, shhh, ch-ch-ch),
 * tap again to free its note. Rocks and the mushroom only boop. The notes
 * play their sounds at the owlet (each shows its letters, a preview), the
 * lullaby plays with rising hearts, a wing-hug, and the owlet sleeps. Later
 * visits are quiet and dim; a tap on the nest sings the song again.
 */
export class HushSongView implements ActivityView {
  private readonly game: HushSong;
  private readonly points: Points;
  private readonly calm: boolean;
  private readonly replay: boolean;
  private owlet!: Phaser.GameObjects.Image;
  private readonly art = new Map<LandmarkId, Phaser.GameObjects.Container>();
  private readonly rings = new Map<LandmarkId, Phaser.GameObjects.Arc>();
  private readonly notes = new Map<LandmarkId, Phaser.GameObjects.Container>();
  private talkToken = 0;
  private singing = false;

  constructor(private readonly s: ActivityScene) {
    this.game = new HushSong(s.mode);
    this.calm = s.svc.progress.child.calm;
    this.replay = s.svc.progress.isDone(s.launch.worldId, s.launch.activityId);
    this.drawWoods();
    this.drawNest();
    for (const l of LANDMARKS) this.drawLandmark(l);
    DECOYS.forEach((d, i) => this.drawDecoy(d, i));
    this.points = new Points(s);
    if (this.replay) this.drawQuiet();
    markState('hush', this.replay ? 'quiet' : 'wake');
    markState('found', 0);
    s.setInstruction(this.replay ? line('hush.quiet') : line('hush.wake'));
  }

  intro(): string[] {
    return [this.replay ? line('hush.quiet') : line('hush.wake')];
  }

  start(): void {
    if (this.replay) {
      this.talk(line('hush.quiet'), false);
      this.s.setTarget(OWLET.x, OWLET.y);
      return;
    }
    this.retarget();
    this.talk(line('hush.owlet.yawn'), true, () => this.talk(line('hush.owlet.lost'), true, () => this.talk(line('hush.wake'), false)));
  }

  /**
   * Say a line as the owlet (its own voice) or the guide, then run `then`
   * when it ends. A newer line cancels `then`; muted, it runs after a beat.
   */
  private talk(id: string, owlet: boolean, then?: () => void): void {
    const token = ++this.talkToken;
    const spoke = owlet ? this.s.svc.lines.sayAs(OWLET_ID, id) : this.s.say(id);
    if (!spoke) {
      this.s.time.delayedCall(400, () => {
        if (token === this.talkToken) then?.();
      });
      return;
    }
    if (owlet) this.bob();
    if (!then) return;
    let ran = false;
    const go = () => {
      if (ran || token !== this.talkToken) return;
      ran = true;
      off();
      timer.remove();
      then();
    };
    const off = this.s.svc.lines.onSpeak((l, speaking) => {
      if (l.id === id && !speaking) go();
    });
    this.s.events.once(Phaser.Scenes.Events.SHUTDOWN, off);
    // In case a voice never reports the end of the line, go on after a generous guess.
    const words = this.s.svc.lines.get(id).text.split(/\s+/).length;
    const timer = this.s.time.delayedCall(1500 + words * 500, go);
  }

  /** Dusk in the pines: deep blue sky, a moon, stars, dark hills and a ground of needles. */
  private drawWoods(): void {
    const w = WOODS;
    const g = this.s.add.graphics().setDepth(0);
    g.fillStyle(Palette.nightHigh, 1).fillRoundedRect(w.left, w.top, w.right - w.left, w.bottom - w.top, 30);
    g.fillStyle(Palette.night, 1).fillRoundedRect(w.left, w.top + 150, w.right - w.left, w.bottom - w.top - 150, { tl: 0, tr: 0, bl: 30, br: 30 });
    g.fillStyle(Palette.star, 1).fillCircle(w.right - 110, w.top + 70, 38);
    g.fillStyle(Palette.nightHigh, 1).fillCircle(w.right - 94, w.top + 60, 34);
    for (const [x, y, r] of [
      [140, 270, 4], [330, 255, 3], [420, 330, 3], [760, 262, 4], [850, 320, 3], [960, 250, 3], [1060, 380, 3], [180, 350, 3],
    ])
      g.fillCircle(x, y, r);
    // Far pines along the hill.
    g.fillStyle(Palette.firDark, 0.55);
    for (let x = w.left + 20; x < w.right; x += 70) g.fillTriangle(x - 34, 600, x + 34, 600, x, 600 - 90 - ((x * 7) % 40));
    g.fillStyle(Palette.firDark, 1).fillRoundedRect(w.left, 590, w.right - w.left, w.bottom - 590, { tl: 0, tr: 0, bl: 30, br: 30 });
    g.fillStyle(Palette.fir, 0.35);
    for (const [x, y, rw] of [[180, 640, 200], [520, 770, 260], [880, 660, 220]]) g.fillEllipse(x, y, rw, rw * 0.22);
    g.lineStyle(5, Palette.ink, 0.25).strokeRoundedRect(w.left, w.top, w.right - w.left, w.bottom - w.top, 30);
  }

  /** The owlet's tree and nest, three dim note slots above it. */
  private drawNest(): void {
    const g = this.s.add.graphics().setDepth(1);
    g.fillStyle(Palette.woodDark, 1).fillRoundedRect(OWLET.x - 30, OWLET.y + 20, 60, 600 - OWLET.y + 10, 12);
    g.fillStyle(Palette.wood, 1).fillEllipse(OWLET.x, OWLET.y + 40, 190, 56);
    g.lineStyle(5, Palette.woodDark, 1).strokeEllipse(OWLET.x, OWLET.y + 40, 190, 56);
    for (const at of Object.values(SLOTS)) {
      g.lineStyle(4, Palette.silver, 0.35).strokeCircle(at.x, at.y, NOTE_R);
      this.noteMark(g, at.x, at.y, Palette.silver, 0.3);
    }
    this.owlet = this.s.add.image(OWLET.x, OWLET.y, Tex.CritterOwlet).setScale(1.3).setDepth(3);
    // The nest's rim in front of the owlet's feet.
    this.s.add.graphics().setDepth(4).fillStyle(Palette.wood, 1).fillEllipse(OWLET.x, OWLET.y + 52, 200, 36);
    tapZone(this.s, OWLET.x, OWLET.y + 10, 180, 150, () => this.tapOwlet()).setName('hush-owlet');
  }

  /** A little music note (a filled head and a stem), drawn at (x, y). */
  private noteMark(g: Phaser.GameObjects.Graphics, x: number, y: number, color: number, alpha = 1): void {
    g.fillStyle(color, alpha).fillEllipse(x - 6, y + 10, 22, 16);
    g.lineStyle(5, color, alpha).lineBetween(x + 4, y + 8, x + 4, y - 18);
    g.lineBetween(x + 4, y - 18, x + 16, y - 10);
  }

  private drawLandmark(l: Landmark): void {
    const at = SPOTS[l.id];
    const c = this.s.add.container(at.x, at.y).setDepth(2);
    const g = this.s.add.graphics();
    c.add(g);
    if (l.id === 'brook') {
      g.fillStyle(Palette.blue, 1).fillEllipse(0, 0, 280, 80);
      g.fillStyle(Palette.portal, 1).fillEllipse(-10, -4, 220, 46);
      g.lineStyle(5, Palette.portalLight, 0.9);
      for (const [x, y] of [[-70, -4], [10, 8], [80, -8]]) g.lineBetween(x - 22, y, x + 22, y);
      g.fillStyle(Palette.silverDark, 1).fillEllipse(-130, 20, 44, 28).fillEllipse(128, -18, 36, 24);
    } else if (l.id === 'pines') {
      for (const [x, h] of [[-70, 200], [10, 250], [85, 190]]) {
        g.fillStyle(Palette.woodDark, 1).fillRect(x - 9, 100 - 26, 18, 30);
        g.fillStyle(Palette.fir, 1).fillTriangle(x - 52, 100 - 22, x + 52, 100 - 22, x, 100 - h);
        g.fillStyle(Palette.firDark, 1).fillTriangle(x - 40, 100 - h * 0.45, x + 40, 100 - h * 0.45, x, 100 - h);
      }
    } else {
      // A wooden chime on a branch: three hanging bars and a clapper.
      g.lineStyle(14, Palette.woodDark, 1).lineBetween(-80, -80, 80, -90);
      g.lineStyle(3, Palette.silver, 1);
      for (const x of [-34, 0, 34]) g.lineBetween(x, -86, x, -50);
      for (const [x, h] of [[-34, 90], [0, 120], [34, 100]]) {
        g.fillStyle(Palette.wood, 1).fillRoundedRect(x - 11, -50, 22, h, 8);
        g.lineStyle(3, Palette.woodDark, 1).strokeRoundedRect(x - 11, -50, 22, h, 8);
      }
      g.fillStyle(Palette.earth, 1).fillCircle(0, 30, 12);
    }
    this.art.set(l.id, c);
    const r = Math.max(at.w, at.h) / 2 + 6;
    const ring = this.s.add.circle(at.x, at.y, r).setStrokeStyle(6, Palette.star, 0.9).setDepth(1).setVisible(false);
    this.rings.set(l.id, ring);
    tapZone(this.s, at.x, at.y, at.w, at.h, () => this.tapLandmark(l)).setName(`hush-${l.id}`);
  }

  private drawDecoy(d: (typeof DECOYS)[number], i: number): void {
    const c = this.s.add.container(d.x, d.y).setDepth(2);
    const g = this.s.add.graphics();
    if (d.kind === 'rock') {
      g.fillStyle(Palette.silverDark, 1).fillEllipse(0, 0, 90, 56);
      g.fillStyle(Palette.silver, 1).fillEllipse(-12, -10, 40, 18);
    } else {
      g.fillStyle(Palette.cream, 1).fillRoundedRect(-12, -6, 24, 40, 8);
      g.fillStyle(Palette.berry, 1).fillEllipse(0, -10, 86, 50);
      g.fillStyle(Palette.cream, 1).fillCircle(-20, -16, 7).fillCircle(14, -20, 6).fillCircle(4, -6, 5);
    }
    c.add(g);
    tapZone(this.s, d.x, d.y, 100, 80, () => this.tapDecoy(c)).setName(`hush-decoy-${i}`);
  }

  /** Later visits: the owlet is asleep, the woods dim, its song's notes resting above the nest. */
  private drawQuiet(): void {
    this.s.add.rectangle(WOODS.left, WOODS.top, WOODS.right - WOODS.left, WOODS.bottom - WOODS.top, Palette.nightHigh, 0.4).setOrigin(0).setDepth(5);
    for (const l of LANDMARKS) this.placeNote(l, SLOTS[l.id]).setDepth(6).setAlpha(0.7);
    this.owlet.setDepth(6);
    this.zzz();
  }

  /** Little z's drift up from the sleeping owlet. */
  private zzz(): void {
    const g = this.s.add.graphics().setDepth(7);
    drawLetter(g, 'z', 0, 0, 0.32, Palette.silver);
    g.setPosition(OWLET.x + 60, OWLET.y - 50);
    if (this.calm) return;
    this.s.tweens.add({ targets: g, y: OWLET.y - 110, alpha: 0, duration: 2200, repeat: -1 });
  }

  /** The owlet bobs when it talks. */
  private bob(): void {
    this.s.tweens.killTweensOf(this.owlet);
    this.owlet.setY(OWLET.y);
    thereAndBack(this.s, this.owlet, { y: OWLET.y - 10 }, { duration: 160, repeat: 1 });
  }

  /** A freed note: a gold disc with a music note on it. */
  private placeNote(l: Landmark, at: { x: number; y: number }): Phaser.GameObjects.Container {
    const c = this.s.add.container(at.x, at.y).setDepth(8);
    const g = this.s.add.graphics();
    g.fillStyle(Palette.gold, 1).fillCircle(0, 0, NOTE_R);
    g.lineStyle(4, Palette.goldDark, 1).strokeCircle(0, 0, NOTE_R);
    this.noteMark(g, 0, 0, Palette.ink);
    c.add(g);
    this.notes.set(l.id, c);
    return c;
  }

  private tapOwlet(): void {
    if (this.replay) return this.singAgain();
    if (this.s.locked) return;
    if (this.game.wake() !== 'woke') {
      this.bob();
      return;
    }
    markState('hush', 'hunt');
    this.s.pop(this.owlet);
    this.retarget();
    for (const l of LANDMARKS) this.glowRing(l.id);
    this.s.setInstruction(line('hush.hunt'));
    this.talk(line('hush.hunt'), false);
  }

  /**
   * What to tap next (data-target, for the tests and the guide ring): the
   * owlet, then a landmark that is singing (to free it) or else the first
   * still asleep; nothing once the notes fly home.
   */
  private retarget(): void {
    if (this.game.phase === 'wake') return this.s.setTarget(OWLET.x, OWLET.y);
    const next = this.game.waiting.find((l) => this.game.stateOf(l.id) === 'singing') ?? this.game.waiting[0];
    if (this.game.phase !== 'hunt' || !next) return this.s.clearTarget();
    this.s.setTarget(SPOTS[next.id].x, SPOTS[next.id].y);
  }

  private glowRing(id: LandmarkId): void {
    const ring = this.rings.get(id)!.setVisible(true);
    if (this.calm) return;
    this.s.tweens.add({ targets: ring, scale: 1.06, alpha: 0.45, duration: 900, yoyo: true, repeat: -1 });
  }

  private tapLandmark(l: Landmark): void {
    if (this.s.locked || this.replay) return;
    const step = this.game.tap(l.id);
    if (step === 'none') {
      // Before the hunt, the owlet asks first; a found landmark just rests.
      if (this.game.phase === 'wake') this.talk(line('hush.wake'), false);
      return;
    }
    const art = this.art.get(l.id)!;
    const key = `hush${l.id[0].toUpperCase()}${l.id.slice(1)}`;
    if (step === 'hear') {
      markState(key, 'singing');
      this.s.svc.sound.play(LANDMARK_SFX[l.id]);
      this.wiggle(l.id, art);
      this.retarget();
      this.s.setInstruction(line('hush.free'));
      this.talk(l.line, false, () => this.talk(line('hush.free'), false));
      return;
    }
    // Free the note: it rises from the landmark and floats to its place above the nest.
    markState(key, 'found');
    markState('found', this.game.foundCount);
    this.points.set(this.game.points);
    this.retarget();
    this.s.svc.sound.play(noteStem(l));
    const ring = this.rings.get(l.id)!;
    this.s.tweens.killTweensOf(ring);
    ring.destroy();
    const at = SPOTS[l.id];
    const note = this.placeNote(l, { x: at.x, y: at.y - 40 }).setScale(0.4);
    this.s.tweens.add({ targets: note, x: SLOTS[l.id].x, y: SLOTS[l.id].y, scale: 1, duration: 900, ease: 'Sine.easeInOut' });
    if (step === 'all-found') {
      this.s.locked = true;
      this.talk(THANKS[l.id], true, () => this.stitch());
      return;
    }
    this.s.setInstruction(line('hush.hunt'));
    this.talk(THANKS[l.id], true);
  }

  /** The landmark acts out its sound: the brook ripples, the pines sway, the chime swings. */
  private wiggle(id: LandmarkId, art: Phaser.GameObjects.Container): void {
    this.s.tweens.killTweensOf(art);
    art.setAngle(0).setScale(1);
    if (id === 'pines') thereAndBack(this.s, art, { angle: 4 }, { duration: 320, repeat: 2, ease: 'Sine.easeInOut' });
    else if (id === 'chime') thereAndBack(this.s, art, { angle: -7 }, { duration: 180, repeat: 3, ease: 'Sine.easeInOut' });
    else thereAndBack(this.s, art, { scaleX: 1.06, scaleY: 0.94 }, { duration: 140, repeat: 3 });
  }

  private tapDecoy(c: Phaser.GameObjects.Container): void {
    if (this.s.locked || this.game.decoy() !== 'boop') return;
    this.s.svc.sound.play(BOOP);
    this.s.tweens.killTweensOf(c);
    c.setScale(1);
    thereAndBack(this.s, c, { scaleX: 1.12, scaleY: 0.88 }, { duration: 110 });
  }

  /** Beat 3: the notes go home. Each one hops, plays its note and sound, and shows its letters. */
  private stitch(): void {
    markState('hush', 'stitch');
    this.talk(line('hush.stitch'), false, () => this.stitchNote(0));
  }

  private stitchNote(i: number): void {
    if (i >= LANDMARKS.length) return this.hush();
    const l = LANDMARKS[i];
    const note = this.notes.get(l.id)!;
    this.s.svc.sound.play(noteStem(l));
    thereAndBack(this.s, note, { y: (rest) => rest - 18, scale: 1.2 }, { duration: 200 });
    // The letter preview: the sound's letters, on a little cream tag under the note.
    const tag = this.s.add.graphics().setDepth(9);
    const y = SLOTS[l.id].y + NOTE_R + 26;
    tag.fillStyle(Palette.cream, 1).fillRoundedRect(SLOTS[l.id].x - 38, y - 22, 76, 44, 14);
    drawWord(tag, l.sound, SLOTS[l.id].x, y, 0.36);
    tag.setAlpha(0);
    this.s.tweens.add({ targets: tag, alpha: 1, duration: 250 });
    markState('preview', l.sound);
    this.talk(l.line, false, () => this.stitchNote(i + 1));
  }

  /** Beat 4: the lullaby with rising hearts, the wing-hug, goodnight, and the star. */
  private hush(): void {
    this.game.stitched();
    markState('hush', 'hush');
    this.sing(() => {
      this.hug();
      this.talk(line('hush.owlet.hug'), true, () =>
        this.talk(line('hush.owlet.goodnight'), true, () => {
          this.zzz();
          this.s.finish(line('hush.done'));
        }),
      );
    });
  }

  /** Play the lullaby: the notes glow in turn and hearts float up from the nest. Calls `done` when it ends. */
  private sing(done: () => void): void {
    this.singing = true;
    const song = lullaby();
    const ms = tuneMs(song);
    this.s.svc.sound.play(song);
    markState('lullaby', 'playing');
    const hearts = Math.floor(ms / 900);
    for (let i = 0; i < hearts; i++) this.s.time.delayedCall(i * 900, () => this.heart(i));
    for (const note of this.notes.values())
      thereAndBack(this.s, note, { scale: 1.1 }, { duration: 500, repeat: Math.floor(ms / 1000) - 1 });
    this.s.time.delayedCall(ms, () => {
      this.singing = false;
      markState('lullaby', 'done');
      done();
    });
  }

  /** One musical heart rises and fades; every third one rings softly. */
  private heart(i: number): void {
    if (i % 3 === 0) this.s.svc.sound.play(HEART_SFX);
    const x = OWLET.x + (((i * 53) % 220) - 110);
    const g = this.s.add.graphics().setDepth(10);
    g.fillStyle(i % 2 ? Palette.cheek : Palette.berry, 1);
    g.fillCircle(-11, -6, 13).fillCircle(11, -6, 13).fillTriangle(-23, -1, 23, -1, 0, 24);
    g.setPosition(x, OWLET.y - 20);
    this.s.tweens.add({ targets: g, y: OWLET.y - 280, alpha: 0, duration: 3000, ease: 'Sine.easeOut', onComplete: () => g.destroy() });
    // steady-ok: the heart is made here for this one float and destroyed when it ends
    if (!this.calm) this.s.tweens.add({ targets: g, x: x + 24, duration: 750, yoyo: true, repeat: 1, ease: 'Sine.easeInOut' });
  }

  /** The wing-hug: two wings wrap round and the owlet squeezes. */
  private hug(): void {
    this.s.svc.sound.play(HUG_SFX);
    markState('hug', 'yes');
    const wings = this.s.add.graphics().setDepth(5);
    wings.fillStyle(Palette.earthDark, 1).fillEllipse(-62, 0, 44, 90).fillEllipse(62, 0, 44, 90);
    wings.setPosition(OWLET.x, OWLET.y).setScale(0.2, 1);
    // steady-ok: the wings are made here for this one hug and destroyed when it ends
    this.s.tweens.add({ targets: wings, scaleX: 1, duration: 300, yoyo: true, hold: 900, onComplete: () => wings.destroy() });
    thereAndBack(this.s, this.owlet, { scaleX: 1.42, scaleY: 1.2 }, { duration: 300, hold: 900 });
  }

  /** Later visits: a tap on the nest sings the hush-song again. */
  private singAgain(): void {
    if (this.singing) return;
    this.singing = true;
    this.s.clearTarget();
    this.talk(line('hush.owlet.again'), true, () => this.sing(() => markState('hush', 'quiet')));
  }
}
