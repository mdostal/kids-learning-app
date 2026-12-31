/**
 * Who goes first when the game opens (t-129): the loading screen, then "Who is playing?" (two or more children),
 * then the opening flight over the village, then the map. The map is made before the picker shows and again for the
 * child who was picked, so it has to know whether to wait with its flight, and the picker when the flight's first
 * picture is there to give way to.
 */

/** The picker gives way after this long even if the flight never shows. */
const FLIGHT_WAIT_MS = 2000;

let asking = false;
let coming = false;
let waiting: (() => void)[] = [];

export const opening = {
  /** The picker is about to show, or shows: the map under it keeps the flight for the child who is picked. */
  get asking(): boolean {
    return asking;
  },
  ask(): void {
    asking = true;
  },
  answered(): void {
    asking = false;
  },
  /** The map is about to start the flight. */
  flightComes(): void {
    coming = true;
  },
  /** Its first picture is on screen, or it turned out there is none. */
  flightShown(): void {
    coming = false;
    for (const fn of waiting.splice(0)) fn();
  },
  /** Runs `fn` once: when a flight on its way shows, or at once when none is. */
  afterFlight(fn: () => void): void {
    if (!coming) return fn();
    let done = false;
    const once = (): void => {
      if (done) return;
      done = true;
      waiting = waiting.filter((w) => w !== once);
      fn();
    };
    waiting.push(once);
    setTimeout(once, FLIGHT_WAIT_MS);
  },
};
