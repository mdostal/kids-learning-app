import type Phaser from 'phaser';
import basket from '../../docs/art/basket.svg?url';
import book from '../../docs/art/book.svg?url';
import bubble from '../../docs/art/bubble.svg?url';
import bush from '../../docs/art/bush.svg?url';
import close from '../../docs/art/close.svg?url';
import cloud from '../../docs/art/cloud.svg?url';
import corn from '../../docs/art/corn.svg?url';
import door from '../../docs/art/door.svg?url';
import firTree from '../../docs/art/fir-tree.svg?url';
import flower from '../../docs/art/flower.svg?url';
import grownup from '../../docs/art/grownup.svg?url';
import guideTalk from '../../docs/art/guide-talk.svg?url';
import guide from '../../docs/art/guide.svg?url';
import homeDoor from '../../docs/art/home-door.svg?url';
import kinara from '../../docs/art/kinara.svg?url';
import mkeka from '../../docs/art/mkeka.svg?url';
import ornament from '../../docs/art/ornament.svg?url';
import present from '../../docs/art/present.svg?url';
import sled from '../../docs/art/sled.svg?url';
import snowman from '../../docs/art/snowman.svg?url';
import speakerOff from '../../docs/art/speaker-off.svg?url';
import speaker from '../../docs/art/speaker.svg?url';
import star from '../../docs/art/star.svg?url';
import stickerSlot from '../../docs/art/sticker-slot.svg?url';
import sticker from '../../docs/art/sticker.svg?url';
import tree from '../../docs/art/tree.svg?url';
import unityCup from '../../docs/art/unity-cup.svg?url';

/**
 * Texture keys. All art is the one default look in docs/art/ (see docs/art/README.md);
 * the app loads those exact SVG files, so the docs and the game can't drift apart.
 */
export const Tex = {
  Guide: 'guide',
  GuideTalk: 'guide-talk',
  Bubble: 'bubble',
  Door: 'door',
  HomeDoor: 'home-door',
  Star: 'star',
  Speaker: 'speaker',
  SpeakerOff: 'speaker-off',
  Cloud: 'cloud',
  Tree: 'tree',
  Bush: 'bush',
  Flower: 'flower',
  Book: 'book',
  Close: 'close',
  GrownUp: 'grownup',
  Sticker: 'sticker',
  StickerSlot: 'sticker-slot',
  FirTree: 'fir-tree',
  Ornament: 'ornament',
  Present: 'present',
  Snowman: 'snowman',
  Sled: 'sled',
  Kinara: 'kinara',
  Corn: 'corn',
  Basket: 'basket',
  UnityCup: 'unity-cup',
  Mkeka: 'mkeka',
} as const;

/** Texture key -> docs/art file and its size in design pixels. */
const ART: Record<string, { url: string; width: number; height: number }> = {
  [Tex.Guide]: { url: guide, width: 140, height: 170 },
  [Tex.GuideTalk]: { url: guideTalk, width: 140, height: 170 },
  [Tex.Bubble]: { url: bubble, width: 96, height: 76 },
  [Tex.Door]: { url: door, width: 160, height: 220 },
  [Tex.HomeDoor]: { url: homeDoor, width: 140, height: 150 },
  [Tex.Star]: { url: star, width: 128, height: 124 },
  [Tex.Speaker]: { url: speaker, width: 88, height: 88 },
  [Tex.SpeakerOff]: { url: speakerOff, width: 88, height: 88 },
  [Tex.Cloud]: { url: cloud, width: 180, height: 100 },
  [Tex.Tree]: { url: tree, width: 160, height: 220 },
  [Tex.Bush]: { url: bush, width: 140, height: 80 },
  [Tex.Flower]: { url: flower, width: 44, height: 64 },
  [Tex.Book]: { url: book, width: 96, height: 88 },
  [Tex.Close]: { url: close, width: 88, height: 88 },
  [Tex.GrownUp]: { url: grownup, width: 72, height: 72 },
  [Tex.Sticker]: { url: sticker, width: 128, height: 128 },
  [Tex.StickerSlot]: { url: stickerSlot, width: 128, height: 128 },
  // Loaded at 2x so the tree to decorate stays sharp; props scale it down.
  [Tex.FirTree]: { url: firTree, width: 400, height: 520 },
  [Tex.Ornament]: { url: ornament, width: 80, height: 96 },
  [Tex.Present]: { url: present, width: 120, height: 116 },
  [Tex.Snowman]: { url: snowman, width: 130, height: 180 },
  [Tex.Sled]: { url: sled, width: 110, height: 80 },
  [Tex.Kinara]: { url: kinara, width: 240, height: 200 },
  [Tex.Corn]: { url: corn, width: 80, height: 140 },
  [Tex.Basket]: { url: basket, width: 150, height: 120 },
  [Tex.UnityCup]: { url: unityCup, width: 100, height: 130 },
  [Tex.Mkeka]: { url: mkeka, width: 180, height: 110 },
};

/** Queue every docs/art SVG for loading (call from a scene's preload). */
export function loadArt(scene: Phaser.Scene): void {
  for (const [key, a] of Object.entries(ART)) scene.load.svg(key, a.url, { width: a.width, height: a.height });
}

/** A texture's size in design pixels. */
export function artSize(key: string): { width: number; height: number } {
  const a = ART[key];
  if (!a) throw new Error(`No art for texture "${key}"`);
  return { width: a.width, height: a.height };
}
