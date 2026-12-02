import type Phaser from "phaser";
import basket from "../../docs/art/basket.svg?url";
import book from "../../docs/art/book.svg?url";
import bubble from "../../docs/art/bubble.svg?url";
import bush from "../../docs/art/bush.svg?url";
import close from "../../docs/art/close.svg?url";
import cloud from "../../docs/art/cloud.svg?url";
import corn from "../../docs/art/corn.svg?url";
import door from "../../docs/art/door.svg?url";
import firTree from "../../docs/art/fir-tree.svg?url";
import flower from "../../docs/art/flower.svg?url";
import grownup from "../../docs/art/grownup.svg?url";
import guideTalk from "../../docs/art/guide-talk.svg?url";
import guide from "../../docs/art/guide.svg?url";
import homeDoor from "../../docs/art/home-door.svg?url";
import kinara from "../../docs/art/kinara.svg?url";
import mkeka from "../../docs/art/mkeka.svg?url";
import ornament from "../../docs/art/ornament.svg?url";
import present from "../../docs/art/present.svg?url";
import sled from "../../docs/art/sled.svg?url";
import snowman from "../../docs/art/snowman.svg?url";
import speakerOff from "../../docs/art/speaker-off.svg?url";
import speaker from "../../docs/art/speaker.svg?url";
import star from "../../docs/art/star.svg?url";
import stickerSlot from "../../docs/art/sticker-slot.svg?url";
import sticker from "../../docs/art/sticker.svg?url";
import tree from "../../docs/art/tree.svg?url";
import unityCup from "../../docs/art/unity-cup.svg?url";

// Hanukkah world (docs/sources.md has the facts behind them).
import applesauce from "../../docs/art/applesauce.svg?url";
import arrow from "../../docs/art/arrow.svg?url";
import bowl from "../../docs/art/bowl.svg?url";
import candle from "../../docs/art/candle.svg?url";
import crayon from "../../docs/art/crayon.svg?url";
import dreidel from "../../docs/art/dreidel.svg?url";
import flame from "../../docs/art/flame.svg?url";
import gelt from "../../docs/art/gelt.svg?url";
import hand from "../../docs/art/hand.svg?url";
import latkePale from "../../docs/art/latke-pale.svg?url";
import latkePlate from "../../docs/art/latke-plate.svg?url";
import latke from "../../docs/art/latke.svg?url";
import letterGimel from "../../docs/art/letter-gimel.svg?url";
import letterHei from "../../docs/art/letter-hei.svg?url";
import letterNun from "../../docs/art/letter-nun.svg?url";
import letterShin from "../../docs/art/letter-shin.svg?url";
import menorahLit from "../../docs/art/menorah-lit.svg?url";
import menorah from "../../docs/art/menorah.svg?url";
import pan from "../../docs/art/pan.svg?url";
import potato from "../../docs/art/potato.svg?url";
import shamash from "../../docs/art/shamash.svg?url";
import shreds from "../../docs/art/shreds.svg?url";
import sourCream from "../../docs/art/sour-cream.svg?url";
import spoon from "../../docs/art/spoon.svg?url";

// Letter Garden: spelling word pictures and stickers (PANT-1548).
import wordBag from "../../docs/art/word-bag.svg?url";
import wordBed from "../../docs/art/word-bed.svg?url";
import wordBell from "../../docs/art/word-bell.svg?url";
import wordBog from "../../docs/art/word-bog.svg?url";
import wordBox from "../../docs/art/word-box.svg?url";
import wordBug from "../../docs/art/word-bug.svg?url";
import wordBus from "../../docs/art/word-bus.svg?url";
import wordCake from "../../docs/art/word-cake.svg?url";
import wordCat from "../../docs/art/word-cat.svg?url";
import wordCup from "../../docs/art/word-cup.svg?url";
import wordDog from "../../docs/art/word-dog.svg?url";
import wordDrum from "../../docs/art/word-drum.svg?url";
import wordDuck from "../../docs/art/word-duck.svg?url";
import wordFish from "../../docs/art/word-fish.svg?url";
import wordFox from "../../docs/art/word-fox.svg?url";
import wordHat from "../../docs/art/word-hat.svg?url";
import wordHen from "../../docs/art/word-hen.svg?url";
import wordJam from "../../docs/art/word-jam.svg?url";
import wordLog from "../../docs/art/word-log.svg?url";
import wordMap from "../../docs/art/word-map.svg?url";
import wordMop from "../../docs/art/word-mop.svg?url";
import wordNet from "../../docs/art/word-net.svg?url";
import wordPan from "../../docs/art/word-pan.svg?url";
import wordPen from "../../docs/art/word-pen.svg?url";
import wordPig from "../../docs/art/word-pig.svg?url";
import wordPin from "../../docs/art/word-pin.svg?url";
import wordPot from "../../docs/art/word-pot.svg?url";
import wordShip from "../../docs/art/word-ship.svg?url";
import wordSun from "../../docs/art/word-sun.svg?url";
import wordVan from "../../docs/art/word-van.svg?url";
import wordWeb from "../../docs/art/word-web.svg?url";
import frog from "../../docs/art/frog.svg?url";
import letterFlower from "../../docs/art/letter-flower.svg?url";
import letterBlock from "../../docs/art/letter-block.svg?url";
import letterWheel from "../../docs/art/letter-wheel.svg?url";
import bubbleLetter from "../../docs/art/bubble-letter.svg?url";
import holidayBlock from "../../docs/art/holiday-block.svg?url";

