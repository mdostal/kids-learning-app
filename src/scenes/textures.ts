import type Phaser from 'phaser';
import { GUIDE, HOME_DOOR, ZONE_SIGN } from '../core/layout';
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
import heart from '../../docs/art/heart.svg?url';
import stickerSlot from '../../docs/art/sticker-slot.svg?url';
import sticker from '../../docs/art/sticker.svg?url';
import tree from '../../docs/art/tree.svg?url';
import unityCup from '../../docs/art/unity-cup.svg?url';

// Hanukkah world (docs/sources.md has the facts behind them).
import applesauce from '../../docs/art/applesauce.svg?url';
import arrow from '../../docs/art/arrow.svg?url';
import bowl from '../../docs/art/bowl.svg?url';
import candle from '../../docs/art/candle.svg?url';
import crayon from '../../docs/art/crayon.svg?url';
import dreidel from '../../docs/art/dreidel.svg?url';
import flame from '../../docs/art/flame.svg?url';
import gelt from '../../docs/art/gelt.svg?url';
import hand from '../../docs/art/hand.svg?url';
import latkePale from '../../docs/art/latke-pale.svg?url';
import latkePlate from '../../docs/art/latke-plate.svg?url';
import latke from '../../docs/art/latke.svg?url';
import letterGimel from '../../docs/art/letter-gimel.svg?url';
import letterHei from '../../docs/art/letter-hei.svg?url';
import letterNun from '../../docs/art/letter-nun.svg?url';
import letterShin from '../../docs/art/letter-shin.svg?url';
import menorahLit from '../../docs/art/menorah-lit.svg?url';
import menorah from '../../docs/art/menorah.svg?url';
import menorahSilver from '../../docs/art/menorah-silver.svg?url';
import pan from '../../docs/art/pan.svg?url';
import potato from '../../docs/art/potato.svg?url';
import shamash from '../../docs/art/shamash.svg?url';
import shreds from '../../docs/art/shreds.svg?url';
import sourCream from '../../docs/art/sour-cream.svg?url';
import spoon from '../../docs/art/spoon.svg?url';
import apple from '../../docs/art/apple.svg?url';
import arrowSign from '../../docs/art/arrow-sign.svg?url';
import banana from '../../docs/art/banana.svg?url';
import carrot from '../../docs/art/carrot.svg?url';
import childA from '../../docs/art/child-a.svg?url';
import childB from '../../docs/art/child-b.svg?url';
import childC from '../../docs/art/child-c.svg?url';
import childD from '../../docs/art/child-d.svg?url';
import turtle from '../../docs/art/turtle.svg?url';
import appleBasket from '../../docs/art/apple-basket.svg?url';
import pier from '../../docs/art/pier.svg?url';
import buoy from '../../docs/art/buoy.svg?url';
import hungryFish from '../../docs/art/hungry-fish.svg?url';
import seal from '../../docs/art/seal.svg?url';
import steppingStones from '../../docs/art/stepping-stones.svg?url';
import collectBasket from '../../docs/art/collect-basket.svg?url';
import dreidelLetters from '../../docs/art/dreidel-letters.svg?url';
import fence from '../../docs/art/fence.svg?url';
import gingerbreadHouse from '../../docs/art/gingerbread-house.svg?url';
import greens from '../../docs/art/greens.svg?url';
import holly from '../../docs/art/holly.svg?url';
import lampPost from '../../docs/art/lamp-post.svg?url';
import mazao from '../../docs/art/mazao.svg?url';
import muhindi from '../../docs/art/muhindi.svg?url';
import ornamentBasket from '../../docs/art/ornament-basket.svg?url';
import parentA from '../../docs/art/parent-a.svg?url';
import parentB from '../../docs/art/parent-b.svg?url';
import pinecone from '../../docs/art/pinecone.svg?url';
import pouch from '../../docs/art/pouch.svg?url';
import wheat from '../../docs/art/wheat.svg?url';
import windowHouse from '../../docs/art/window-house.svg?url';
import wreath from '../../docs/art/wreath.svg?url';

// Holiday decorating (story K2): stickers, a Kwanzaa gift and the decorate toolbar.
import bigTree from '../../docs/art/big-tree.svg?url';
import camera from '../../docs/art/camera.svg?url';
import doneButton from '../../docs/art/done.svg?url';
import grow from '../../docs/art/grow.svg?url';
import kwanzaaTable from '../../docs/art/kwanzaa-table.svg?url';
import sceneFrame from '../../docs/art/scene-frame.svg?url';
import shrink from '../../docs/art/shrink.svg?url';
import snowFriend from '../../docs/art/snow-friend.svg?url';
import turn from '../../docs/art/turn.svg?url';
import undo from '../../docs/art/undo.svg?url';
import windowArt from '../../docs/art/window.svg?url';
import zawadi from '../../docs/art/zawadi.svg?url';

// Letter Garden: spelling word pictures and stickers (PANT-1548).
import wordBag from '../../docs/art/word-bag.svg?url';
import wordBed from '../../docs/art/word-bed.svg?url';
import wordBog from '../../docs/art/word-bog.svg?url';
import wordBox from '../../docs/art/word-box.svg?url';
import wordBug from '../../docs/art/word-bug.svg?url';
import wordBus from '../../docs/art/word-bus.svg?url';
import wordCake from '../../docs/art/word-cake.svg?url';
import wordCat from '../../docs/art/word-cat.svg?url';
import wordCup from '../../docs/art/word-cup.svg?url';
import wordDog from '../../docs/art/word-dog.svg?url';
import wordDrum from '../../docs/art/word-drum.svg?url';
import wordDuck from '../../docs/art/word-duck.svg?url';
import wordFish from '../../docs/art/word-fish.svg?url';
import wordFox from '../../docs/art/word-fox.svg?url';
import wordHat from '../../docs/art/word-hat.svg?url';
import wordHen from '../../docs/art/word-hen.svg?url';
import wordJam from '../../docs/art/word-jam.svg?url';
import wordLog from '../../docs/art/word-log.svg?url';
import wordMap from '../../docs/art/word-map.svg?url';
import wordMop from '../../docs/art/word-mop.svg?url';
import wordNet from '../../docs/art/word-net.svg?url';
import wordPan from '../../docs/art/word-pan.svg?url';
import wordPen from '../../docs/art/word-pen.svg?url';
import wordPig from '../../docs/art/word-pig.svg?url';
import wordPin from '../../docs/art/word-pin.svg?url';
import wordTapSvg from '../../docs/art/word-tap.svg?raw';
import wordNapSvg from '../../docs/art/word-nap.svg?raw';
import wordTinSvg from '../../docs/art/word-tin.svg?raw';
import wordAntSvg from '../../docs/art/word-ant.svg?raw';
import wordSitSvg from '../../docs/art/word-sit.svg?raw';
import wordTipSvg from '../../docs/art/word-tip.svg?raw';
import wordPitSvg from '../../docs/art/word-pit.svg?raw';
import wordSipSvg from '../../docs/art/word-sip.svg?raw';
import wordPatSvg from '../../docs/art/word-pat.svg?raw';
import wordPot from '../../docs/art/word-pot.svg?url';
import wordShip from '../../docs/art/word-ship.svg?url';
import wordSun from '../../docs/art/word-sun.svg?url';
import wordVan from '../../docs/art/word-van.svg?url';
import wordWeb from '../../docs/art/word-web.svg?url';
import frog from '../../docs/art/frog.svg?url';
import letterFlower from '../../docs/art/letter-flower.svg?url';
import letterBlock from '../../docs/art/letter-block.svg?url';
import letterWheel from '../../docs/art/letter-wheel.svg?url';
import bubbleLetter from '../../docs/art/bubble-letter.svg?url';
import holidayBlock from '../../docs/art/holiday-block.svg?url';

