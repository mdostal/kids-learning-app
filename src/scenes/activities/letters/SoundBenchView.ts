import Phaser from 'phaser';
import { line } from '../../../content';
import { SoundBench, type BlendRound, type FindRound } from '../../../core/activities/letters/sound-bench';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { tapZone } from '../common';
import { CabinLadder, cabinSoundLine, drawGrapheme, drawMouth, mouthOf, SlideRow } from './cabin';
import { addPicture, nameLine, Points, roundBox, sayThenRun, wordLine } from './kit';
import { BENCH_CX, MOUTH, MOUTH_CARD, SLED_CARD, SLED_TRACK_Y, sledChoiceAt, SLIDE_TILE, slideTileAt, SOUND_CARD, soundCardAt } from './layout';

const TILE_COLORS = [Palette.cream, Palette.portalLight, Palette.guideBelly];

/**
 * The Sound Bench (Reading Cabin core call-out, PANT-2636): a sound plays
 * while the plush mouth card shows how it is made; tap the tile that makes
 * it. Tap the mouth to hear it again. The phonics ladder plans each sitting
 * (wins, a stretch or two, a step down after two misses) and remembers every
 * answer, and a sitting ends on one slide-and-pick word once two can be read.
 */
export class SoundBenchView implements ActivityView {
  private readonly ladder: CabinLadder;
  private readonly game: SoundBench;
  private readonly points: Points;
  private readonly roundObjects: Phaser.GameObjects.GameObject[] = [];
  private readonly mouth: Phaser.GameObjects.Graphics;
  private row?: SlideRow;
  private at = new Map<string, { x: number; y: number }>();

  constructor(private readonly s: ActivityScene) {
    this.ladder = new CabinLadder(s);
    this.game = new SoundBench(s.mode, s.rng, this.ladder.rec);
    // The sitting count went up: save it now, so leaving early still counts the visit.
    this.ladder.save();
    this.points = new Points(s);
    this.mouth = s.add.graphics({ x: MOUTH.x, y: MOUTH.y });
    tapZone(s, MOUTH.x, MOUTH.y, MOUTH_CARD.width, MOUTH_CARD.height, () => this.replay()).setName('mouth');
    this.showRound();
  }

  intro(): string[] {
    return [line('letters.bench.intro'), ...this.ask()];
  }

  /** What the bench says to ask the current round. */
  private ask(): string[] {
    const r = this.game.current;
    if (!r) return [];
    if (r.step === 'blend') return [line('letters.bench.blend')];
    // A sound never asked before is introduced first: "A new sound! Watch my mouth."
    const fresh = (this.game.rec.sounds[r.answer]?.attempts ?? 0) === 0;
    return [...(fresh ? [line('letters.bench.new')] : []), line('letters.bench.find'), cabinSoundLine(r.answer)];
  }

  private replay(): void {
    const r = this.game.current;
    if (!r || this.s.locked) return;
    this.s.pop(this.mouth);
    this.s.sayChain(r.step === 'find' ? [cabinSoundLine(r.answer)] : r.sounds.map(cabinSoundLine));
  }

  private clear(): void {
    this.row?.destroy();
    this.row = undefined;
    this.roundObjects.forEach((o) => o.destroy());
    this.roundObjects.length = 0;
    this.at.clear();
  }

  private showRound(): void {
    this.clear();
    const r = this.game.current;
    if (!r) return;
    if (r.step === 'find') this.showFind(r);
    else this.showBlend(r);
    this.points.set(this.game.points);
  }

  private showFind(r: FindRound): void {
    markState('sound', r.answer);
    markState('bench', r.prompt.kind);
    // A rescaffolded sound gets the big mouth card.
    const big = r.prompt.scaffold ? 1.15 : 1;
    drawMouth(this.mouth, mouthOf(r.answer), MOUTH_CARD.width * big, MOUTH_CARD.height * big);
    this.s.pop(this.mouth);
    r.choices.forEach((id, i) => {
      const at = soundCardAt(i, r.choices.length);
      this.at.set(id, at);
      const g = this.s.add.graphics({ x: at.x, y: at.y });
      roundBox(g, 0, 0, SOUND_CARD.width, SOUND_CARD.height, TILE_COLORS[i % TILE_COLORS.length], Palette.ink, 30);
      const t = drawGrapheme(this.s, g, id, SOUND_CARD.height);
      g.setScale(0);
      this.s.tweens.add({ targets: g, scale: 1, duration: 300, delay: i * 80, ease: 'Back.easeOut' });
      const zone = tapZone(this.s, at.x, at.y, SOUND_CARD.width, SOUND_CARD.height, () => this.answer(id, g)).setName(`bench-${id}`);
      this.roundObjects.push(g, zone);
      if (t) this.roundObjects.push(t);
    });
    const target = this.at.get(r.answer)!;
    this.s.setTarget(target.x, target.y);
  }

