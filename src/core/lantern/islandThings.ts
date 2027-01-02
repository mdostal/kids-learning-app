/**
 * The things on the islands that answer a tap (ow-22): a knock on a white house lights a window, the water splashes at a
 * rowing boat, and the lemons near the end of the orchard path can be picked. And (ow-23) the olive trees shake and let
 * olives fall (oliveTrees.ts), and each row of seats on the round stage plays its own note. All of it is part of the painting, traced on
 * the large tiles. The two houses behind the white ones and the topmost of the hamlet stay silent: from every path their
 * windows are off the screen or under the top bar. So does the sailing boat, far out.
 *
 * Pure data, like `worldThings.ts`, which lists them. Points are in the painting's own pixels.
 */

import { boxRound } from './beachHuts';
import type { Pt } from './homeMap';
import { WHITE_HOUSES } from './islandPaint';
import { OLIVE_TREES } from './oliveTrees';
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
/**
 * A lemon tree: the finger counts on its whole round crown and on the lemons that hang out of it. A tap on the leaves shows a
 * lemon that can still be picked.
 */
const lemonTree = (id: string, node: WorldThing['node'], crown: readonly [number, number], ...parts: ThingPart[]): WorldThing => {
  const [x, y] = crown;
  const rims = parts.flatMap((p) => p.mend!.outline.map((q) => ({ x: p.at.x + q.x - x, y: p.at.y + q.y - y })));
  const outline = Array.from({ length: 24 }, (_, i): Pt => {
    const turn = (i * Math.PI) / 12;
    const far = rims.filter((q) => Math.cos(Math.atan2(q.y, q.x) - turn) > 0.96).map((q) => Math.hypot(q.x, q.y));
    const r = Math.max(CROWN, ...far);
    return { x: x + r * Math.cos(turn), y: y + r * Math.sin(turn) };
  });
  return { id, tap: 'pick', painted: true, leaves: 'grass', node, area: boxRound(outline), outline, parts };
};
/** From the middle of a lemon tree's crown to its leaves. */
const CROWN = 52;

/** Every lemon on the trees by the path, read off the painting by `tools/lantern/world/lemons.py`. */
export const LEMON_TREES: readonly WorldThing[] = [
  lemonTree('lemons-north', 's69p16', [5871, 1648], lemon('lemon-1', 5884.5, 1658.5, 12, 15, [-24, -24])),
  lemonTree('lemons-west', 's69p16', [5781, 1716], lemon('lemon-1', 5823, 1690.5, 11.5, 16, [-36, -8]), lemon('lemon-2', 5778, 1735, 11.5, 12.5, [-28, 4])),
  lemonTree('lemons-second', 's69p16', [5928, 1718], lemon('lemon-1', 5973, 1700.5, 13.5, 13, [-32, -16]), lemon('lemon-2', 5914.5, 1722, 11, 12.5, [-24, -12]), lemon('lemon-3', 5947, 1747.5, 11.5, 14, [-4, -32])),
  lemonTree('lemons-hill', 's69p16', [6045, 1690], lemon('lemon-1', 6024, 1691.5, 11.5, 12, [-4, 28]), lemon('lemon-2', 6067, 1719, 12.5, 15.5, [-40, -60])),
  lemonTree('lemons-sunny', 'lemonTrees', [6131, 1760], lemon('lemon-1', 6175.5, 1747.5, 10, 14, [-28, -20]), lemon('lemon-2', 6139, 1785.5, 13.5, 15, [-20, -28])),
  lemonTree('lemons-field', 's69p16', [5805, 1822], lemon('lemon-1', 5767, 1799.5, 10.5, 13, [28, 4]), lemon('lemon-2', 5849.5, 1805.5, 9, 11, [-12, 24]), lemon('lemon-3', 5803.5, 1833, 11, 13.5, [16, 24])),
  lemonTree('lemons-heart', 's69p16', [5944, 1815], lemon('lemon-1', 5962, 1808, 11.5, 14.5, [-24, -20]), lemon('lemon-2', 5934.5, 1839, 12, 12.5, [-28, -24])),
  lemonTree('lemons-middle', 's69p18', [6081, 1846], lemon('lemon-1', 6029, 1845, 7.5, 10.5, [32, 36]), lemon('lemon-2', 6066.5, 1850.5, 12, 14, [-8, -32]), lemon('lemon-3', 6098.5, 1877, 13, 17.5, [-4, -44])),
  lemonTree('lemons-shade', 's69p18', [5906, 1911], lemon('lemon-1', 5860, 1899.5, 9.5, 12, [24, -12]), lemon('lemon-2', 5932.5, 1912.5, 12, 16, [-16, -32]), lemon('lemon-3', 5889.5, 1919, 12, 12.5, [16, 24]), lemon('lemon-4', 5955, 1936, 11.5, 12.5, [-40, -60])),
  lemonTree('lemons-bend', 'lemonTrees', [6053, 1951], lemon('lemon-1', 6011.5, 1940, 8, 12.5, [16, 24]), lemon('lemon-2', 6049.5, 1947, 12, 11.5, [-16, -24]), lemon('lemon-3', 6066.5, 1978, 11, 11.5, [-32, -56])),
  lemonTree('lemons-path', 'lemonTrees', [6094, 2066], lemon('lemon-1', 6052.5, 2051.5, 10, 10, [24, 8]), lemon('lemon-2', 6112.5, 2073.5, 12, 14, [-28, -24])),
  lemonTree('lemons-beach', 'lemonTrees', [6235, 2083], lemon('lemon-1', 6192, 2073, 11.5, 11.5, [20, 20]), lemon('lemon-2', 6255, 2093, 12.5, 13.5, [-24, -20])),
  lemonTree('lemons-front', 'lemonTrees', [6185, 2153], lemon('lemon-1', 6236.5, 2170, 11, 13.5, [-24, -24]), lemon('lemon-2', 6167, 2172, 12.5, 13.5, [-16, -28])),
  lemonTree('lemons-low', 'lemonTrees', [6325, 2193], lemon('lemon-1', 6291.5, 2196.5, 11, 12, [12, 24]), lemon('lemon-2', 6374, 2206.5, 8.5, 11, [-32, -44]), lemon('lemon-3', 6333, 2211, 13.5, 13.5, [-12, -32])),
  lemonTree('lemons-east', 'lemonTrees', [6440, 2154], lemon('lemon-1', 6414, 2146, 10.5, 12.5, [28, -8]), lemon('lemon-2', 6460.5, 2164.5, 12, 14, [-20, -28])),
];

