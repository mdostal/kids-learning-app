/**
 * Dev/preview-only Interactive Map Editor overlay for LanternHomeScene.
 *
 * Renders a world-locked HTML5 2D canvas + compact floating toolbar above the
 * Phaser canvas so founders/devs can:
 *   - Pick up, drag, resize, flip, hide, or add 3D village trees, signposts,
 *     game medallions, shy critters, and plushie friends in real time; move a
 *     whole prop (art, tap area and the guide's stand together), turn it and
 *     resize it (music toys, lantern posts, kettle...). A flat thing lying on the
 *     snow (the chime footbridge) turns on the ground, about its middle, by the
 *     buttons or by dragging its aim knob; the spin on the screen is a second control.
 *   - Undo and redo every edit; see "what changed" from the baked map, line by
 *     line, and take back any one line.
 *   - Toggle & interactively edit clickable walkable trails (`TRAIL_NODES`,
 *     `TRAIL_EDGES`): add a point on a path, drag points, connect or cut,
 *     delete a point, and trace a drawing into a path (`devMapOps.ts`).
 *   - Show the notes layer: drawn paths and pins kept from baked exports.
 *   - Drop numbered comment pins at exact painting `(x, y)` coordinates.
 *   - Draw freehand world-space annotations that stick across pan & zoom.
 *   - Capture annotated region screencaps (WebGL + overlay composited) and
 *     export JSON, ready-to-paste TypeScript patches, visual HTML reports, or
 *     save directly to `.dev-map-layout.json` via local Vite dev middleware.
 *     An export is baked into the source with `npm run devmap:apply`.
 *
 * Strictly gated by `isDevMapAllowed()` — never loaded for kids in production.
 */

import Phaser from 'phaser';
import {
  clearDevMapPatch,
  countPatchChanges,
  DEFAULT_VILLAGE_TREES,
  edgeKey,
  effectiveTrailGraph,
  emptyDevMapPatch,
  generateHtmlReport,
  generateTypeScriptPatch,
  loadDevMapPatch,
  roundPt,
  saveDevMapPatch,
  splitTrailEdge,
  toggleTrailEdge,
  type DevCommentPin,
  type DevMapPatch,
  type DevStroke,
  type DevTreeEdit,
  type DevTreeKind,
} from '../../core/lantern/devMapEditor';
import { HOME_HOUSES, HOME_MAP, TRAIL_EDGES, TRAIL_NODES, type Pt } from '../../core/lantern/homeMap';
import { findTile, tileAt } from '../../core/lantern/worldMap';
import {
  aimGround,
  clampScale,
  DevMapHistory,
  deleteTrailPoint,
  listPatchChanges,
  nextCustomId,
  normalizeRotation,
  poseOf,
  poseStep,
  propEdit,
  samePose,
  traceStrokeIntoPatch,
  type DevChange,
  type DevChangeKind,
  type DevPose,
} from '../../core/lantern/devMapOps';
import type { PageRect } from '../../core/stayWide';
import { pagePoint, pageRect, pageSize } from '../../ui/stayWide';

export type DevObjectKind = 'tree' | 'sign' | 'game' | 'critter' | 'friend' | 'prop';

/**
 * How a thing is turned and sized: `rotation` spins it on the screen (degrees clockwise), `ground` turns
 * a flat thing on the ground (degrees clockwise seen from above; only things that take it carry it).
 */
export interface DevTurn {
  rotation: number;
  scale: number;
  ground?: number;
}

export interface DevEditableObject {
  readonly id: string;
  readonly kind: DevObjectKind;
  readonly label: string;
  /** Current painting coordinates. */
  pt: Pt;
  /** Turn and size now, for things that can turn or resize. */
  pose?: DevTurn;
  /** Where it stands with no Dev Mode edits (the baked layout): what the change list measures from. */
  home?: DevPose;
  /** Which of spin, resize and turn on the ground it takes (`transform`). */
  can?: { rotate?: boolean; scale?: boolean; ground?: boolean };
  /** One step along its long side, in the thing as drawn: the way the aim knob points. Default: east. */
  readonly axis?: Pt;
  /** Its visual middle on the map now, which it turns about and where its handle is drawn. Default: `pt`. */
  middle?(): Pt;
  /** Approximate hit radius in painting pixels. */
  readonly radius: number;
  hidden?: boolean;
  treeMeta?: { kind: DevTreeKind; h: number; flip?: boolean; added?: boolean };
  /** Move the whole thing (art, touch area and the spot the guide stands at) to a painting point. */
  moveTo(pt: Pt): void;
  /** Turn and resize the whole thing about its middle. */
  transform?(t: DevTurn): void;
  setHidden?(hidden: boolean): void;
  updateTree?(edit: DevTreeEdit): void;
}

export interface DevMapSceneAdapter {
  readonly scene: Phaser.Scene;
  readonly walkBounds: { minX: number; maxX: number; minY: number; maxY: number };
  setEditing(active: boolean): void;
  getObjects(): readonly DevEditableObject[];
  addTree(edit: DevTreeEdit): DevEditableObject | null;
  resetAllToDefaults(): void;
  focusOn(pt: Pt): void;
  syncTilesAt(pt: Pt): void;
}

export interface DevMapOverlayHandle {
  readonly active: boolean;
  setActive(active: boolean): void;
  toggle(): void;
  getPatch(): DevMapPatch;
  destroy(): void;
}

type EditorTool = 'move' | 'paths' | 'comment' | 'draw';

/** Walk points made from drawn paths (and Dev Mode's own): they may be deleted. Named junctions may not. */
const WAYPOINT_ID = /^(s\d+p\d+|x\d+n\d+|custom\d+)$/;

/** The baked notes layer (content/devmap/notes.json). */
interface DevNotes {
  strokes: DevStroke[];
  comments: DevCommentPin[];
}

/** An editable thing as the test hook shows it: `middle` is its visual middle on the map now. */
export interface DevObjectView {
  id: string;
  kind: DevObjectKind;
  pt: Pt;
  middle: Pt;
  pose?: DevTurn;
  hidden: boolean;
}

/** What Playwright and the console can read and do in Dev Mode (only where Dev Mode is allowed). */
export interface DevMapTestHook {
  readonly active: boolean;
  patch(): DevMapPatch;
  object(id: string): DevObjectView | null;
  /** Every editable thing, as `object` gives it. */
  objects(): DevObjectView[];
  /** Where a thing's aim knob is on the map (painting px), if it turns on the ground. */
  aimKnob(id: string): Pt | null;
  /** Where a painting point is on the page (CSS px), to tap or drag it. */
  screenOf(pt: Pt): Pt;
  focus(pt: Pt): void;
  changes(): string[];
}

const DRAW_COLORS = ['#ff5a5f', '#ffbe0b', '#00e5ff', '#38e54d', '#ffffff'] as const;

const KIND_BADGE: Record<DevObjectKind, { color: string; tag: string }> = {
  tree: { color: '#58d68d', tag: '🌲 Tree' },
  sign: { color: '#f5b041', tag: '🪧 Sign' },
  game: { color: '#5dade2', tag: '🎮 Game' },
  critter: { color: '#ec7063', tag: '🐾 Critter' },
  friend: { color: '#bb8fce', tag: '🧸 Friend' },
  prop: { color: '#ff9ff3', tag: '⛺ Prop' },
};

function tileLabelFor(pt: Pt): string {
  const cell = tileAt(pt);
  return findTile(cell.col, cell.row)?.id ?? `c${cell.col}r${cell.row}`;
}

