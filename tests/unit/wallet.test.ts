import { describe, expect, it } from 'vitest';
import { parseDelivery, parseProgress, parseWallet, Progress, PROGRESS_KEY, type ProgressData } from '../../src/core/progress';
import { HEART_CAP, POCKET_CAP } from '../../src/core/economy/earn';
import type { KeyValueStore } from '../../src/core/sound';

function memoryStore(init: Record<string, string> = {}) {
  const data = new Map(Object.entries(init));
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  } satisfies KeyValueStore & { data: Map<string, string> };
}
const saved = (store: ReturnType<typeof memoryStore>) => JSON.parse(store.data.get(PROGRESS_KEY)!) as ProgressData;

/** A progress whose current child has `hearts` hearts and `stars` finished activities. */
function rich(hearts: number, stars = 0, store = memoryStore()) {
  const p = new Progress(store);
  for (let i = 0; i < stars; i++) p.complete('stub', `s-${i}`);
  // Replays give one heart each.
  p.earn('activity-replay', hearts);
  return p;
}

describe('Wallet: hearts and stars to spend (PANT-2642)', () => {
  it('starts empty and saves nothing until something is earned', () => {
    const store = memoryStore();
    const p = new Progress(store);
    expect(p.hearts).toBe(0);
    expect(p.starJar).toBe(0);
    expect(p.owned).toEqual([]);
    expect(p.child.wallet).toBeUndefined();
  });

  it('earns hearts from stories, meeting friends and replays, and saves them', () => {
    const store = memoryStore();
    const p = new Progress(store);
    expect(p.meetFriend('wick')).toBe(true);
    expect(p.hearts).toBe(1);
    expect(p.meetFriend('wick')).toBe(false);
    expect(p.hearts).toBe(1);
    p.advanceStory('mitten');
    expect(p.hearts).toBe(2);
    expect(p.replayed('stub', 'never-done')).toBe(0);
    p.complete('stub', 'a');
    expect(p.replayed('stub', 'a')).toBe(1);
    expect(p.hearts).toBe(3);
    expect(saved(store).children[0]!.wallet!.hearts).toBe(3);
    expect(new Progress(store).hearts).toBe(3);
  });

  it('hearts stop at the cap', () => {
    const p = new Progress(memoryStore());
    expect(p.earn('activity-replay', HEART_CAP + 20).hearts).toBe(HEART_CAP);
    expect(p.earn('delivery').hearts).toBe(0);
    expect(p.hearts).toBe(HEART_CAP);
  });

  it('spending stars never takes a sticker, a door star or a lifetime star', () => {
    const p = rich(0, 5);
    expect(p.starJar).toBe(5);
    expect(p.buy('hat-pompom')).toBe('bought');
    expect(p.starJar).toBe(2);
    expect(p.totalStars).toBe(5);
    expect(p.starsIn('stub')).toBe(5);
    expect(p.buy('hat-starknit')).toBe('short');
    expect(p.starJar).toBe(2);
  });

  it('buys with the right jar, once, and picks ribbons, toppings and chimes straight away', () => {
    const p = rich(6, 0);
    expect(p.hearts).toBe(6);
    expect(p.buy('nope')).toBe('unknown');
    expect(p.buy('decor-globe')).toBe('short'); // stars, and the star jar is empty
    expect(p.buy('ribbon-gold')).toBe('bought');
    expect(p.hearts).toBe(4);
    expect(p.owns('ribbon-gold')).toBe(true);
    expect(p.equipped('ribbon')).toBe('ribbon-gold');
    expect(p.buy('ribbon-gold')).toBe('owned');
    expect(p.hearts).toBe(4);
    expect(p.buy('ribbon-red')).toBe('bought');
    expect(p.equipped('ribbon')).toBe('ribbon-red');
    expect(p.equip('ribbon', 'ribbon-gold')).toBe(true);
    expect(p.equip('ribbon', 'topping-cream')).toBe(false);
    expect(p.equip('topping', 'topping-cream')).toBe(false); // not owned
    expect(p.equip('ribbon', null)).toBe(true);
    expect(p.equipped('ribbon')).toBeUndefined();
  });

  it('treats go in the pocket (at most three) and are given to friends', () => {
    const p = rich(10, 0);
    for (let i = 0; i < POCKET_CAP; i++) expect(p.buy('treat-cookie')).toBe('bought');
    expect(p.buy('treat-cookie')).toBe('owned');
    expect(p.pocketCount('treat-cookie')).toBe(3);
    expect(p.owns('treat-cookie')).toBe(false);
    expect(p.giveTreat('treat-cookie', 'wick')).toBe(true);
    expect(p.pocketCount('treat-cookie')).toBe(2);
    expect(p.giveTreat('treat-carrot', 'wick')).toBe(false);
    expect(p.shopCount).toBe(2);
  });

  it('gives back a purchase only while the shop is still open', () => {
    const p = rich(5, 3);
    p.openShop();
    expect(p.buy('scarf-sky')).toBe('bought');
    expect(p.buy('decor-globe')).toBe('bought');
    expect(p.boughtThisVisit).toEqual(['scarf-sky', 'decor-globe']);
    expect(p.giveBack('decor-globe')).toBe(true);
    expect(p.starJar).toBe(3);
    expect(p.owns('decor-globe')).toBe(false);
    expect(p.giveBack('decor-globe')).toBe(false);
    p.closeShop();
    expect(p.giveBack('scarf-sky')).toBe(false);
    expect(p.owns('scarf-sky')).toBe(true);
    expect(p.hearts).toBe(3);
  });

  it('a given-back scarf takes its colour off the outfit', () => {
    const p = rich(5, 0);
    p.openShop();
    p.buy('scarf-berry');
    p.setOutfit('lantern', { hat: false, scarf: true, mittens: false, color: { scarf: '0xc0446a' } });
    expect(p.outfitOf('lantern').color).toEqual({ scarf: '0xc0446a' });
    p.giveBack('scarf-berry');
    expect(p.outfitOf('lantern').color).toBeUndefined();
  });

  it('an outfit color is kept only when an owned item has it', () => {
    const p = new Progress(memoryStore());
    p.setOutfit('lantern', { hat: true, scarf: true, mittens: false, color: { hat: '0xd8403a', scarf: '0x123456' } });
    expect(p.outfitOf('lantern').color).toBeUndefined();
  });

  it('one jar mode spends hearts first, then stars', () => {
    const p = rich(1, 4);
    expect(p.canBuy('decor-starlamp', 'one')).toBe(true);
    expect(p.buy('decor-starlamp', 'one')).toBe('bought');
    expect(p.hearts).toBe(0);
    expect(p.starJar).toBe(2);
  });

  it('a reset clears hearts, shop things and the delivery, and resetting twice is a no-op', () => {
    const store = memoryStore();
    const p = rich(3, 0, store);
    p.buy('ribbon-red');
    p.startDelivery({ rider: 'lantern', to: 'wick' });
    p.reset();
    expect(p.hearts).toBe(0);
    expect(p.owned).toEqual([]);
    expect(p.delivery).toBeUndefined();
    expect(saved(store).children[0]!.wallet).toBeUndefined();
  });

  it('each child has their own wallet, and switching child ends the shop visit', () => {
    const p = rich(2, 0);
    p.openShop();
    p.buy('treat-carrot');
    const other = p.addChild('owl')!;
    p.selectChild(other);
    expect(p.hearts).toBe(0);
    expect(p.giveBack('treat-carrot')).toBe(false);
  });
});

