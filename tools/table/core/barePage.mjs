/*
 * A bare page for a tool that runs in Node with no browser (the dialog part of the table check): a
 * document with nothing in it, and the page's names where a screen's code looks for them. The unit
 * tests have one already (vitest's jsdom); this is the same thing for `npm run table:check`.
 */
import { JSDOM } from 'jsdom';

const NAMES = ['window', 'document', 'navigator', 'Node', 'Element', 'HTMLElement', 'HTMLDialogElement', 'HTMLCanvasElement', 'HTMLButtonElement', 'Event', 'ErrorEvent', 'KeyboardEvent', 'MutationObserver'];

/** Opens the page and puts its names where Node's globals are. Returns a function that takes them away again. */
export function barePage() {
  const { window } = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/', pretendToBeVisual: true });
  // A bare page asks for no less motion and has no media queries.
  window.matchMedia ??= () => ({ matches: false });
  const was = new Map();
  const put = (name, value) => {
    was.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  };
  for (const name of NAMES) put(name, window[name]);
  put('matchMedia', window.matchMedia);
  return () => {
    for (const [name, descriptor] of was) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
    window.close();
  };
}