/**
 * Texture keys. All art is the one default look in docs/art/ (see docs/art/README.md);
 * the app loads those exact SVG files, so the docs and the game can't drift apart.
 */
export const Tex = {
  Guide: "guide",
  GuideTalk: "guide-talk",
  Bubble: "bubble",
  Door: "door",
  HomeDoor: "home-door",
  Star: "star",
  Speaker: "speaker",
  SpeakerOff: "speaker-off",
  Cloud: "cloud",
  Tree: "tree",
  Bush: "bush",
  Flower: "flower",
  Book: "book",
  Close: "close",
  GrownUp: "grownup",
  Sticker: "sticker",
  StickerSlot: "sticker-slot",
  Applesauce: "applesauce",
  Arrow: "arrow",
  Bowl: "bowl",
  Candle: "candle",
  Crayon: "crayon",
  Dreidel: "dreidel",
  Flame: "flame",
  Gelt: "gelt",
  Hand: "hand",
  LatkePale: "latke-pale",
  LatkePlate: "latke-plate",
  Latke: "latke",
  LetterGimel: "letter-gimel",
  LetterHei: "letter-hei",
  LetterNun: "letter-nun",
  LetterShin: "letter-shin",
  MenorahLit: "menorah-lit",
  Menorah: "menorah",
  Pan: "pan",
  Potato: "potato",
  Shamash: "shamash",
  Shreds: "shreds",
  SourCream: "sour-cream",
  Spoon: "spoon",
  FirTree: "fir-tree",
  Ornament: "ornament",
  Present: "present",
  Snowman: "snowman",
  Sled: "sled",
  Kinara: "kinara",
  Corn: "corn",
  Basket: "basket",
  UnityCup: "unity-cup",
  Mkeka: "mkeka",
  WordBag: "word-bag",
  WordBed: "word-bed",
  WordBell: "word-bell",
  WordBog: "word-bog",
  WordBox: "word-box",
  WordBug: "word-bug",
  WordBus: "word-bus",
  WordCake: "word-cake",
  WordCat: "word-cat",
  WordCup: "word-cup",
  WordDog: "word-dog",
  WordDrum: "word-drum",
  WordDuck: "word-duck",
  WordFish: "word-fish",
  WordFox: "word-fox",
  WordHat: "word-hat",
  WordHen: "word-hen",
  WordJam: "word-jam",
  WordLog: "word-log",
  WordMap: "word-map",
  WordMop: "word-mop",
  WordNet: "word-net",
  WordPan: "word-pan",
  WordPen: "word-pen",
  WordPig: "word-pig",
  WordPin: "word-pin",
  WordPot: "word-pot",
  WordShip: "word-ship",
  WordSun: "word-sun",
  WordVan: "word-van",
  WordWeb: "word-web",
  Frog: "frog",
  LetterFlower: "letter-flower",
  LetterBlock: "letter-block",
  LetterWheel: "letter-wheel",
  BubbleLetter: "bubble-letter",
  HolidayBlock: "holiday-block",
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
  [Tex.Applesauce]: { url: applesauce, width: 120, height: 110 },
  [Tex.Arrow]: { url: arrow, width: 90, height: 64 },
  [Tex.Bowl]: { url: bowl, width: 220, height: 130 },
  [Tex.Candle]: { url: candle, width: 36, height: 110 },
  [Tex.Crayon]: { url: crayon, width: 64, height: 170 },
  [Tex.Dreidel]: { url: dreidel, width: 200, height: 270 },
  [Tex.Flame]: { url: flame, width: 32, height: 48 },
  [Tex.Gelt]: { url: gelt, width: 64, height: 64 },
  [Tex.Hand]: { url: hand, width: 140, height: 96 },
  [Tex.LatkePale]: { url: latkePale, width: 110, height: 74 },
  [Tex.LatkePlate]: { url: latkePlate, width: 150, height: 90 },
  [Tex.Latke]: { url: latke, width: 110, height: 74 },
  [Tex.LetterGimel]: { url: letterGimel, width: 90, height: 100 },
  [Tex.LetterHei]: { url: letterHei, width: 90, height: 100 },
  [Tex.LetterNun]: { url: letterNun, width: 90, height: 100 },
  [Tex.LetterShin]: { url: letterShin, width: 90, height: 100 },
  [Tex.MenorahLit]: { url: menorahLit, width: 160, height: 130 },
  [Tex.Menorah]: { url: menorah, width: 760, height: 300 },
  [Tex.Pan]: { url: pan, width: 620, height: 200 },
  [Tex.Potato]: { url: potato, width: 150, height: 110 },
  [Tex.Shamash]: { url: shamash, width: 36, height: 110 },
  [Tex.Shreds]: { url: shreds, width: 150, height: 70 },
  [Tex.SourCream]: { url: sourCream, width: 120, height: 110 },
  [Tex.Spoon]: { url: spoon, width: 80, height: 180 },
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
  [Tex.WordBag]: { url: wordBag, width: 160, height: 160 },
  [Tex.WordBed]: { url: wordBed, width: 160, height: 124 },
  [Tex.WordBell]: { url: wordBell, width: 160, height: 160 },
  [Tex.WordBog]: { url: wordBog, width: 160, height: 160 },
  [Tex.WordBox]: { url: wordBox, width: 160, height: 152 },
  [Tex.WordBug]: { url: wordBug, width: 160, height: 160 },
  [Tex.WordBus]: { url: wordBus, width: 200, height: 128 },
  [Tex.WordCake]: { url: wordCake, width: 160, height: 160 },
  [Tex.WordCat]: { url: wordCat, width: 160, height: 160 },
  [Tex.WordCup]: { url: wordCup, width: 160, height: 150 },
  [Tex.WordDog]: { url: wordDog, width: 160, height: 160 },
  [Tex.WordDrum]: { url: wordDrum, width: 160, height: 160 },
  [Tex.WordDuck]: { url: wordDuck, width: 160, height: 160 },
  [Tex.WordFish]: { url: wordFish, width: 160, height: 160 },
  [Tex.WordFox]: { url: wordFox, width: 160, height: 160 },
  [Tex.WordHat]: { url: wordHat, width: 160, height: 160 },
  [Tex.WordHen]: { url: wordHen, width: 160, height: 160 },
  [Tex.WordJam]: { url: wordJam, width: 160, height: 160 },
  [Tex.WordLog]: { url: wordLog, width: 160, height: 160 },
  [Tex.WordMap]: { url: wordMap, width: 180, height: 140 },
  [Tex.WordMop]: { url: wordMop, width: 160, height: 160 },
  [Tex.WordNet]: { url: wordNet, width: 160, height: 160 },
  [Tex.WordPan]: { url: wordPan, width: 160, height: 160 },
  [Tex.WordPen]: { url: wordPen, width: 160, height: 160 },
  [Tex.WordPig]: { url: wordPig, width: 160, height: 128 },
  [Tex.WordPin]: { url: wordPin, width: 160, height: 160 },
  [Tex.WordPot]: { url: wordPot, width: 160, height: 140 },
  [Tex.WordShip]: { url: wordShip, width: 160, height: 160 },
  [Tex.WordSun]: { url: wordSun, width: 160, height: 160 },
  [Tex.WordVan]: { url: wordVan, width: 160, height: 160 },
  [Tex.WordWeb]: { url: wordWeb, width: 160, height: 160 },
  [Tex.Frog]: { url: frog, width: 160, height: 160 },
  [Tex.LetterFlower]: { url: letterFlower, width: 128, height: 128 },
  [Tex.LetterBlock]: { url: letterBlock, width: 128, height: 128 },
  [Tex.LetterWheel]: { url: letterWheel, width: 128, height: 128 },
  [Tex.BubbleLetter]: { url: bubbleLetter, width: 128, height: 128 },
  [Tex.HolidayBlock]: { url: holidayBlock, width: 128, height: 128 },
};

/** Queue every docs/art SVG for loading (call from a scene's preload). */
export function loadArt(scene: Phaser.Scene): void {
  for (const [key, a] of Object.entries(ART))
    scene.load.svg(key, a.url, { width: a.width, height: a.height });
}

/** A texture's size in design pixels. */
export function artSize(key: string): { width: number; height: number } {
  const a = ART[key];
  if (!a) throw new Error(`No art for texture "${key}"`);
  return { width: a.width, height: a.height };
}
