import { describe, expect, it } from 'vitest';
import { CATALOG, checkCatalog, MAX_PRICE, MIN_PRICE, SHOP_SLOTS, type ShopItem } from '../../src/core/economy/catalog';
import { EARN, JARS } from '../../src/core/economy/earn';
import { Progress } from '../../src/core/progress';

describe('Cozy Shop catalog (PANT-2640 section 3)', () => {
  it('has the 19 v1 items, every slot, one token kind each, priced 1 to 5', () => {
    expect(CATALOG).toHaveLength(19);
    for (const slot of SHOP_SLOTS) expect(CATALOG.some((it) => it.slot === slot), slot).toBe(true);
    for (const it of CATALOG) {
      expect(it.price, it.id).toBeGreaterThanOrEqual(MIN_PRICE);
      expect(it.price, it.id).toBeLessThanOrEqual(MAX_PRICE);
      expect(['hearts', 'stars']).toContain(it.pay);
    }
    expect(CATALOG.filter((it) => it.pay === 'stars').every((it) => it.slot === 'hat' || it.slot === 'decor')).toBe(true);
  });

  it('totals 24 hearts and 22 stars', () => {
    const total = (pay: string) => CATALOG.filter((it) => it.pay === pay).reduce((a, it) => a + it.price, 0);
    expect(total('hearts')).toBe(24);
    expect(total('stars')).toBe(22);
  });

  it('rejects a bad catalog edit', () => {
    const ok: ShopItem = { id: 'x', slot: 'scarf', pay: 'hearts', price: 1, art: 'a' };
    expect(() => checkCatalog([ok, ok])).toThrow();
    expect(() => checkCatalog([{ ...ok, price: 6 }])).toThrow();
    expect(() => checkCatalog([{ ...ok, price: 0 }])).toThrow();
    expect(() => checkCatalog([{ ...ok, color: 'red' }])).toThrow();
    expect(() => checkCatalog([{ ...ok, slot: 'decor' }])).toThrow();
  });

  it('ships two jars by default', () => {
    expect(JARS).toBe('two');
    expect(EARN.delivery.hearts).toBe(3);
  });
});

describe('Pacing: zero-frustration balance (Verify checks this)', () => {
  /** One assumed 15-minute session: 3 first finishes, 2 deliveries, 1 story beat. */
  function session(p: Progress, n: number, friends: string[]) {
    for (let i = 0; i < 3; i++) p.complete('sim', `a-${n}-${i}`);
    for (let i = 0; i < 2; i++) {
      p.startDelivery({ rider: 'lantern', to: friends[(n * 2 + i) % friends.length] as never });
      p.finishDelivery();
    }
    p.earn('story-beat');
  }

  it('after the very first delivery, at least five items can be bought', () => {
    const p = new Progress(null);
    p.startDelivery({ rider: 'lantern', to: 'wick' });
    p.finishDelivery();
    expect(CATALOG.filter((it) => p.canBuy(it.id)).length).toBeGreaterThanOrEqual(5);
  });

  it('20 simulated children: a first purchase after one session, and the whole catalog within 8 sessions', () => {
    const friends = ['wick', 'glim', 'pipkin', 'bramble', 'panda', 'ember'];
    for (let child = 0; child < 20; child++) {
      const p = new Progress(null);
      let firstBuy = -1;
      let sessions = 0;
      // Each child shops differently: start the cheapest-first walk at a different item.
      const order = [...CATALOG].sort((a, b) => a.price - b.price || a.id.localeCompare(b.id));
      const rotated = [...order.slice(child % order.length), ...order.slice(0, child % order.length)];
      while (sessions < 12 && rotated.some((it) => !p.ownsAll(it.id))) {
        sessions++;
        session(p, sessions + child * 10, friends);
        for (const it of rotated) {
          // Treats only need one of each to count as "bought" for pacing.
          if (it.slot === 'treat' ? p.pocketCount(it.id) > 0 : p.owns(it.id)) continue;
          if (p.buy(it.id) === 'bought' && firstBuy < 0) firstBuy = sessions;
        }
        if (rotated.every((it) => (it.slot === 'treat' ? p.pocketCount(it.id) > 0 : p.owns(it.id)))) break;
      }
      expect(firstBuy, `child ${child}`).toBe(1);
      expect(sessions, `child ${child}`).toBeLessThanOrEqual(8);
    }
  });
});
