/**
 * The things on the coast that answer a tap (ow-19): the lighthouse's lamp, the post box on the sandbar, the spools of
 * the thread fence, the clay ovens, the cloth line and the pool of the oasis. They are part of the painting: each is
 * touched where it is painted, inside an outline traced on the large tiles, and what moves is cut from the tiles on
 * show (HomeScene's `cutPiece`). A cloth and a spool only grow over their own painted picture, and the post box's lid
 * leaves its dark inside, so none of them needs a picture of what is behind it.
 *
 * Pure data, like `worldThings.ts`, which lists them. Points are in the painting's own pixels.
 */

import { boxRound } from './beachHuts';
import type { Pt } from './homeMap';
import type { WorldThing } from './worldThings';

const outlineOf = (...points: (readonly [number, number])[]): Pt[] => points.map(([x, y]) => ({ x, y }));

/** The roof, the glass and the gallery of the lighthouse. A tap sends its beam round once. */
const LAMP_OUTLINE = outlineOf([4702.5, -208], [4716, -197.5], [4740, -172.5], [4749, -147.5], [4740, -132.5], [4735, -112.5], [4750, -97.5], [4758, -80], [4752.5, -45], [4730, -25], [4700, -17.5], [4670, -21], [4625, -40], [4605, -60], [4605, -80], [4612.5, -105], [4627.5, -120], [4642.5, -122.5], [4646, -140], [4639, -157.5], [4647.5, -177.5], [4675, -194], [4691, -199]);
export const LIGHTHOUSE_LAMP: WorldThing = {
  id: 'lighthouse-lamp',
  tap: 'beam',
  painted: true,
  node: 's54p2',
  area: boxRound(LAMP_OUTLINE),
  outline: LAMP_OUTLINE,
  parts: [{ id: 'lamp', at: { x: 4690, y: -106 }, r: 24 }],
};

/** The red post box on the sandbar. It is smaller than a finger, so its touch area goes a little way round it. */
const LID = outlineOf([3994.5, 994], [3993.5, 997], [3991, 999.5], [3987.5, 1001.5], [3982.5, 1003], [3977.5, 1003], [3972, 1003], [3967.5, 1001.5], [3963.5, 999.5], [3961.5, 997], [3960.5, 994], [3961.5, 991.5], [3963.5, 989], [3967.5, 987], [3972, 985.5], [3977.5, 985], [3982.5, 985.5], [3987.5, 987], [3991, 989], [3993.5, 991.5]);
export const POST_BOX: WorldThing = {
  id: 'post-box',
  tap: 'peek',
  painted: true,
  node: 's49p10',
  area: { x: 3976, y: 1022, width: 80, height: 96 },
  parts: [{ id: 'lid', at: { x: 3977.5, y: 994 }, r: 17, cut: { x: 3977.5, y: 994, width: 38, height: 22 }, outline: LID }],
};

/** One spool of the fence: its own note, and it stretches up from its foot. */
const spool = (colour: string, note: number, node: WorldThing['node'], outline: readonly Pt[]): WorldThing => {
  const box = boxRound(outline);
  // Near its top: the green one stands partly under the edge of the screen from the path it is seen from.
  return { id: `spool-${colour}`, tap: 'note', painted: true, node, area: box, outline, parts: [{ id: 'spool', at: { x: box.x, y: box.y - box.height / 2 + 13 }, r: 13, note, foley: ['wood'], cut: box, outline }] };
};

/**
 * The spools of the thread fence a child can reach from the open paths. Their notes go up from west to east along the
 * fence; the lower ones are for the three spools further west, which stay under the edge of the screen until a path goes there.
 */
export const SPOOLS: readonly WorldThing[] = [
  spool('green', 3, 'starfishSand', outlineOf([3868, 1834.5], [3882, 1836], [3894, 1841], [3901, 1849], [3902.5, 1858], [3901, 1869], [3893, 1879], [3891.5, 1890], [3888, 1926], [3892, 1934], [3895, 1946], [3893, 1958], [3882, 1968], [3866, 1972], [3848, 1970], [3834, 1964], [3828, 1958], [3837, 1950], [3842.5, 1942], [3843, 1914], [3845.5, 1892], [3844, 1881], [3836, 1871], [3833.5, 1856], [3836, 1847], [3844, 1840], [3856, 1835.5])),
  spool('purple', 4, 'barnView', outlineOf([4070, 1755], [4087.5, 1756.5], [4102.5, 1763], [4110, 1772.5], [4109.5, 1782.5], [4107.5, 1791], [4100.5, 1797.5], [4100, 1810], [4095, 1850], [4100.5, 1857.5], [4101.5, 1866], [4092.5, 1880], [4075, 1885.5], [4057.5, 1885.5], [4042.5, 1880], [4034, 1871], [4032.5, 1861], [4042, 1855], [4043, 1840], [4045, 1817.5], [4051, 1800], [4050, 1794], [4044, 1785], [4042.5, 1772.5], [4047.5, 1761], [4057.5, 1756])),
  spool('red', 5, 'barnView', outlineOf([4324, 1716], [4342.5, 1718], [4356, 1726], [4362, 1736], [4360, 1749], [4354, 1759], [4350.5, 1762.5], [4347.5, 1785], [4345, 1815], [4352.5, 1817.5], [4337.5, 1832], [4316, 1851.5], [4300, 1847.5], [4282.5, 1837.5], [4274, 1827.5], [4272.5, 1820], [4280, 1815.5], [4289.5, 1814], [4290, 1795], [4295, 1767.5], [4300.5, 1752.5], [4297, 1745], [4295, 1732.5], [4300, 1722.5], [4310, 1717])),
];

