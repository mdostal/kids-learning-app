/**
 * The things on the islands that answer a tap (ow-22): a knock on a white house lights a window, the water splashes at a
 * rowing boat, and the lemons near the end of the orchard path can be picked. All of it is part of the painting, traced on
 * the large tiles. The two houses behind the white ones and the topmost of the hamlet stay silent: from every path their
 * windows are off the screen or under the top bar. So does the sailing boat, far out.
 *
 * Pure data, like `worldThings.ts`, which lists them. Points are in the painting's own pixels.
 */

import { boxRound } from './beachHuts';
import type { Pt } from './homeMap';
import { WHITE_HOUSES } from './islandPaint';
import type { ThingPart, WorldThing } from './worldThings';

const outlineOf = (...points: (readonly [number, number])[]): Pt[] => points.map(([x, y]) => ({ x, y }));

/** A window by its glass, corner by corner. */
const pane = (id: string, glass: readonly Pt[]): ThingPart => {
  const box = boxRound(glass);
  return { id, at: { x: box.x, y: box.y }, r: 16, pane: glass };
};
const house = (id: keyof typeof WHITE_HOUSES, node: WorldThing['node'], ...parts: ThingPart[]): WorldThing => ({
  id, tap: 'knock', painted: true, node, area: boxRound(WHITE_HOUSES[id]), outline: WHITE_HOUSES[id], parts,
});

export const ISLAND_HOUSES: readonly WorldThing[] = [
  house('white-dome', 's59p3', pane('left-window', outlineOf([5989, 630], [6016, 640], [6014.5, 670], [5988.5, 661])), pane('right-window', outlineOf([6043.5, 650], [6070, 660], [6068.5, 690], [6041.5, 680]))),
  house('white-terrace', 's59p6', pane('lower-window', outlineOf([6366, 567], [6388.5, 559], [6387, 586], [6364.5, 595.5]))),
  house('white-dome-path', 'beachWay', pane('window', outlineOf([5848.5, 1003.5], [5882, 1004], [5880.5, 1037.5], [5847, 1037]))),
  house('white-dome-grove', 's69p3', pane('window', outlineOf([5914.5, 1257], [5941.5, 1248], [5940.5, 1284.5], [5912.5, 1294]))),
  house('white-flat-grove', 's69p3', pane('window', outlineOf([6166.5, 1223.5], [6189.5, 1215.5], [6187, 1250.5], [6174.5, 1254.5], [6160.5, 1254.5]))),
  house('island-dome', 's64p0', pane('upper-window', outlineOf([8579, 324], [8606, 331], [8602.5, 366.5], [8575, 356])), pane('side-window', outlineOf([8664, 334.5], [8680.5, 323.5], [8674, 354], [8660, 362.5])), pane('lower-window', outlineOf([8562.5, 425.5], [8592, 434.5], [8589.5, 462.5], [8560, 451.5]))),
  house('island-house', 's64p0', pane('window', outlineOf([8806, 377.5], [8823, 387.5], [8820, 415.5], [8803, 404.5]))),
  house('island-house-low', 'islandHouses', pane('left-window', outlineOf([8824.5, 480], [8837.5, 496], [8834, 522.5], [8821, 510])), pane('right-window', outlineOf([8910.5, 501], [8941, 499.5], [8938, 530], [8906, 531]))),
  house('east-dome', 's65p3', pane('upper-window', outlineOf([9158, -392], [9180, -384.5], [9176, -355], [9155, -365])), pane('side-window', outlineOf([9238.5, -379], [9256.5, -384.5], [9252.5, -357.5], [9234, -349.5])), pane('lower-window', outlineOf([9102, -293], [9124.5, -284], [9122, -258.5], [9099.5, -269.5])), pane('right-window', outlineOf([9168.5, -281], [9190, -288], [9186, -261.5], [9165, -255.5]))),
  house('east-house', 's65p0', pane('window', outlineOf([9252, -264], [9264.5, -255.5], [9260.5, -230], [9248, -240]))),
  house('east-house-low', 'islandTwo', pane('left-window', outlineOf([9294.5, -164.5], [9307.5, -151.5], [9304, -128], [9290.5, -141])), pane('right-window', outlineOf([9384, -164], [9405.5, -166], [9402.5, -142.5], [9380.5, -139]))),
  house('hamlet-dome', 'hamlet', pane('left-window', outlineOf([7231.5, -559], [7255.5, -554], [7254, -524], [7229.5, -531])), pane('right-window', outlineOf([7361, -555.5], [7377, -568], [7375.5, -541], [7360, -530]))),
  house('hamlet-house', 'hamlet', pane('window', outlineOf([7356.5, -667.5], [7368, -673], [7367, -651.5], [7355.5, -645.5]))),
];

