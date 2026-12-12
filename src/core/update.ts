/**
 * Getting a newer version of the app onto a device that already has one.
 *
 * The app is saved on the device so it plays offline, which means a returning
 * device opens its saved copy first. This is the rule for moving it on
 * (founder, 2026-12-12): the app knows at once that a newer version exists and
 * says so, fetches it in the background, and one tap changes over. Nothing
 * changes under a child who has not tapped.
 *
 * `none`: this is the newest version, or the device is offline.
 * `getting`: a newer version exists and is being fetched.
 * `ready`: it is fetched; a tap changes over.
 * `updating`: tapped while it was still being fetched. The change-over happens as soon as it arrives.
 *
 * No Phaser or DOM here: src/pwa.ts feeds it and src/ui/updateBar.ts shows it.
 */

export type UpdateState = 'none' | 'getting' | 'ready' | 'updating';

/** This build's name: the commit it was built from (vite.config.ts). `dev` when run from source. */
export const BUILD: string = typeof __BUILD__ === 'string' ? __BUILD__ : 'dev';

export class UpdateWatch {
  private current: UpdateState = 'none';
  private fetched = false;
  private applied = false;

  /**
   * @param apply changes over to the fetched version (reloads the page). Called at most once.
   * @param show hears every change of state.
   */
  constructor(
    private readonly apply: () => void,
    private readonly show: (state: UpdateState) => void = () => undefined,
  ) {}

  get state(): UpdateState {
    return this.current;
  }

  /** The browser found a newer version on the server and has started fetching it. */
  sawNewer(): void {
    if (this.current === 'none') this.set(this.fetched ? 'ready' : 'getting');
  }

  /** The newer version is on the device and in charge of the next load. */
  fetchedNewer(): void {
    this.fetched = true;
    if (this.current === 'updating') this.changeOver();
    else this.set('ready');
  }

  /**
   * The fetch failed part way (a dropped connection). It will be tried again, but a tap made
   * before the failure is forgotten: the game must not reload by itself minutes later.
   */
  fetchFailed(): void {
    if (this.fetched) return;
    if (this.current === 'updating') this.set('getting');
  }

  /** The update button was tapped. */
  tap(): void {
    if (this.current === 'ready') {
      this.set('updating');
      this.changeOver();
    } else if (this.current === 'getting') {
      this.set('updating');
    }
  }

  private changeOver(): void {
    if (this.applied) return;
    this.applied = true;
    this.apply();
  }

  private set(next: UpdateState): void {
    if (next === this.current) return;
    this.current = next;
    this.show(next);
  }
}