/** One stretch of a row of seats: where its note sits, and the seats that light up with it. */
const seat = (row: number, place: string, note: number, x: number, y: number, seats: readonly Pt[]): ThingPart => ({ id: `row-${row}-${place}`, at: { x, y }, r: 10, note, foley: ['wood'], pane: seats });
/** A row: its seats behind the floor, touched at three places, and those to the right of the stairs. */
const row = (n: number, note: number, seats: readonly Pt[], right: readonly Pt[], [left, middle, far, side]: readonly [readonly [number, number], readonly [number, number], readonly [number, number], readonly [number, number]]): ThingPart[] => [
  seat(n, 'left', note, ...left, seats), seat(n, 'middle', note, ...middle, seats), seat(n, 'far', note, ...far, seats), seat(n, 'side', note, ...side, right),
];

/**
 * The round stage: its four rows of seats, the lowest note at the floor and each row behind it higher. A toy and no game.
 * It is seen whole from the path to the stones; nearer by, its last row is under the top bar.
 */
export const STAGE_SEATS: WorldThing = (() => {
  const outline = outlineOf(
    [6622, 553], [6640, 537], [6663.5, 524], [6690, 517.5], [6722, 512], [6766, 509.5], [6810.5, 511], [6849, 517], [6884, 527], [6913.5, 540], [6932.5, 550.5], [6940, 563], [6955, 568], [6969, 597.5], [6966.5, 615], [6934, 643], [6899, 658], [6885.5, 659],
    [6885.5, 645], [6880, 630], [6871, 612], [6862, 609], [6840, 599], [6810.5, 590], [6775, 586.5], [6743, 589], [6713.5, 597.5], [6693.5, 611], [6690, 635], [6670, 632], [6650, 611], [6624, 580],
  );
  return {
    id: 'stage-seats', tap: 'note', painted: true, node: 'skipStones', area: boxRound(outline), outline,
    parts: [
      ...row(1, 0,
        outlineOf([6687, 605], [6707.5, 589], [6731, 580], [6772, 575.5], [6813.5, 578.5], [6849, 589], [6871, 599], [6862, 609], [6840, 599], [6810.5, 590], [6775, 586.5], [6743, 589], [6713.5, 597.5], [6693.5, 611]),
        outlineOf([6872, 612], [6888.5, 608], [6899, 624], [6902, 647.5], [6899, 658], [6885.5, 659], [6885.5, 645], [6880, 630]),
        [[6712, 592.5], [6775, 581], [6852, 597], [6891, 630]]),
      ...row(2, 2,
        outlineOf([6663, 592], [6681, 575.5], [6705, 562], [6737, 555], [6772, 552.5], [6813.5, 555], [6849, 564], [6875, 574], [6893, 586], [6875, 594.5], [6855, 586], [6825, 573.5], [6796, 567.5], [6766, 565], [6731, 569], [6702, 578.5], [6681, 594.5]),
        outlineOf([6891.5, 596], [6912, 595], [6922, 609], [6925, 630], [6916.5, 652], [6902, 656.5], [6906, 633], [6902, 612]),
        [[6692, 578], [6775, 559], [6864, 580], [6914, 618]]),
      ...row(3, 4,
        outlineOf([6644, 573.5], [6666.5, 555], [6693, 542], [6728, 534], [6772, 532], [6819, 535], [6855, 543], [6884, 555], [6912, 571], [6896, 581.5], [6869, 570], [6840, 555], [6796, 544], [6766, 542], [6731, 545], [6696, 556], [6669, 571], [6662, 581.5]),
        outlineOf([6908, 580], [6934, 578.5], [6946, 597.5], [6947, 618], [6928, 647.5], [6918, 650.5], [6925, 627], [6922, 603.5]),
        [[6675, 560], [6775, 537.5], [6880, 563.5], [6934, 606]]),
      ...row(4, 6,
        outlineOf([6622, 553], [6640, 537], [6663.5, 524], [6690, 517.5], [6722, 512], [6766, 509.5], [6810.5, 511], [6849, 517], [6884, 527], [6913.5, 540], [6932.5, 550.5], [6916, 568], [6899, 558], [6869, 542], [6840, 530.5], [6796, 523.5], [6766, 522], [6731, 525], [6693, 534], [6663.5, 545], [6641.5, 567]),
        outlineOf([6932.5, 564], [6955, 568], [6969, 597.5], [6966.5, 615], [6934, 643], [6949, 618], [6947, 594.5]),
        [[6653, 540], [6775, 516], [6893, 542.5], [6956, 592]]),
    ],
  };
})();

export const ISLAND_THINGS: readonly WorldThing[] = [...ISLAND_HOUSES, ...ROWING_BOATS, ...LEMON_TREES, ...OLIVE_TREES, STAGE_SEATS];
