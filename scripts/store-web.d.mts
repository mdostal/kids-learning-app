/** Types for scripts/store-web.mjs (used by tests/unit/storeWeb.test.ts). */
export function stripVoicePacks(publicDir: string): {
  removed: { name: string; bytes: number }[];
  kept: { name: string; why: string }[];
};
