/**
 * The wait in front of the game while a grown-up's "keep the tablet on Ramble Hollow" switch is on
 * and the tablet is not pinned (src/core/stayLock.ts). It covers the whole game, so nothing under it
 * can be played, and holds two things: one big button that asks the tablet to pin the app, and a
 * small plain padlock that opens the grown-ups' gate, where the switch is turned off.
 *
 * It also keeps asking the tablet whether the screen is still pinned: when the app comes back to the
 * front, and every `STAY_CHECK_MS` while the switch is on, because a tablet tells an app nothing when
 * someone unpins it with the tablet's own buttons.
 */

/** How often the tablet is asked whether the screen is still pinned while the switch is on. */
export const STAY_CHECK_MS = 2000;

/** What the cover needs of the switch (src/core/stayLock.ts StayLock). */
export interface StayState {
  readonly wanted: boolean;
  readonly pinned: boolean;
  readonly waiting: boolean;
  pin(): Promise<void>;
  refresh(): Promise<void>;
  onChange(fn: () => void): () => void;
}

export interface StayCoverDeps {
  stay: StayState;
  /** The padlock picture (the grown-ups' own, public/assets/ui/hud/grownup.png). */
  padlockUrl: string;
  /** Open the grown-ups' gate. */
  openGrownUps(): void;
  /** The cover came or went: the game's presses are held while it shows (src/core/inputHold.ts). */
  onShowing?(showing: boolean): void;
  /** Timers, for the tests. */
  setInterval?: (fn: () => void, ms: number) => unknown;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
}

export class StayCover {
  private readonly root: HTMLElement;
  private busy = false;

  constructor(
    private readonly host: HTMLElement,
    private readonly deps: StayCoverDeps,
  ) {
    const pin = el('button', { type: 'button', className: 's-pin' }, el('img', { src: deps.padlockUrl, alt: '', draggable: false }), el('span', { textContent: 'Pin to play' }));
    pin.dataset.stayPin = '1';
    pin.addEventListener('click', () => void this.ask());
    const grownUps = el('button', { type: 'button', className: 's-grown-ups', textContent: 'Grown-ups' });
    grownUps.dataset.stayGrownUps = '1';
    grownUps.addEventListener('click', () => deps.openGrownUps());
    this.root = el(
      'div',
      { id: 'stay-cover', hidden: true },
      el(
        'div',
        { className: 's-card' },
        pin,
        el('p', { className: 's-help', textContent: 'A grown-up asked for this tablet to stay on Ramble Hollow. Tap the padlock, then say yes when the tablet asks.' }),
        grownUps,
      ),
    );
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', 'Pin Ramble Hollow to play');
    host.append(this.root);

    deps.stay.onChange(() => this.sync());
    const check = (): void => {
      if (deps.stay.wanted && document.visibilityState !== 'hidden') void deps.stay.refresh();
    };
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    (deps.setInterval ?? ((fn, ms) => window.setInterval(fn, ms)))(check, STAY_CHECK_MS);
    this.sync();
    check();
  }

  /** True while the game is covered. */
  get showing(): boolean {
    return !this.root.hidden;
  }

  private async ask(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      await this.deps.stay.pin();
    } finally {
      this.busy = false;
    }
  }

  private sync(): void {
    const { stay } = this.deps;
    const show = stay.waiting;
    if (show === this.root.hidden) {
      this.root.hidden = !show;
      this.deps.onShowing?.(show);
    }
    // What the tests and the emulator check read: off, waiting (covered), or pinned.
    this.host.dataset.stay = !stay.wanted ? 'off' : stay.pinned ? 'pinned' : 'waiting';
  }
}
