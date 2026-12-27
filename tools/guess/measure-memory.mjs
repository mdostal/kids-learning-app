#!/usr/bin/env node
/*
 * The memory children (docs/dev.md "The memory children"): made-up children play the games of
 * finding pairs on their real rules, to measure how a pair should be written in her record
 * (src/core/activities/pairs.ts `SCORING`; tools/guess/memory.ts).
 *
 * Run:   npm run guess:memory -- [--children <n>] [--seed <n>]
 *
 *   --children <n>   how many children of each kind (default 2000)
 *   --seed <n>       another run of children (default 1)
 *
 * Prints, for each board and child and each way of scoring tried, in 100: the recorded rounds
 * written "first", the children who moved up within 24 recorded rounds, the children who moved up
 * within three sittings, and the sittings the learning engine would read as a struggle. It writes
 * nothing.
 */
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadTs } from './load.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? Number(args[i + 1]) : fallback;
};

const { load, close } = await loadTs(ROOT);
try {
  const memory = await load('/tools/guess/memory.ts');
  const children = flag('--children', 2000);
  const cells = memory.measureMemory({ children, seed: flag('--seed', 1) });
  console.log(`${children} children of each kind, each until ${memory.ROUNDS} rounds are in her record. In 100: recorded rounds written "first" / children who moved up within ${memory.ROUNDS} rounds / children who moved up within three sittings / sittings read as a struggle.\n`);
  console.log(memory.memoryTable(cells));
  const unended = cells.filter((c) => c.unended > 0);
  if (unended.length) {
    console.log(`\nSittings that did not end: ${unended.map((c) => `${c.board} cards ${c.child} (${c.unended})`).join(', ')}`);
    process.exitCode = 1;
  }
} finally {
  await close();
}
