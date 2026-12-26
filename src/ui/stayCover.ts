/**
 * The wait in front of the game while a grown-up's "keep the tablet on Ramble Hollow" switch is on
 * and the tablet is not pinned (src/core/stayLock.ts). It covers the whole game, so nothing under it
 * can be played, and holds two things: one big button that asks the tablet to pin the app, and a
 * small plain padlock that opens the grown-ups' gate, where the switch is turned off.
 *
 * It also keeps asking the tablet whether the screen is still pinned: when the app comes back to the
 * front, and on a timer while the switch is on, because a tablet tells an app nothing when someone
 * unpins it with the tablet's own buttons, or answers its question.
 */

/** The timer's beat. While the game waits the tablet is asked on every beat, so the cover goes soon after "Got it". */
export const STAY_TICK_MS = 500;
/** While pinned, the tablet is asked every this many beats (2 seconds). */
export const STAY_PINNED_TICKS = 4;

/** What the cover needs of the switch (src/core/stayLock.ts StayLock). */
export interface StayState {
  readonly wanted: boolean;
  readonly pinned: boolean;
  readonly waiting: boolean;
  readonly failed: boolean;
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
  /** False while the game is still loading: the grown-ups' area opens only over a game that is there. */
  ready?(): boolean;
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

const HELP = 'A grown-up asked for this tablet to stay on Ramble Hollow. Tap the padlock, then tap "Got it" when the tablet asks. To turn this off, tap Grown-ups.';
const HELP_FAILED = 'The tablet would not pin the game just now. Close anything else on the screen and tap the padlock again, or tap Grown-ups to turn this off.';

export class StayCover {
  private readonly root: HTMLElement;
  private readonly help: HTMLElement;
  private busy = false;
  private beat = 0;

  constructor(
    private readonly host: HTMLElement,
    private readonly deps: StayCoverDeps,
  ) {
    const pin = el('button', { type: 'button', className: 's-pin' }, el('img', { src: deps.padlockUrl, alt: '', draggable: false }), el('span', { textContent: 'Pin to play' }));
    pin.dataset.stayPin = '1';
    pin.addEventListener('click', () => void this.ask());
    const grownUps = el('button', { type: 'button', className: 's-grown-ups', textContent: 'Grown-ups' });
    grownUps.dataset.stayGrownUps = '1';
    grownUps.addEventListener('click', () => {
      if (deps.ready?.() ?? true) deps.openGrownUps();
    });
    this.help = el('p', { className: 's-help', textContent: HELP });
    this.root = el('div', { id: 'stay-cover', hidden: true }, el('div', { className: 's-card' }, pin, this.help, grownUps));
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', 'Pin Ramble Hollow to play');
    // The game also hears presses that land outside its canvas (src/core/inputHold.ts): none on the cover reach it.
    // The same list as the grown-ups' sheet.
    for (const type of ['pointerdown', 'pointerup', 'pointermove', 'touchstart', 'touchmove']) {
      this.root.addEventListener(type, (e) => e.stopPropagation());
    }
    host.append(this.root);

    deps.stay.onChange(() => this.sync());
    const check = (): void => {
      if (deps.stay.wanted && document.visibilityState !== 'hidden') void deps.stay.refresh();
    };
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    (deps.setInterval ?? ((fn, ms) => window.setInterval(fn, ms)))(() => {
      this.beat = (this.beat + 1) % STAY_PINNED_TICKS;
      if (deps.stay.waiting || this.beat === 0) check();
    }, STAY_TICK_MS);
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
    this.help.textContent = stay.failed ? HELP_FAILED : HELP;
    if (show === this.root.hidden) {
      this.root.hidden = !show;
      this.deps.onShowing?.(show);
    }
    // What the tests and the emulator check read: off, waiting (covered), or pinned.
    this.host.dataset.stay = !stay.wanted ? 'off' : stay.pinned ? 'pinned' : 'waiting';
  }
}
