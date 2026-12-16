import { describe, expect, it } from 'vitest';
import { LINES } from '../../src/content';
import { CATALOG, itemsIn, MAX_PRICE, SHOP_SLOTS, shopItem } from '../../src/core/economy/catalog';
import { ACTIVITY_PANEL } from '../../src/core/layout';
import {
  BACK_SIZE,
  boughtLine,
  CARD,
  CARD_PICTURE,
  cardAt,
  countLine,
  firstSlot,
  haveFor,
  isWorn,
  itemLine,
  JAR_SIZE,
  PRICE_GAP,
  PICKED_TOKEN,
  PRICE_ICON,
  priceIcons,
  priceRow,
  SHOP_LAYOUT,
  shopState,
  shortBy,
  shortLine,
  TAB_SIZE,
  wearItem,
} from '../../src/core/economy/shop';
import { WINTER_WORN } from '../../src/core/lantern/outfits';

type Box = { left: number; top: number; right: number; bottom: number };
const around = (x: number, y: number, w: number, h = w): Box => ({ left: x - w / 2, top: y - h / 2, right: x + w / 2, bottom: y + h / 2 });
const overlaps = (a: Box, b: Box): boolean => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
const P = ACTIVITY_PANEL;
const panel: Box = { left: P.x, top: P.y, right: P.x + P.width, bottom: P.y + P.height };
const inside = (a: Box, b: Box): boolean => a.left >= b.left && a.right <= b.right && a.top >= b.top && a.bottom <= b.bottom;

const cards = Array.from({ length: CARD.columns * CARD.rows }, (_, i) => cardAt(i)).map((c) => around(c.x, c.y, CARD.width, CARD.height));
const tabs = SHOP_LAYOUT.tabs.map((t) => around(t.x, t.y, TAB_SIZE));
const close = around(SHOP_LAYOUT.close.x, SHOP_LAYOUT.close.y, TAB_SIZE);
const jar = around(SHOP_LAYOUT.jar.x, SHOP_LAYOUT.jar.y, JAR_SIZE);
const back = around(SHOP_LAYOUT.back.x, SHOP_LAYOUT.back.y, BACK_SIZE);
const C = SHOP_LAYOUT.counter;
const counter: Box = { left: C.left, top: C.top, right: C.right, bottom: C.bottom };

describe('Cozy Shop layout', () => {
  it('fits every card, tab and button inside the panel', () => {
    for (const box of [...cards, ...tabs, close, jar, back, counter]) expect(inside(box, panel), JSON.stringify(box)).toBe(true);
  });

  it('keeps the cards apart by the gap, and big enough to tap', () => {
    expect(CARD.gap).toBeGreaterThanOrEqual(24);
    expect(Math.min(CARD.width, CARD.height)).toBeGreaterThanOrEqual(112);
    expect(CARD_PICTURE).toBeGreaterThanOrEqual(112);
    expect(cardAt(1).x - cardAt(0).x).toBe(CARD.width + CARD.gap);
    expect(cardAt(CARD.columns).y - cardAt(0).y).toBe(CARD.height + CARD.gap);
    expect(cards[cards.length - 1]!.right - cards[0]!.left).toBeLessThanOrEqual(712);
  });

  it('does not overlap the cards, tabs, counter and close button', () => {
    const tappable = [...cards, ...tabs, close, counter];
    tappable.forEach((a, i) => tappable.slice(i + 1).forEach((b) => expect(overlaps(a, b), `${JSON.stringify(a)} ${JSON.stringify(b)}`).toBe(false)));
  });

  it('keeps the jar and the give-back button on the counter, apart', () => {
    expect(inside(jar, counter)).toBe(true);
    expect(inside(back, counter)).toBe(true);
    expect(overlaps(jar, back)).toBe(false);
    expect(Math.min(JAR_SIZE, BACK_SIZE, TAB_SIZE)).toBeGreaterThanOrEqual(96);
  });

  it('shows the selected price at full size below the shelf, even during a shortage pulse', () => {
    expect(PICKED_TOKEN).toBeGreaterThanOrEqual(112);
    const { x, y } = SHOP_LAYOUT.pickedPrice;
    const tokens = priceRow(MAX_PRICE, x, PICKED_TOKEN).map((cx) => around(cx, y, PICKED_TOKEN * 1.2));
    for (const token of tokens) {
      expect(inside(token, panel)).toBe(true);
      expect([...cards, counter, ...tokens].some((box) => box !== token && overlaps(token, box))).toBe(false);
    }
  });

  it('fits the biggest price preview on a card', () => {
    const row = priceRow(MAX_PRICE, 0);
    const width = row[row.length - 1]! - row[0]! + PRICE_ICON;
    expect(width).toBeLessThanOrEqual(CARD.width - 8);
    expect(row[1]! - row[0]!).toBe(PRICE_ICON + PRICE_GAP);
    expect((row[0]! + row[row.length - 1]!) / 2).toBeCloseTo(0);
  });
});