/** The three clay ovens: smoke comes out of the top of the one that is touched. */
const OVENS_OUTLINE = outlineOf([4990, -419], [5013.5, -416.5], [5026.5, -406.5], [5046.5, -385], [5065, -360], [5071.5, -325], [5088.5, -318.5], [5113.5, -320], [5136.5, -311.5], [5156.5, -288.5], [5173.5, -258.5], [5180, -231.5], [5190, -226.5], [5213.5, -230], [5233.5, -225], [5245, -216.5], [5263.5, -195], [5280, -165], [5290.5, -128.5], [5288.5, -88.5], [5263.5, -68.5], [5220, -60], [5173.5, -66.5], [5130, -85], [5101.5, -105], [5101.5, -125], [5083.5, -155], [5053.5, -163.5], [5023.5, -178.5], [5008.5, -186.5], [5000, -215], [5003.5, -235], [5015, -251.5], [4963.5, -255], [4923.5, -271.5], [4900, -295], [4895, -318.5], [4906.5, -345], [4930, -381.5], [4963.5, -400], [4980, -413.5]);
export const CLAY_OVENS: WorldThing = {
  id: 'clay-ovens',
  tap: 'puff',
  painted: true,
  node: 'breadOvens',
  area: boxRound(OVENS_OUTLINE),
  outline: OVENS_OUTLINE,
  parts: [
    { id: 'oven-back', at: { x: 5003, y: -408 }, r: 20 },
    { id: 'oven-middle', at: { x: 5114, y: -308 }, r: 20 },
    { id: 'oven-front', at: { x: 5220, y: -217 }, r: 20 },
  ],
};

/** The height at which an outline begins at `x`, coming from above. */
export function upperEdge(outline: readonly Pt[], x: number): number {
  let top = Infinity;
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length]!;
    if (a.x === b.x || x < Math.min(a.x, b.x) || x > Math.max(a.x, b.x)) return;
    top = Math.min(top, a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x));
  });
  return top;
}

/** The cloths on the line, each from the cord down. Between them the line itself is the thing too. */
const CLOTH_WIDE = outlineOf([4437, -441.5], [4458.5, -431], [4480, -422], [4504.5, -413], [4526.5, -407], [4512, -358.5], [4497, -310], [4453, -326.5], [4408, -341.5], [4423, -392]);
const CLOTH_SMALL = outlineOf([4537.5, -401.5], [4558.5, -396.5], [4581.5, -392], [4602.5, -389.5], [4593, -324], [4528.5, -336]);
const CLOTH_LONG = outlineOf([4621.5, -386], [4644.5, -383.5], [4670, -381.5], [4723, -378.5], [4715, -278], [4615, -291.5]);
const LINE_OUTLINE = outlineOf([4437, -441], [4526, -407], [4603, -389], [4723, -378], [4715, -278], [4615, -291], [4593, -324], [4529, -336], [4497, -310], [4408, -342]);
const cloth = (id: string, outline: readonly Pt[]): WorldThing['parts'][number] => {
  const box = boxRound(outline);
  return { id, at: { x: box.x, y: box.y }, r: 30, cut: box, outline };
};
export const CLOTH_LINE: WorldThing = {
  id: 'cloth-line',
  tap: 'swing',
  painted: true,
  node: 's52p10',
  area: boxRound(LINE_OUTLINE),
  outline: LINE_OUTLINE,
  parts: [cloth('cloth-wide', CLOTH_WIDE), cloth('cloth-small', CLOTH_SMALL), cloth('cloth-long', CLOTH_LONG)],
};

/** The pool of the oasis: the water splashes near where it is touched. None lies under the top bar, seen from the path beside it. */
const POOL_OUTLINE = outlineOf([3575, -480], [3600, -515], [3660, -540], [3740, -551], [3830, -545], [3900, -515], [3945, -480], [3955, -450], [3920, -430], [3870, -403], [3800, -392], [3700, -392], [3630, -408], [3590, -440]);
export const OASIS_POOL: WorldThing = {
  id: 'oasis-pool',
  tap: 'splash',
  painted: true,
  node: 'oasis',
  area: boxRound(POOL_OUTLINE),
  outline: POOL_OUTLINE,
  parts: [
    { id: 'water-west', at: { x: 3645, y: -475 }, r: 40 },
    { id: 'water-south', at: { x: 3755, y: -430 }, r: 40 },
    { id: 'water-middle', at: { x: 3800, y: -478 }, r: 40 },
    { id: 'water-east', at: { x: 3895, y: -460 }, r: 40 },
  ],
};

export const COAST_THINGS: readonly WorldThing[] = [LIGHTHOUSE_LAMP, POST_BOX, ...SPOOLS, CLAY_OVENS, CLOTH_LINE, OASIS_POOL];