// Counting Cove (story K5).
import crab from '../../docs/art/crab.svg?url';
import shell from '../../docs/art/shell.svg?url';
import bucket from '../../docs/art/bucket.svg?url';
import passenger from '../../docs/art/passenger.svg?url';
import tenBoat from '../../docs/art/ten-boat.svg?url';
import bird from '../../docs/art/bird.svg?url';
import fishNet from '../../docs/art/fish-net.svg?url';
import frogLog from '../../docs/art/frog-log.svg?url';
import rockPool from '../../docs/art/rock-pool.svg?url';
import dock from '../../docs/art/dock.svg?url';

// Shape Shop (story K13).
import shopAwning from '../../docs/art/shop-awning.svg?url';
import sorterBox from '../../docs/art/sorter-box.svg?url';
import beadString from '../../docs/art/bead-string.svg?url';
import coinPurse from '../../docs/art/coin-purse.svg?url';
import shopBell from '../../docs/art/shop-bell.svg?url';
import rulerRibbon from '../../docs/art/ruler-ribbon.svg?url';
import weighScale from '../../docs/art/weigh-scale.svg?url';
import shopStall from '../../docs/art/shop-stall.svg?url';
import readingMedallionSvg from '../../docs/art/reading-medallion.svg?raw';

// Cloud Meadow stickers (story K17).
import crayonBox from '../../docs/art/crayon-box.svg?url';
import paintbrush from '../../docs/art/paintbrush.svg?url';
import mazeSticker from '../../docs/art/maze.svg?url';
import dotPicture from '../../docs/art/dot-picture.svg?url';
import cards from '../../docs/art/cards.svg?url';
import xylophone from '../../docs/art/xylophone.svg?url';
import ear from '../../docs/art/ear.svg?url';
import frogDrum from '../../docs/art/frog-drum.svg?url';
import breathCloud from '../../docs/art/breath-cloud.svg?url';

// Doodle Path (story K6).
import ladybug from '../../docs/art/ladybug.svg?url';
import bugHome from '../../docs/art/bug-home.svg?url';
import sunShape from '../../docs/art/sun-shape.svg?url';
import banner from '../../docs/art/banner.svg?url';
import kite from '../../docs/art/kite.svg?url';
import rainbow from '../../docs/art/rainbow.svg?url';
import fishbowl from '../../docs/art/fishbowl.svg?url';
import fishbowlEmpty from '../../docs/art/fishbowl-empty.svg?url';
// Little Letters and Paper Porch (story K7).
import ladder from '../../docs/art/ladder.svg?url';
import camelHills from '../../docs/art/camel-hills.svg?url';
import zigzagRibbon from '../../docs/art/zigzag-ribbon.svg?url';
import twoHearts from '../../docs/art/two-hearts.svg?url';
import pencil from '../../docs/art/pencil.svg?url';
import loopRibbon from '../../docs/art/loop-ribbon.svg?url';
import quill from '../../docs/art/quill.svg?url';
import inkPot from '../../docs/art/ink-pot.svg?url';
import crown from '../../docs/art/crown.svg?url';
import joinCaterpillar from '../../docs/art/join-caterpillar.svg?url';

// Letter sounds and phonics (story K10).
import seedPot from '../../docs/art/seed-pot.svg?url';
import traceZigzag from '../../docs/art/trace-zigzag.svg?url';
import traceTriangle from '../../docs/art/trace-triangle.svg?url';
import traceBigE from '../../docs/art/trace-big-e.svg?url';
import traceBigA from '../../docs/art/trace-big-a.svg?url';
import traceBigD from '../../docs/art/trace-big-d.svg?url';
import traceTwo from '../../docs/art/trace-two.svg?url';
import traceSmallA from '../../docs/art/trace-small-a.svg?url';
import traceSmallT from '../../docs/art/trace-small-t.svg?url';
import traceSmallN from '../../docs/art/trace-small-n.svg?url';
import traceSmallE from '../../docs/art/trace-small-e.svg?url';
import traceBigSmall from '../../docs/art/trace-big-small.svg?url';
import traceLoops from '../../docs/art/trace-loops.svg?url';
import traceCursiveU from '../../docs/art/trace-cursive-u.svg?url';
import traceCursiveA from '../../docs/art/trace-cursive-a.svg?url';
import traceCursiveC from '../../docs/art/trace-cursive-c.svg?url';
import traceCursiveJoin from '../../docs/art/trace-cursive-join.svg?url';
import letterPairTiles from '../../docs/art/letter-pair-tiles.svg?url';
import letterTiles from '../../docs/art/letter-tiles.svg?url';
import letterDice from '../../docs/art/letter-dice.svg?url';
import lookFind from '../../docs/art/look-find.svg?url';
import owletNest from '../../docs/art/owlet-nest.svg?url';
import leaf from '../../docs/art/leaf.svg?url';
import lookCloud from '../../docs/art/look-cloud.svg?url';
import lookRainCloud from '../../docs/art/look-rain-cloud.svg?url';
import letterSound from '../../docs/art/letter-sound.svg?url';
import firstSoundApple from '../../docs/art/first-sound-apple.svg?url';
import dotFlash from '../../docs/art/dot-flash.svg?url';
import numberGap from '../../docs/art/number-gap.svg?url';
import numberSteps from '../../docs/art/number-steps.svg?url';
import skipStones from '../../docs/art/skip-stones.svg?url';
import bee from '../../docs/art/bee.svg?url';
import lilyPad from '../../docs/art/lily-pad.svg?url';
import train from '../../docs/art/train.svg?url';
import drumSticks from '../../docs/art/drum-sticks.svg?url';
import robot from '../../docs/art/robot.svg?url';
import wordCaterpillar from '../../docs/art/word-caterpillar.svg?url';
import wordWatermelon from '../../docs/art/word-watermelon.svg?url';