/** The smallest shape without hollows round some points, in order round it. */
const hullOf = (points: readonly Pt[]): Pt[] => {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const half = (list: readonly Pt[]): Pt[] => {
    const out: Pt[] = [];
    for (const p of list) {
      for (let a = out.at(-2), b = out.at(-1); a && b && (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) <= 0; a = out.at(-2), b = out.at(-1)) out.pop();
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(sorted), ...half([...sorted].reverse())];
};

/** A rowing boat: the water splashes at its side, near where it is touched. That water can be pressed too, a little past the splash. */
const boat = (id: string, node: WorldThing['node'], sides: readonly Pt[], ...water: (readonly [string, number, number])[]): WorldThing => {
  const outline = hullOf([...sides, ...water.flatMap(([, x, y]) => [{ x: x - 12, y: y + 8 }, { x: x + 12, y: y + 8 }])]);
  return { id, tap: 'splash', painted: true, node, area: boxRound(outline), outline, parts: water.map(([part, x, y]) => ({ id: part, at: { x, y }, r: 20 })) };
};

export const ROWING_BOATS: readonly WorldThing[] = [
  // Seen from the path below the pier: only its bow is on the screen there.
  boat('boat-pier', 's69p7', outlineOf([6745, 1112], [6756, 1114.5], [6784, 1114.5], [6820, 1117], [6848, 1123], [6872, 1131.5], [6920, 1149], [6963, 1166], [6948, 1200], [6924, 1212], [6880, 1202], [6832, 1188], [6796, 1172], [6770, 1154], [6758, 1136]), ['water-bow', 6757, 1170]),
  boat('boat-south', 's62p1', outlineOf([8086.5, 736.5], [8100, 726.5], [8131, 710], [8160, 701], [8173.5, 692.5], [8203.5, 686.5], [8249, 683], [8261, 684.5], [8252.5, 715.5], [8232.5, 733.5], [8203.5, 752], [8167.5, 766.5], [8134.5, 772], [8120, 772.5], [8100, 761]), ['water-stern', 8103, 784], ['water-bow', 8210, 768]),
  boat('boat-east', 's65p10', outlineOf([8579, -55], [8600, -61], [8640, -68.5], [8668.5, -73.5], [8675, -75], [8710, -80], [8741.5, -78.5], [8759, -73], [8750, -51.5], [8731.5, -36.5], [8701.5, -26.5], [8660, -18.5], [8615, -12.5], [8586.5, -30]), ['water-stern', 8607, 1], ['water-bow', 8740, -24]),
  boat('boat-north', 's66p16', outlineOf([7505, -290.5], [7521.5, -290], [7548.5, -283], [7581.5, -264.5], [7608.5, -247], [7638.5, -218.5], [7637, -214.5], [7627, -197], [7605.5, -190], [7580, -197], [7551.5, -215.5], [7527, -237], [7507, -255.5], [7503.5, -274.5]), ['water-bow', 7511, -227], ['water-stern', 7611, -174]),
];

const oval = (rx: number, ry: number): Pt[] => Array.from({ length: 16 }, (_, i) => ({ x: rx * Math.cos((i * Math.PI) / 8), y: ry * Math.sin((i * Math.PI) / 8) }));
/** One lemon: its middle, half its width and height, and where clean leaves lie, seen from its middle. */
const lemon = (id: string, x: number, y: number, rx: number, ry: number, clean: readonly [number, number]): ThingPart => ({
  id, at: { x, y }, r: Math.max(rx, ry), mend: { fruit: [oval(rx, ry)], outline: oval(rx + 3.5, ry + 3.5), clean: { x: clean[0], y: clean[1] } },
});
const lemonTree = (id: string, area: WorldThing['area'], ...parts: ThingPart[]): WorldThing => ({ id, tap: 'pick', painted: true, leaves: 'grass', node: 'lemonTrees', area, parts });

export const LEMON_TREES: readonly WorldThing[] = [
  lemonTree('lemons-north', { x: 6045, y: 1706, width: 92, height: 76 }, lemon('lemon-1', 6022.5, 1692.5, 8, 8, [28, -20]), lemon('lemon-2', 6069.5, 1721.5, 7.5, 7.5, [-26, -5])),
  lemonTree('lemon-sunny', { x: 6138, y: 1787, width: 70, height: 70 }, lemon('lemon', 6138.5, 1787.5, 11, 11.5, [0, -32])),
  lemonTree('lemons-middle', { x: 6081, y: 1865, width: 84, height: 76 }, lemon('lemon-1', 6066, 1852, 9, 9.5, [0, -30]), lemon('lemon-2', 6098, 1880, 10, 12, [-33, 2])),
  lemonTree('lemon-low', { x: 6048, y: 1950, width: 70, height: 70 }, lemon('lemon', 6048, 1949.5, 8, 7, [22, -22])),
  lemonTree('lemon-path', { x: 6113, y: 2076, width: 70, height: 70 }, lemon('lemon', 6114, 2076, 8.5, 9, [-28, -18])),
  lemonTree('lemon-beach', { x: 6255, y: 2095, width: 70, height: 70 }, lemon('lemon', 6255, 2095, 9, 10.5, [-27, -18])),
  lemonTree('lemon-front', { x: 6166, y: 2174, width: 70, height: 70 }, lemon('lemon', 6166, 2174, 10, 10, [10, -32])),
  lemonTree('lemon-east', { x: 6414, y: 2147, width: 70, height: 70 }, lemon('lemon', 6414.5, 2147, 8.5, 9, [28, -12])),
];

export const ISLAND_THINGS: readonly WorldThing[] = [...ISLAND_HOUSES, ...ROWING_BOATS, ...LEMON_TREES];