describe('Cozy Shop prices', () => {
  const item = shopItem('scarf-berry')!;

  it('fills the icons the child has and leaves the rest hollow', () => {
    expect(priceIcons({ ...item, price: 3 }, 1)).toEqual([true, false, false]);
    expect(priceIcons({ ...item, price: 3 }, 9)).toEqual([true, true, true]);
  });

  it('counts what is still needed', () => {
    expect(shortBy({ ...item, price: 3 }, 1)).toBe(2);
    expect(shortBy({ ...item, price: 3 }, 5)).toBe(0);
  });

  it('spends hearts and stars from their own jars, or from one jar', () => {
    expect(haveFor('hearts', 2, 7, 'two')).toBe(2);
    expect(haveFor('stars', 2, 7, 'two')).toBe(7);
    expect(haveFor('hearts', 2, 7, 'one')).toBe(9);
  });

  it('snapshots the shop for e2e', () => {
    expect(JSON.parse(shopState('hat', 'hat-sky', 1, 2))).toEqual({ slot: 'hat', picked: 'hat-sky', jarHearts: 1, jarStars: 2 });
  });
});

describe('Cozy Shop lines', () => {
  it('has a name for every item and a bought line for every shelf', () => {
    for (const it of CATALOG) expect(LINES.has(itemLine(it.id)), itemLine(it.id)).toBe(true);
    for (const slot of SHOP_SLOTS) expect(LINES.has(boughtLine(slot)), boughtLine(slot)).toBe(true);
  });

  it('can count every price and every shortfall out loud', () => {
    for (const pay of ['hearts', 'stars'] as const) {
      for (let n = 1; n <= MAX_PRICE; n++) {
        expect(LINES.has(countLine(pay, n)), countLine(pay, n)).toBe(true);
        expect(LINES.has(shortLine(pay, n)), shortLine(pay, n)).toBe(true);
      }
    }
    expect(shortLine('hearts', 40)).toBe('shop.short.hearts.5');
  });
});

describe('Cozy Shop shelves and wool', () => {
  it('opens on the first shelf with something to buy, else scarves', () => {
    const firstTreat = itemsIn('treat')[0]!.id;
    expect(firstSlot((id) => id === firstTreat)).toBe('treat');
    expect(firstSlot(() => false)).toBe('scarf');
  });

  it('puts a bought scarf or hat on, in its colour', () => {
    const hat = itemsIn('hat').find((it) => it.color)!;
    const worn = wearItem(WINTER_WORN, hat);
    expect(worn.hat).toBe(true);
    expect(worn.color?.hat).toBe(hat.color);
    expect(isWorn(worn, hat)).toBe(true);
    expect(isWorn(WINTER_WORN, hat)).toBe(false);
  });

  it('leaves the outfit alone for things that are not worn', () => {
    const treat = itemsIn('treat')[0]!;
    expect(wearItem(WINTER_WORN, treat)).toBe(WINTER_WORN);
    expect(isWorn(WINTER_WORN, treat)).toBe(false);
  });
});
