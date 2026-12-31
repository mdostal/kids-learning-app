import { JOURNAL_SIGN } from '../../core/lantern/fieldJournal';
import { STAR_SIGN } from '../../core/lantern/places';
import { openBouquet } from '../../ui/bouquet';
import { openFieldJournal } from '../../ui/fieldJournal';
import { openStargazer } from '../../ui/stargazer';
import { openBandJam } from '../../ui/bandJam';
import { openClayHut } from '../../ui/clay';
import { openGreenhouse } from '../../ui/greenhouse';
import { openJeweler } from '../../ui/jeweler';
import { openKitchen } from '../../ui/kitchen';
import { openKiteWorkshop } from '../../ui/kites';
import { openLanternCraft } from '../../ui/lanternCraft';
import { openMailroom } from '../../ui/mailroom';
import { openOrigami } from '../../ui/origami';
import { openQuiltStudio } from '../../ui/quilt';
import { openSandcastle } from '../../ui/sandcastle';
import { openPuppetTheater } from '../../ui/theater';
import { openToymaker } from '../../ui/toymaker';
import { openTrainTable } from '../../ui/train';
import { openWeatherConductor } from '../../ui/weather';
import { board, emoji, postBoard, type StudioSign } from './studioSign';

/**
 * The sign of every studio in the one list (src/core/lantern/studioList.ts), by the studio's id:
 * how it looks, where it stands in its place, and what it opens. The place puts each one up
 * (WorldScene), and the map's place card shows the same picture (MapScene).
 *
 * Each sign stands clear of every game's box in its place; the notes say where.
 */
