import Phaser from 'phaser';
import { lineGroup, line } from '../content';
import { EQUIP_SLOTS, itemsIn, shopItem, type EquipSlot, type ShopItem, type ShopSlot } from '../core/economy/catalog';
import { JARS } from '../core/economy/earn';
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
  PICKED_TOKEN,
  PRICE_ICON,
  priceIcons,
  priceRow,
  SHOP_LAYOUT,
  shopState,
  shortBy,
  shortLine,
  TAB_SIZE,
  TWO_TAP_MS,
  wearItem,
} from '../core/economy/shop';
import { ACTIVITY_PANEL, GAME_HEIGHT, GAME_WIDTH, HUD } from '../core/layout';
import { Palette } from '../core/palette';
import { Tones } from '../core/sound';
import { SceneKey } from '../core/worlds';
import { markState, services, type Services } from '../services';
import { priceIcon, shopPicture } from './shopArt';
import { openMillinery } from './studios/millinery';
import { card } from './studios/rack';
import { thereAndBack } from './steady';
import { Tex } from './textures';

/** Lines built from an item, a price or a slot (content/lines/shop.json): one missing is skipped, never a crash. */
const BUILT_LINES = new Set([...lineGroup('shop.item.'), ...lineGroup('shop.count.'), ...lineGroup('shop.short.'), ...lineGroup('shop.bought.')]);
const BUILT = /^shop\.(item|count|short|bought)\./;

export interface ShopLaunch {
  /** The scene that opened the shop and resumes when it closes. */
  from: SceneKey;
  /** The walker's skin: bought hats and scarves go on it. */
  skin: string;
  /** Called when the walker's outfit changed, so the paused world redresses it at once. */
  onWear?: () => void;
}

type Pos = Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Transform;

/**
 * The Cozy Shop (PANT-2640 plan section 3), an overlay like the activity
 * panel: the world pauses behind it. Pip names a card when it is tapped and
 * counts its price; tapping the jar pays and the thing goes on straight away.
 * A thing bought in this visit can be given back until the shop closes.
 */
export class ShopScene extends Phaser.Scene {
  private svc!: Services;
  private launch!: ShopLaunch;
  private slot: ShopSlot = 'scarf';
  private picked: string | null = null;
  private pickedAt = 0;
  /** Everything redrawn when the shelf or the counter changes. */
  private shelf: Phaser.GameObjects.GameObject[] = [];
  private counter: Phaser.GameObjects.GameObject[] = [];
  private tabs = new Map<ShopSlot, Phaser.GameObjects.Graphics>();
  /** Hollow price icons on the shelf and the counter, pulsed when the child is short. */
  private hollow: Pos[] = [];
  private jar!: Phaser.GameObjects.Container;
  /** The jar's "not enough" wiggle, kept so a new tap ends the one still going (it rests at angle 0). */
  private jarShake?: Phaser.Tweens.Tween;
  private busy = false;

  constructor() {
    super(SceneKey.Shop);
  }

  init(data: ShopLaunch): void {
    this.launch = data;
    this.picked = null;
    this.pickedAt = 0;
    this.shelf = [];
    this.counter = [];
    this.tabs = new Map();
    this.hollow = [];
    this.busy = false;
  }

  create(): void {
    this.svc = services(this);
    const p = this.svc.progress;
    p.openShop();
    this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, Palette.ink, 0.4).setOrigin(0).setInteractive();
    const a = ACTIVITY_PANEL;
    const panel = this.add.graphics();
    panel.fillStyle(Palette.wood, 1).fillRoundedRect(a.x - 12, a.y - 12, a.width + 24, a.height + 24, 44);
    panel.fillStyle(Palette.cream, 1).fillRoundedRect(a.x, a.y, a.width, a.height, 34);
    const c = SHOP_LAYOUT.counter;
    panel.fillStyle(Palette.earth, 1).fillRoundedRect(c.left, c.top, c.right - c.left, c.bottom - c.top, 24);
    panel.lineStyle(6, Palette.woodDark, 1).strokeRoundedRect(c.left, c.top, c.right - c.left, c.bottom - c.top, 24);

