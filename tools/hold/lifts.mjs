/*
 * The held-press sweep, code check (docs/dev.md "The held-press sweep").
 *
 * Finds every lift handler in the game's code by reading it (the TypeScript parser, no browser), so
 * that each one can be held against tools/hold/lifts.json, where a person has said what kind it is.
 * A lift handler is code that runs when a finger or the mouse button comes up:
 *
 *   thing.on('pointerup' | POINTER_UP | GAMEOBJECT_POINTER_UP | POINTER_UP_OUTSIDE | GAMEOBJECT_UP, ...)
 *   element.addEventListener('pointerup' | 'touchend' | 'mouseup', ...), element.onpointerup = ...
 *   a list of event names that holds one of those (the page overlays stop them all in one loop)
 *
 * `off`, `removeAllListeners`, `emit` and the like are not handlers and are left out. Phaser's drag
 * events (DRAG_END) are left out too: Phaser sends one only to the thing the press began on.
 *
 * A handler is named by where it is, in a way that survives lines moving: the file, the function it
 * is in, what it listens on, the event, and its number among those that share all four.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import ts from 'typescript';

/** Event names that mean "the finger came up", as strings in the code. */
const LIFT_STRINGS = new Set(['pointerup', 'pointerupoutside', 'gameobjectup', 'touchend', 'mouseup']);
/** The same as Phaser's constants (Phaser.Input.Events.X). */
const LIFT_NAMES = new Set(['POINTER_UP', 'POINTER_UP_OUTSIDE', 'GAMEOBJECT_POINTER_UP', 'GAMEOBJECT_UP']);
/** DOM handler properties. */
const LIFT_PROPS = new Set(['onpointerup', 'ontouchend', 'onmouseup']);
/** Calls that start listening. */
const LISTEN = new Set(['on', 'once', 'addListener', 'addEventListener']);
/** Calls that name an event without listening for it. */
const NOT_LISTEN = new Set(['off', 'removeListener', 'removeAllListeners', 'removeEventListener', 'emit', 'listenerCount', 'listeners']);

/** The kinds a handler can be (tools/hold/lifts.json says what each means). */
export const LIFT_KINDS = ['paired', 'drag-end', 'stroke-end', 'scroll-end', 'swallow', 'any-lift'];

/** One line of text for what a handler listens on: call arguments dropped, spaces closed up. */
function subject(node, source) {
  let text = node.getText(source).replace(/\s+/g, ' ');
  // Arguments come and go with a restyle; the chain of names does not.
  for (let last = ''; last !== text; ) {
    last = text;
    text = text.replace(/\([^()]*\)/g, '()');
  }
  return text.length > 70 ? `${text.slice(0, 67)}...` : text;
}

/** The function a node is in: `Class.method`, a function's or a constant's name, or `(top)`. */
function enclosing(node) {
  let fn = '';
  let cls = '';
  for (let p = node.parent; p; p = p.parent) {
    if (!fn) {
      if (ts.isMethodDeclaration(p) || ts.isFunctionDeclaration(p) || ts.isGetAccessorDeclaration(p) || ts.isSetAccessorDeclaration(p)) fn = p.name ? p.name.getText() : '';
      else if (ts.isConstructorDeclaration(p)) fn = 'constructor';
      else if ((ts.isArrowFunction(p) || ts.isFunctionExpression(p)) && p.parent) {
        const holder = p.parent;
        if (ts.isVariableDeclaration(holder) || ts.isPropertyDeclaration(holder) || ts.isPropertyAssignment(holder)) fn = holder.name.getText();
      }
    }
    if (!cls && (ts.isClassDeclaration(p) || ts.isClassExpression(p)) && p.name) cls = p.name.getText();
  }
  return cls ? `${cls}.${fn || '(body)'}` : fn || '(top)';
}

/**
 * The lift handlers in one file's text. `file` is its path from the repository root, with forward slashes.
 * @returns {{file: string, in: string, on: string, event: string, n: number, line: number}[]}
 */