// Words: families, sight words, bigger spelling (story K11).
import wordTree from '../../docs/art/word-tree.svg?url';
import bubbleWand from '../../docs/art/bubble-wand.svg?url';
import wordCard from '../../docs/art/word-card.svg?url';
import bigBlock from '../../docs/art/big-block.svg?url';
import puzzlePiece from '../../docs/art/puzzle-piece.svg?url';
import wordPieces from '../../docs/art/word-pieces.svg?url';
import kindLetters from '../../docs/art/kind-letters.svg?url';
import kindPhonics from '../../docs/art/kind-phonics.svg?url';
import kindSpell from '../../docs/art/kind-spell.svg?url';
import kindRead from '../../docs/art/kind-read.svg?url';
import kindTrace from '../../docs/art/kind-trace.svg?url';
import kindCount from '../../docs/art/kind-count.svg?url';
import kindNumbers from '../../docs/art/kind-numbers.svg?url';
import kindAdd from '../../docs/art/kind-add.svg?url';
import kindMoney from '../../docs/art/kind-money.svg?url';
import kindMeasure from '../../docs/art/kind-measure.svg?url';
import kindShapes from '../../docs/art/kind-shapes.svg?url';
import kindPatterns from '../../docs/art/kind-patterns.svg?url';
import kindSort from '../../docs/art/kind-sort.svg?url';
import kindMatch from '../../docs/art/kind-match.svg?url';
import kindHunt from '../../docs/art/kind-hunt.svg?url';
import kindBuild from '../../docs/art/kind-build.svg?url';
import kindArt from '../../docs/art/kind-art.svg?url';
import kindPuzzle from '../../docs/art/kind-puzzle.svg?url';
import kindMusic from '../../docs/art/kind-music.svg?url';
import kindCalm from '../../docs/art/kind-calm.svg?url';
import blockHouse from '../../docs/art/block-house.svg?url';
import myRoom from '../../docs/art/my-room.svg?url';
import quilt from '../../docs/art/quilt.svg?url';
import seasonBadge from '../../docs/art/season-badge.svg?url';
import workbench from '../../docs/art/workbench.svg?url';
import cardBack from '../../docs/art/card-back.svg?url';
import wordMilk from '../../docs/art/word-milk.svg?url';
import wordStop from '../../docs/art/word-stop.svg?url';
import wordFlag from '../../docs/art/word-flag.svg?url';
import wordTruck from '../../docs/art/word-truck.svg?url';
import wordSunflower from '../../docs/art/word-sunflower.svg?url';
import wordCupcake from '../../docs/art/word-cupcake.svg?url';
import wordPancake from '../../docs/art/word-pancake.svg?url';
import wordPigpen from '../../docs/art/word-pigpen.svg?url';
import wordHatbox from '../../docs/art/word-hatbox.svg?url';
import wordCatfish from '../../docs/art/word-catfish.svg?url';
import wordHouse from '../../docs/art/word-house.svg?url';
import wordDoghouse from '../../docs/art/word-doghouse.svg?url';
import wordBirdhouse from '../../docs/art/word-birdhouse.svg?url';
import wordBeehive from '../../docs/art/word-beehive.svg?url';
import wordFly from '../../docs/art/word-fly.svg?url';
import wordFlowerpot from '../../docs/art/word-flowerpot.svg?url';
import wordHenhouse from '../../docs/art/word-henhouse.svg?url';