  private showBlend(r: BlendRound): void {
    markState('word', r.answer);
    markState('bench', 'blend');
    drawMouth(this.mouth, mouthOf(r.sounds[0]), MOUTH_CARD.width, MOUTH_CARD.height);
    const n = r.sounds.length;
    this.row = new SlideRow(this.s, {
      at: r.sounds.map((_, i) => slideTileAt(i, n, BENCH_CX, SLED_TRACK_Y)),
      width: SLIDE_TILE.width,
      height: SLIDE_TILE.height,
      face: (i, g) => {
        const t = drawGrapheme(this.s, g, r.sounds[i], SLIDE_TILE.height);
        if (t) this.roundObjects.push(t);
      },
      reach: (i) => {
        const said = this.game.slide(i);
        if (said.length === 0) return;
        this.row?.light(this.game.track.passed);
        // The mouth card follows the sound being said.
        drawMouth(this.mouth, mouthOf(said[said.length - 1]), MOUTH_CARD.width, MOUTH_CARD.height);
        const ids = said.map(cabinSoundLine);
        if (this.game.track.complete) {
          ids.push(wordLine(r.answer));
          const target = this.at.get(r.answer)!;
          this.s.setTarget(target.x, target.y);
        }
        this.s.sayChain(ids);
      },
      name: 'slide-track',
    });
    r.choices.forEach((w, i) => {
      const at = sledChoiceAt(i, r.choices.length, BENCH_CX);
      this.at.set(w, at);
      const g = this.s.add.graphics();
      roundBox(g, at.x, at.y, SLED_CARD.width, SLED_CARD.height, Palette.white, Palette.snowShade, 30);
      const pic = addPicture(this.s, this.game.word(w).picture, at.x, at.y, SLED_CARD.width - 40, SLED_CARD.height - 40);
      const z = tapZone(this.s, at.x, at.y, SLED_CARD.width, SLED_CARD.height, () => this.answer(w, pic)).setName(`bench-${w}`);
      this.roundObjects.push(g, pic, z);
    });
    const first = slideTileAt(0, n, BENCH_CX, SLED_TRACK_Y);
    this.s.setTarget(first.x, first.y);
  }

  private answer(choice: string, obj: Phaser.GameObjects.Graphics | Phaser.GameObjects.Image): void {
    if (this.s.locked) return;
    const r = this.game.current;
    if (!r) return;
    if (r.step === 'blend' && !this.game.track.complete) {
      // A picture before the slide is not wrong: slide first.
      this.s.say(line('letters.bench.blend'));
      const next = slideTileAt(this.game.track.passed, r.sounds.length, BENCH_CX, SLED_TRACK_Y);
      this.s.glow(next.x, next.y, SLIDE_TILE.width / 2 + 20);
      return;
    }
    const out = this.game.answer(choice);
    this.ladder.save();
    const again = r.step === 'find' ? [cabinSoundLine(r.answer)] : [...r.sounds.map(cabinSoundLine), wordLine(r.answer)];
    this.s.feedback(out, {
      say: again,
      show: () => {
        const at = this.at.get(r.answer);
        if (at) this.s.glow(at.x, at.y, (r.step === 'find' ? SOUND_CARD.width : SLED_CARD.width) / 2 + 20);
        this.s.pop(this.mouth);
      },
    });
    if (out.verdict === 'wrong') this.s.shake(obj);
    if (out.verdict !== 'right') return;
    this.points.set(this.game.points);
    this.s.locked = true;
    this.s.clearTarget();
    this.s.tweens.add({ targets: obj, scale: obj.scale * 1.25, duration: 160, yoyo: true });
    // A found sound is said again with its letter's name: "Sss. S."
    const echo = r.step === 'find' ? [cabinSoundLine(r.answer), ...(r.answer.length === 1 ? [nameLine(r.answer)] : [])] : [wordLine(r.answer)];
    sayThenRun(this.s, echo, () => {
      if (out.done) {
        this.s.finish(line('letters.bench.done'));
        return;
      }
      this.s.praise();
      this.s.time.delayedCall(700, () => {
        this.s.locked = false;
        this.showRound();
        this.s.sayChain(this.ask());
      });
    });
  }
}
