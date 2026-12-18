/**
 * Build-time gate for playtest & developer tools:
 *   - Feedback & playtest capture (#139: `?debug=1`, `?feedback=1`, Grown-ups' toggle)
 *   - View tools (`?tools=1` zoom/tilt corner panel)
 *
 * Enabled only in Vite dev server (`import.meta.env.DEV`) or when explicitly
 * opted in at build time via `VITE_PLAYTEST_TOOLS=1`. In release builds
 * (`npm run build` without `VITE_PLAYTEST_TOOLS=1`), this is `false` so
 * children cannot reach dev/playtest tools via URL params, localStorage, or
 * the Grown-ups' area.
 */
export function isPlaytestToolsEnabled(
  env: { DEV?: boolean; VITE_PLAYTEST_TOOLS?: string } = import.meta.env,
): boolean {
  return Boolean(env.DEV) || env.VITE_PLAYTEST_TOOLS === '1';
}
