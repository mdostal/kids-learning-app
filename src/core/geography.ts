/**
 * The real-world map (PANT-1827). Our play world does not copy real geography.
 * This page is where a child sees where each real country is. Village tickets
 * set `village` when their area exists; the page grows by adding a place here.
 * Spoken lines are location only (docs/sources.md). No Phaser.
 */

export interface GeoPlace {
  id: string;
  /** Longitude and latitude of a point in the country, for where the dot starts. */
  lon: number;
  lat: number;
  /** Our village id, once that area is in the play world. Null until then. */
  village: string | null;
  /** Spoken line id (`geo.<id>`). */
  line: string;
}

/**
 * Countries named on PANT-1818. Dots start at these points, then spread so a
 * small finger can tap each one. Sicily is part of the Italy place, not its own country.
 */
export const REAL_PLACES: readonly GeoPlace[] = [
  { id: 'japan', lon: 138, lat: 36, village: 'japan', line: 'guide.geo.japan' },
  { id: 'china', lon: 104, lat: 35, village: 'china', line: 'guide.geo.china' },
  { id: 'korea', lon: 128, lat: 37, village: 'korea', line: 'guide.geo.korea' },
  { id: 'greece', lon: 22, lat: 39, village: 'greece', line: 'guide.geo.greece' },
  { id: 'italy', lon: 12, lat: 42, village: 'italy', line: 'guide.geo.italy' },
  { id: 'finland', lon: 26, lat: 64, village: 'finland', line: 'guide.geo.finland' },
  { id: 'norway', lon: 8, lat: 62, village: 'norway', line: 'guide.geo.norway' },
  { id: 'india', lon: 78, lat: 21, village: 'diwali', line: 'guide.geo.india' },
];

export const GEO = {
  page: { x: 590, y: 410, width: 1080, height: 700 },
  pad: 56,
  /** Tap disc radius. Diameter is 72, over the 64 px touch minimum. */
  r: 36,
  /** Centre-to-centre gap so discs stay apart (band B). */
  minGap: 88,
  /** Globe button on the picture map, top left of that page. */
  open: { x: 150, y: 160, r: 36 },
  /** Below the top bar, so the always-on HUD does not cover it. */
  close: { x: 1106, y: 160 },
  /** Village portal button shown when the selected country has a village to visit. */
  visit: { x: 590, y: 690, r: 44 },
} as const;

export interface GeoDot {
  id: string;
  x: number;
  y: number;
  line: string;
  village: string | null;
}

/** Where a lon/lat would sit before dots are pushed apart. Lat 75 to -55 fills the page. */
export function geoProject(lon: number, lat: number): { x: number; y: number } {
  const { page, pad } = GEO;
  const left = page.x - page.width / 2 + pad;
  const top = page.y - page.height / 2 + pad;
  const w = page.width - 2 * pad;
  const h = page.height - 2 * pad;
  return {
    x: left + ((lon + 180) / 360) * w,
    y: top + ((75 - lat) / 130) * h,
  };
}

/** Country dots on the page, pushed apart so each tap target stays clear. */
export function geoDots(places: readonly GeoPlace[] = REAL_PLACES): GeoDot[] {
  const { page, pad, r, minGap } = GEO;
  const minX = page.x - page.width / 2 + pad + r;
  const maxX = page.x + page.width / 2 - pad - r;
  const minY = page.y - page.height / 2 + pad + r;
  const maxY = page.y + page.height / 2 - pad - r;
  const dots = places.map((p) => {
    const at = geoProject(p.lon, p.lat);
    return { id: p.id, x: at.x, y: at.y, line: p.line, village: p.village };
  });
  for (let n = 0; n < 40; n++) {
    let moved = false;
    for (let i = 0; i < dots.length; i++) {
      for (let j = i + 1; j < dots.length; j++) {
        const a = dots[i]!;
        const b = dots[j]!;
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 0.01;
        if (dist >= minGap) continue;
        const push = (minGap - dist) / 2;
        dx /= dist;
        dy /= dist;
        a.x -= dx * push;
        a.y -= dy * push;
        b.x += dx * push;
        b.y += dy * push;
        moved = true;
      }
    }
    for (const d of dots) {
      d.x = Math.min(maxX, Math.max(minX, d.x));
      d.y = Math.min(maxY, Math.max(minY, d.y));
    }
    if (!moved) break;
  }
  return dots;
}
