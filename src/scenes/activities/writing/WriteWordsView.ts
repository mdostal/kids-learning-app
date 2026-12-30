import Phaser from 'phaser';
import { line } from '../../../content';
import { WriteWords } from '../../../core/activities/writing/words';
import type { TraceItem } from '../../../core/activities/writing/tracing';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { addPicture, roundBox, wordLine } from '../letters/kit';
import { TraceRunner } from './kit';
import { WORD_PICTURE } from './layout';
import { thereAndBack } from '../../steady';


/**
 * Write words (WR-18): Nubbin says a word and shows its picture; the child
 * writes the whole word on the lines, and the picture comes to life.
 * L1 trace a 3-letter word (the star leads); L2 trace it, then write it once
 * with no model; L3 hear a 4-letter word and write it with no model, and the
 * picture shows only once it is written. A free not-yet shows the model under
 * the child's word with no wrong sound; the third one writes itself and counts.
 */
export class WriteWordsView implements ActivityView {
  private readonly a: WriteWords;
  private readonly runner: TraceRunner;
  private readonly frame: Phaser.GameObjects.Graphics;
  private picture: Phaser.GameObjects.Image | null = null;

  constructor(private readonly s: ActivityScene) {
    const style = s.svc.progress.child.style;
    this.a = new WriteWords(s.mode, s.rng, s.level + 1, style);
    // With the picture hidden the word is only said: a question for the ear (src/core/listen.ts).
    s.askByEar(this.a.hearOnly);
    s.setInstruction(line('writing.write-words.intro'));
    this.frame = s.add.graphics().setDepth(1);
    this.runner = new TraceRunner(s, this.a, {
      lead: Boolean(this.a.config.lead),
      doneLine: line('writing.write-words.done'),
      itemLines: (item, first) => this.ask(item, first),
      itemDone: (item, next) => this.itemDone(item, next),
      decorate: (item) => this.showPicture(item),
      // The picture of the word to write.
      question: { x: WORD_PICTURE.x, y: WORD_PICTURE.y, w: WORD_PICTURE.w, h: WORD_PICTURE.h },
      free: { yes: line('writing.write-words.shine'), again: line('writing.write-words.again'), model: line('writing.write-words.model') },
    });
    this.runner.begin();
  }

  intro(): string[] {
    return [this.a.hearOnly ? line('writing.write-words.intro-hear') : line('writing.write-words.intro'), ...this.ask(this.a.item, true)];
  }

  /** "Let's write the word... cat." Then how: trace it, or write it alone. */
  private ask(item: TraceItem, first: boolean): string[] {
    const sameWord = !first && this.a.items[this.a.finished - 1]?.label === item.label;
    const how = item.kind === 'free' ? line('writing.write-words.free') : line('writing.write-words.trace');
    // The second pass at L2 is the same word again: just say to write it alone.
    return sameWord ? [how, wordLine(item.label)] : [line('writing.write-words.ask'), wordLine(item.label), how];
  }

  /** The word's picture in a frame at the top; hidden behind a question card at L3 until the word is written. */
  private showPicture(item: TraceItem): void {
    const word = this.a.words.find((w) => w.word === item.label) ?? this.a.word;
    markState('word', word.word);
    const g = this.frame.clear();
    const p = WORD_PICTURE;
    roundBox(g, p.x, p.y, p.w, p.h, Palette.white, Palette.snowShade, 30);
    this.picture?.destroy();
    this.picture = addPicture(this.s, word.picture, p.x, p.y, p.w - 40, p.h - 30).setDepth(1).setName('word-picture');
    if (this.a.hearOnly) {
      this.picture.setVisible(false);
      g.fillStyle(Palette.snowShade, 1).fillCircle(p.x, p.y, 46);
      g.lineStyle(10, Palette.wood, 1);
      // An ear shape: we are listening, not looking.
      g.beginPath();
      g.arc(p.x, p.y - 6, 22, Math.PI, Math.PI * 2.4);
      g.strokePath();
    }
  }

  /** The picture comes to life (and shows, at L3), then the page clears for the next word. */
  private itemDone(item: TraceItem, next: () => void): void {
    const s = this.s;
    const pic = this.picture;
    const lastPass = this.a.items[this.a.finished]?.label !== item.label;
    if (pic && lastPass) {
      if (!pic.visible) {
        this.frame.clear();
        roundBox(this.frame, WORD_PICTURE.x, WORD_PICTURE.y, WORD_PICTURE.w, WORD_PICTURE.h, Palette.white, Palette.snowShade, 30);
        pic.setVisible(true).setAlpha(0);
        s.tweens.add({ targets: pic, alpha: 1, duration: 300 });
      }
      thereAndBack(s, pic, { scale: (rest) => rest * 1.2, angle: 8 }, { duration: 260, repeat: 1, ease: 'Sine.easeInOut' });
      // A free word already got the shine line; a traced one hears its word again.
      if (item.kind === 'trace') s.sayChain([wordLine(item.label)]);
    }
    s.time.delayedCall(lastPass ? 1800 : 1200, () => {
      this.runner.clearPage();
      next();
    });
  }
}
