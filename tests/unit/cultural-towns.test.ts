import { describe, expect, it } from 'vitest';
import { REAL_PLACES } from '../../src/core/geography';
import { GAME_HEIGHT, GAME_WIDTH, MIN_TOUCH_TARGET } from '../../src/core/layout';
import {
  blockWithin,
  CULTURAL_TOWNS,
  CULTURAL_WORLD_RINGS,
  culturalTownAt,
  culturalTownBounds,
  culturalTownByGeoId,
  culturalTownById,
  culturalTownByScene,
  culturalTownRoute,
  nearestCulturalTown,
  tileBlocksGap,
} from '../../src/core/lantern/culturalTowns';
import { HOME_MAP } from '../../src/core/lantern/homeMap';
import { inBlock, LAUNCH_BLOCK, PAINTED_BLOCK } from '../../src/core/lantern/tileBlocks';
import { tileAt } from '../../src/core/lantern/worldMap';
import { CHINA_SPOTS, CHINA_VILLAGE } from '../../src/core/villages/china';
import { DIWALI_SPOTS, DIWALI_VILLAGE } from '../../src/core/villages/diwali';
import { FINLAND_SPOTS, FINLAND_VILLAGE } from '../../src/core/villages/finland';
import { GREECE_SPOTS, GREECE_VILLAGE } from '../../src/core/villages/greece';
import { ITALY_SPOTS, ITALY_VILLAGE } from '../../src/core/villages/italy';
import { JAPAN_SPOTS, JAPAN_VILLAGE } from '../../src/core/villages/japan';
import { KOREA_SPOTS, KOREA_VILLAGE } from '../../src/core/villages/korea';
import { NORWAY_SPOTS, NORWAY_VILLAGE } from '../../src/core/villages/norway';

