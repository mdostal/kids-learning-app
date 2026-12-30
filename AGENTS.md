# Notes for coding agents

Read CONTRIBUTING.md first: the kid-safety rules there are enforced by tests.

- **Vercel:** run the CLI only as `npm run vercel -- <command>` (scripts/vercel-safe.mjs). It links the folder to the `kids-learning-app` project or refuses. Never run `vercel ... --yes` in a folder that is not linked: the CLI then creates a new, empty project named after the folder.
- **Branches:** feature PRs go to `dev`; `dev` goes to `main` only as a release. Merge, never rebase or force-push.
- **Dev tools** (Dev Mode, the studios, the preview bar) are gated by `isDevMapAllowed()` in src/core/lantern/devMapEditor.ts and must never show on the production kid hosts or in the store app.