// Children and the two-screen hub (story K4).
import badgeFox from '../../docs/art/badge-fox.svg?url';
import badgeOwl from '../../docs/art/badge-owl.svg?url';
import badgeBear from '../../docs/art/badge-bear.svg?url';
import badgeBunny from '../../docs/art/badge-bunny.svg?url';
import badgeHedgehog from '../../docs/art/badge-hedgehog.svg?url';
import badgeTurtle from '../../docs/art/badge-turtle.svg?url';
import badgeCat from '../../docs/art/badge-cat.svg?url';
import badgeDuck from '../../docs/art/badge-duck.svg?url';
import bigKid from '../../docs/art/big-kid.svg?url';
import doorClosed from '../../docs/art/door-closed.svg?url';
import mapButton from '../../docs/art/map.svg?url';
// Whisper Woods, Shell Shore and the hub's finds (K14).
import fireflyJar from '../../docs/art/firefly-jar.svg?url';
import leafBasket from '../../docs/art/leaf-basket.svg?url';
import letterLeaf from '../../docs/art/letter-leaf.svg?url';
import shapeSign from '../../docs/art/shape-sign.svg?url';
import rhymeBasket from '../../docs/art/rhyme-basket.svg?url';
import soundBasket from '../../docs/art/sound-basket.svg?url';
import checklist from '../../docs/art/checklist.svg?url';
import seasonTree from '../../docs/art/season-tree.svg?url';
import treasureChest from '../../docs/art/treasure-chest.svg?url';
import speechBubble from '../../docs/art/speech-bubble.svg?url';
import beeBadge from '../../docs/art/bee-badge.svg?url';
import notebook from '../../docs/art/notebook.svg?url';
import nameSign from '../../docs/art/name-sign.svg?url';
import cardEnvelope from '../../docs/art/card-envelope.svg?url';
import fieldBook from '../../docs/art/field-book.svg?url';
import colorBucket from '../../docs/art/color-bucket.svg?url';
import magnifier from '../../docs/art/magnifier.svg?url';
import critterParade from '../../docs/art/critter-parade.svg?url';
import firefly from '../../docs/art/firefly.svg?url';
import starfish from '../../docs/art/starfish.svg?url';
import snail from '../../docs/art/snail.svg?url';
import butterfly from '../../docs/art/butterfly.svg?url';
import pebble from '../../docs/art/pebble.svg?url';
import feather from '../../docs/art/feather.svg?url';
import acorn from '../../docs/art/acorn.svg?url';
import mushroom from '../../docs/art/mushroom.svg?url';
import seaGlass from '../../docs/art/sea-glass.svg?url';
import dandelion from '../../docs/art/dandelion.svg?url';
import berries from '../../docs/art/berries.svg?url';
import clover from '../../docs/art/clover.svg?url';
import buttonFind from '../../docs/art/button.svg?url';
import marble from '../../docs/art/marble.svg?url';
import critterMouse from '../../docs/art/critter-mouse.svg?url';
import critterBeetle from '../../docs/art/critter-beetle.svg?url';
import critterChick from '../../docs/art/critter-chick.svg?url';
import critterMole from '../../docs/art/critter-mole.svg?url';
import critterCaterpillar from '../../docs/art/critter-caterpillar.svg?url';
import critterOwlet from '../../docs/art/critter-owlet.svg?url';
import critterLizard from '../../docs/art/critter-lizard.svg?url';
import critterBat from '../../docs/art/critter-bat.svg?url';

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
  Heart: 'heart',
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
  Applesauce: 'applesauce',
  Arrow: 'arrow',
  Bowl: 'bowl',
  Candle: 'candle',
  Crayon: 'crayon',
  Dreidel: 'dreidel',
  Flame: 'flame',
  Gelt: 'gelt',
  Hand: 'hand',
  LatkePale: 'latke-pale',
  LatkePlate: 'latke-plate',
  Latke: 'latke',
  LetterGimel: 'letter-gimel',
  LetterHei: 'letter-hei',
  LetterNun: 'letter-nun',
  LetterShin: 'letter-shin',
  MenorahLit: 'menorah-lit',
  Menorah: 'menorah',
  MenorahSilver: 'menorah-silver',
  Pan: 'pan',
  Potato: 'potato',
  Shamash: 'shamash',
  Shreds: 'shreds',
  SourCream: 'sour-cream',
  Spoon: 'spoon',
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
  WordBag: 'word-bag',
  WordBed: 'word-bed',
  WordBog: 'word-bog',
  WordBox: 'word-box',
  WordBug: 'word-bug',
  WordBus: 'word-bus',
  WordCake: 'word-cake',
  WordCat: 'word-cat',
  WordCup: 'word-cup',
  WordDog: 'word-dog',
  WordDrum: 'word-drum',
  WordDuck: 'word-duck',
  WordFish: 'word-fish',
  WordFox: 'word-fox',
  WordHat: 'word-hat',
  WordHen: 'word-hen',
  WordJam: 'word-jam',
  WordLog: 'word-log',
  WordMap: 'word-map',
  WordMop: 'word-mop',
  WordNet: 'word-net',
  WordPan: 'word-pan',
  WordPen: 'word-pen',
  WordPig: 'word-pig',
  WordPin: 'word-pin',
  WordTap: 'word-tap',
  WordNap: 'word-nap',
  WordTin: 'word-tin',
  WordAnt: 'word-ant',
  WordSit: 'word-sit',
  WordTip: 'word-tip',
  WordPit: 'word-pit',
  WordSip: 'word-sip',
  WordPat: 'word-pat',
  WordPot: 'word-pot',
  WordShip: 'word-ship',
  WordSun: 'word-sun',
  WordVan: 'word-van',
  WordWeb: 'word-web',
  Frog: 'frog',
  LetterFlower: 'letter-flower',
  LetterBlock: 'letter-block',
  LetterWheel: 'letter-wheel',
  BubbleLetter: 'bubble-letter',
  HolidayBlock: 'holiday-block',
  Apple: 'apple',
  ArrowSign: 'arrow-sign',
  Banana: 'banana',
  Carrot: 'carrot',
  ChildA: 'child-a',
  ChildB: 'child-b',
  ChildC: 'child-c',
  ChildD: 'child-d',
  CollectBasket: 'collect-basket',
  DreidelLetters: 'dreidel-letters',
  Fence: 'fence',
  GingerbreadHouse: 'gingerbread-house',
  Greens: 'greens',
  Holly: 'holly',
  LampPost: 'lamp-post',
  Mazao: 'mazao',
  Muhindi: 'muhindi',
  OrnamentBasket: 'ornament-basket',
  ParentA: 'parent-a',
  ParentB: 'parent-b',
  Pinecone: 'pinecone',
  Pouch: 'pouch',
  Wheat: 'wheat',
  WindowHouse: 'window-house',
  Wreath: 'wreath',
  BigTree: 'big-tree',
  Camera: 'camera',
  Done: 'done',
  Grow: 'grow',
  KwanzaaTable: 'kwanzaa-table',
  SceneFrame: 'scene-frame',
  Shrink: 'shrink',
  SnowFriend: 'snow-friend',
  Turn: 'turn',
  Undo: 'undo',
  Window: 'window',
  Zawadi: 'zawadi',
  BadgeFox: 'badge-fox',
  BadgeOwl: 'badge-owl',
  BadgeBear: 'badge-bear',
  BadgeBunny: 'badge-bunny',
  BadgeHedgehog: 'badge-hedgehog',
  BadgeTurtle: 'badge-turtle',
  BadgeCat: 'badge-cat',
  BadgeDuck: 'badge-duck',
  BigKid: 'big-kid',
  DoorClosed: 'door-closed',
  Map: 'map',
  Crab: 'crab',
  Shell: 'shell',
  Bucket: 'bucket',
  Passenger: 'passenger',
  TenBoat: 'ten-boat',
  Bird: 'bird',
  FishNet: 'fish-net',
  FrogLog: 'frog-log',
  RockPool: 'rock-pool',
  Dock: 'dock',
  ShopAwning: 'shop-awning',
  SorterBox: 'sorter-box',
  BeadString: 'bead-string',
  CoinPurse: 'coin-purse',
  ShopBell: 'shop-bell',
  RulerRibbon: 'ruler-ribbon',
  WeighScale: 'weigh-scale',
  ShopStall: 'shop-stall',
  ReadingMedallion: 'reading-medallion',
  CrayonBox: 'crayon-box',
  Paintbrush: 'paintbrush',
  Maze: 'maze',
  DotPicture: 'dot-picture',
  Cards: 'cards',
  Xylophone: 'xylophone',
  Ear: 'ear',
  FrogDrum: 'frog-drum',
  BreathCloud: 'breath-cloud',
  Ladybug: 'ladybug',
  BugHome: 'bug-home',
  SunShape: 'sun-shape',
  Banner: 'banner',
  Kite: 'kite',
  Rainbow: 'rainbow',
  Fishbowl: 'fishbowl',
  /** The same bowl drawn big for trace numbers (WR-06). */
  BigFishbowl: 'big-fishbowl',
  Ladder: 'ladder',
  CamelHills: 'camel-hills',
  ZigzagRibbon: 'zigzag-ribbon',
  TwoHearts: 'two-hearts',
  Pencil: 'pencil',
  LoopRibbon: 'loop-ribbon',
  Quill: 'quill',
  InkPot: 'ink-pot',
  Crown: 'crown',
  JoinCaterpillar: 'join-caterpillar',
  SeedPot: 'seed-pot',
  TraceZigzag: 'trace-zigzag',
  TraceTriangle: 'trace-triangle',
  TraceBigE: 'trace-big-e',
  TraceBigA: 'trace-big-a',
  TraceBigD: 'trace-big-d',
  TraceTwo: 'trace-two',
  TraceSmallA: 'trace-small-a',
  TraceSmallT: 'trace-small-t',
  TraceSmallN: 'trace-small-n',
  TraceSmallE: 'trace-small-e',
  TraceBigSmall: 'trace-big-small',
  TraceLoops: 'trace-loops',
  TraceCursiveU: 'trace-cursive-u',
  TraceCursiveA: 'trace-cursive-a',
  TraceCursiveC: 'trace-cursive-c',
  TraceCursiveJoin: 'trace-cursive-join',
  LetterPairTiles: 'letter-pair-tiles',
  LetterTiles: 'letter-tiles',
  LetterDice: 'letter-dice',
  LookFind: 'look-find',
  OwletNest: 'owlet-nest',
  Leaf: 'leaf',
  LookCloud: 'look-cloud',
  LookRainCloud: 'look-rain-cloud',
  LetterSound: 'letter-sound',
  FirstSoundApple: 'first-sound-apple',
  DotFlash: 'dot-flash',
  NumberGap: 'number-gap',
  NumberSteps: 'number-steps',
  SkipStones: 'skip-stones',
  Bee: 'bee',
  LilyPad: 'lily-pad',
  Train: 'train',
  DrumSticks: 'drum-sticks',
  Robot: 'robot',
  WordCaterpillar: 'word-caterpillar',
  WordWatermelon: 'word-watermelon',
  WordTree: 'word-tree',
  BubbleWand: 'bubble-wand',
  WordCard: 'word-card',
  BigBlock: 'big-block',
  PuzzlePiece: 'puzzle-piece',
  WordPieces: 'word-pieces',
  KindLetters: 'kind-letters',
  KindPhonics: 'kind-phonics',
  KindSpell: 'kind-spell',
  KindRead: 'kind-read',
  KindTrace: 'kind-trace',
  KindCount: 'kind-count',
  KindNumbers: 'kind-numbers',
  KindAdd: 'kind-add',
  KindMoney: 'kind-money',
  KindMeasure: 'kind-measure',
  KindShapes: 'kind-shapes',
  KindPatterns: 'kind-patterns',
  KindSort: 'kind-sort',
  KindMatch: 'kind-match',
  KindHunt: 'kind-hunt',
  KindBuild: 'kind-build',
  KindArt: 'kind-art',
  KindPuzzle: 'kind-puzzle',
  KindMusic: 'kind-music',
  KindCalm: 'kind-calm',
  BlockHouse: 'block-house',
  MyRoom: 'my-room',
  Quilt: 'quilt',
  SeasonBadge: 'season-badge',
  Workbench: 'workbench',
  CardBack: 'card-back',
  WordMilk: 'word-milk',
  WordStop: 'word-stop',
  WordFlag: 'word-flag',
  WordTruck: 'word-truck',
  WordSunflower: 'word-sunflower',
  WordCupcake: 'word-cupcake',
  WordPancake: 'word-pancake',
  WordPigpen: 'word-pigpen',
  WordHatbox: 'word-hatbox',
  WordCatfish: 'word-catfish',
  WordHouse: 'word-house',
  WordDoghouse: 'word-doghouse',
  WordBirdhouse: 'word-birdhouse',
  WordBeehive: 'word-beehive',
  WordFly: 'word-fly',
  WordFlowerpot: 'word-flowerpot',
  WordHenhouse: 'word-henhouse',
  /** The word tree drawn big in its activities. */
  BigWordTree: 'big-word-tree',
  // Whisper Woods, Shell Shore and the hub's finds (K14).
  FireflyJar: 'firefly-jar',
  LeafBasket: 'leaf-basket',
  LetterLeaf: 'letter-leaf',
  ShapeSign: 'shape-sign',
  RhymeBasket: 'rhyme-basket',
  SoundBasket: 'sound-basket',
  Checklist: 'checklist',
  SeasonTree: 'season-tree',
  TreasureChest: 'treasure-chest',
  SpeechBubble: 'speech-bubble',
  BeeBadge: 'bee-badge',
  Notebook: 'notebook',
  NameSign: 'name-sign',
  CardEnvelope: 'card-envelope',
  FieldBook: 'field-book',
  ColorBucket: 'color-bucket',
  Magnifier: 'magnifier',
  CritterParade: 'critter-parade',
  Firefly: 'firefly',
  Starfish: 'starfish',
  Snail: 'snail',
  Butterfly: 'butterfly',
  Pebble: 'pebble',
  Feather: 'feather',
  Acorn: 'acorn',
  Mushroom: 'mushroom',
  SeaGlass: 'sea-glass',
  Dandelion: 'dandelion',
  Berries: 'berries',
  Clover: 'clover',
  Button: 'button',
  Marble: 'marble',
  CritterMouse: 'critter-mouse',
  CritterBeetle: 'critter-beetle',
  CritterChick: 'critter-chick',
  CritterMole: 'critter-mole',
  CritterCaterpillar: 'critter-caterpillar',
  CritterOwlet: 'critter-owlet',
  CritterLizard: 'critter-lizard',
  CritterBat: 'critter-bat',
  Turtle: 'turtle',
  AppleBasket: 'apple-basket',
  Pier: 'pier',
  Buoy: 'buoy',
  HungryFish: 'hungry-fish',
  Seal: 'seal',
  SteppingStones: 'stepping-stones',
} as const;

