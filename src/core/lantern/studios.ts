/**
 * Studios whose signs do not stand in the world yet.
 *
 * Closed since 12-23: these eight were built as panels of buttons (tap a button and the studio does the
 * thing for the child; nothing is moved with a finger). That is what the founder turned down in the Clay
 * Hut on 12-22 ("you have to use these buttons at the bottom and the sides... it's not intuitive, it's
 * not fun"), so they wait for the same hands-on revamp (triage t-084). Each studio, its lines and
 * anything a child saved in it stay in the code; nothing leads to it while its name is in this list.
 * Take a name out to open that studio again. The Clay Hut has its own switch (clay.ts).
 *
 * Every studio, open or closed, is in the one list (studioList.ts). A closed one is in it and stands
 * nowhere: no sign, no tile on the map's place card, no row in the grown-ups' Jump list.
 */
export const CLOSED_STUDIOS = ['jeweler', 'kitchen', 'kites', 'mailroom', 'quilt', 'theater', 'toymaker', 'weather'] as const;
export type ClosedStudio = (typeof CLOSED_STUDIOS)[number];

/** Whether a studio's sign stands in the world. `studio` is its `data-studio` name. */
export function studioOpen(studio: string): boolean {
  return !(CLOSED_STUDIOS as readonly string[]).includes(studio);
}