export const STUDIO_SIGNS: Readonly<Record<string, StudioSign>> = {
  /** The leaf-pressed notebook hanging on the left pine at the trailhead (PANT-2850). */
  journal: {
    key: 'lantern.journal-sign',
    w: 140,
    h: 120,
    draw: (g, w, h) => {
      g.fillStyle = '#5a3a22';
      g.fillRect(66, 0, 8, 14);
      board(g, w, 12, h - 18, '#7a4a2a', '#4b2e1a', 14);
      g.fillStyle = '#fbf3df';
      g.fillRect(24, 22, w - 44, h - 38);
      emoji(g, '🍂', 50, w / 2, h / 2 + 4);
    },
    at: JOURNAL_SIGN,
    standY: 720,
    open: openFieldJournal,
  },
  /** The Meadow Overlook train table (PANT-2831): a painted sign at the top left of Cloud Meadow opens it over the meadow. */
  train: {
    key: 'lantern.train-sign',
    draw: postBoard('#7a4a2a', '#e2ab6c', '#8a5a35', '🚂🛤️'),
    at: { x: 200, y: 230 },
    standY: 660,
    open: openTrainTable,
  },
  /**
   * The Sky Deck Weather Conductor (PANT-2844): a little cloud-blue board floats on a kite string in
   * Cloud Meadow's open sky above the pinwheel perch, below the name plate.
   */
  weather: {
    key: 'lantern.weather-sign',
    h: 104,
    draw: (g, w) => {
      // The kite string it floats on.
      g.strokeStyle = '#ffffff';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(w / 2, 0);
      g.lineTo(w / 2, 10);
      g.stroke();
      board(g, w, 8, 92, '#eaf4ff', '#6f84b4');
      emoji(g, '🌈❄️', 58, w / 2, 56);
    },
    at: { x: 600, y: 195 },
    standY: 745,
    open: openWeatherConductor,
  },
  /**
   * The Kite Workshop (PANT-2846): a sky-blue board on a post on Breeze Ridge, Cloud Meadow's open
   * sky to the right: above the high kite's game and the hammock, left of the rainbow kite tether,
   * and clear of the train sign (far left) and the weather conductor's sign (middle).
   */
  kites: {
    key: 'lantern.kite-sign',
    draw: postBoard('#c9a26b', '#e6f6ff', '#e8574c', '🪁💨'),
    at: { x: 900, y: 175 },
    standY: 745,
    open: openKiteWorkshop,
  },
  /**
   * The Chime Bridge Pavilion (PANT-2833): it stands on the far bank of the Music Pond, clear of the
   * painted xylophone, shell, frog drum and cloud, and opens the Music Box & Forest Band Jam Studio.
   */
  band: {
    key: 'lantern.band-sign',
    draw: postBoard('#7a4a2a', '#e2ab6c', '#8a5a35', '🎶🔔'),
    at: { x: 600, y: 300 },
    standY: 700,
    open: openBandJam,
  },
  // Twilight Observatory Hill in Music Pond's dusk sky, above and right of the band.
  stargazer: {
    key: 'lantern.star-sign',
    draw: (g, w, h) => {
      board(g, w, 5, h - 10, '#2d2a6e', '#ffd166');
      // A little kite of stars, joined.
      const stars: [number, number][] = [[85, 24], [120, 62], [85, 104], [50, 62]];
      g.strokeStyle = '#fff6c2';
      g.lineWidth = 3;
      g.beginPath();
      stars.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.closePath();
      g.stroke();
      g.fillStyle = '#ffe58a';
      for (const [x, y] of stars) {
        g.beginPath();
        g.arc(x, y, 7, 0, Math.PI * 2);
        g.fill();
      }
      emoji(g, '🌙', 30, 140, 28);
    },
    at: STAR_SIGN,
    standY: 715,
    open: openStargazer,
  },
  /**
   * The Sunny South Greenhouse (PANT-2834): it hangs on the potting shed's plank wall, above the
   * painted pots and clear of the snowy window, and opens the Garden Greenhouse & Pollinator Patch.
   */
  greenhouse: {
    key: 'lantern.greenhouse-sign',
    draw: postBoard('#7a4a2a', '#cfe9a8', '#4f7a3a', '🌻🦋'),
    at: { x: 560, y: 170 },
    standY: 700,
    open: openGreenhouse,
  },
  /**
   * The Garden Kitchen (PANT-2838): it hangs on the potting shed's plank wall above the right-hand
   * snowy window, clear of the greenhouse sign and the lantern, and opens the Cozy Soup & Bento
   * Lunchbox Kitchen.
   */
  kitchen: {
    key: 'lantern.kitchen-sign',
    draw: postBoard('#7a4a2a', '#f7d9a8', '#b2392f', '🍱🍲'),
    at: { x: 770, y: 170 },
    standY: 720,
    open: openKitchen,
  },
  /**
   * The Puppet Theater (PANT-2841): a little painted theater with velvet curtains on the Reading
   * Cabin's upper wall, above its left window, the other side from the quilt corner.
   */
  theater: {
    key: 'lantern.theater-sign',
    w: 150,
    h: 124,
    draw: (g, W, H) => {
      // A wooden frame, a gold stage, and red curtains drawn back from a bunny actor.
      board(g, W, 5, H - 10, '#8a5a2e', '#4a2e18', 18);
      g.fillStyle = '#f6e2b0';
      g.fillRect(20, 22, W - 40, H - 50);
      g.fillStyle = '#b3243b';
      g.beginPath();
      g.moveTo(20, 22);
      g.lineTo(50, 22);
      g.quadraticCurveTo(34, 60, 20, H - 28);
      g.closePath();
      g.fill();
      g.beginPath();
      g.moveTo(W - 20, 22);
      g.lineTo(W - 50, 22);
      g.quadraticCurveTo(W - 34, 60, W - 20, H - 28);
      g.closePath();
      g.fill();
      g.fillStyle = '#e8b84a';
      g.fillRect(14, H - 30, W - 28, 12);
      emoji(g, '🐰', 44, W / 2, 62);
    },
    at: { x: 420, y: 165 },
    standY: 700,
    open: openPuppetTheater,
  },
  /**
   * The Patchwork Quilt studio (PANT-2837): a little quilt hangs on the Reading Cabin's upper wall
   * above the right window, the warm cabin's loom corner.
   */
  quilt: {
    key: 'lantern.quilt-sign',
    w: 150,
    h: 150,
    draw: (g, w) => {
      g.fillStyle = '#6d4426';
      g.fillRect(10, 6, w - 20, 12);
      const fabric = ['#e8574c', '#f6cf45', '#4f9be6', '#56b878'];
      const side = (w - 30) / 4;
      for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 4; col++) {
          g.fillStyle = fabric[(row + col) % 4];
          g.fillRect(15 + col * side, 20 + row * side, side, side);
        }
      }
      g.strokeStyle = '#fff4dc';
      g.lineWidth = 3;
      g.setLineDash([6, 5]);
      g.strokeRect(19, 24, w - 38, 4 * side - 8);
      g.setLineDash([]);
      emoji(g, '🧵', 44, w / 2, 20 + 2 * side);
    },
    at: { x: 775, y: 190 },
    standX: 760,
    standY: 700,
    open: openQuiltStudio,
  },
  /**
   * The Riverbank Clay Hut (PANT-2835): a painted sign on the snowy far bank behind Picture Pond,
   * between the bubble and the lily pad, opens the pottery wheel and kiln.
   */
  clay: {
    key: 'lantern.clay-sign',
    draw: postBoard('#7a4a2a', '#e8b48a', '#8a5a35', '🏺🔥'),
    at: { x: 680, y: 255 },
    standY: 760,
    open: openClayHut,
  },
  /**
   * The Village Post Office (PANT-2848): it hangs on two ropes from the Paper Porch's top beam over
   * the right-hand window, above the mailbox and clear of the name sign and the lanterns, and opens
   * the Postcard & Wax-Seal Mailroom.
   */
  mailroom: {
    key: 'lantern.mailroom-sign',
    draw: (g, w) => {
      g.strokeStyle = '#7a4a2a';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(36, 0);
      g.lineTo(44, 36);
      g.moveTo(134, 0);
      g.lineTo(126, 36);
      g.stroke();
      board(g, w, 34, 90, '#f7d9a8', '#b2392f');
      emoji(g, '💌📮', 56, w / 2, 81);
    },
    at: { x: 780, y: 130 },
    standX: 800,
    standY: 700,
    open: openMailroom,
  },
  /**
   * The Brookside Pavilion's Folding Bench (PANT-2847): a big paper boat floats on Hop Dock's open
   * water, between the parrot's post and the balance scale, and opens the origami bench.
   */
  origami: {
    key: 'lantern.origami-sign',
    w: 150,
    h: 120,
    draw: (g, W, H) => {
      // The ripple it floats on.
      g.fillStyle = '#bfe6ff';
      g.beginPath();
      g.ellipse(W / 2, H - 16, 68, 12, 0, 0, Math.PI * 2);
      g.fill();
      // The folded hull: a coral washi boat with a sky sail, crease lines in cream.
      g.fillStyle = '#f28b7d';
      g.strokeStyle = '#fffbee';
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(12, 64);
      g.lineTo(W - 12, 64);
      g.lineTo(W - 38, H - 20);
      g.lineTo(38, H - 20);
      g.closePath();
      g.fill();
      g.stroke();
      g.fillStyle = '#7cc4ef';
      g.beginPath();
      g.moveTo(W / 2, 6);
      g.lineTo(W / 2 + 40, 62);
      g.lineTo(W / 2 - 40, 62);
      g.closePath();
      g.fill();
      g.stroke();
      g.beginPath();
      g.moveTo(W / 2, 6);
      g.lineTo(W / 2, 62);
      g.stroke();
    },
    at: { x: 720, y: 170 },
    standY: 690,
    open: openOrigami,
  },
  /**
   * The Charm Jeweler (PANT-2840): a string of beads hangs in the Tide Pools beach hut's middle
   * window, above the toy boat's star, and opens the bead shop.
   */
  jeweler: {
    key: 'lantern.jeweler-sign',
    draw: (g, W, H) => {
      g.strokeStyle = '#8a5a35';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(30, 0);
      g.lineTo(30, 20);
      g.moveTo(W - 30, 0);
      g.lineTo(W - 30, 20);
      g.stroke();
      g.fillStyle = '#fff3d6';
      g.lineWidth = 6;
      g.beginPath();
      g.roundRect(5, 18, W - 10, H - 24, 22);
      g.fill();
      g.stroke();
      emoji(g, '📿🐚', 54, W / 2, 72);
    },
    at: { x: 590, y: 230 },
    standY: 700,
    open: openJeweler,
  },
  /** The Tide Pools hut's right window, clear of the net and turtle below (PANT-2845). */
  sandcastle: {
    key: 'lantern.sandcastle-sign',
    draw: postBoard('#a89580', '#f7dfa8', '#3e9cc4', '🏰🐚'),
    at: { x: 830, y: 240 },
    standY: 700,
    open: openSandcastle,
  },
  /**
   * The Pine Woods Carpenter Shed (PANT-2839): it hangs in the sky gap between the pines on Leafy
   * Trail, high above the foraging basket, and opens the Wooden Toymaker & Sled-Carver Bench.
   */
  toymaker: {
    key: 'lantern.toymaker-sign',
    draw: postBoard('#5a3a22', '#e8c48e', '#7a4a2a', '🪵🛷'),
    at: { x: 600, y: 165 },
    standY: 700,
    open: openToymaker,
  },
  /**
   * The Lantern Craft workshop (PANT-2836): a painted paper lantern hangs in Firefly Glen's empty
   * upper right, clear of the clipboard, and opens the workshop over the glen.
   */
  'lantern-craft': {
    key: 'lantern.craft-sign',
    w: 150,
    h: 170,
    draw: (g, w) => {
      g.strokeStyle = '#6d4426';
      g.lineWidth = 6;
      g.beginPath();
      g.moveTo(w / 2, 0);
      g.lineTo(w / 2, 24);
      g.stroke();
      g.fillStyle = '#ffd27a';
      g.beginPath();
      g.ellipse(w / 2, 90, 66, 64, 0, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillStyle = '#6d4426';
      g.fillRect(w / 2 - 34, 20, 68, 12);
      g.fillRect(w / 2 - 34, 150, 68, 12);
      emoji(g, '✂️', 56, w / 2, 92);
    },
    at: { x: 1060, y: 250 },
    standX: 1050,
    standY: 780,
    open: openLanternCraft,
  },
  /**
   * The Bouquet Bar (PANT-2843): it hangs in the Little Letters glass garden room's upper left
   * window, between the wall lantern and the framed hills, clear of the snail's game, and opens
   * the Flower Crown & Botanical Bouquet Bar over the room.
   */
  bouquet: {
    key: 'lantern.bouquet-sign',
    h: 104,
    draw: (g, w) => {
      g.strokeStyle = '#8a6a3a';
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(40, 8);
      g.lineTo(w / 2, 0);
      g.lineTo(w - 40, 8);
      g.stroke();
      board(g, w, 8, 92, '#f4fbe8', '#d0548a');
      emoji(g, '👑💐', 58, w / 2, 56);
    },
    at: { x: 390, y: 175 },
    standY: 690,
    open: openBouquet,
  },
};