    this.addTabs();
    this.addJar();
    const studio = this.add.container();
    card(studio, { x: 907, y: 184 }, Tex.WordHat).on('pointerdown', () => {
      if (this.busy) return;
      this.busy = true;
      openMillinery(this, this.launch.skin, () => this.launch.onWear?.(), () => {
        markState('millinery', 'closed');
        this.close();
      });
    });
    const close = this.add.image(SHOP_LAYOUT.close.x, SHOP_LAYOUT.close.y, Tex.Close).setName('shop-close').setInteractive({ useHandCursor: true });
    close.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.close());

    this.slot = firstSlot((id) => p.canBuy(id));
    this.showShelf();
    this.showCounter();
    const empty = p.hearts + p.starJar === 0;
    this.say(empty ? line('shop.hello.empty') : line('shop.hello'));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.svc.progress.closeShop());
  }

  private say(id: string): void {
    this.sayChain([id]);
  }

  /** Pip says `ids` one after another, each when the last one ends. */
  private sayChain(ids: string[]): void {
    const [first, ...rest] = ids.filter((id) => !BUILT.test(id) || BUILT_LINES.has(id));
    if (!first) return;
    if (!this.svc.lines.sayAs('pip', first) || !rest.length) return;
    const off = this.svc.lines.onSpeak((l, speaking) => {
      if (l.id !== first || speaking) return;
      off();
      if (this.scene.isActive()) this.sayChain(rest);
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, off);
  }

  private mark(): void {
    const p = this.svc.progress;
    markState('shop', shopState(this.slot, this.picked, p.hearts, p.starJar));
  }

  private have(item: ShopItem): number {
    return haveFor(item.pay, this.svc.progress.hearts, this.svc.progress.starJar, JARS);
  }

  // Tabs ---------------------------------------------------------------------

  private addTabs(): void {
    for (const tab of SHOP_LAYOUT.tabs) {
      const first = itemsIn(tab.slot)[0]!;
      const bg = this.add.graphics({ x: tab.x, y: tab.y });
      this.tabs.set(tab.slot, bg);
      shopPicture(this, first, tab.x, tab.y, 68);
      const hit = this.add.zone(tab.x, tab.y, TAB_SIZE, TAB_SIZE).setName(`shop-tab-${tab.slot}`).setInteractive({ useHandCursor: true });
      hit.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
        if (this.busy || this.slot === tab.slot) return;
        this.svc.sound.play(Tones.tap);
        this.slot = tab.slot;
        this.showShelf();
      });
    }
  }

  private drawTabs(): void {
    for (const [slot, g] of this.tabs) {
      const on = slot === this.slot;
      g.clear().fillStyle(on ? Palette.sun : Palette.white, 1).fillRoundedRect(-TAB_SIZE / 2, -TAB_SIZE / 2, TAB_SIZE, TAB_SIZE, 20);
      g.lineStyle(on ? 6 : 4, on ? Palette.sunDark : Palette.snowShade, 1).strokeRoundedRect(-TAB_SIZE / 2, -TAB_SIZE / 2, TAB_SIZE, TAB_SIZE, 20);
    }
  }

  // Shelf ----------------------------------------------------------------------

  private showShelf(): void {
    this.shelf.forEach((o) => o.destroy());
    this.shelf = [];
    this.hollow = this.hollow.filter((h) => this.counter.includes(h));
    this.drawTabs();
    itemsIn(this.slot).forEach((item, i) => this.addCard(item, i));
    this.mark();
  }

  private addCard(item: ShopItem, i: number): void {
    const p = this.svc.progress;
    const at = cardAt(i);
    const picked = this.picked === item.id;
    const g = this.add.graphics({ x: at.x, y: at.y });
    g.fillStyle(picked ? Palette.star : Palette.white, 1).fillRoundedRect(-CARD.width / 2, -CARD.height / 2, CARD.width, CARD.height, 22);
    g.lineStyle(picked ? 6 : 4, picked ? Palette.sunDark : Palette.wood, 1).strokeRoundedRect(-CARD.width / 2, -CARD.height / 2, CARD.width, CARD.height, 22);
    const pic = shopPicture(this, item, at.x, at.y - 30, CARD_PICTURE);
    this.shelf.push(g, pic);
    if (p.ownsAll(item.id)) this.shelf.push(this.tick(at.x + 52, at.y + 62));
    else this.shelf.push(...this.priceBubble(item, at.x, at.y + 66));
    const hit = this.add.zone(at.x, at.y, CARD.width, CARD.height).setName(`shop-card-${item.id}`).setInteractive({ useHandCursor: true });
    hit.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.pick(item));
    this.shelf.push(hit);
  }

  /** The price in one row of icons: filled for what the child has, hollow for what is still to earn. */
  private priceBubble(item: ShopItem, x: number, y: number, size = PRICE_ICON): Pos[] {
    const xs = priceRow(item.price, x, size);
    return priceIcons(item, this.have(item)).map((filled, i) => {
      const icon = priceIcon(this, item.pay, filled, xs[i]!, y, size);
      if (!filled) this.hollow.push(icon);
      return icon;
    });
  }

  /** A small green tick: this one is the child's. */
  private tick(x: number, y: number): Phaser.GameObjects.Graphics {
    const g = this.add.graphics({ x, y });
    g.fillStyle(Palette.grass, 1).fillCircle(0, 0, 22).lineStyle(4, Palette.leafDark, 1).strokeCircle(0, 0, 22);
    g.lineStyle(6, Palette.white, 1).beginPath().moveTo(-10, 0).lineTo(-3, 8).lineTo(11, -8).strokePath();
    return g;
  }

  // Counter --------------------------------------------------------------------

  private addJar(): void {
    const { x, y } = SHOP_LAYOUT.jar;
    this.jar = this.add.container(x, y).setName('shop-jar');
    this.jar.setSize(JAR_SIZE, JAR_SIZE).setInteractive({ useHandCursor: true });
    this.jar.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.payTap());
  }

  /** The jar: glass with a lid, and the picked thing's token (or a heart) inside. */
  private drawJar(): void {
    this.jar.removeAll(true);
    const item = this.picked ? shopItem(this.picked) : undefined;
    const g = this.add.graphics();
    g.fillStyle(Palette.portalLight, 1).fillRoundedRect(-52, -46, 104, 108, 28);
    g.lineStyle(5, Palette.ink, 1).strokeRoundedRect(-52, -46, 104, 108, 28);
    g.fillStyle(Palette.wood, 1).fillRoundedRect(-44, -64, 88, 22, 8).strokeRoundedRect(-44, -64, 88, 22, 8);
    const icon = this.add.image(0, 10, item?.pay === 'stars' ? Tex.Star : Tex.Heart);
    icon.setScale(64 / icon.width);
    this.jar.add([g, icon]);
  }

  private showCounter(): void {
    this.counter.forEach((o) => o.destroy());
    this.counter = [];
    this.hollow = this.hollow.filter((h) => this.shelf.includes(h));
    this.drawJar();
    const item = this.picked ? shopItem(this.picked) : undefined;
    if (!item) return;
    const { picked, pickedPrice, back } = SHOP_LAYOUT;
    this.counter.push(shopPicture(this, item, picked.x, picked.y, 150));
    if (!this.svc.progress.ownsAll(item.id)) this.counter.push(...this.priceBubble(item, pickedPrice.x, pickedPrice.y, PICKED_TOKEN));
    if (this.svc.progress.boughtThisVisit.includes(item.id)) this.counter.push(this.backButton(item, back.x, back.y));
  }

  /** A curly back arrow: tap it to give the thing back and get the whole price back in the jar. */
  private backButton(item: ShopItem, x: number, y: number): Phaser.GameObjects.Container {
    const c = this.add.container(x, y).setName('shop-give-back');
    const g = this.add.graphics();
    g.fillStyle(Palette.white, 1).fillCircle(0, 0, BACK_SIZE / 2).lineStyle(4, Palette.wood, 1).strokeCircle(0, 0, BACK_SIZE / 2);
    g.lineStyle(9, Palette.blue, 1).beginPath().arc(4, 6, 22, Math.PI * 1.1, Math.PI * 0.35, false).strokePath();
    g.fillStyle(Palette.blue, 1).fillTriangle(-30, -16, -6, -10, -26, 10);
    c.add(g).setSize(BACK_SIZE, BACK_SIZE).setInteractive({ useHandCursor: true });
    c.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.giveBack(item));
    return c;
  }

  // Taps -----------------------------------------------------------------------

  /** First tap: the card hops onto the counter and Pip names it and counts its price. */
  private pick(item: ShopItem): void {
    if (this.busy) return;
    const p = this.svc.progress;
    this.svc.sound.play(Tones.tap);
    this.picked = item.id;
    this.pickedAt = this.time.now;
    if (p.ownsAll(item.id)) {
      this.useOwned(item);
    } else {
      this.sayChain([itemLine(item.id), countLine(item.pay, item.price), ...(p.canBuy(item.id) ? [line('shop.tap-jar')] : [])]);
    }
    this.showShelf();
    this.showCounter();
    const shown = this.counter[0] as Pos | undefined;
    if (shown) this.tweens.add({ targets: shown, y: { from: shown.y + 40, to: shown.y }, duration: 260, ease: 'Back.easeOut' });
  }

  /** Tapping something already owned puts it on (hats, scarves, sled things) or says where it is. */
  private useOwned(item: ShopItem): void {
    const p = this.svc.progress;
    if (item.slot === 'treat') return void this.say(line('shop.pocket-full'));
    if (item.slot === 'decor') return void this.say(line('shop.owned.room'));
    if ((EQUIP_SLOTS as readonly string[]).includes(item.slot)) p.equip(item.slot as EquipSlot, item.id);
    else this.wear(item);
    this.say(line('shop.owned'));
  }

  private wear(item: ShopItem): void {
    const p = this.svc.progress;
    const worn = p.outfitOf(this.launch.skin);
    if (isWorn(worn, item)) return;
    p.setOutfit(this.launch.skin, wearItem(worn, item));
    this.launch.onWear?.();
  }

  /** Second tap, on the jar: pay, or (short) show what is still to earn. */
  private payTap(): void {
    if (this.busy) return;
    const item = this.picked ? shopItem(this.picked) : undefined;
    if (!item) return void this.say(line('shop.pick-first'));
    if (this.time.now - this.pickedAt < TWO_TAP_MS) return;
    const p = this.svc.progress;
    if (p.ownsAll(item.id)) return;
    if (!p.canBuy(item.id)) return this.short(item);
    const from = item.pay === 'stars' || JARS === 'one' ? HUD.stars : HUD.hearts;
    if (p.buy(item.id) !== 'bought') return;
    this.busy = true;
    if (item.slot === 'hat' || item.slot === 'scarf') this.wear(item);
    this.svc.sound.play(Tones.tap);
    this.flyTokens(item, from, () => {
      this.busy = false;
      this.svc.sound.play(Tones.sparkle);
      this.say(boughtLine(item.slot));
      this.showShelf();
      this.showCounter();
    });
  }

  /** The price's tokens fly one at a time from the top bar's jar to the counter. */
  private flyTokens(item: ShopItem, from: { x: number; y: number }, done: () => void): void {
    const to = SHOP_LAYOUT.jar;
    for (let i = 0; i < item.price; i++) {
      const t = this.add.image(from.x, from.y, item.pay === 'stars' ? Tex.Star : Tex.Heart).setScale(0.35).setDepth(50);
      this.tweens.add({
        targets: t,
        x: to.x,
        y: to.y,
        scale: 0.2,
        delay: i * 180,
        duration: 420,
        ease: 'Sine.easeIn',
        onStart: () => this.svc.sound.play(Tones.tap),
        onComplete: () => {
          t.destroy();
          if (i === item.price - 1) done();
        },
      });
    }
  }

  /** Short: the hollow icons pulse once, the jar wiggles and Pip says how many more and where they come from. No buzz. */
  private short(item: ShopItem): void {
    for (const icon of this.hollow) thereAndBack(this, icon, { scale: (rest) => rest * 1.2 }, { duration: 160 });
    this.jarShake?.stop();
    this.jar.setAngle(0);
    // steady-ok: guarded by hand, the rest value is angle 0 (the old wiggle is stopped above; both ends are fixed from/to)
    this.jarShake = this.tweens.add({ targets: this.jar, angle: { from: -8, to: 8 }, duration: 90, yoyo: true, repeat: 2, onComplete: () => this.jar.setAngle(0) });
    this.say(shortLine(item.pay, shortBy(item, this.have(item))));
    this.mark();
  }

  private giveBack(item: ShopItem): void {
    if (this.busy || !this.svc.progress.giveBack(item.id)) return;
    this.svc.sound.play(Tones.tap);
    // Giving back a colour takes it off the walker too (Progress.giveBack cleans the outfits).
    if (item.slot === 'hat' || item.slot === 'scarf') this.launch.onWear?.();
    this.say(line('shop.give-back'));
    this.showShelf();
    this.showCounter();
  }

  private close(): void {
    this.svc.sound.play(Tones.tap);
    this.say(line('shop.bye'));
    this.svc.progress.closeShop();
    markState('shop', 'closed');
    this.scene.resume(this.launch.from);
    this.scene.stop();
  }
}