function downloadBlob(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function downloadDataUrl(filename: string, dataUrl: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function attachDevMapOverlay(
  adapter: DevMapSceneAdapter,
  opts: { initialPatch?: DevMapPatch; onActiveChange?: (active: boolean) => void } = {},
): DevMapOverlayHandle {
  const { scene } = adapter;
  let patch: DevMapPatch = opts.initialPatch ?? loadDevMapPatch();
  let active = false;
  let tool: EditorTool = 'move';
  let showPaths = true;
  let showNotes = false;
  let showChanges = false;
  let notes: DevNotes | null = null;
  const history = new DevMapHistory();
  let dragBefore: DevMapPatch | null = null;
  let drawColor: string = DRAW_COLORS[0];
  const drawWidth = 6;

  let selectedObjId: string | null = null;
  let hoveredObjId: string | null = null;
  let selectedNodeId: string | null = null;
  let hoveredNodeId: string | null = null;
  let hoveredEdge: { a: string; b: string; pt: Pt } | null = null;
  let linkFromNodeId: string | null = null;
  let cursorPaintingPt: Pt = { x: 765, y: 500 };

  let dragMode: 'none' | 'pan' | 'object' | 'node' | 'draw' | 'aim' = 'none';
  let dragObj: DevEditableObject | null = null;
  let dragNodeId: string | null = null;
  let dragOffset: Pt = { x: 0, y: 0 };
  let panLastClient: Pt = { x: 0, y: 0 };
  let activeStroke: DevStroke | null = null;
  let zoomLevel = 1;
  let customCounter = (() => {
    let maxN = 0;
    for (const id of Object.keys(patch.trailNodes)) {
      const m = id.match(/^custom(\d+)$/);
      if (m) maxN = Math.max(maxN, Number(m[1]));
    }
    return maxN + 1;
  })();
  let rafId = 0;
  let destroyed = false;

  // ── Root container ──────────────────────────────────────────────────────────
  const root = document.createElement('div');
  root.id = 'ramble-dev-map-root';
  root.style.cssText =
    'position:fixed;inset:0;z-index:9500;pointer-events:none;display:none;font-family:system-ui,-apple-system,sans-serif;user-select:none;';

  // Interactive world-synced 2D overlay canvas
  const overlayCanvas = document.createElement('canvas');
  overlayCanvas.id = 'ramble-dev-map-canvas';
  overlayCanvas.style.cssText = 'position:fixed;pointer-events:auto;touch-action:none;cursor:grab;';
  root.appendChild(overlayCanvas);
  const ctx = overlayCanvas.getContext('2d')!;

  // ── Top Toolbar: grouped tools, icon + short label ──────────────────────────
  const toolbar = document.createElement('div');
  toolbar.id = 'ramble-dev-map-toolbar';
  toolbar.style.cssText = [
    'position:fixed;top:8px;left:0;right:0;margin:0 auto;width:fit-content;pointer-events:auto;',
    'display:flex;flex-wrap:wrap;align-items:stretch;justify-content:center;gap:6px;',
    'padding:6px 8px;border-radius:16px;max-width:calc(calc(100 * var(--vw)) - 16px);',
    'background:rgba(18,27,48,0.96);border:2px solid rgba(245,207,122,0.85);',
    'box-shadow:0 10px 28px rgba(8,14,28,0.48);backdrop-filter:blur(8px);color:#fff9ed;',
  ].join('');
  root.appendChild(toolbar);

  const isolateDom = (el: HTMLElement): void => {
    for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'wheel']) {
      el.addEventListener(ev, (e) => e.stopPropagation());
    }
  };
  isolateDom(toolbar);

  const btnStyle = (highlighted = false, danger = false, disabled = false): string =>
    [
      'appearance:none;display:inline-flex;align-items:center;gap:4px;border-radius:9px;padding:4px 8px;',
      'font-size:12px;font-weight:700;line-height:1.2;cursor:pointer;white-space:nowrap;',
      'transition:transform 0.08s ease,background 0.12s ease;',
      disabled ? 'opacity:0.42;cursor:default;' : '',
      danger
        ? 'background:#7f2532;color:#fff;border:1.5px solid #ff7b8a;'
        : highlighted
          ? 'background:#f5cf7a;color:#1b2845;border:1.5px solid #fff3cf;'
          : 'background:#24385e;color:#f4f8ff;border:1.5px solid #446094;',
    ].join('');

  /** A button: an icon and a short word, with the longer help as its tooltip. */
  const makeBtn = (label: string, title: string, onClick: () => void, id?: string): HTMLButtonElement => {
    const b = document.createElement('button');
    b.type = 'button';
    if (id) b.id = id;
    b.textContent = label;
    b.title = title;
    b.setAttribute('aria-label', title);
    b.style.cssText = btnStyle(false);
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      if (b.dataset.disabled === '1') return;
      onClick();
    });
    return b;
  };

  const setBtn = (b: HTMLButtonElement, on: boolean, opts: { danger?: boolean; disabled?: boolean } = {}): void => {
    b.style.cssText = btnStyle(on, opts.danger, opts.disabled);
    b.dataset.disabled = opts.disabled ? '1' : '0';
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  };

  const sep = (): HTMLSpanElement => {
    const s = document.createElement('span');
    s.style.cssText = 'width:1px;align-self:stretch;background:rgba(245,207,122,0.28);margin:0 1px;';
    return s;
  };

  /** A captioned group of buttons on the toolbar. */
  const group = (caption: string, ...els: HTMLElement[]): HTMLDivElement => {
    const g = document.createElement('div');
    g.style.cssText = 'display:flex;flex-direction:column;gap:2px;padding:2px 4px;border-radius:11px;background:rgba(36,56,94,0.35);';
    const cap = document.createElement('div');
    cap.textContent = caption;
    cap.style.cssText = 'font-size:9.5px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;color:#f5cf7a;opacity:0.8;padding-left:3px;';
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;align-items:center;gap:4px;';
    row.append(...els);
    g.append(cap, row);
    return g;
  };

  const btnMove = makeBtn('✋ Move', 'Move, turn and resize things: trees, signs, games, critters, friends, props (1)', () => setTool('move'), 'dev-tool-move');
  const btnEditPaths = makeBtn('🛤 Paths', 'Edit walk paths: drag points, tap a line to add a point, tap two points to connect or cut, delete points, trace a drawing (2)', () => setTool('paths'), 'dev-tool-paths');
  const btnComment = makeBtn('📍 Pin', 'Pin a numbered note on the map (3)', () => setTool('comment'), 'dev-tool-comment');
  const btnDraw = makeBtn('🖍 Draw', 'Draw on the map; a drawing can be traced into a path (4)', () => setTool('draw'), 'dev-tool-draw');

  const btnAddSpruce = makeBtn('🌲 Spruce', 'Add a snowy spruce in the middle of the view', () => spawnTree('spruce'), 'dev-add-spruce');
  const btnAddFir = makeBtn('🎄 Fir', 'Add a snowy fir in the middle of the view', () => spawnTree('fir'), 'dev-add-fir');

  const btnPathsVis = makeBtn('👁 Trails', 'Show or hide the walk paths and house boxes', () => {
    showPaths = !showPaths;
    refreshToolbar();
  }, 'dev-toggle-paths');
  const btnNotes = makeBtn('🗒 Notes', 'Show or hide the notes layer: drawn paths and pins from earlier exports (content/devmap/notes.json)', () => {
    showNotes = !showNotes;
    if (showNotes) void loadNotes();
    refreshToolbar();
  }, 'dev-toggle-notes');
  const btnZoomOut = makeBtn('−', 'Zoom out', () => setZoom(zoomLevel - 0.15), 'dev-zoom-out');
  const zoomLabel = document.createElement('span');
  zoomLabel.style.cssText = 'font-size:11.5px;font-weight:700;min-width:36px;text-align:center;color:#f5cf7a;';
  zoomLabel.textContent = '100%';
  const btnZoomIn = makeBtn('+', 'Zoom in', () => setZoom(zoomLevel + 0.15), 'dev-zoom-in');
  const btnHome = makeBtn('⌂', 'Back to the plaza', () => {
    adapter.focusOn({ x: 765, y: 500 });
    adapter.syncTilesAt({ x: 765, y: 500 });
  }, 'dev-plaza');
  const btnSnap = makeBtn('📸', 'Screencap this view with the drawings on it', () => captureRegionSnap(), 'dev-tool-snap');

  const btnUndo = makeBtn('↶ Undo', 'Undo (Ctrl+Z)', () => undo(), 'dev-undo');
  const btnRedo = makeBtn('↷ Redo', 'Redo (Ctrl+Shift+Z)', () => redo(), 'dev-redo');
  const btnChanges = makeBtn('📝 Changes', 'What changed from the baked map: tap a line to look, ↺ to undo just that', () => {
    showChanges = !showChanges;
    refreshToolbar();
  }, 'dev-changes');

  const btnSave = makeBtn('💾 Save', 'Save now (edits also save as you go) and, on npm run dev, write .dev-map-layout.json', () => saveNow(), 'dev-save');
  const btnExport = makeBtn('📦 Export', 'Export for npm run devmap:apply, copy, or download a report', () => openExportModal(), 'dev-tool-export');
  const btnReset = makeBtn('↺ Reset', 'Throw away every Dev Mode edit, pin, drawing and snap', () => {
    if (!window.confirm('Reset all Dev Map edits, pins, drawings, and snaps?')) return;
    clearDevMapPatch();
    patch = emptyDevMapPatch();
    history.clear();
    selectedObjId = null;
    selectedNodeId = null;
    linkFromNodeId = null;
    adapter.resetAllToDefaults();
    refreshToolbar();
    showToast('Reset to the baked map');
  }, 'dev-tool-reset');
  const btnSoundAudit = makeBtn(
    '🔊',
    'Open Sound Audit & Phoneme Recording Studio (?soundAudit=1)',
    () => {
      const url = new URL(window.location.href);
      url.searchParams.set('soundAudit', '1');
      window.location.assign(`${url.pathname}${url.search}`);
    },
    'dev-tool-sound-audit',
  );
  const btnVoiceStudio = makeBtn(
    '🎙',
    'Open the Voice Studio: record every spoken line (?voiceStudio=1)',
    () => {
      const url = new URL(window.location.href);
      url.searchParams.set('voiceStudio', '1');
      window.location.assign(`${url.pathname}${url.search}`);
    },
    'dev-tool-voice-studio',
  );
  const btnDone = makeBtn('✕ Done', 'Leave Dev Mode (Shift+D)', () => setActive(false), 'dev-tool-done');

  toolbar.append(
    group('Tools', btnMove, btnEditPaths, btnComment, btnDraw),
    group('Add', btnAddSpruce, btnAddFir),
    group('View', btnPathsVis, btnNotes, btnZoomOut, zoomLabel, btnZoomIn, btnHome, btnSnap),
    group('Edit', btnUndo, btnRedo, btnChanges),
    group('Keep', btnSave, btnExport, btnReset),
    group('Studios', btnSoundAudit, btnVoiceStudio),
    btnDone,
  );

  // ── "What changed" panel ─────────────────────────────────────────────────────
  const changesPanel = document.createElement('div');
  changesPanel.id = 'ramble-dev-map-changes';
  changesPanel.style.cssText = [
    'position:fixed;top:124px;right:10px;width:300px;max-height:calc(calc(100 * var(--vh)) - 220px);overflow:auto;display:none;',
    'pointer-events:auto;padding:10px;border-radius:14px;background:rgba(18,27,48,0.96);',
    'border:1.5px solid rgba(245,207,122,0.7);box-shadow:0 10px 24px rgba(8,14,28,0.45);color:#eaf4ff;font-size:12px;',
  ].join('');
  root.appendChild(changesPanel);
  isolateDom(changesPanel);

  // ── Secondary Sub-Bar (Draw palette / Tree inspector / Live coords) ─────────
  const subbar = document.createElement('div');
  subbar.id = 'ramble-dev-map-subbar';
  subbar.style.cssText = [
    'position:fixed;bottom:14px;left:50%;transform:translateX(-50%);pointer-events:auto;',
    'display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:7px 14px;border-radius:14px;',
    'background:rgba(18,28,48,0.94);border:1.5px solid rgba(138,216,255,0.58);',
    'box-shadow:0 8px 22px rgba(8,14,28,0.45);color:#eaf4ff;font-size:12.5px;max-width:calc(calc(100 * var(--vw)) - 28px);',
  ].join('');
  root.appendChild(subbar);
  isolateDom(subbar);

  const coordBadge = document.createElement('span');
  coordBadge.style.cssText = 'font-family:ui-monospace,SFMono-Regular,monospace;color:#8ad8ff;font-weight:700;';
  coordBadge.textContent = 'c0r0 · (765, 500)';

  const contextArea = document.createElement('div');
  contextArea.style.cssText = 'display:flex;align-items:center;gap:6px;flex-wrap:wrap;';
  subbar.append(coordBadge, sep(), contextArea);

  // ── Toast Banner ────────────────────────────────────────────────────────────
  const toast = document.createElement('div');
  toast.style.cssText = [
    'position:fixed;top:90px;left:50%;transform:translateX(-50%);pointer-events:none;z-index:9650;',
    'padding:7px 15px;border-radius:999px;background:rgba(20,34,62,0.96);color:#f6d37b;',
    'border:1.5px solid #f6d37b;font-size:12.5px;font-weight:700;opacity:0;transition:opacity 0.18s ease;',
  ].join('');
  root.appendChild(toast);
  let toastTimer = 0;
  const showToast = (msg: string): void => {
    toast.textContent = msg;
    toast.style.opacity = '1';
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toast.style.opacity = '0';
    }, 2200);
  };

  // ── Comment Popover ─────────────────────────────────────────────────────────
  const commentPop = document.createElement('div');
  commentPop.style.cssText = [
    'position:fixed;display:none;pointer-events:auto;z-index:9600;width:270px;',
    'padding:12px;border-radius:14px;background:#16223b;border:2px solid #ff9f43;',
    'box-shadow:0 12px 30px rgba(0,0,0,0.5);color:#fff9ed;',
  ].join('');
  root.appendChild(commentPop);

  const closeCommentPop = (): void => {
    commentPop.style.display = 'none';
    commentPop.innerHTML = '';
  };

  const openCommentPop = (clientX: number, clientY: number, existing?: DevCommentPin, pt?: Pt): void => {
    commentPop.innerHTML = '';
    const left = Math.max(12, Math.min(pageSize().width - 284, clientX + 12));
    const top = Math.max(68, Math.min(pageSize().height - 190, clientY - 24));
    commentPop.style.left = `${left}px`;
    commentPop.style.top = `${top}px`;
    commentPop.style.display = 'block';

    const before = snapshot();
    const targetPt = existing ? { x: existing.x, y: existing.y } : roundPt(pt ?? cursorPaintingPt);
    const tile = existing ? existing.tile : tileLabelFor(targetPt);

    const head = document.createElement('div');
    head.style.cssText = 'font-size:12px;font-weight:700;color:#ffbe76;margin-bottom:6px;';
    head.textContent = existing
      ? `💬 Pin #${existing.number} · ${tile} (${Math.round(targetPt.x)}, ${Math.round(targetPt.y)})`
      : `💬 New Pin #${patch.comments.length + 1} · ${tile} (${targetPt.x}, ${targetPt.y})`;

    const input = document.createElement('textarea');
    input.rows = 3;
    input.placeholder = 'e.g. Move tree left of Sled Hill, widen path...';
    input.value = existing?.text ?? '';
    input.style.cssText =
      'width:100%;box-sizing:border-box;border-radius:8px;border:1px solid #446094;background:#0d1526;color:#fff;padding:7px;font-size:13px;resize:vertical;';

    const row = document.createElement('div');
    row.style.cssText = 'display:flex;justify-content:flex-end;gap:6px;margin-top:8px;';

    if (existing) {
      const del = makeBtn('🗑 Delete', 'Delete comment pin', () => {
        patch.comments = patch.comments.filter((c) => c.id !== existing.id);
        patch.comments.forEach((c, idx) => {
          c.number = idx + 1;
        });
        commit(before);
        closeCommentPop();
        showToast('Comment removed');
      });
      del.style.cssText = btnStyle(false, true);
      row.appendChild(del);
    }

    const cancel = makeBtn('Cancel', 'Cancel', () => closeCommentPop());
    const save = makeBtn('Save Pin', 'Save comment pin', () => {
      const text = input.value.trim();
      if (!text) {
        closeCommentPop();
        return;
      }
      if (existing) {
        existing.text = text;
      } else {
        patch.comments.push({
          id: `pin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          number: patch.comments.length + 1,
          x: targetPt.x,
          y: targetPt.y,
          tile,
          text,
          createdAt: new Date().toISOString(),
        });
      }
      commit(before);
      closeCommentPop();
      showToast(existing ? `Updated pin #${existing.number}` : `Pinned #${patch.comments.length}`);
    });
    save.style.cssText = btnStyle(true);
    row.append(cancel, save);

    commentPop.append(head, input, row);
    setTimeout(() => input.focus(), 10);
  };

  // ── Export Modal ────────────────────────────────────────────────────────────
  const modalBackdrop = document.createElement('div');
  modalBackdrop.style.cssText = [
    'position:fixed;inset:0;display:none;pointer-events:auto;z-index:9700;',
    'background:rgba(8,14,28,0.72);align-items:center;justify-content:center;padding:18px;',
  ].join('');
  root.appendChild(modalBackdrop);

  const openExportModal = (): void => {
    modalBackdrop.innerHTML = '';
    modalBackdrop.id = 'ramble-dev-map-export';
    modalBackdrop.style.display = 'flex';
    const counts = countPatchChanges(patch);
    const tsCode = generateTypeScriptPatch(patch);
    const jsonCode = JSON.stringify(patch, null, 2);

    const card = document.createElement('div');
    card.style.cssText = [
      'width:min(820px,calc(96 * var(--vw)));max-height:calc(86 * var(--vh));overflow:auto;padding:20px;border-radius:18px;',
      'background:#152036;border:2px solid #f5cf7a;color:#f4f8ff;box-shadow:0 18px 46px rgba(0,0,0,0.6);',
    ].join('');

    const header = document.createElement('div');
    header.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px;';
    header.innerHTML = `<div style="font-size:18px;font-weight:800;color:#f5cf7a;">📦 Dev Map Patch &amp; Visual Report</div>`;
    const closeBtn = makeBtn('✕ Close', 'Close export modal', () => {
      modalBackdrop.style.display = 'none';
    });
    header.appendChild(closeBtn);

    const summary = document.createElement('div');
    summary.style.cssText = 'font-size:13px;color:#b7cbe8;margin-bottom:14px;';
    summary.textContent = `Objects: ${counts.objects} · Paths: ${counts.paths} · Comments: ${counts.comments} · Drawings: ${counts.strokes} · Screencaps: ${counts.snaps}`;
    const howTo = document.createElement('div');
    howTo.style.cssText = 'font-size:12.5px;color:#d8ecff;margin:-6px 0 14px;';
    howTo.textContent = 'To bake it into the game: download the export, then run  npm run devmap:apply -- <file>.json  (trees, signs, games, props, paths; drawn paths become walk paths).';

    const actions = document.createElement('div');
    actions.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px;';

    const copyTs = makeBtn('📋 Copy TS Patch', 'Copy TypeScript coordinate patch', async () => {
      try {
        await navigator.clipboard.writeText(tsCode);
        showToast('Copied TypeScript patch to clipboard');
      } catch {
        showToast('Clipboard unavailable — use Download');
      }
    });


    const copyJson = makeBtn('📋 Copy JSON', 'Copy full JSON layout patch', async () => {
      try {
        await navigator.clipboard.writeText(jsonCode);
        showToast('Copied JSON patch to clipboard');
      } catch {
        showToast('Clipboard unavailable — use Download');
      }
    });

    const dlHtml = makeBtn('⬇ HTML Report', 'Download self-contained visual HTML report with screencaps', () => {
      downloadBlob(`ramble-hollow-map-report-${Date.now()}.html`, generateHtmlReport(patch), 'text/html');
      showToast('Downloaded HTML report');
    });

    const dlJson = makeBtn('⬇ Export for devmap:apply', 'Download the export: npm run devmap:apply -- <file> bakes it into the source', () => {
      downloadBlob(`ramble-hollow-map-export-${new Date().toISOString().slice(0, 10)}.json`, jsonCode, 'application/json');
      showToast('Downloaded export');
    }, 'dev-export-download');
    dlJson.style.cssText = btnStyle(true);

    const saveDisk = makeBtn('💾 Save to Repo (.dev-map-layout.json)', 'Save directly to disk via local Vite dev server', () => {
      if (import.meta.hot) {
        import.meta.hot.send('ramble:save-dev-map', patch);
        showToast('Saved to .dev-map-layout.json on disk!');
      } else {
        downloadBlob(`ramble-hollow-map-patch-${Date.now()}.json`, jsonCode, 'application/json');
        showToast('Downloaded patch JSON (disk save runs on local `npm run dev`)');
      }
    });

    actions.append(dlJson, copyJson, copyTs, dlHtml, saveDisk);

    const pre = document.createElement('pre');
    pre.id = 'dev-export-code';
    pre.style.cssText =
      'background:#0c1322;border:1px solid #304770;border-radius:10px;padding:12px;font-size:12px;overflow:auto;max-height:240px;color:#d8ecff;margin:0 0 14px;';
    pre.textContent = tsCode;

    card.append(header, summary, howTo, actions, pre);

    if (patch.snaps.length > 0) {
      const snapTitle = document.createElement('div');
      snapTitle.style.cssText = 'font-size:14px;font-weight:700;color:#8ad8ff;margin-bottom:8px;';
      snapTitle.textContent = `📸 Captured Region Screencaps (${patch.snaps.length})`;
      const grid = document.createElement('div');
      grid.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px;';
      for (const s of patch.snaps) {
        const fig = document.createElement('div');
        fig.style.cssText = 'background:#1d2c4a;border:1px solid #3a5482;border-radius:10px;overflow:hidden;';
        const img = document.createElement('img');
        img.src = s.dataUrl;
        img.alt = s.label;
        img.style.cssText = 'width:100%;display:block;cursor:pointer;';
        img.title = 'Click to download PNG';
        img.addEventListener('click', () => downloadDataUrl(`${s.id}.png`, s.dataUrl));
        const cap = document.createElement('div');
        cap.style.cssText = 'padding:6px 8px;font-size:11.5px;color:#d6e4fa;display:flex;justify-content:space-between;align-items:center;';
        cap.innerHTML = `<span>${s.label} (${s.tile})</span>`;
        const delSnap = makeBtn('✕', 'Delete snap', () => {
          patch.snaps = patch.snaps.filter((x) => x.id !== s.id);
          persist();
          openExportModal();
        });
        delSnap.style.cssText = 'background:#642230;color:#fff;border:none;border-radius:6px;padding:2px 6px;cursor:pointer;font-size:11px;';
        cap.appendChild(delSnap);
        fig.append(img, cap);
        grid.appendChild(fig);
      }
      card.append(snapTitle, grid);
    }

    modalBackdrop.appendChild(card);
    modalBackdrop.onclick = (e) => {
      if (e.target === modalBackdrop) modalBackdrop.style.display = 'none';
    };
  };

  document.body.appendChild(root);

  // ── Coordinate Conversions (Exact across any zoom/aspect/DPR) ───────────────
  const getCanvasRect = (): PageRect => pageRect(scene.game.canvas);

  const paintingToOverlay = (pt: Pt, rect: PageRect): Pt => {
    const cam = scene.cameras.main;
    const v = cam.worldView;
    const wx = pt.x * HOME_MAP.scale;
    const wy = pt.y * HOME_MAP.scale;
    if (v.width <= 0 || v.height <= 0) return { x: 0, y: 0 };
    return {
      x: ((wx - v.x) / v.width) * rect.width,
      y: ((wy - v.y) / v.height) * rect.height,
    };
  };

  const clientToPainting = (clientX: number, clientY: number): Pt => {
    const rect = getCanvasRect();
    const cam = scene.cameras.main;
    const v = cam.worldView;
    const nx = rect.width > 0 ? (clientX - rect.left) / rect.width : 0.5;
    const ny = rect.height > 0 ? (clientY - rect.top) / rect.height : 0.5;
    const wx = v.x + nx * v.width;
    const wy = v.y + ny * v.height;
    return { x: wx / HOME_MAP.scale, y: wy / HOME_MAP.scale };
  };

  const cameraCenterPainting = (): Pt => {
    const v = scene.cameras.main.worldView;
    return roundPt({
      x: (v.x + v.width / 2) / HOME_MAP.scale,
      y: (v.y + v.height / 2) / HOME_MAP.scale,
    });
  };

  // ── State Helpers ───────────────────────────────────────────────────────────
  const persist = (): void => {
    saveDevMapPatch(patch);
    refreshToolbar();
  };

  /** The patch as undo keeps it (screencaps stay out of the history). */
  const snapshot = (): DevMapPatch => JSON.parse(JSON.stringify({ ...patch, snaps: [] })) as DevMapPatch;
  const sameAs = (before: DevMapPatch): boolean =>
    JSON.stringify({ ...before, snaps: [], updatedAt: '' }) === JSON.stringify({ ...patch, snaps: [], updatedAt: '' });

  /** Finish a change that started at `before`: one undo step if anything changed, then save. */
  const commit = (before: DevMapPatch): void => {
    if (!sameAs(before)) history.record(before);
    persist();
  };

  /** Make a change as one undo step. */
  const change = (fn: () => void): void => {
    const before = snapshot();
    fn();
    commit(before);
  };

  const changeKindOf = (o: DevEditableObject): DevChangeKind => o.kind;

  const recordFor = (kind: DevObjectKind): Record<string, Pt> | null =>
    kind === 'sign' ? patch.signs : kind === 'game' ? patch.games : kind === 'critter' ? patch.critters : kind === 'friend' ? patch.friends : null;

  /** Forget an edit that puts a thing back exactly where the baked map has it: no change to list or export. */
  const dropIfHome = (o: DevEditableObject): void => {
    if (o.kind === 'tree') {
      const e = patch.trees[o.id];
      if (!e) return;
      const base = DEFAULT_VILLAGE_TREES.find((t) => t.id === o.id);
      if (!base) {
        if (e.hidden) delete patch.trees[o.id];
        return;
      }
      if (!e.hidden && Math.round(e.x) === base.x && Math.round(e.y) === base.y && e.kind === base.kind && Math.round(e.h) === base.h && Boolean(e.flip) === Boolean(base.flip)) {
        delete patch.trees[o.id];
      }
      return;
    }
    if (!o.home) return;
    if (o.kind === 'prop') {
      const e = patch.props[o.id];
      if (e && samePose(e, o.home)) delete patch.props[o.id];
      return;
    }
    const rec = recordFor(o.kind);
    const e = rec?.[o.id];
    if (rec && e && Math.round(e.x) === Math.round(o.home.x) && Math.round(e.y) === Math.round(o.home.y)) delete rec[o.id];
  };

  /** Put every thing on the map where the patch (or else the baked map) has it: after undo, redo or a reverted line. */
  const syncObjectsToPatch = (): void => {
    for (const o of adapter.getObjects()) {
      if (o.kind === 'tree') {
        const e = patch.trees[o.id];
        const base = DEFAULT_VILLAGE_TREES.find((t) => t.id === o.id);
        const def: DevTreeEdit | null = e ?? (base ? { id: base.id, x: base.x, y: base.y, kind: base.kind, h: base.h, flip: base.flip } : null);
        if (!def) {
          // A tree added in Dev Mode, then undone.
          o.hidden = true;
          o.setHidden?.(true);
          continue;
        }
        o.pt = { x: def.x, y: def.y };
        if (o.treeMeta) Object.assign(o.treeMeta, { kind: def.kind, h: def.h, flip: def.flip });
        o.updateTree?.(def);
        o.hidden = Boolean(def.hidden);
        o.setHidden?.(o.hidden);
        continue;
      }
      if (o.kind === 'prop') {
        const e = patch.props[o.id];
        const pose = e ? poseOf(e) : o.home;
        if (!pose) continue;
        o.pt = { x: pose.x, y: pose.y };
        o.moveTo(o.pt);
        if (o.transform) {
          const t = turnOf(o, pose);
          o.transform(t);
          o.pose = t;
        }
        continue;
      }
      const p = recordFor(o.kind)?.[o.id] ?? o.home;
      if (!p) continue;
      o.pt = { x: p.x, y: p.y };
      o.moveTo(o.pt);
    }
  };

  const undo = (): void => {
    const prev = history.undo(patch);
    if (!prev) return;
    patch = prev;
    syncObjectsToPatch();
    persist();
    showToast('Undone');
  };

  const redo = (): void => {
    const next = history.redo(patch);
    if (!next) return;
    patch = next;
    syncObjectsToPatch();
    persist();
    showToast('Redone');
  };

  /** Take back one line of the "what changed" list. */
  const revertChange = (c: DevChange): void =>
    change(() => {
      switch (c.kind) {
        case 'tree':
          delete patch.trees[c.id];
          break;
        case 'sign':
          delete patch.signs[c.id];
          break;
        case 'game':
          delete patch.games[c.id];
          break;
        case 'critter':
          delete patch.critters[c.id];
          break;
        case 'friend':
          delete patch.friends[c.id];
          break;
        case 'prop':
          delete patch.props[c.id];
          break;
        case 'point':
          delete patch.trailNodes[c.id];
          patch.removedNodes = patch.removedNodes.filter((n) => n !== c.id);
          if (!Object.hasOwn(TRAIL_NODES, c.id)) patch.addedEdges = patch.addedEdges.filter(([a, b]) => a !== c.id && b !== c.id);
          break;
        case 'edge':
          patch.addedEdges = patch.addedEdges.filter(([a, b]) => edgeKey(a, b) !== c.id);
          patch.removedEdges = patch.removedEdges.filter(([a, b]) => edgeKey(a, b) !== c.id);
          break;
        case 'note':
          patch.strokes = patch.strokes.filter((s) => s.id !== c.id);
          patch.comments = patch.comments.filter((p) => p.id !== c.id);
          patch.comments.forEach((p, i) => (p.number = i + 1));
          break;
      }
      syncObjectsToPatch();
    });

  /** The notes layer: drawn paths and pins kept from baked exports (loaded the first time it is shown). */
  const loadNotes = async (): Promise<void> => {
    if (notes) return;
    try {
      const mod = (await import('../../../content/devmap/notes.json')) as { default: DevNotes };
      notes = { strokes: mod.default.strokes ?? [], comments: mod.default.comments ?? [] };
    } catch {
      notes = { strokes: [], comments: [] };
    }
  };

  const saveNow = (): void => {
    saveDevMapPatch(patch);
    if (import.meta.hot) {
      import.meta.hot.send('ramble:save-dev-map', patch);
      showToast('Saved (and written to .dev-map-layout.json)');
    } else {
      showToast('Saved in this browser · use Export to hand it over');
    }
  };

  const selectedObject = (): DevEditableObject | null =>
    (selectedObjId ? adapter.getObjects().find((o) => o.id === selectedObjId && !o.hidden) : null) ?? null;

  /** A full pose as the thing's own turn: the ground turn only for a thing that takes one. */
  const turnOf = (o: DevEditableObject, pose: DevTurn): DevTurn =>
    o.can?.ground ? { rotation: pose.rotation, scale: pose.scale, ground: pose.ground ?? 0 } : { rotation: pose.rotation, scale: pose.scale };

  /** A thing's visual middle on the map: what it turns about, and where its handle is drawn and grabbed. */
  const midOf = (o: DevEditableObject): Pt => o.middle?.() ?? o.pt;

  /** Keep a prop's place, turn and size in the patch (and forget it when it is back home). */
  const recordPose = (o: DevEditableObject): void => {
    const pose = o.pose ?? { rotation: 0, scale: 1 };
    patch.props[o.id] = propEdit({ x: o.pt.x, y: o.pt.y, rotation: pose.rotation, scale: pose.scale, ground: pose.ground });
    dropIfHome(o);
  };

  /** Spin the selected thing on the screen by `delta` degrees, or upright (null). */
  const turnSelected = (delta: number | null): void => {
    const o = selectedObject();
    if (!o || o.kind !== 'prop' || !o.transform || !o.can?.rotate) return;
    const pose = o.pose ?? { rotation: 0, scale: 1 };
    const t = turnOf(o, { ...pose, rotation: delta === null ? 0 : normalizeRotation(pose.rotation + delta) });
    change(() => {
      o.transform!(t);
      o.pose = t;
      recordPose(o);
    });
  };

  /** Turn the selected flat thing on the ground by `delta` degrees, or back to how it was drawn (null). */
  const groundSelected = (delta: number | null): void => {
    const o = selectedObject();
    if (!o || o.kind !== 'prop' || !o.transform || !o.can?.ground) return;
    const pose = o.pose ?? { rotation: 0, scale: 1 };
    const t = turnOf(o, { ...pose, ground: delta === null ? 0 : normalizeRotation((pose.ground ?? 0) + delta) });
    change(() => {
      o.transform!(t);
      o.pose = t;
      recordPose(o);
    });
  };

  /** The turn a key makes: on the ground for a flat thing, on the screen for the rest. */
  const mainTurn = (delta: number): void => (selectedObject()?.can?.ground ? groundSelected(delta) : turnSelected(delta));

  /** How far past a thing's hit radius its aim knob sits (painting px), and how near a tap must be to grab it (CSS px). */
  const AIM_REACH = 30;
  const AIM_GRAB = 18;

  /** A point `deg` round the ground circle the aim knob rides (the thing's own ground turn when left out). */
  const aimPoint = (o: DevEditableObject, deg?: number): Pt => {
    const pose = o.pose ?? { rotation: 0, scale: 1 };
    const axis = o.axis ?? { x: 1, y: 0 };
    const len = (o.radius + AIM_REACH) / Math.hypot(axis.x, axis.y);
    const step = poseStep({ x: axis.x * len, y: axis.y * len }, { rotation: pose.rotation, scale: 1, ground: deg ?? pose.ground ?? 0 });
    const mid = midOf(o);
    return { x: mid.x + step.x, y: mid.y + step.y };
  };

  /** Where a thing's aim knob is on the map: out past its end, the way its long side points on the ground. */
  const aimKnobOf = (o: DevEditableObject | null): Pt | null => (o && !o.hidden && o.kind === 'prop' && o.can?.ground && o.transform ? aimPoint(o) : null);

  /** Dragging the aim knob: the thing's long side follows the pointer round the ground (Shift: 15° steps). */
  const aimAt = (o: DevEditableObject, pt: Pt, coarse: boolean): void => {
    const pose = o.pose ?? { rotation: 0, scale: 1 };
    const ground = aimGround(midOf(o), pt, o.axis ?? { x: 1, y: 0 }, pose.rotation, coarse ? 15 : 1);
    if (ground === (pose.ground ?? 0)) return;
    const t = turnOf(o, { ...pose, ground });
    o.transform!(t);
    o.pose = t;
    const readout = document.getElementById('dev-ground-angle');
    if (readout) readout.textContent = `${ground}°`;
  };

  /** Resize the selected thing by `factor`, or back to its drawn size (null). Trees grow by height. */
  const sizeSelected = (factor: number | null): void => {
    const o = selectedObject();
    if (!o) return;
    if (o.kind === 'tree' && o.treeMeta && o.updateTree) {
      const meta = o.treeMeta;
      const base = DEFAULT_VILLAGE_TREES.find((t) => t.id === o.id);
      const h = factor === null ? (base?.h ?? meta.h) : Math.round(Math.max(70, Math.min(320, meta.h * factor)));
      change(() => {
        meta.h = h;
        const edit: DevTreeEdit = { id: o.id, x: o.pt.x, y: o.pt.y, kind: meta.kind, h, flip: meta.flip, added: meta.added };
        o.updateTree!(edit);
        patch.trees[o.id] = edit;
        dropIfHome(o);
      });
      return;
    }
    if (o.kind !== 'prop' || !o.transform || !o.can?.scale) return;
    const pose = o.pose ?? { rotation: 0, scale: 1 };
    const t = turnOf(o, { ...pose, scale: factor === null ? 1 : clampScale(pose.scale * factor) });
    change(() => {
      o.transform!(t);
      o.pose = t;
      recordPose(o);
    });
  };

  /** "Trace a stroke into a path": points every ~50 px along it, joined to the paths it touches. */
  const traceStroke = (stroke: DevStroke): void => {
    let made = 0;
    change(() => {
      made = traceStrokeIntoPatch(patch, stroke, TRAIL_NODES, TRAIL_EDGES).length;
      // The drawing is now a path: it is not kept as a note too (devmap:apply would trace it again).
      if (made > 0) patch.strokes = patch.strokes.filter((s) => s.id !== stroke.id);
    });
    showToast(made > 0 ? `Traced into a path: ${made} new points` : 'That drawing is too short to make a path');
  };

  const deleteSelectedPoint = (): void => {
    const id = selectedNodeId;
    if (!id || !WAYPOINT_ID.test(id)) {
      if (id) showToast(`"${id}" is a named junction: move it, but it cannot be deleted`);
      return;
    }
    let done = false;
    change(() => {
      done = deleteTrailPoint(patch, id, TRAIL_NODES, TRAIL_EDGES);
    });
    if (done) {
      if (linkFromNodeId === id) linkFromNodeId = null;
      selectedNodeId = null;
      refreshToolbar();
      showToast(`Deleted path point "${id}"`);
    }
  };

  const setTool = (next: EditorTool): void => {
    tool = next;
    linkFromNodeId = null;
    if (next === 'paths') showPaths = true;
    closeCommentPop();
    refreshToolbar();
  };

  const setZoom = (next: number): void => {
    zoomLevel = Math.max(0.45, Math.min(1.8, Math.round(next * 100) / 100));
    scene.cameras.main.setZoom(zoomLevel);
    zoomLabel.textContent = `${Math.round(zoomLevel * 100)}%`;
    adapter.syncTilesAt(cameraCenterPainting());
  };

  const spawnTree = (kind: DevTreeKind): void => {
    const at = cameraCenterPainting();
    const id = `tree-custom-${Date.now().toString(36)}-${customCounter++}`;
    const edit: DevTreeEdit = {
      id,
      x: at.x,
      y: at.y,
      kind,
      h: kind === 'spruce' ? 198 : 140,
      added: true,
    };
    const obj = adapter.addTree(edit);
    if (!obj) return;
    change(() => {
      patch.trees[id] = edit;
    });
    selectedObjId = id;
    setTool('move');
    showToast(`Added ${kind} at (${at.x}, ${at.y})`);
  };

  /** Keep where a dragged thing now stands (no snapping: wherever it was let go). */
  const recordObjectMove = (obj: DevEditableObject): void => {
    const pt = roundPt(obj.pt);
    obj.pt = pt;
    if (obj.kind === 'tree' && obj.treeMeta) {
      patch.trees[obj.id] = {
        id: obj.id,
        x: pt.x,
        y: pt.y,
        kind: obj.treeMeta.kind,
        h: obj.treeMeta.h,
        flip: obj.treeMeta.flip,
        hidden: obj.hidden,
        added: obj.treeMeta.added,
      };
    } else if (obj.kind === 'prop') {
      recordPose(obj);
      return;
    } else {
      const rec = recordFor(obj.kind);
      if (rec) rec[obj.id] = pt;
    }
    dropIfHome(obj);
  };

  const findObjectAt = (pt: Pt): DevEditableObject | null => {
    const objs = adapter.getObjects();
    let best: DevEditableObject | null = null;
    let bestD = Infinity;
    for (const o of objs) {
      if (o.hidden) continue;
      // For tall vertical objects (trees, signs, friends), bias hit center slightly above foot
      const mid = midOf(o);
      const cy = o.kind === 'tree' ? o.pt.y - (o.treeMeta?.h ?? 160) * 0.34 : o.kind === 'sign' || o.kind === 'friend' ? o.pt.y - 42 : mid.y;
      const d = Math.hypot(pt.x - mid.x, pt.y - cy);
      if (d <= o.radius && d < bestD) {
        best = o;
        bestD = d;
      }
    }
    return best;
  };

  const findNodeAt = (pt: Pt): string | null => {
    const graph = effectiveTrailGraph(patch, TRAIL_NODES, TRAIL_EDGES);
    const thresh = 28 / Math.max(0.5, zoomLevel);
    let best: string | null = null;
    let bestD = Infinity;
    for (const [id, npt] of Object.entries(graph.nodes)) {
      const d = Math.hypot(pt.x - npt.x, pt.y - npt.y);
      if (d <= thresh && d < bestD) {
        best = id;
        bestD = d;
      }
    }
    return best;
  };

  const findEdgeAt = (pt: Pt): { a: string; b: string; pt: Pt } | null => {
    const graph = effectiveTrailGraph(patch, TRAIL_NODES, TRAIL_EDGES);
    const thresh = 18 / Math.max(0.5, zoomLevel);
    const endClear = 32 / Math.max(0.5, zoomLevel);
    let best: { a: string; b: string; pt: Pt } | null = null;
    let bestD = Infinity;
    for (const [a, b] of graph.edges) {
      const pa = graph.nodes[a];
      const pb = graph.nodes[b];
      if (!pa || !pb) continue;
      const dx = pb.x - pa.x;
      const dy = pb.y - pa.y;
      const len2 = dx * dx + dy * dy;
      if (len2 < 1) continue;
      const t = Math.max(0, Math.min(1, ((pt.x - pa.x) * dx + (pt.y - pa.y) * dy) / len2));
      const proj = { x: pa.x + dx * t, y: pa.y + dy * t };
      if (Math.hypot(proj.x - pa.x, proj.y - pa.y) < endClear) continue;
      if (Math.hypot(proj.x - pb.x, proj.y - pb.y) < endClear) continue;
      const d = Math.hypot(pt.x - proj.x, pt.y - proj.y);
      if (d <= thresh && d < bestD) {
        best = { a, b, pt: roundPt(proj) };
        bestD = d;
      }
    }
    return best;
  };

  const findCommentAt = (pt: Pt): DevCommentPin | null => {
    const thresh = 26 / Math.max(0.5, zoomLevel);
    for (let i = patch.comments.length - 1; i >= 0; i--) {
      const c = patch.comments[i]!;
      if (Math.hypot(pt.x - c.x, pt.y - c.y) <= thresh) return c;
    }
    return null;
  };

  // ── Annotated Region Screencap (WebGL Snapshot + Overlay Composite) ─────────
  const captureRegionSnap = (): void => {
    const center = cameraCenterPainting();
    const tile = tileLabelFor(center);
    const label = `Region #${patch.snaps.length + 1}`;
    const finishComposite = (baseImg: HTMLImageElement | HTMLCanvasElement | null): void => {
      const w = overlayCanvas.width || 1280;
      const h = overlayCanvas.height || 720;
      const out = document.createElement('canvas');
      out.width = w;
      out.height = h;
      const octx = out.getContext('2d')!;
      if (baseImg) {
        octx.drawImage(baseImg, 0, 0, w, h);
      } else {
        octx.fillStyle = '#183054';
        octx.fillRect(0, 0, w, h);
      }
      octx.drawImage(overlayCanvas, 0, 0, w, h);
      // Stamp compact corner telemetry watermark on the screencap
      octx.fillStyle = 'rgba(18, 28, 48, 0.86)';
      octx.fillRect(14, h - 42, 340, 28);
      octx.fillStyle = '#f6d37b';
      octx.font = 'bold 14px system-ui, sans-serif';
      octx.fillText(`Ramble Hollow Dev Snap · ${tile} · (${center.x}, ${center.y})`, 24, h - 23);

      const dataUrl = out.toDataURL('image/png');
      patch.snaps.push({
        id: `snap-${Date.now()}`,
        label,
        centerX: center.x,
        centerY: center.y,
        tile,
        dataUrl,
        createdAt: new Date().toISOString(),
      });
      persist();
      showToast(`📸 Captured ${label} (${tile})`);
    };

    try {
      scene.game.renderer.snapshot((snap) => {
        if (snap instanceof HTMLImageElement) {
          if (snap.complete && snap.naturalWidth > 0) finishComposite(snap);
          else snap.onload = () => finishComposite(snap);
        } else {
          finishComposite(scene.game.canvas);
        }
      });
    } catch {
      finishComposite(scene.game.canvas);
    }
  };

  // ── Toolbar, "what changed" panel & context bar ─────────────────────────────
  const renderChanges = (changes: readonly DevChange[]): void => {
    changesPanel.style.display = showChanges ? 'block' : 'none';
    if (!showChanges) return;
    changesPanel.innerHTML = '';
    const head = document.createElement('div');
    head.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;font-weight:800;color:#f5cf7a;';
    head.textContent = changes.length ? `What changed (${changes.length})` : 'Nothing changed yet';
    changesPanel.appendChild(head);
    const note = document.createElement('div');
    note.style.cssText = 'color:#9fb6d8;font-size:11px;margin-bottom:6px;';
    note.textContent = 'Measured from the baked map. Tap a line to look at it.';
    changesPanel.appendChild(note);
    for (const c of changes) {
      const row = document.createElement('div');
      row.className = 'dev-change';
      row.dataset.kind = c.kind;
      row.dataset.id = c.id;
      row.style.cssText = 'display:flex;align-items:center;gap:6px;padding:4px 6px;border-radius:8px;cursor:pointer;';
      row.addEventListener('mouseenter', () => (row.style.background = 'rgba(68,96,148,0.45)'));
      row.addEventListener('mouseleave', () => (row.style.background = ''));
      const text = document.createElement('span');
      text.style.cssText = 'flex:1;';
      text.textContent = c.text;
      row.appendChild(text);
      if (c.at) {
        const at = c.at;
        row.addEventListener('click', () => {
          adapter.focusOn(at);
          adapter.syncTilesAt(at);
          if (c.kind === 'point') selectedNodeId = c.id;
          else if (c.kind !== 'edge' && c.kind !== 'note') selectedObjId = c.id;
          refreshToolbar();
        });
      }
      const undoOne = makeBtn('↺', 'Undo just this change', () => revertChange(c));
      undoOne.style.cssText = 'appearance:none;border:none;border-radius:6px;padding:2px 6px;background:#3a2740;color:#ffd1dc;cursor:pointer;font-size:12px;';
      row.appendChild(undoOne);
      changesPanel.appendChild(row);
    }
  };

  const inspectorFor = (sel: DevEditableObject): void => {
    const badge = KIND_BADGE[sel.kind];
    const info = document.createElement('span');
    info.id = 'dev-inspector-label';
    info.style.cssText = `color:${badge.color};font-weight:700;`;
    const pose = sel.pose;
    // The two turns have their own readouts beside their buttons; the size is told here.
    const extra = pose && pose.scale !== 1 ? ` · ×${pose.scale}` : '';
    info.textContent = `${badge.tag}: ${sel.label} (${Math.round(sel.pt.x)}, ${Math.round(sel.pt.y)})${extra}`;
    contextArea.appendChild(info);

    /** A turn control, kept together on one line: its name, its buttons and, in the middle of them, the angle now. */
    const turnRow = (caption: string, title: string, angle: number, angleId: string, ...buttons: HTMLElement[]): HTMLElement[] => {
      const name = document.createElement('span');
      name.textContent = caption;
      name.title = title;
      name.style.cssText = 'font-weight:800;color:#f5cf7a;';
      const readout = document.createElement('span');
      readout.id = angleId;
      readout.title = title;
      readout.textContent = `${angle}°`;
      readout.style.cssText = 'font-family:ui-monospace,SFMono-Regular,monospace;font-weight:800;min-width:40px;text-align:center;color:#fff9ed;';
      const row = document.createElement('span');
      row.style.cssText = 'display:inline-flex;align-items:center;gap:6px;white-space:nowrap;';
      row.append(name, ...buttons.slice(0, 2), readout, ...buttons.slice(2));
      return [sep(), row];
    };
    const canGround = Boolean(sel.can?.ground && sel.transform);
    const canTurn = Boolean(sel.can?.rotate && sel.transform);
    const canSize = Boolean(sel.can?.scale && sel.transform);
    if (canGround) {
      contextArea.append(
        ...turnRow(
          '🧭 Turn on the ground',
          'Aim it another way across the snow: it turns about its middle and still lies flat. Drag the round knob on the map to aim it by hand (Shift: 15° steps).',
          pose?.ground ?? 0,
          'dev-ground-angle',
          makeBtn('⟲ 15°', 'Turn left 15° on the ground (Shift+R)', () => groundSelected(-15), 'dev-ground-ccw'),
          makeBtn('⟲ 5°', 'Turn left 5° on the ground (,)', () => groundSelected(-5), 'dev-ground-ccw-5'),
          makeBtn('⟳ 5°', 'Turn right 5° on the ground (.)', () => groundSelected(5), 'dev-ground-cw-5'),
          makeBtn('⟳ 15°', 'Turn right 15° on the ground (R)', () => groundSelected(15), 'dev-ground-cw'),
          makeBtn('↺ 0°', 'Reset the ground turn: back to how it was drawn', () => groundSelected(null), 'dev-ground-reset'),
          // Past a quarter turn the one painted view shows its back. A bridge has two ends: half a turn less aims it the same way, front side showing.
          ...(Math.abs(pose?.ground ?? 0) > 90
            ? [makeBtn('⇄ Front side', 'It is turned past a quarter, so the picture shows its back. Turn it half a turn: the same aim, with its front side showing (its two ends swap)', () => groundSelected(180), 'dev-ground-front')]
            : []),
        ),
      );
    }
    if (canTurn) {
      const keys = canGround ? ['', '', '', ''] : [' (Shift+R)', ' (,)', ' (.)', ' (R)'];
      contextArea.append(
        ...turnRow(
          canGround ? '⤾ Spin on the screen' : '⤾ Turn',
          canGround
            ? 'Spin the picture on the screen, about its middle. On a flat thing this tips it up or down a slope; to aim it another way use the turn on the ground.'
            : 'Turn it about its middle.',
          pose?.rotation ?? 0,
          'dev-rot-angle',
          makeBtn('⟲ 15°', `Spin left 15°${keys[0]}`, () => turnSelected(-15), 'dev-rot-ccw'),
          makeBtn('⟲ 5°', `Spin left 5°${keys[1]}`, () => turnSelected(-5), 'dev-rot-ccw-5'),
          makeBtn('⟳ 5°', `Spin right 5°${keys[2]}`, () => turnSelected(5), 'dev-rot-cw-5'),
          makeBtn('⟳ 15°', `Spin right 15°${keys[3]}`, () => turnSelected(15), 'dev-rot-cw'),
          makeBtn('⟳ 90°', 'Spin a quarter', () => turnSelected(90), 'dev-rot-90'),
          makeBtn('⤒ Upright', 'Reset the spin to upright', () => turnSelected(null), 'dev-rot-reset'),
        ),
      );
    }
    if (canSize) {
      contextArea.append(
        sep(),
        makeBtn('− Size', 'Smaller ([)', () => sizeSelected(1 / 1.1), 'dev-size-down'),
        makeBtn('+ Size', 'Bigger (])', () => sizeSelected(1.1), 'dev-size-up'),
        makeBtn('1× Size', 'Reset the size', () => sizeSelected(null), 'dev-size-reset'),
      );
    }
    if (sel.kind === 'tree' && sel.treeMeta && sel.updateTree) {
      const meta = sel.treeMeta;
      const treeEdit = (next: Partial<DevTreeEdit>): void =>
        change(() => {
          Object.assign(meta, next);
          const edit: DevTreeEdit = { id: sel.id, x: sel.pt.x, y: sel.pt.y, kind: meta.kind, h: meta.h, flip: meta.flip, added: meta.added };
          sel.updateTree!(edit);
          patch.trees[sel.id] = edit;
          dropIfHome(sel);
        });
      const removeBtn = makeBtn('🗑 Remove', 'Remove this tree', () => {
        change(() => {
          sel.hidden = true;
          sel.setHidden?.(true);
          patch.trees[sel.id] = { id: sel.id, x: sel.pt.x, y: sel.pt.y, kind: meta.kind, h: meta.h, flip: meta.flip, hidden: true, added: meta.added };
          selectedObjId = null;
        });
        showToast(`Removed ${sel.label}`);
      }, 'dev-tree-remove');
      removeBtn.style.cssText = btnStyle(false, true);
      contextArea.append(
        sep(),
        makeBtn('↔ Flip', 'Flip the tree', () => treeEdit({ flip: !meta.flip }), 'dev-tree-flip'),
        makeBtn('− Size', 'Shorter tree ([)', () => treeEdit({ h: Math.max(70, meta.h - 14) }), 'dev-size-down'),
        makeBtn('+ Size', 'Taller tree (])', () => treeEdit({ h: Math.min(320, meta.h + 14) }), 'dev-size-up'),
        removeBtn,
      );
    }
    if (sel.home && (Math.round(sel.pt.x) !== Math.round(sel.home.x) || Math.round(sel.pt.y) !== Math.round(sel.home.y))) {
      contextArea.append(sep(), makeBtn('⌖ Back', 'Put it back where the baked map has it', () => revertChange({ kind: changeKindOf(sel), id: sel.id, text: '' }), 'dev-place-reset'));
    }
  };

  const refreshToolbar = (): void => {
    const changes = listPatchChanges(patch);
    setBtn(btnMove, tool === 'move');
    setBtn(btnPathsVis, showPaths);
    setBtn(btnNotes, showNotes);
    setBtn(btnEditPaths, tool === 'paths');
    setBtn(btnComment, tool === 'comment');
    setBtn(btnDraw, tool === 'draw');
    setBtn(btnUndo, false, { disabled: !history.canUndo });
    setBtn(btnRedo, false, { disabled: !history.canRedo });
    setBtn(btnChanges, showChanges);
    btnChanges.textContent = changes.length > 0 ? `📝 Changes (${changes.length})` : '📝 Changes';
    btnSnap.textContent = patch.snaps.length > 0 ? `📸 ${patch.snaps.length}` : '📸';
    btnExport.textContent = changes.length > 0 ? `📦 Export (${changes.length})` : '📦 Export';
    renderChanges(changes);

    overlayCanvas.style.cursor =
      tool === 'draw' || tool === 'comment' ? 'crosshair' : tool === 'paths' ? 'pointer' : dragMode === 'pan' ? 'grabbing' : 'grab';

    contextArea.innerHTML = '';

    if (tool === 'draw') {
      for (const color of DRAW_COLORS) {
        const sw = document.createElement('button');
        sw.type = 'button';
        sw.title = `Color ${color}`;
        sw.style.cssText = [
          `width:22px;height:22px;border-radius:999px;cursor:pointer;background:${color};`,
          color === drawColor ? 'border:3px solid #fff;box-shadow:0 0 0 2px #1b2845;' : 'border:1.5px solid rgba(255,255,255,0.45);',
        ].join('');
        sw.addEventListener('click', () => {
          drawColor = color;
          refreshToolbar();
        });
        contextArea.appendChild(sw);
      }
      const last = patch.strokes[patch.strokes.length - 1];
      const trace = makeBtn('🛤 Make path', 'Trace the last drawing into a walk path (points every ~50 px, joined to the paths it touches)', () => {
        if (last) traceStroke(last);
      }, 'dev-trace-stroke');
      setBtn(trace, false, { disabled: !last });
      const clear = makeBtn('🧹 Clear', 'Clear all drawings', () => change(() => (patch.strokes = [])), 'dev-clear-draw');
      contextArea.append(trace, clear);
      return;
    }

    if (tool === 'paths') {
      const graph = effectiveTrailGraph(patch, TRAIL_NODES, TRAIL_EDGES);
      const addPtBtn = makeBtn('➕ Point', 'Add a point in the middle of the view (joined to the selected point)', () => {
        const at = cameraCenterPainting();
        const newId = nextCustomId(patch, TRAIL_NODES);
        change(() => {
          patch.trailNodes[newId] = at;
          if (selectedNodeId && graph.nodes[selectedNodeId]) toggleTrailEdge(patch, selectedNodeId, newId, TRAIL_EDGES);
        });
        selectedNodeId = newId;
        linkFromNodeId = newId;
        refreshToolbar();
        showToast(`Added path point "${newId}" at (${at.x}, ${at.y})`);
      }, 'dev-add-point');
      contextArea.appendChild(addPtBtn);
      if (selectedNodeId && graph.nodes[selectedNodeId]) {
        const targetId = selectedNodeId;
        const named = !WAYPOINT_ID.test(targetId);
        const delPtBtn = makeBtn(`🗑 ${targetId}`, named ? 'A named junction (signs, games and things stand on it) can be moved but not deleted' : 'Delete this point (a point on a run is healed: its neighbours are joined) (Delete)', () => deleteSelectedPoint(), 'dev-delete-point');
        setBtn(delPtBtn, false, { danger: !named, disabled: named });
        const link = makeBtn('🔗 Connect', 'Connect or cut: then tap another point', () => {
          linkFromNodeId = linkFromNodeId === targetId ? null : targetId;
          refreshToolbar();
        }, 'dev-link-point');
        setBtn(link, linkFromNodeId === targetId);
        contextArea.append(delPtBtn, link);
      }
      const last = patch.strokes[patch.strokes.length - 1];
      if (last) contextArea.appendChild(makeBtn('🛤 Trace drawing', 'Trace the last drawing into a walk path', () => traceStroke(last), 'dev-trace-stroke'));
      const hint = document.createElement('span');
      hint.style.cssText = 'color:#cde2ff;';
      hint.textContent = linkFromNodeId
        ? `Connecting from "${linkFromNodeId}": tap another point to connect or cut (Esc stops)`
        : 'Drag a point · Tap a line to add a point · Tap two points to connect or cut · Double-tap to add a loose point';
      contextArea.appendChild(hint);
      return;
    }

    if (tool === 'comment') {
      const hint = document.createElement('span');
      hint.style.cssText = 'color:#ffd59e;';
      hint.textContent = `Tap anywhere to drop pin #${patch.comments.length + 1} · Tap a pin to edit or delete it`;
      contextArea.appendChild(hint);
      return;
    }

    // Move tool inspector
    const objs = adapter.getObjects();
    const sel = selectedObjId ? objs.find((o) => o.id === selectedObjId && !o.hidden) : null;
    if (sel) inspectorFor(sel);
    else {
      const hint = document.createElement('span');
      hint.style.cssText = 'color:#c6d9f5;';
      hint.textContent = 'Drag anything to move it (the whole thing moves: art, tap area and where the guide stands) · Tap it to turn or resize (the footbridge turns on the ground: drag its knob to aim it) · Drag open snow to pan · Scroll to zoom';
      contextArea.appendChild(hint);
    }

    const hiddenTrees = objs.filter((o) => o.kind === 'tree' && o.hidden);
    if (hiddenTrees.length > 0) {
      const restore = makeBtn(`♻ Restore Hidden (${hiddenTrees.length})`, 'Restore all hidden trees', () => {
        change(() => {
          for (const t of hiddenTrees) {
            t.hidden = false;
            t.setHidden?.(false);
            if (patch.trees[t.id]) patch.trees[t.id]!.hidden = false;
            dropIfHome(t);
          }
        });
        showToast('Restored hidden trees');
      });
      contextArea.appendChild(restore);
    }
  };

  // ── Pointer & Keyboard Handlers ─────────────────────────────────────────────
  overlayCanvas.addEventListener('pointerdown', (e) => {
    if (!active) return;
    e.preventDefault();
    e.stopPropagation();
    overlayCanvas.setPointerCapture(e.pointerId);
    const pt = clientToPainting(pagePoint(e).x, pagePoint(e).y);
    cursorPaintingPt = roundPt(pt);

    if (tool === 'draw') {
      dragMode = 'draw';
      dragBefore = snapshot();
      activeStroke = {
        id: `stroke-${Date.now()}`,
        color: drawColor,
        width: drawWidth,
        points: [roundPt(pt)],
      };
      patch.strokes.push(activeStroke);
      return;
    }

    if (tool === 'comment') {
      const hitPin = findCommentAt(pt);
      openCommentPop(pagePoint(e).x, pagePoint(e).y, hitPin ?? undefined, pt);
      return;
    }

    if (tool === 'paths') {
      const hitNode = findNodeAt(pt);
      if (hitNode) {
        dragMode = 'node';
        dragBefore = snapshot();
        dragNodeId = hitNode;
        selectedNodeId = hitNode;
        const graph = effectiveTrailGraph(patch, TRAIL_NODES, TRAIL_EDGES);
        const npt = graph.nodes[hitNode]!;
        dragOffset = { x: npt.x - pt.x, y: npt.y - pt.y };
        panLastClient = pagePoint(e);
        return;
      }
      const hitEdge = !linkFromNodeId ? findEdgeAt(pt) : null;
      if (hitEdge) {
        // Tap a path line: a new point on it, ready to drag.
        dragBefore = snapshot();
        const newId = nextCustomId(patch, TRAIL_NODES);
        splitTrailEdge(patch, hitEdge.a, hitEdge.b, newId, hitEdge.pt, TRAIL_EDGES);
        dragMode = 'node';
        dragNodeId = newId;
        selectedNodeId = newId;
        dragOffset = { x: hitEdge.pt.x - pt.x, y: hitEdge.pt.y - pt.y };
        panLastClient = pagePoint(e);
        hoveredEdge = null;
        persist();
        showToast(`New point "${newId}" on ${hitEdge.a} ↔ ${hitEdge.b}`);
        return;
      }
      if (e.shiftKey) {
        const newId = nextCustomId(patch, TRAIL_NODES);
        change(() => {
          patch.trailNodes[newId] = roundPt(pt);
        });
        selectedNodeId = newId;
        refreshToolbar();
        showToast(`Added trail node "${newId}"`);
        return;
      }
      linkFromNodeId = null;
      selectedNodeId = null;
      dragMode = 'pan';
      panLastClient = pagePoint(e);
      refreshToolbar();
      return;
    }

    // Move tool: the selected thing's aim knob first, then any editable thing under the pointer.
    const aimed = selectedObject();
    const knob = aimKnobOf(aimed);
    const knobCss = knob ? paintingToOverlay(knob, getCanvasRect()) : null;
    const ptCss = paintingToOverlay(pt, getCanvasRect());
    if (aimed && knobCss && Math.hypot(ptCss.x - knobCss.x, ptCss.y - knobCss.y) <= AIM_GRAB) {
      dragBefore = snapshot();
      dragMode = 'aim';
      dragObj = aimed;
      return;
    }
    const hitObj = findObjectAt(pt);
    if (hitObj) {
      selectedObjId = hitObj.id;
      dragBefore = snapshot();
      dragMode = 'object';
      dragObj = hitObj;
      dragOffset = { x: hitObj.pt.x - pt.x, y: hitObj.pt.y - pt.y };
      refreshToolbar();
      return;
    }

    selectedObjId = null;
    dragMode = 'pan';
    panLastClient = pagePoint(e);
    refreshToolbar();
  });

  overlayCanvas.addEventListener('dblclick', (e) => {
    if (!active || tool !== 'paths') return;
    e.preventDefault();
    const pt = roundPt(clientToPainting(pagePoint(e).x, pagePoint(e).y));
    if (findNodeAt(pt)) return;
    const newId = nextCustomId(patch, TRAIL_NODES);
    const from = linkFromNodeId;
    change(() => {
      patch.trailNodes[newId] = pt;
      if (from) toggleTrailEdge(patch, from, newId, TRAIL_EDGES);
    });
    selectedNodeId = newId;
    linkFromNodeId = newId;
    refreshToolbar();
    showToast(`Added trail node "${newId}" at (${pt.x}, ${pt.y})`);
  });

  overlayCanvas.addEventListener('pointermove', (e) => {
    if (!active) return;
    const pt = clientToPainting(pagePoint(e).x, pagePoint(e).y);
    cursorPaintingPt = roundPt(pt);
    coordBadge.textContent = `${tileLabelFor(cursorPaintingPt)} · (${cursorPaintingPt.x}, ${cursorPaintingPt.y})`;

    if (dragMode === 'draw' && activeStroke) {
      const last = activeStroke.points[activeStroke.points.length - 1];
      const next = roundPt(pt);
      if (!last || Math.hypot(next.x - last.x, next.y - last.y) >= 3) {
        activeStroke.points.push(next);
      }
      return;
    }

    if (dragMode === 'object' && dragObj) {
      const next = roundPt({ x: pt.x + dragOffset.x, y: pt.y + dragOffset.y });
      dragObj.pt = next;
      dragObj.moveTo(next);
      return;
    }

    if (dragMode === 'aim' && dragObj) {
      aimAt(dragObj, pt, e.shiftKey);
      return;
    }

    if (dragMode === 'node' && dragNodeId) {
      if (Math.hypot(pagePoint(e).x - panLastClient.x, pagePoint(e).y - panLastClient.y) > 4) {
        patch.trailNodes[dragNodeId] = roundPt({ x: pt.x + dragOffset.x, y: pt.y + dragOffset.y });
      }
      return;
    }

    if (dragMode === 'pan') {
      const rect = getCanvasRect();
      const cam = scene.cameras.main;
      const dxCss = pagePoint(e).x - panLastClient.x;
      const dyCss = pagePoint(e).y - panLastClient.y;
      panLastClient = pagePoint(e);
      if (rect.width > 0 && rect.height > 0) {
        cam.scrollX -= (dxCss / rect.width) * cam.worldView.width;
        cam.scrollY -= (dyCss / rect.height) * cam.worldView.height;
        adapter.syncTilesAt(cameraCenterPainting());
      }
      return;
    }

    hoveredObjId = tool === 'move' ? (findObjectAt(pt)?.id ?? null) : null;
    hoveredNodeId = tool === 'paths' ? findNodeAt(pt) : null;
    hoveredEdge = tool === 'paths' && !hoveredNodeId && !linkFromNodeId ? findEdgeAt(pt) : null;
  });

  const finishPointer = (e: PointerEvent): void => {
    if (!active) return;
    const before = dragBefore;
    dragBefore = null;
    if (dragMode === 'draw' && activeStroke) {
      activeStroke = null;
      if (before) commit(before);
      else persist();
    } else if (dragMode === 'object' && dragObj) {
      recordObjectMove(dragObj);
      dragObj = null;
      if (before) commit(before);
      else persist();
    } else if (dragMode === 'aim' && dragObj) {
      recordPose(dragObj);
      dragObj = null;
      if (before) commit(before);
      else persist();
    } else if (dragMode === 'node' && dragNodeId) {
      const movedPx = Math.hypot(pagePoint(e).x - panLastClient.x, pagePoint(e).y - panLastClient.y);
      if (movedPx <= 4) {
        // A tap on a point: the first picks it, a second point connects the two (or cuts them).
        if (!linkFromNodeId) {
          linkFromNodeId = dragNodeId;
        } else if (linkFromNodeId === dragNodeId) {
          linkFromNodeId = null;
        } else {
          const action = toggleTrailEdge(patch, linkFromNodeId, dragNodeId, TRAIL_EDGES);
          showToast(action === 'added' ? `Connected ${linkFromNodeId} ↔ ${dragNodeId}` : `Cut ${linkFromNodeId} ↔ ${dragNodeId}`);
          linkFromNodeId = null;
        }
      }
      if (before) commit(before);
      else persist();
      dragNodeId = null;
    }
    dragMode = 'none';
    refreshToolbar();
  };

  overlayCanvas.addEventListener('pointerup', finishPointer);
  overlayCanvas.addEventListener('pointercancel', finishPointer);

  overlayCanvas.addEventListener(
    'wheel',
    (e) => {
      if (!active) return;
      e.preventDefault();
      setZoom(zoomLevel + (e.deltaY < 0 ? 0.1 : -0.1));
    },
    { passive: false },
  );

  const onKeyDown = (e: KeyboardEvent): void => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    if (e.shiftKey && e.key.toLowerCase() === 'd') {
      e.preventDefault();
      setActive(!active);
      return;
    }
    if (!active) return;

    if (e.key === 'Escape') {
      if (modalBackdrop.style.display === 'flex') {
        modalBackdrop.style.display = 'none';
      } else if (commentPop.style.display === 'block') {
        closeCommentPop();
      } else if (linkFromNodeId) {
        linkFromNodeId = null;
        refreshToolbar();
      } else if (selectedObjId) {
        selectedObjId = null;
        refreshToolbar();
      } else {
        setActive(false);
      }
      return;
    }
    const key = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && (key === 'z' || key === 'y')) {
      e.preventDefault();
      if (key === 'y' || e.shiftKey) redo();
      else undo();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === '1') setTool('move');
    else if (e.key === '2') setTool('paths');
    else if (e.key === '3') setTool('comment');
    else if (e.key === '4') setTool('draw');
    else if (key === 'r' && tool === 'move') mainTurn(e.shiftKey ? -15 : 15);
    else if ((e.key === ',' || e.key === '.') && tool === 'move') mainTurn(e.key === ',' ? -5 : 5);
    else if (e.key === '[' && tool === 'move') sizeSelected(1 / 1.1);
    else if (e.key === ']' && tool === 'move') sizeSelected(1.1);
    else if ((e.key === 'Delete' || e.key === 'Backspace') && tool === 'paths') deleteSelectedPoint();
    else if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') {
      scene.cameras.main.scrollX -= 90 / zoomLevel;
      adapter.syncTilesAt(cameraCenterPainting());
    } else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') {
      scene.cameras.main.scrollX += 90 / zoomLevel;
      adapter.syncTilesAt(cameraCenterPainting());
    } else if (e.key === 'ArrowUp' || e.key.toLowerCase() === 'w') {
      scene.cameras.main.scrollY -= 90 / zoomLevel;
      adapter.syncTilesAt(cameraCenterPainting());
    } else if (e.key === 'ArrowDown' || e.key.toLowerCase() === 's') {
      scene.cameras.main.scrollY += 90 / zoomLevel;
      adapter.syncTilesAt(cameraCenterPainting());
    }
  };
  window.addEventListener('keydown', onKeyDown);

  // ── 60fps World-Synced Canvas Renderer ──────────────────────────────────────
  const renderFrame = (): void => {
    if (destroyed || !active) return;
    rafId = window.requestAnimationFrame(renderFrame);
    if (!scene.sys.isActive()) return;

    const rect = getCanvasRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(rect.width * dpr);
    const targetH = Math.round(rect.height * dpr);
    if (overlayCanvas.width !== targetW || overlayCanvas.height !== targetH) {
      overlayCanvas.width = targetW;
      overlayCanvas.height = targetH;
    }
    overlayCanvas.style.left = `${rect.left}px`;
    overlayCanvas.style.top = `${rect.top}px`;
    overlayCanvas.style.width = `${rect.width}px`;
    overlayCanvas.style.height = `${rect.height}px`;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);

    const p2o = (pt: Pt): Pt => paintingToOverlay(pt, rect);
    const scaleX = rect.width / Math.max(1, scene.cameras.main.worldView.width) * HOME_MAP.scale;

    // 1. Walkable Paths, House Hitboxes, & Walk Bounds
    if (showPaths) {
      const wb = adapter.walkBounds;
      const tl = p2o({ x: wb.minX / HOME_MAP.scale, y: wb.minY / HOME_MAP.scale });
      const br = p2o({ x: wb.maxX / HOME_MAP.scale, y: wb.maxY / HOME_MAP.scale });
      ctx.save();
      ctx.strokeStyle = 'rgba(138, 216, 255, 0.42)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
      ctx.restore();

      // House clickable zones
      for (const h of HOME_HOUSES) {
        const c = p2o(h);
        const rw = h.width * scaleX;
        const rh = h.height * scaleX;
        ctx.save();
        ctx.fillStyle = 'rgba(245, 207, 122, 0.12)';
        ctx.strokeStyle = 'rgba(245, 207, 122, 0.78)';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.fillRect(c.x - rw / 2, c.y - rh / 2, rw, rh);
        ctx.strokeRect(c.x - rw / 2, c.y - rh / 2, rw, rh);
        ctx.fillStyle = '#fff5d6';
        ctx.font = 'bold 11px system-ui, sans-serif';
        ctx.fillText(`🏠 ${h.id}`, c.x - rw / 2 + 6, c.y - rh / 2 + 14);
        ctx.restore();
      }

      // Walkable Trail Graph
      const graph = effectiveTrailGraph(patch, TRAIL_NODES, TRAIL_EDGES);

      // Removed base edges shown as faint dashed red
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 102, 118, 0.65)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 6]);
      for (const [a, b] of graph.removedEdges) {
        const pa = p2o(graph.nodes[a]!);
        const pb = p2o(graph.nodes[b]!);
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.stroke();
      }
      ctx.restore();

      // Active walkable edges
      for (const [a, b] of graph.edges) {
        const pa = p2o(graph.nodes[a]!);
        const pb = p2o(graph.nodes[b]!);
        const isAdded = graph.addedEdgeKeys.has(a <= b ? `${a}<->${b}` : `${b}<->${a}`);
        const isHovEdge =
          hoveredEdge !== null && ((hoveredEdge.a === a && hoveredEdge.b === b) || (hoveredEdge.a === b && hoveredEdge.b === a));
        ctx.save();
        ctx.strokeStyle = isHovEdge ? '#ffbe0b' : isAdded ? 'rgba(56, 229, 77, 0.92)' : 'rgba(0, 229, 255, 0.78)';
        ctx.lineWidth = isHovEdge ? 5 : isAdded ? 4 : 3;
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.stroke();
        ctx.restore();
      }

      // Click-to-split preview dot on hovered edge
      if (tool === 'paths' && hoveredEdge) {
        const hp = p2o(hoveredEdge.pt);
        ctx.save();
        ctx.beginPath();
        ctx.arc(hp.x, hp.y, 9, 0, Math.PI * 2);
        ctx.fillStyle = '#ffbe0b';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#0f1b33';
        ctx.stroke();
        ctx.fillStyle = '#0f1b33';
        ctx.font = 'bold 12px system-ui, sans-serif';
        ctx.fillText('+', hp.x - 3.8, hp.y + 4.2);
        ctx.restore();
      }

      // Rubber-band line when linking two trail nodes
      if (tool === 'paths' && linkFromNodeId && graph.nodes[linkFromNodeId]) {
        const from = p2o(graph.nodes[linkFromNodeId]!);
        const to = p2o(cursorPaintingPt);
        ctx.save();
        ctx.strokeStyle = '#ffbe0b';
        ctx.lineWidth = 3;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(to.x, to.y);
        ctx.stroke();
        ctx.restore();
      }

      // Trail nodes + crisp name pills
      for (const [id, npt] of Object.entries(graph.nodes)) {
        const p = p2o(npt);
        if (p.x < -80 || p.x > rect.width + 80 || p.y < -80 || p.y > rect.height + 80) continue;
        const isSel = id === selectedNodeId || id === linkFromNodeId;
        const isHov = id === hoveredNodeId;
        const isCustom = graph.addedNodeIds.has(id);
        const isMoved = graph.movedNodeIds.has(id);
        const r = isSel ? 9 : isHov ? 8 : 6.5;

        ctx.save();
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fillStyle = isSel ? '#ffbe0b' : isCustom ? '#38e54d' : isMoved ? '#ff9f43' : '#00e5ff';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#0f1b33';
        ctx.stroke();

        ctx.font = '700 10.5px ui-monospace, SFMono-Regular, monospace';
        const tw = ctx.measureText(id).width;
        ctx.fillStyle = 'rgba(12, 22, 42, 0.82)';
        ctx.fillRect(p.x - tw / 2 - 4, p.y - r - 18, tw + 8, 15);
        ctx.fillStyle = isSel ? '#ffea9c' : '#e6f7ff';
        ctx.fillText(id, p.x - tw / 2, p.y - r - 7);
        ctx.restore();
      }
    }

    // 2. Editable Object Handles (in Move mode)
    if (tool === 'move') {
      for (const o of adapter.getObjects()) {
        if (o.hidden) continue;
        const p = p2o(midOf(o));
        if (p.x < -120 || p.x > rect.width + 120 || p.y < -120 || p.y > rect.height + 120) continue;
        const isSel = o.id === selectedObjId;
        const isHov = o.id === hoveredObjId;
        const badge = KIND_BADGE[o.kind];

        // The aim knob of a selected flat thing: the ground circle it rides, a line out from the middle, and the knob.
        const knobAt = isSel ? aimKnobOf(o) : null;
        if (knobAt) {
          const k = p2o(knobAt);
          ctx.save();
          ctx.strokeStyle = 'rgba(255, 190, 11, 0.6)';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([5, 5]);
          ctx.beginPath();
          for (let deg = 0; deg <= 360; deg += 6) {
            const q = p2o(aimPoint(o, deg));
            if (deg === 0) ctx.moveTo(q.x, q.y);
            else ctx.lineTo(q.x, q.y);
          }
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.strokeStyle = '#ffbe0b';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(k.x, k.y);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(k.x, k.y, dragMode === 'aim' ? 11 : 9, 0, Math.PI * 2);
          ctx.fillStyle = '#fff9ed';
          ctx.fill();
          ctx.lineWidth = 3;
          ctx.stroke();
          const angle = `${o.pose?.ground ?? 0}°`;
          ctx.font = 'bold 11.5px system-ui, sans-serif';
          const aw = ctx.measureText(angle).width;
          ctx.fillStyle = 'rgba(16, 26, 48, 0.92)';
          ctx.fillRect(k.x + 13, k.y - 10, aw + 10, 20);
          ctx.fillStyle = '#ffea9c';
          ctx.fillText(angle, k.x + 18, k.y + 4);
          ctx.restore();
        }

        ctx.save();
        ctx.beginPath();
        ctx.arc(p.x, p.y, isSel ? 11 : isHov ? 9 : 6, 0, Math.PI * 2);
        ctx.fillStyle = isSel ? '#ffbe0b' : badge.color;
        ctx.globalAlpha = isSel || isHov ? 0.95 : 0.72;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#101b32';
        ctx.stroke();

        if (isSel || isHov) {
          const turned = o.pose
            ? `${o.pose.ground ? ` · ground ${o.pose.ground}°` : ''}${o.pose.rotation ? ` · spin ${o.pose.rotation}°` : ''}${o.pose.scale !== 1 ? ` · ×${o.pose.scale}` : ''}`
            : '';
          const text = `${o.label} (${Math.round(o.pt.x)}, ${Math.round(o.pt.y)})${turned}`;
          ctx.font = 'bold 11.5px system-ui, sans-serif';
          const tw = ctx.measureText(text).width;
          ctx.globalAlpha = 1;
          ctx.fillStyle = 'rgba(16, 26, 48, 0.92)';
          ctx.fillRect(p.x - tw / 2 - 7, p.y + 13, tw + 14, 20);
          ctx.strokeStyle = isSel ? '#ffbe0b' : badge.color;
          ctx.lineWidth = 1.5;
          ctx.strokeRect(p.x - tw / 2 - 7, p.y + 13, tw + 14, 20);
          ctx.fillStyle = '#ffffff';
          ctx.fillText(text, p.x - tw / 2, p.y + 27);
        }
        ctx.restore();
      }
    }

    // 3a. Notes layer: drawn paths and pins from baked exports, dashed and faint so they read as notes.
    if (showNotes && notes) {
      ctx.save();
      ctx.globalAlpha = 0.6;
      ctx.setLineDash([10, 7]);
      for (const s of notes.strokes) {
        if (s.points.length < 2) continue;
        ctx.strokeStyle = s.color;
        ctx.lineWidth = Math.max(2, s.width * 0.7 * Math.max(0.6, zoomLevel));
        ctx.lineCap = 'round';
        ctx.beginPath();
        const first = p2o(s.points[0]!);
        ctx.moveTo(first.x, first.y);
        for (let i = 1; i < s.points.length; i++) {
          const q = p2o(s.points[i]!);
          ctx.lineTo(q.x, q.y);
        }
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.globalAlpha = 0.9;
      for (const c of notes.comments) {
        const p = p2o(c);
        if (p.x < -200 || p.x > rect.width + 200 || p.y < -80 || p.y > rect.height + 80) continue;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 12, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 140, 43, 0.35)';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#ff8c2b';
        ctx.stroke();
        const preview = `note: ${c.text.length > 60 ? `${c.text.slice(0, 59)}…` : c.text}`;
        ctx.font = '600 11px system-ui, sans-serif';
        const w = ctx.measureText(preview).width;
        ctx.fillStyle = 'rgba(20, 30, 52, 0.85)';
        ctx.fillRect(p.x + 15, p.y - 10, w + 10, 20);
        ctx.fillStyle = '#ffd9b0';
        ctx.fillText(preview, p.x + 20, p.y + 4);
      }
      ctx.restore();
    }

    // 3. Freehand World-Space Drawings
    for (const s of patch.strokes) {
      if (s.points.length < 2) continue;
      ctx.save();
      ctx.strokeStyle = s.color;
      ctx.lineWidth = Math.max(2, s.width * Math.max(0.6, zoomLevel));
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      const first = p2o(s.points[0]!);
      ctx.moveTo(first.x, first.y);
      for (let i = 1; i < s.points.length; i++) {
        const pt = p2o(s.points[i]!);
        ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();
      ctx.restore();
    }

    // 4. Numbered Map Comment Pins
    for (const c of patch.comments) {
      const p = p2o(c);
      if (p.x < -80 || p.x > rect.width + 80 || p.y < -80 || p.y > rect.height + 80) continue;
      ctx.save();
      // Drop shadow + warm orange pin badge
      ctx.beginPath();
      ctx.arc(p.x, p.y, 14, 0, Math.PI * 2);
      ctx.fillStyle = '#ff8c2b';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#fff9ed';
      ctx.stroke();

      ctx.fillStyle = '#182238';
      ctx.font = '800 12px system-ui, sans-serif';
      const numStr = String(c.number);
      const nw = ctx.measureText(numStr).width;
      ctx.fillText(numStr, p.x - nw / 2, p.y + 4);

      const preview = c.text.length > 34 ? `${c.text.slice(0, 33)}…` : c.text;
      ctx.font = '600 11.5px system-ui, sans-serif';
      const pw = ctx.measureText(preview).width;
      ctx.fillStyle = 'rgba(20, 30, 52, 0.92)';
      ctx.fillRect(p.x + 17, p.y - 11, pw + 12, 22);
      ctx.strokeStyle = '#ff8c2b';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(p.x + 17, p.y - 11, pw + 12, 22);
      ctx.fillStyle = '#fff9ed';
      ctx.fillText(preview, p.x + 23, p.y + 4);
      ctx.restore();
    }
  };

  // ── Lifecycle ───────────────────────────────────────────────────────────────
  const setActive = (next: boolean): void => {
    if (destroyed || active === next) return;
    active = next;
    root.style.display = active ? 'block' : 'none';
    closeCommentPop();
    modalBackdrop.style.display = 'none';
    if (!active) {
      zoomLevel = 1;
      zoomLabel.textContent = '100%';
      window.cancelAnimationFrame(rafId);
    }
    adapter.setEditing(active);
    opts.onActiveChange?.(active);
    if (active) {
      refreshToolbar();
      rafId = window.requestAnimationFrame(renderFrame);
    }
  };

  const destroy = (): void => {
    if (destroyed) return;
    destroyed = true;
    window.cancelAnimationFrame(rafId);
    window.clearTimeout(toastTimer);
    window.removeEventListener('keydown', onKeyDown);
    root.remove();
    const w = window as unknown as { __rambleDevMap?: DevMapTestHook };
    if (w.__rambleDevMap === hook) delete w.__rambleDevMap;
  };

  const view = (o: DevEditableObject): DevObjectView => ({ id: o.id, kind: o.kind, pt: { ...o.pt }, middle: { ...midOf(o) }, pose: o.pose ? { ...o.pose } : undefined, hidden: Boolean(o.hidden) });
  const hook: DevMapTestHook = {
    get active() {
      return active;
    },
    patch: () => JSON.parse(JSON.stringify(patch)) as DevMapPatch,
    object: (id) => {
      const o = adapter.getObjects().find((x) => x.id === id);
      return o ? view(o) : null;
    },
    objects: () => adapter.getObjects().map(view),
    aimKnob: (id) => aimKnobOf(adapter.getObjects().find((x) => x.id === id) ?? null),
    screenOf: (pt) => {
      const rect = getCanvasRect();
      const p = paintingToOverlay(pt, rect);
      return { x: rect.left + p.x, y: rect.top + p.y };
    },
    focus: (pt) => {
      adapter.focusOn(pt);
      adapter.syncTilesAt(pt);
    },
    changes: () => listPatchChanges(patch).map((c) => c.text),
  };
  (window as unknown as { __rambleDevMap?: DevMapTestHook }).__rambleDevMap = hook;

  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, destroy);

  return {
    get active() {
      return active;
    },
    setActive,
    toggle: () => setActive(!active),
    getPatch: () => patch,
    destroy,
  };
}