export function scanSource(file, text) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TS);
  const found = [];
  /** `via`: how it listens (Phaser's `on`, the page's `addEventListener`, a list of names, a handler property). */
  const add = (node, on, event, via) => found.push({ file, in: enclosing(node), on, event, n: 0, via, line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1 });
  const visit = (node) => {
    let event = null;
    if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) && LIFT_STRINGS.has(node.text)) event = node.text;
    else if (ts.isPropertyAccessExpression(node) && LIFT_NAMES.has(node.name.text)) event = node.name.text;
    if (event) {
      const parent = node.parent;
      if (ts.isCallExpression(parent) && parent.arguments[0] === node && ts.isPropertyAccessExpression(parent.expression)) {
        const call = parent.expression.name.text;
        if (LISTEN.has(call)) add(node, subject(parent.expression.expression, source), event, call === 'addEventListener' ? 'page' : 'on');
        else if (!NOT_LISTEN.has(call)) add(node, `${subject(parent.expression.expression, source)}.${call}()`, event, 'other');
      } else if (ts.isArrayLiteralExpression(parent)) add(node, '(a list of events)', event, 'page');
      // Anything else that names a lift (a comparison, a variable) is listed, so a person looks at it.
      else if (!ts.isPropertyAccessExpression(parent) || parent.name !== node) add(node, '(named, not listened for)', event, 'other');
      return;
    }
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken && ts.isPropertyAccessExpression(node.left) && LIFT_PROPS.has(node.left.name.text)) {
      add(node, subject(node.left.expression, source), node.left.name.text, 'page');
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  // The number of each among those in the same function, on the same thing, for the same event.
  const seen = new Map();
  for (const f of found) {
    const key = `${f.in}#${f.on}#${f.event}`;
    f.n = (seen.get(key) ?? 0) + 1;
    seen.set(key, f.n);
  }
  return found;
}

/** Every .ts file under `dir` (not declarations), sorted. */
function tsFiles(dir) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, e.name);
    if (e.isDirectory()) out.push(...tsFiles(path));
    else if (e.name.endsWith('.ts') && !e.name.endsWith('.d.ts')) out.push(path);
  }
  return out.sort();
}

/** Every lift handler under `root`/src. */
export function scanLifts(root) {
  return tsFiles(join(root, 'src')).flatMap((path) => scanSource(relative(root, path).split(sep).join('/'), readFileSync(path, 'utf8')));
}

/** How a handler is known in the list: file, function, what it listens on, event, number. */
export const liftKey = (l) => `${l.file}#${l.in}#${l.on}.${l.event}#${l.n}`;

/** What a found handler is attached to: the scene's whole input, a thing in the game, or the page (an element). */
export function liftOn(l) {
  if (l.via === 'page') return 'page';
  return /(^|\.)input$/.test(l.on) ? 'scene' : 'thing';
}

/**
 * What is wrong between the handlers found in the code and the list. Empty when the list is true:
 * every handler found is listed once, every listed one is found, each has a known kind and a reason,
 * and each `any-lift` names its triage entry.
 * @returns {string[]}
 */
export function liftProblems(found, listed) {
  const problems = [];
  const have = new Set(found.map(liftKey));
  const seen = new Set();
  for (const l of listed) {
    const key = liftKey(l);
    if (seen.has(key)) problems.push(`listed twice: ${key}`);
    seen.add(key);
    if (!have.has(key)) problems.push(`listed, but not in the code any more (take it off tools/hold/lifts.json, or name it as it now is): ${key}`);
    if (!LIFT_KINDS.includes(l.kind)) problems.push(`no kind, or one that is not ${LIFT_KINDS.join(', ')}: ${key}`);
    if (!l.reason || l.reason.trim().length < 12) problems.push(`no reason a reader can check: ${key}`);
    if (l.kind === 'any-lift' && !/^t-\d+$/.test(l.triage ?? '')) problems.push(`acts on any lift and names no triage entry (triage: "t-<number>"): ${key}`);
  }
  for (const f of found) if (!seen.has(liftKey(f))) problems.push(`a lift handler that is not on tools/hold/lifts.json (read it, give it a kind and a reason): ${liftKey(f)} (line ${f.line})`);
  return problems;
}