interface VillageAuditSpec {
  readonly id: string;
  readonly page: { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
  readonly flag: { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
  readonly close: { readonly x: number; readonly y: number };
  readonly minGap: number;
  readonly spots: readonly { readonly id: string; readonly x: number; readonly y: number; readonly r: number }[];
}

const ALL_VILLAGES: readonly VillageAuditSpec[] = [
  { id: 'diwali', ...DIWALI_VILLAGE, spots: DIWALI_SPOTS },
  { id: 'china', ...CHINA_VILLAGE, spots: CHINA_SPOTS },
  { id: 'greece', ...GREECE_VILLAGE, spots: GREECE_SPOTS },
  { id: 'italy', ...ITALY_VILLAGE, spots: ITALY_SPOTS },
  { id: 'finland', ...FINLAND_VILLAGE, spots: FINLAND_SPOTS },
  { id: 'norway', ...NORWAY_VILLAGE, spots: NORWAY_SPOTS },
  { id: 'japan', ...JAPAN_VILLAGE, spots: JAPAN_SPOTS },
  { id: 'korea', ...KOREA_VILLAGE, spots: KOREA_SPOTS },
];

describe('Cultural World Towns map integration (PANT-2480)', () => {
  it('maps every real-world geography country 1-to-1 to a unique cultural town', () => {
    expect(CULTURAL_TOWNS).toHaveLength(REAL_PLACES.length);
    const ids = new Set(CULTURAL_TOWNS.map((t) => t.id));
    const geoIds = new Set(CULTURAL_TOWNS.map((t) => t.geoId));
    const scenes = new Set(CULTURAL_TOWNS.map((t) => t.sceneKey));
    const dirs = new Set(CULTURAL_TOWNS.map((t) => t.direction));
    expect(ids.size).toBe(CULTURAL_TOWNS.length);
    expect(geoIds.size).toBe(CULTURAL_TOWNS.length);
    expect(scenes.size).toBe(CULTURAL_TOWNS.length);
    expect(dirs.size).toBe(CULTURAL_TOWNS.length);

    for (const place of REAL_PLACES) {
      expect(place.village, `${place.id} should link to an active village`).not.toBeNull();
      const byGeo = culturalTownByGeoId(place.id);
      const byId = culturalTownById(place.village);
      expect(byGeo, `missing cultural town for geoId ${place.id}`).toBeDefined();
      expect(byId).toBe(byGeo);
      expect(culturalTownByScene(byGeo!.sceneKey)).toBe(byGeo);
    }
  });

  it('places every cultural town inside PAINTED_BLOCK and buffered outside LAUNCH_BLOCK with zero crowding', () => {
    for (const town of CULTURAL_TOWNS) {
      expect(blockWithin(town.boundary, PAINTED_BLOCK), `${town.id} boundary within PAINTED_BLOCK`).toBe(true);
      expect(
        tileBlocksGap(town.boundary, LAUNCH_BLOCK),
        `${town.id} buffered from LAUNCH_BLOCK`,
      ).toBeGreaterThanOrEqual(CULTURAL_WORLD_RINGS.minBufferTiles);

      const anchorCell = tileAt(town.anchor);
      expect(inBlock(town.boundary, anchorCell.col, anchorCell.row), `${town.id} anchor inside its boundary`).toBe(true);
      expect(culturalTownAt(town.anchor)?.id).toBe(town.id);

      const bounds = culturalTownBounds(town);
      expect(town.anchor.x).toBeGreaterThan(bounds.x);
      expect(town.anchor.x).toBeLessThan(bounds.x + bounds.width);
      expect(town.anchor.y).toBeGreaterThan(bounds.y);
      expect(town.anchor.y).toBeLessThan(bounds.y + bounds.height);
    }

    for (let i = 0; i < CULTURAL_TOWNS.length; i++) {
      for (let j = i + 1; j < CULTURAL_TOWNS.length; j++) {
        const a = CULTURAL_TOWNS[i]!;
        const b = CULTURAL_TOWNS[j]!;
        expect(
          tileBlocksGap(a.boundary, b.boundary),
          `${a.id} and ${b.id} must be separated by at least 1 buffer tile`,
        ).toBeGreaterThanOrEqual(CULTURAL_WORLD_RINGS.minBufferTiles);
      }
    }
  });

  it('staggers town anchors slightly off tile centres rather than aligning on a rigid grid', () => {
    const centerDx = HOME_MAP.image.width / 2;
    const centerDy = HOME_MAP.image.height / 2;
    const localOffsets = CULTURAL_TOWNS.map((t) => {
      const cell = tileAt(t.anchor);
      const dx = t.anchor.x - cell.col * HOME_MAP.image.width;
      const dy = t.anchor.y - cell.row * HOME_MAP.image.height;
      expect(Math.hypot(dx - centerDx, dy - centerDy), `${t.id} offset from exact tile centre`).toBeGreaterThanOrEqual(25);
      return `${dx},${dy}`;
    });
    expect(new Set(localOffsets).size).toBe(CULTURAL_TOWNS.length);
  });

  it('routes every town cleanly from a LAUNCH_BLOCK departure gate to its outer-ring anchor', () => {
    const modes = new Set(CULTURAL_TOWNS.map((t) => t.mode));
    expect(modes).toEqual(new Set(['walk', 'sail', 'bridge']));

    for (const town of CULTURAL_TOWNS) {
      const gateCell = tileAt(town.launchGate);
      expect(inBlock(LAUNCH_BLOCK, gateCell.col, gateCell.row), `${town.id} launchGate inside LAUNCH_BLOCK`).toBe(true);
      expect(culturalTownAt(town.launchGate)).toBeNull();

      const route = culturalTownRoute(town);
      expect(route).toHaveLength(3);
      expect(route[0]).toEqual(town.launchGate);
      expect(route[route.length - 1]).toEqual(town.anchor);
      for (const wp of route) {
        const c = tileAt(wp);
        expect(inBlock(PAINTED_BLOCK, c.col, c.row), `${town.id} waypoint in PAINTED_BLOCK`).toBe(true);
      }
      expect(nearestCulturalTown(town.anchor).town.id).toBe(town.id);
    }
  });
});

describe('Cultural village scenes spacing & audit (PANT-2481)', () => {
  it('covers all 8 cultural villages with generous touch targets, zero HUD/flag/close crowding, and >= 70px spot clearance', () => {
    expect(ALL_VILLAGES).toHaveLength(CULTURAL_TOWNS.length);

    for (const v of ALL_VILLAGES) {
      const left = v.page.x - v.page.width / 2;
      const right = v.page.x + v.page.width / 2;
      const top = v.page.y - v.page.height / 2;
      const bottom = v.page.y + v.page.height / 2;

      for (const s of v.spots) {
        expect(s.r * 2, `${v.id}.${s.id} touch target`).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
        expect(s.x - s.r, `${v.id}.${s.id} left bound`).toBeGreaterThanOrEqual(left);
        expect(s.x + s.r, `${v.id}.${s.id} right bound`).toBeLessThanOrEqual(right);
        expect(s.y - s.r, `${v.id}.${s.id} top HUD clearance`).toBeGreaterThanOrEqual(Math.max(top, 96));
        expect(s.y + s.r, `${v.id}.${s.id} bottom bound`).toBeLessThanOrEqual(Math.min(bottom, GAME_HEIGHT));
        expect(s.x + s.r).toBeLessThanOrEqual(GAME_WIDTH);

        // Clear of the flag banner
        const fx = Math.max(v.flag.x - v.flag.width / 2 - s.x, 0, s.x - (v.flag.x + v.flag.width / 2));
        const fy = Math.max(v.flag.y - v.flag.height / 2 - s.y, 0, s.y - (v.flag.y + v.flag.height / 2));
        expect(Math.hypot(fx, fy) - s.r, `${v.id}.${s.id} clear of flag`).toBeGreaterThanOrEqual(40);

        // Clear of the close button (radius ~36)
        const closeGap = Math.hypot(s.x - v.close.x, s.y - v.close.y) - s.r - 36;
        expect(closeGap, `${v.id}.${s.id} clear of close button`).toBeGreaterThanOrEqual(40);
      }

      for (let i = 0; i < v.spots.length; i++) {
        for (let j = i + 1; j < v.spots.length; j++) {
          const a = v.spots[i]!;
          const b = v.spots[j]!;
          const centerDist = Math.hypot(a.x - b.x, a.y - b.y);
          const edgeGap = centerDist - a.r - b.r;
          expect(centerDist, `${v.id}: ${a.id} <-> ${b.id} center gap`).toBeGreaterThanOrEqual(Math.max(v.minGap, 165));
          expect(edgeGap, `${v.id}: ${a.id} <-> ${b.id} edge clearance`).toBeGreaterThanOrEqual(70);

          // Mascot perched at (a.x, a.y - a.r - 12) must not land inside spot b
          const perchAtoB = Math.hypot(a.x - b.x, a.y - a.r - 12 - b.y);
          expect(perchAtoB, `${v.id}: mascot over ${a.id} clear of ${b.id}`).toBeGreaterThan(b.r + 18);
          const perchBtoA = Math.hypot(b.x - a.x, b.y - b.r - 12 - a.y);
          expect(perchBtoA, `${v.id}: mascot over ${b.id} clear of ${a.id}`).toBeGreaterThan(a.r + 18);
        }
      }
    }
  });

  it('gives every cultural village its own unique spatial fingerprint (no copy-paste templates)', () => {
    const fingerprints = ALL_VILLAGES.map((v) =>
      v.spots
        .map((s) => `${s.x},${s.y}`)
        .sort()
        .join('|'),
    );
    expect(new Set(fingerprints).size).toBe(ALL_VILLAGES.length);
  });
});
