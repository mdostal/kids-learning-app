/**
 * The things on the islands that answer a tap (ow-22): a knock on a white house lights a window, the water splashes at a
 * rowing boat, and the lemons near the end of the orchard path can be picked. And (ow-23) an olive tree shakes and lets
 * olives fall, and each row of seats on the round stage plays its own note. All of it is part of the painting, traced on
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

/** An olive tree: its crown, traced along the leaves, sways over the painted one. No olives are painted: they come out of the leaves when it is shaken. */
const olive = (id: string, node: WorldThing['node'], crown: readonly Pt[]): WorldThing => {
  const box = boxRound(crown);
  return { id, tap: 'shake', drops: 'olives', painted: true, node, area: box, outline: crown, parts: [{ id: 'crown', at: { x: box.x, y: box.y }, r: 30, cut: box, outline: crown }] };
};

export const OLIVE_TREES: readonly WorldThing[] = [
  // By the pier, beside the path to the lemon trees.
  olive('olive-pier', 's69p3', outlineOf([6217, 1281], [6222, 1266], [6231, 1255], [6242, 1247], [6253, 1241], [6260, 1236], [6275, 1239], [6292, 1240], [6309, 1240], [6316, 1252], [6330, 1265], [6331, 1280], [6326, 1295], [6331, 1302], [6326, 1312], [6312, 1318], [6300, 1330], [6291, 1327], [6284, 1315], [6276, 1301], [6258, 1300], [6255, 1311], [6246, 1312], [6240, 1302], [6232, 1296], [6220, 1300])),
  // On the first island: before the low house, and the one on the grass below it.
  olive('olive-steps', 's63p2', outlineOf([8785, 572], [8791, 561], [8789, 545], [8796, 541], [8802, 551], [8815, 546], [8830, 541], [8846, 538], [8860, 537], [8870, 542], [8872, 553], [8883, 557], [8885, 570], [8885, 580], [8876, 587], [8868, 595], [8855, 601], [8843, 599], [8830, 602], [8815, 601], [8800, 601], [8793, 594], [8789, 582])),
  olive('olive-grass', 's63p2', outlineOf([8884, 625], [8893, 611], [8896, 597], [8905, 593], [8916, 598], [8928, 598], [8936, 605], [8949, 600], [8956, 606], [8974, 609], [8983, 618], [8986, 632], [8983, 647], [8975, 657], [8962, 654], [8948, 659], [8936, 661], [8925, 659], [8912, 655], [8900, 654], [8894, 640])),
  // On the second island: behind the house with the dome.
  olive('olive-dome', 's65p3', outlineOf([9013, -409], [9019, -420], [9019, -429], [9030, -433], [9037, -440], [9050, -442], [9062, -441], [9068, -431], [9079, -428], [9083, -420], [9090, -410], [9089, -398], [9086, -389], [9077, -384], [9062, -379], [9049, -380], [9038, -385], [9028, -391], [9018, -399])),
  // In the hamlet.
  olive('olive-hamlet', 's67p4', outlineOf([7112, -606], [7128, -619], [7143, -628], [7160, -635], [7167, -627], [7175, -615], [7175, -605], [7184, -592], [7189, -582], [7185, -572], [7199, -566], [7206, -558], [7199, -553], [7185, -547], [7168, -544], [7158, -553], [7148, -561], [7135, -563], [7125, -571], [7117, -582], [7111, -597])),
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