/** Texture key -> docs/art file and its size in design pixels. */
/**
 * A small docs/art SVG carried inside the script as a base64 data URL, not as its own file (PANT-2636): the install
 * list has a file budget (tests/e2e/smoke.spec.ts, INSTALL_BUDGET), and a 1 KB picture is not worth a request.
 * Phaser's loader decodes base64 data URLs itself; Vite's own inlined SVGs are URL-encoded, which it cannot read
 * (hence assetsInlineLimit in vite.config.ts). The SVG must be plain ASCII (tests/unit/art.test.ts checks).
 */
export function inlineSvg(svg: string): string {
  return `data:image/svg+xml;base64,${btoa(svg)}`;
}

const ART: Record<string, { url: string; width: number; height: number }> = {
  [Tex.Guide]: { url: guide, width: GUIDE.width, height: GUIDE.height },
  [Tex.GuideTalk]: { url: guideTalk, width: GUIDE.width, height: GUIDE.height },
  [Tex.Bubble]: { url: bubble, width: 96, height: 76 },
  [Tex.Door]: { url: door, width: 160, height: 220 },
  [Tex.HomeDoor]: { url: homeDoor, width: HOME_DOOR.width, height: HOME_DOOR.height },
  [Tex.Star]: { url: star, width: 128, height: 124 },
  [Tex.Heart]: { url: heart, width: 128, height: 124 },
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
  [Tex.MenorahSilver]: { url: menorahSilver, width: 760, height: 300 },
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
  [Tex.WordTap]: { url: inlineSvg(wordTapSvg), width: 160, height: 160 },
  [Tex.WordNap]: { url: inlineSvg(wordNapSvg), width: 160, height: 160 },
  [Tex.WordTin]: { url: inlineSvg(wordTinSvg), width: 160, height: 160 },
  [Tex.WordAnt]: { url: inlineSvg(wordAntSvg), width: 160, height: 160 },
  [Tex.WordSit]: { url: inlineSvg(wordSitSvg), width: 160, height: 160 },
  [Tex.WordTip]: { url: inlineSvg(wordTipSvg), width: 160, height: 160 },
  [Tex.WordPit]: { url: inlineSvg(wordPitSvg), width: 160, height: 160 },
  [Tex.WordSip]: { url: inlineSvg(wordSipSvg), width: 160, height: 160 },
  [Tex.WordPat]: { url: inlineSvg(wordPatSvg), width: 160, height: 160 },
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
  [Tex.Apple]: { url: apple, width: 80, height: 86 },
  [Tex.ArrowSign]: { url: arrowSign, width: ZONE_SIGN.width, height: ZONE_SIGN.height },
  [Tex.Banana]: { url: banana, width: 110, height: 80 },
  [Tex.Carrot]: { url: carrot, width: 70, height: 130 },
  [Tex.ChildA]: { url: childA, width: 90, height: 150 },
  [Tex.ChildB]: { url: childB, width: 90, height: 150 },
  [Tex.ChildC]: { url: childC, width: 90, height: 150 },
  [Tex.ChildD]: { url: childD, width: 90, height: 150 },
  [Tex.CollectBasket]: { url: collectBasket, width: 150, height: 110 },
  [Tex.DreidelLetters]: { url: dreidelLetters, width: 130, height: 140 },
  [Tex.Fence]: { url: fence, width: 220, height: 90 },
  [Tex.GingerbreadHouse]: { url: gingerbreadHouse, width: 200, height: 180 },
  [Tex.Greens]: { url: greens, width: 100, height: 100 },
  [Tex.Holly]: { url: holly, width: 90, height: 80 },
  [Tex.LampPost]: { url: lampPost, width: 60, height: 200 },
  [Tex.Mazao]: { url: mazao, width: 150, height: 120 },
  [Tex.Muhindi]: { url: muhindi, width: 140, height: 140 },
  [Tex.OrnamentBasket]: { url: ornamentBasket, width: 140, height: 130 },
  [Tex.ParentA]: { url: parentA, width: 110, height: 210 },
  [Tex.ParentB]: { url: parentB, width: 110, height: 210 },
  [Tex.Pinecone]: { url: pinecone, width: 70, height: 90 },
  [Tex.Pouch]: { url: pouch, width: 140, height: 140 },
  [Tex.Wheat]: { url: wheat, width: 70, height: 140 },
  [Tex.WindowHouse]: { url: windowHouse, width: 220, height: 200 },
  [Tex.Wreath]: { url: wreath, width: 150, height: 150 },
  [Tex.BigTree]: { url: bigTree, width: 130, height: 150 },
  [Tex.Camera]: { url: camera, width: 88, height: 88 },
  [Tex.Done]: { url: doneButton, width: 88, height: 88 },
  [Tex.Grow]: { url: grow, width: 88, height: 88 },
  [Tex.KwanzaaTable]: { url: kwanzaaTable, width: 150, height: 120 },
  [Tex.SceneFrame]: { url: sceneFrame, width: 130, height: 120 },
  [Tex.Shrink]: { url: shrink, width: 88, height: 88 },
  [Tex.SnowFriend]: { url: snowFriend, width: 120, height: 170 },
  [Tex.Turn]: { url: turn, width: 88, height: 88 },
  [Tex.Undo]: { url: undo, width: 88, height: 88 },
  [Tex.Window]: { url: windowArt, width: 140, height: 130 },
  [Tex.Zawadi]: { url: zawadi, width: 100, height: 100 },
  [Tex.BadgeFox]: { url: badgeFox, width: 120, height: 120 },
  [Tex.BadgeOwl]: { url: badgeOwl, width: 120, height: 120 },
  [Tex.BadgeBear]: { url: badgeBear, width: 120, height: 120 },
  [Tex.BadgeBunny]: { url: badgeBunny, width: 120, height: 120 },
  [Tex.BadgeHedgehog]: { url: badgeHedgehog, width: 120, height: 120 },
  [Tex.BadgeTurtle]: { url: badgeTurtle, width: 120, height: 120 },
  [Tex.BadgeCat]: { url: badgeCat, width: 120, height: 120 },
  [Tex.BadgeDuck]: { url: badgeDuck, width: 120, height: 120 },
  [Tex.BigKid]: { url: bigKid, width: 48, height: 48 },
  [Tex.DoorClosed]: { url: doorClosed, width: 160, height: 220 },
  [Tex.Map]: { url: mapButton, width: 96, height: 88 },
  [Tex.Crab]: { url: crab, width: 160, height: 140 },
  [Tex.Shell]: { url: shell, width: 96, height: 88 },
  [Tex.Bucket]: { url: bucket, width: 200, height: 200 },
  [Tex.Passenger]: { url: passenger, width: 100, height: 100 },
  [Tex.TenBoat]: { url: tenBoat, width: 160, height: 160 },
  [Tex.Bird]: { url: bird, width: 120, height: 120 },
  [Tex.FishNet]: { url: fishNet, width: 160, height: 160 },
  [Tex.FrogLog]: { url: frogLog, width: 160, height: 160 },
  [Tex.RockPool]: { url: rockPool, width: 220, height: 120 },
  [Tex.Dock]: { url: dock, width: 320, height: 140 },
  [Tex.ShopAwning]: { url: shopAwning, width: 160, height: 160 },
  [Tex.SorterBox]: { url: sorterBox, width: 160, height: 160 },
  [Tex.BeadString]: { url: beadString, width: 160, height: 160 },
  [Tex.CoinPurse]: { url: coinPurse, width: 160, height: 160 },
  [Tex.ShopBell]: { url: shopBell, width: 160, height: 160 },
  [Tex.RulerRibbon]: { url: rulerRibbon, width: 160, height: 160 },
  [Tex.WeighScale]: { url: weighScale, width: 160, height: 160 },
  [Tex.ShopStall]: { url: shopStall, width: 300, height: 220 },
  [Tex.ReadingMedallion]: { url: inlineSvg(readingMedallionSvg), width: 120, height: 120 },
  [Tex.CrayonBox]: { url: crayonBox, width: 128, height: 128 },
  [Tex.Paintbrush]: { url: paintbrush, width: 128, height: 128 },
  [Tex.Maze]: { url: mazeSticker, width: 128, height: 128 },
  [Tex.DotPicture]: { url: dotPicture, width: 128, height: 128 },
  [Tex.Cards]: { url: cards, width: 128, height: 128 },
  [Tex.Xylophone]: { url: xylophone, width: 128, height: 128 },
  [Tex.Ear]: { url: ear, width: 128, height: 128 },
  [Tex.FrogDrum]: { url: frogDrum, width: 128, height: 128 },
  [Tex.BreathCloud]: { url: breathCloud, width: 128, height: 128 },
  [Tex.Ladybug]: { url: ladybug, width: 128, height: 128 },
  [Tex.BugHome]: { url: bugHome, width: 160, height: 160 },
  [Tex.SunShape]: { url: sunShape, width: 128, height: 128 },
  [Tex.Banner]: { url: banner, width: 128, height: 128 },
  [Tex.Kite]: { url: kite, width: 128, height: 128 },
  [Tex.Rainbow]: { url: rainbow, width: 128, height: 128 },
  [Tex.Fishbowl]: { url: fishbowl, width: 128, height: 128 },
  [Tex.BigFishbowl]: { url: fishbowlEmpty, width: 300, height: 300 },
  [Tex.Ladder]: { url: ladder, width: 128, height: 128 },
  [Tex.CamelHills]: { url: camelHills, width: 128, height: 128 },
  [Tex.ZigzagRibbon]: { url: zigzagRibbon, width: 128, height: 128 },
  [Tex.TwoHearts]: { url: twoHearts, width: 128, height: 128 },
  [Tex.Pencil]: { url: pencil, width: 128, height: 128 },
  [Tex.LoopRibbon]: { url: loopRibbon, width: 128, height: 128 },
  [Tex.Quill]: { url: quill, width: 128, height: 128 },
  [Tex.InkPot]: { url: inkPot, width: 128, height: 128 },
  [Tex.Crown]: { url: crown, width: 128, height: 128 },
  [Tex.JoinCaterpillar]: { url: joinCaterpillar, width: 128, height: 128 },
  [Tex.SeedPot]: { url: seedPot, width: 128, height: 128 },
  [Tex.TraceZigzag]: { url: traceZigzag, width: 128, height: 128 },
  [Tex.TraceTriangle]: { url: traceTriangle, width: 128, height: 128 },
  [Tex.TraceBigE]: { url: traceBigE, width: 128, height: 128 },
  [Tex.TraceBigA]: { url: traceBigA, width: 128, height: 128 },
  [Tex.TraceBigD]: { url: traceBigD, width: 128, height: 128 },
  [Tex.TraceTwo]: { url: traceTwo, width: 128, height: 128 },
  [Tex.TraceSmallA]: { url: traceSmallA, width: 128, height: 128 },
  [Tex.TraceSmallT]: { url: traceSmallT, width: 128, height: 128 },
  [Tex.TraceSmallN]: { url: traceSmallN, width: 128, height: 128 },
  [Tex.TraceSmallE]: { url: traceSmallE, width: 128, height: 128 },
  [Tex.TraceBigSmall]: { url: traceBigSmall, width: 128, height: 128 },
  [Tex.TraceLoops]: { url: traceLoops, width: 128, height: 128 },
  [Tex.TraceCursiveU]: { url: traceCursiveU, width: 128, height: 128 },
  [Tex.TraceCursiveA]: { url: traceCursiveA, width: 128, height: 128 },
  [Tex.TraceCursiveC]: { url: traceCursiveC, width: 128, height: 128 },
  [Tex.TraceCursiveJoin]: { url: traceCursiveJoin, width: 128, height: 128 },
  [Tex.LetterPairTiles]: { url: letterPairTiles, width: 128, height: 128 },
  [Tex.LetterTiles]: { url: letterTiles, width: 128, height: 128 },
  [Tex.LetterDice]: { url: letterDice, width: 128, height: 128 },
  [Tex.LookFind]: { url: lookFind, width: 128, height: 128 },
  [Tex.OwletNest]: { url: owletNest, width: 128, height: 128 },
  [Tex.Leaf]: { url: leaf, width: 96, height: 96 },
  [Tex.LookCloud]: { url: lookCloud, width: 128, height: 128 },
  [Tex.LookRainCloud]: { url: lookRainCloud, width: 128, height: 128 },
  [Tex.LetterSound]: { url: letterSound, width: 128, height: 128 },
  [Tex.FirstSoundApple]: { url: firstSoundApple, width: 128, height: 128 },
  [Tex.DotFlash]: { url: dotFlash, width: 128, height: 128 },
  [Tex.NumberGap]: { url: numberGap, width: 128, height: 128 },
  [Tex.NumberSteps]: { url: numberSteps, width: 128, height: 128 },
  [Tex.SkipStones]: { url: skipStones, width: 128, height: 128 },
  [Tex.Bee]: { url: bee, width: 128, height: 128 },
  [Tex.LilyPad]: { url: lilyPad, width: 128, height: 128 },
  [Tex.Train]: { url: train, width: 128, height: 128 },
  [Tex.DrumSticks]: { url: drumSticks, width: 128, height: 128 },
  [Tex.Robot]: { url: robot, width: 128, height: 128 },
  [Tex.WordCaterpillar]: { url: wordCaterpillar, width: 160, height: 160 },
  [Tex.WordWatermelon]: { url: wordWatermelon, width: 160, height: 160 },
  [Tex.WordTree]: { url: wordTree, width: 128, height: 128 },
  [Tex.BubbleWand]: { url: bubbleWand, width: 128, height: 128 },
  [Tex.WordCard]: { url: wordCard, width: 128, height: 128 },
  [Tex.BigBlock]: { url: bigBlock, width: 128, height: 128 },
  [Tex.PuzzlePiece]: { url: puzzlePiece, width: 128, height: 128 },
  [Tex.WordPieces]: { url: wordPieces, width: 128, height: 128 },
  [Tex.KindLetters]: { url: kindLetters, width: 128, height: 128 },
  [Tex.KindPhonics]: { url: kindPhonics, width: 128, height: 128 },
  [Tex.KindSpell]: { url: kindSpell, width: 128, height: 128 },
  [Tex.KindRead]: { url: kindRead, width: 128, height: 128 },
  [Tex.KindTrace]: { url: kindTrace, width: 128, height: 128 },
  [Tex.KindCount]: { url: kindCount, width: 128, height: 128 },
  [Tex.KindNumbers]: { url: kindNumbers, width: 128, height: 128 },
  [Tex.KindAdd]: { url: kindAdd, width: 128, height: 128 },
  [Tex.KindMoney]: { url: kindMoney, width: 128, height: 128 },
  [Tex.KindMeasure]: { url: kindMeasure, width: 128, height: 128 },
  [Tex.KindShapes]: { url: kindShapes, width: 128, height: 128 },
  [Tex.KindPatterns]: { url: kindPatterns, width: 128, height: 128 },
  [Tex.KindSort]: { url: kindSort, width: 128, height: 128 },
  [Tex.KindMatch]: { url: kindMatch, width: 128, height: 128 },
  [Tex.KindHunt]: { url: kindHunt, width: 128, height: 128 },
  [Tex.KindBuild]: { url: kindBuild, width: 128, height: 128 },
  [Tex.KindArt]: { url: kindArt, width: 128, height: 128 },
  [Tex.KindPuzzle]: { url: kindPuzzle, width: 128, height: 128 },
  [Tex.KindMusic]: { url: kindMusic, width: 128, height: 128 },
  [Tex.KindCalm]: { url: kindCalm, width: 128, height: 128 },
  [Tex.BlockHouse]: { url: blockHouse, width: 128, height: 128 },
  [Tex.MyRoom]: { url: myRoom, width: 128, height: 128 },
  [Tex.Quilt]: { url: quilt, width: 128, height: 128 },
  [Tex.SeasonBadge]: { url: seasonBadge, width: 128, height: 128 },
  [Tex.Workbench]: { url: workbench, width: 240, height: 160 },
  [Tex.CardBack]: { url: cardBack, width: 160, height: 200 },
  [Tex.WordMilk]: { url: wordMilk, width: 160, height: 160 },
  [Tex.WordStop]: { url: wordStop, width: 160, height: 160 },
  [Tex.WordFlag]: { url: wordFlag, width: 160, height: 160 },
  [Tex.WordTruck]: { url: wordTruck, width: 160, height: 160 },
  [Tex.WordSunflower]: { url: wordSunflower, width: 160, height: 160 },
  [Tex.WordCupcake]: { url: wordCupcake, width: 160, height: 160 },
  [Tex.WordPancake]: { url: wordPancake, width: 160, height: 160 },
  [Tex.WordPigpen]: { url: wordPigpen, width: 160, height: 160 },
  [Tex.WordHatbox]: { url: wordHatbox, width: 160, height: 160 },
  [Tex.WordCatfish]: { url: wordCatfish, width: 160, height: 160 },
  [Tex.WordHouse]: { url: wordHouse, width: 160, height: 160 },
  [Tex.WordDoghouse]: { url: wordDoghouse, width: 160, height: 160 },
  [Tex.WordBirdhouse]: { url: wordBirdhouse, width: 160, height: 160 },
  [Tex.WordBeehive]: { url: wordBeehive, width: 160, height: 160 },
  [Tex.WordFly]: { url: wordFly, width: 160, height: 160 },
  [Tex.WordFlowerpot]: { url: wordFlowerpot, width: 160, height: 160 },
  [Tex.WordHenhouse]: { url: wordHenhouse, width: 160, height: 160 },
  [Tex.BigWordTree]: { url: wordTree, width: 420, height: 420 },
  // Whisper Woods, Shell Shore and the hub's finds (K14).
  [Tex.FireflyJar]: { url: fireflyJar, width: 128, height: 128 },
  [Tex.LeafBasket]: { url: leafBasket, width: 128, height: 128 },
  [Tex.LetterLeaf]: { url: letterLeaf, width: 128, height: 128 },
  [Tex.ShapeSign]: { url: shapeSign, width: 128, height: 128 },
  [Tex.RhymeBasket]: { url: rhymeBasket, width: 128, height: 128 },
  [Tex.SoundBasket]: { url: soundBasket, width: 128, height: 128 },
  [Tex.Checklist]: { url: checklist, width: 128, height: 128 },
  [Tex.SeasonTree]: { url: seasonTree, width: 128, height: 128 },
  [Tex.TreasureChest]: { url: treasureChest, width: 128, height: 128 },
  [Tex.SpeechBubble]: { url: speechBubble, width: 128, height: 128 },
  [Tex.BeeBadge]: { url: beeBadge, width: 128, height: 128 },
  [Tex.Notebook]: { url: notebook, width: 128, height: 128 },
  [Tex.NameSign]: { url: nameSign, width: 128, height: 128 },
  [Tex.CardEnvelope]: { url: cardEnvelope, width: 128, height: 128 },
  [Tex.FieldBook]: { url: fieldBook, width: 128, height: 128 },
  [Tex.ColorBucket]: { url: colorBucket, width: 128, height: 128 },
  [Tex.Magnifier]: { url: magnifier, width: 128, height: 128 },
  [Tex.CritterParade]: { url: critterParade, width: 128, height: 128 },
  [Tex.Firefly]: { url: firefly, width: 96, height: 96 },
  [Tex.Starfish]: { url: starfish, width: 96, height: 96 },
  [Tex.Snail]: { url: snail, width: 96, height: 96 },
  [Tex.Butterfly]: { url: butterfly, width: 96, height: 96 },
  [Tex.Pebble]: { url: pebble, width: 96, height: 96 },
  [Tex.Feather]: { url: feather, width: 96, height: 96 },
  [Tex.Acorn]: { url: acorn, width: 96, height: 96 },
  [Tex.Mushroom]: { url: mushroom, width: 96, height: 96 },
  [Tex.SeaGlass]: { url: seaGlass, width: 96, height: 96 },
  [Tex.Dandelion]: { url: dandelion, width: 96, height: 96 },
  [Tex.Berries]: { url: berries, width: 96, height: 96 },
  [Tex.Clover]: { url: clover, width: 96, height: 96 },
  [Tex.Button]: { url: buttonFind, width: 96, height: 96 },
  [Tex.Marble]: { url: marble, width: 96, height: 96 },
  [Tex.CritterMouse]: { url: critterMouse, width: 96, height: 96 },
  [Tex.CritterBeetle]: { url: critterBeetle, width: 96, height: 96 },
  [Tex.CritterChick]: { url: critterChick, width: 96, height: 96 },
  [Tex.CritterMole]: { url: critterMole, width: 96, height: 96 },
  [Tex.CritterCaterpillar]: { url: critterCaterpillar, width: 96, height: 96 },
  [Tex.CritterOwlet]: { url: critterOwlet, width: 96, height: 96 },
  [Tex.CritterLizard]: { url: critterLizard, width: 96, height: 96 },
  [Tex.CritterBat]: { url: critterBat, width: 96, height: 96 },
  [Tex.Turtle]: { url: turtle, width: 200, height: 140 },
  [Tex.AppleBasket]: { url: appleBasket, width: 160, height: 160 },
  [Tex.Pier]: { url: pier, width: 160, height: 160 },
  [Tex.Buoy]: { url: buoy, width: 120, height: 120 },
  [Tex.HungryFish]: { url: hungryFish, width: 180, height: 130 },
  [Tex.Seal]: { url: seal, width: 160, height: 150 },
  [Tex.SteppingStones]: { url: steppingStones, width: 160, height: 160 },
};

/** A child's badge texture (and, through badgeUrl, the same file for the grown-ups' DOM pages). */
export function badgeTex(badge: string): string {
  return `badge-${badge}`;
}

/** A docs/art file's URL by texture key (the parent area shows badges as plain <img>). */
export function artUrl(key: string): string {
  const a = ART[key];
  if (!a) throw new Error(`No art for texture "${key}"`);
  return a.url;
}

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
