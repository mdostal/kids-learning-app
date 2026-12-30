/*
 * The game's TypeScript for a tool that runs in Node with no build (the guess sweep, the scribble
 * sweep): Vite turns each file into JavaScript as it is asked for.
 */
import { createServer } from 'vite';

/**
 * `root`: the repo. Returns `load(file)`, which gives the module at a path from the root
 * ("/tools/guess/rules.ts"), and `close()`, to call when the tool is done.
 */
export async function loadTs(root) {
  const server = await createServer({ root, configFile: false, logLevel: 'error', appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false, watch: null }, optimizeDeps: { noDiscovery: true, include: [] } });
  return { load: (file) => server.ssrLoadModule(file), close: () => server.close() };
}
