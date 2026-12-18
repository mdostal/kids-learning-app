import type Phaser from 'phaser';
import { line, lineGroup } from '../../content';
import { earSpan, emptyKnit, FORMULA, HATS, isHat, isTrim, isYarn, KnittingLesson, TRIMS, YARNS, type Piece } from '../../core/lantern/millinery';
import type { WornLayers } from '../../core/lantern/outfits';
import { PLUSH_CELL, PLUSH_HAT_SINK, plushSpecFor } from '../../core/lantern/plushSprites';
import { Palette, PaletteHex } from '../../core/palette';
import { markState, services } from '../../services';
import { knitLayers, patternIcon } from '../lantern/knitArt';
import { Tex } from '../textures';
import { card, demonstrate, rackPiece, type Spot } from './rack';

import vocabulary from '../../../content/millinery.json';

const prompts = new Set(lineGroup('millinery.'));
const rack: Piece[] = [...HATS, ...TRIMS, ...YARNS];
const at = (i: number) => ({ x: 410 + 135 * (i % 6), y: 360 + 140 * Math.floor(i / 6) });
const portrait = { x: 180, y: 450 };

export function openMillinery(scene: Phaser.Scene, skin: string, wear: () => void, close: () => void) {
  const { progress, lines } = services(scene);
  const spec = plushSpecFor(skin)!;
  const anchor = spec.hatAnchor[0];
  const span = earSpan(skin);
  const calm = progress.child.calm;
  const lesson = new KnittingLesson();
  const undo: WornLayers[] = [];
  const panel = scene.add.container().setDepth(100);
  const icon = (p: Piece) => patternIcon(scene, p, span);
  let hint: Spot = at(0);

  function say(id: string) {
    if (prompts.has('millinery.' + id)) lines.sayAs('pip', 'millinery.' + id);
  }

  function prompt() {
    if (lesson.free) return say('free');
    if (lesson.row) return say('next.' + lesson.answer);
    say('goal.' + lesson.goal);
  }

  function help() {
    const previous = panel.getByName('tutorial');
    if (previous) {
      scene.tweens.killTweensOf(previous);
      previous.destroy();
    }
    prompt();
    demonstrate(panel, hint, portrait, calm);
  }

  function pick(piece: Piece, width: number) {
    const worn = progress.outfitOf(skin);
    const k = worn.knit ?? emptyKnit();
    const wasFree = lesson.free;
    const next = width === span ? lesson.pick(k, piece) : k;
    if (next === k) {
      draw();
      help();
      return;
    }
    undo.push(worn);
    if (undo.length > 32) undo.shift();
    const color = { ...worn.color };
    delete color[isYarn(piece) ? 'scarf' : 'hat'];
    progress.setOutfit(skin, { ...worn, color, preferFabric: isYarn(piece) ? worn.preferFabric : undefined, knit: next, [isYarn(piece) ? 'scarf' : 'hat']: true });
    wear();
    draw();
    if (!wasFree) return prompt();
    if (isTrim(piece)) {
      lines.setSlot('decoration', vocabulary[piece]);
      lines.setSlot('style', vocabulary[next.hat!]);
      say('trim');
    } else if (isHat(piece)) {
      lines.setSlot('headwear', (piece === 'earmuffs' ? '' : 'a ') + vocabulary[piece]);
      say('wear');
    } else {
      lines.setSlot('yarn', vocabulary[piece]);
      say('stripe');
    }
  }

  function image(x: number, y: number, key: string, size: number) {
    const pic = scene.add.image(x, y, key);
    pic.setScale(size / Math.max(pic.width, pic.height));
    panel.add(pic);
    return pic;
  }

  function draw() {
    const previous = panel.getByName('tutorial');
    if (previous) scene.tweens.killTweensOf(previous);
    panel.removeAll(true);
    const worn = progress.outfitOf(skin);
    const k = worn.knit ?? emptyKnit();
    const fit = !lesson.free && lesson.goal === 'ears';
    const bg = scene.add.graphics();
    panel.add([scene.add.rectangle(590, 410, 1180, 820, Palette.night).setInteractive(), bg]);
    bg.fillStyle(Palette.cream).fillRoundedRect(12, 131, 1156, 677, 45);
    bg.fillStyle(Palette.wood).fillRoundedRect(332, 278, 831, 448, 36);
    bg.fillStyle(Palette.earth).fillRoundedRect(340, 286, 815, 432, 28);
    bg.fillStyle(Palette.portalLight).fillRoundedRect(31, 278, 290, 448, 134);
    bg.fillStyle(Palette.white).fillEllipse(180, 670, 242, 44);

    const feet = 672;
    const zoom = 1.07;
    const brim = feet + (anchor.y + PLUSH_HAT_SINK) * zoom;
    panel.add(scene.add.image(180, feet, spec.key, 0).setOrigin(0.5, PLUSH_CELL.originY).setScale(zoom));
    const { top, neck } = knitLayers(scene, skin, k);
    if (worn.hat && k.hat && !fit) image(180 + anchor.x * zoom, brim, top, 240 * zoom).setOrigin(0.5, 150 / 240);
    if (worn.scarf && k.stripes.length) image(180, feet + anchor.y * 0.55 * zoom, neck, 240 * zoom).setOrigin(0.5, 150 / 240);

    card(panel, { x: 98, y: 203 }, lesson.free ? Tex.Star : Tex.Paintbrush).on('pointerdown', () => {
      lesson.toggle();
      draw();
      prompt();
    });
    card(panel, { x: 943, y: 203 }, Tex.Hand).on('pointerdown', help);
    panel.add(scene.add.text(980, 164, '?', { font: 'bold 56px sans-serif', color: PaletteHex.ink }).setOrigin(0.5));
    card(panel, { x: 1085, y: 203 }, Tex.Close).on('pointerdown', close);
    if (lesson.free && undo.length) card(panel, at(17), Tex.Undo).on('pointerdown', () => {
      progress.setOutfit(skin, undo.pop()!);
      wear();
      draw();
      lines.sayAs('pip', line('millinery.undo'));
    });

    bg.fillStyle(Palette.guideBelly).fillRoundedRect(188, 137, 670, 136, 58);
    if (lesson.free) {
      [Tex.Paintbrush, icon('wizard'), icon('bow'), icon('blue')].forEach((key, i) => image(321 + 135 * i, 204, key, 110));
    } else if (lesson.goal === 'stripes') {
      FORMULA.forEach((y, i) => {
        const x = 268 + i * 102;
        if (lesson.row === i) bg.lineStyle(6, Palette.ink).strokeRoundedRect(x - 43, 160, 86, 86, 18);
        image(x, 203, icon(y), 100).setAlpha(i > lesson.row ? 0.5 : 1);
      });
    } else {
      const weather = lesson.goal === 'sun' ? Tex.WordSun : lesson.goal === 'snow' ? Tex.Snowman : Tex.Star;
      image(422, 204, weather, 110);
      image(601, 204, icon(lesson.answer), 154);
    }

    if (fit) {
      for (const side of [-1, 1]) {
        bg.lineStyle(7, Palette.goldDark).strokeCircle(180 + side * span * zoom, brim + 47 * zoom, 28);
      }
      [43, 66, 82, 96].forEach((width, i) => {
        const pos = { x: 465 + 185 * i, y: 500 };
        if (width === span) hint = pos;
        rackPiece(panel, pos, patternIcon(scene, 'earmuffs', width), false, p => p.x < 385, () => pick('earmuffs', width));
      });
    } else {
      hint = at(lesson.free ? 3 : rack.indexOf(lesson.answer));
      rack.forEach((piece, i) => {
        rackPiece(panel, at(i), icon(piece), piece === k.hat && worn.hat, p => p.x < 385, () => pick(piece, span));
      });
    }
    k.stripes.forEach((y, i) => image(463 + i * 97, 767, icon(y), 80));
    markState('millinery', lesson.free ? 'free' : lesson.goal + '-' + lesson.row);
  }

  draw();
  help();
}
