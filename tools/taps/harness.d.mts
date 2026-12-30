/** Types for the part of tools/taps/harness.mjs the unit tests use (tests/unit/guessSweep.test.ts). */
/** The environment a sweep's build is started with: the given one (default this process's) without NODE_ENV. */
export function buildEnv(env?: Record<string, string | undefined>): Record<string, string | undefined>;