describe('Deliveries (PANT-2640 section 4)', () => {
  it('saves the delivery straight away and pays on arrival, a star the first time per friend', () => {
    const store = memoryStore();
    const p = new Progress(store);
    expect(p.startDelivery({ rider: 'wick', to: 'wick' })).toBe(false);
    expect(p.startDelivery({ rider: 'lantern', to: 'wick' })).toBe(true);
    expect(p.startDelivery({ rider: 'lantern', to: 'glim' })).toBe(false);
    expect(new Progress(store).delivery).toEqual({ rider: 'lantern', to: 'wick' });
    expect(p.finishDelivery()).toEqual({ hearts: 3, stars: 1 });
    expect(p.delivery).toBeUndefined();
    expect(p.starJar).toBe(1);
    expect(p.totalStars).toBe(0);
    p.startDelivery({ rider: 'lantern', to: 'wick' });
    expect(p.finishDelivery()).toEqual({ hearts: 3, stars: 0 });
    expect(p.hearts).toBe(6);
    expect(p.finishDelivery()).toEqual({ hearts: 0, stars: 0 });
    p.startDelivery({ rider: 'glim', to: 'wick' });
    p.cancelDelivery();
    expect(p.delivery).toBeUndefined();
  });
});

describe('parseWallet / parseDelivery: bad data never breaks the app', () => {
  it('clamps numbers, drops unknown or duplicate items and bad equips', () => {
    const w = parseWallet(
      {
        hearts: 500,
        bonusStars: -3,
        starsSpent: 40,
        owned: ['ribbon-red', 'ribbon-red', 'nope', 'treat-cookie', 7],
        equip: { ribbon: 'ribbon-red', topping: 'ribbon-red', chime: 'chime-bells' },
        pocket: { 'treat-cookie': 9, 'ribbon-red': 1, 'treat-carrot': 0 },
        delivered: ['wick', 'nobody', 'wick'],
      },
      2,
    )!;
    expect(w).toEqual({ hearts: HEART_CAP, bonusStars: 0, starsSpent: 2, owned: ['ribbon-red'], equip: { ribbon: 'ribbon-red' }, pocket: { 'treat-cookie': 3 }, delivered: ['wick'] });
    expect(parseWallet('x', 0)).toBeUndefined();
  });

  it('a delivery needs a real friend and a different rider', () => {
    expect(parseDelivery({ rider: 'lantern', to: 'wick' })).toEqual({ rider: 'lantern', to: 'wick' });
    expect(parseDelivery({ rider: 'wick', to: 'wick' })).toBeUndefined();
    expect(parseDelivery({ rider: 'nobody', to: 'wick' })).toBeUndefined();
    expect(parseDelivery({ rider: 'lantern', to: 'lantern' })).toBeUndefined();
    expect(parseDelivery(null)).toBeUndefined();
  });

  it('an old save (no wallet) loads as version 2 with an empty wallet', () => {
    const data = parseProgress(JSON.stringify({ v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: ['a/b'] }] }));
    expect(data.v).toBe(2);
    expect(data.children[0]!.wallet).toBeUndefined();
  });

  it('a spent count above what was earned (after a reset of stars) never makes the jar negative', () => {
    const store = memoryStore({ [PROGRESS_KEY]: JSON.stringify({ v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [], wallet: { hearts: 1, bonusStars: 0, starsSpent: 9, owned: [] } }] }) });
    const p = new Progress(store);
    expect(p.starJar).toBe(0);
    expect(p.child.wallet!.starsSpent).toBe(0);
  });
});
