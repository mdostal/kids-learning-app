/*
 * The guess sweep: the exact arithmetic behind its lines (docs/dev.md "The guess sweep").
 *
 * The planning scripts of the games deep dive (.pHive/epics/games-deep-dive/docs/audit/probes,
 * bars3.mjs and puzzle-check.mjs) worked out, with no dice, how many children move up under the
 * rule "K of the last W rounds right first time". The sweep plays the real games instead; this is
 * the same sum, kept so the unit tests can hold the sweep's children against it.
 */

/**
 * Of 100 children who are right first time with chance `p` on every round, how many have moved up
 * within `rounds` rounds, when moving up takes `k` of the last `w` right first time.
 */
export function shareUp(p: number, k: number, w: number, rounds: number): number {
  // What matters about a child is her last w results; the children who share them go on together.
  let states = new Map<string, number>([['', 1]]);
  let up = 0;
  for (let i = 0; i < rounds; i++) {
    const next = new Map<string, number>();
    for (const [last, share] of states)
      for (const [bit, chance] of [['1', p], ['0', 1 - p]] as const) {
        const now = (last + bit).slice(-w);
        if ([...now].filter((c) => c === '1').length >= k) up += share * chance;
        else next.set(now, (next.get(now) ?? 0) + share * chance);
      }
    states = next;
  }
  return 100 * up;
}
