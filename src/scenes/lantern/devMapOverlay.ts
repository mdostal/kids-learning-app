/**
 * Dev/preview-only Interactive Map Editor overlay for LanternHomeScene.
 *
 * Renders a world-locked HTML5 2D canvas + compact floating toolbar above the
 * Phaser canvas so founders/devs can:
 *   - Pick up, drag, resize, flip, hide, or add 3D village trees, signposts,
 *     game medallions, shy critters, and plushie friends in real time.
 *   - Toggle & interactively edit clickable walkable trails (`TRAIL_NODES`,
 *     `TRAIL_EDGES`), house hitboxes, and `WALK_BOUNDS`.
 *   - Drop numbered comment pins at exact painting `(x, y)` coordinates.
 *   - Draw freehand world-space annotations that stick across pan & zoom.
 *   - Capture annotated region screencaps (WebGL + overlay composited) and
 *     export JSON, ready-to-paste TypeScript patches, visual HTML reports, or
 *     save directly to `.dev-map-layout.json` via local Vite dev middleware.
 *
 * Strictly gated by `isDevMapAllowed()` — never loaded for kids in production.
 */

import Phaser from 'phaser';
import {
  clearDevMapPatch,
  countPatchChanges,
  deleteCustomTrailNode,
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
import type { DevPose } from '../../core/lantern/devMapOps';

export type DevObjectKind = 'tree' | 'sign' | 'game' | 'critter' | 'friend' | 'prop';

export interface DevEditableObject {
  readonly id: string;
  readonly kind: DevObjectKind;
  readonly label: string;
  /** Current painting coordinates. */
  pt: Pt;
  /** Turn (degrees clockwise) and size now, for things that can turn or resize. */
  pose?: { rotation: number; scale: number };
  /** Where it stands with no Dev Mode edits (the baked layout): what the change list measures from. */
  home?: DevPose;
  /** Which of turn and resize it takes (`transform`). */
  can?: { rotate?: boolean; scale?: boolean };
  /** Approximate hit radius in painting pixels. */
  readonly radius: number;
  hidden?: boolean;
  treeMeta?: { kind: DevTreeKind; h: number; flip?: boolean; added?: boolean };
  /** Move the whole thing (art, touch area and the spot the guide stands at) to a painting point. */
  moveTo(pt: Pt): void;
  /** Turn and resize the whole thing about its middle. */
  transform?(t: { rotation: number; scale: number }): void;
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
  let drawColor: string = DRAW_COLORS[0];
  const drawWidth = 6;

  let selectedObjId: string | null = null;
  let hoveredObjId: string | null = null;
  let selectedNodeId: string | null = null;
  let hoveredNodeId: string | null = null;
  let hoveredEdge: { a: string; b: string; pt: Pt } | null = null;
  let linkFromNodeId: string | null = null;
  let cursorPaintingPt: Pt = { x: 765, y: 500 };

  let dragMode: 'none' | 'pan' | 'object' | 'node' | 'draw' = 'none';
  let dragObj: DevEditableObject | null = null;
  let dragNodeId: string | null = null;
  let dragOffset: Pt = { x: 0, y: 0 };
  let panLastClient: Pt = { x: 0, y: 0 };
  let activeStroke: DevStroke | null = null;
  let zoomLevel = 1;
  let customCounter = (() => {
    let maxN = 0;
    for (const id of Object.keys(patch.trailNodes)) {
      const m = /^custom(\d+)$/.exec(id);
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

  // ── Top Floating Toolbar ────────────────────────────────────────────────────
  const toolbar = document.createElement('div');
  toolbar.id = 'ramble-dev-map-toolbar';
  toolbar.style.cssText = [
    'position:fixed;top:10px;left:50%;transform:translateX(-50%);pointer-events:auto;',
    'display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:5px;',
    'padding:6px 10px;border-radius:14px;max-width:calc(100vw - 20px);',
    'background:rgba(20,30,52,0.95);border:2px solid rgba(245,207,122,0.88);',
    'box-shadow:0 10px 28px rgba(8,14,28,0.48);backdrop-filter:blur(8px);color:#fff9ed;',
  ].join('');
  root.appendChild(toolbar);

  const isolateDom = (el: HTMLElement): void => {
    for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend']) {
      el.addEventListener(ev, (e) => e.stopPropagation());
    }
  };
  isolateDom(toolbar);

  const btnStyle = (highlighted = false, danger = false): string =>
    [
      'appearance:none;border-radius:9px;padding:5px 8px;font-size:12px;font-weight:700;cursor:pointer;',
      'transition:transform 0.08s ease,background 0.12s ease;white-space:nowrap;',
      danger
        ? 'background:#7f2532;color:#fff;border:1.5px solid #ff7b8a;'
        : highlighted
          ? 'background:#f5cf7a;color:#1b2845;border:1.5px solid #fff3cf;'
          : 'background:#24385e;color:#f4f8ff;border:1.5px solid #446094;',
    ].join('');

  const makeBtn = (label: string, title: string, onClick: () => void, id?: string): HTMLButtonElement => {
    const b = document.createElement('button');
    b.type = 'button';
    if (id) b.id = id;
    b.textContent = label;
    b.title = title;
    b.style.cssText = btnStyle(false);
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      onClick();
    });
    return b;
  };

  const sep = (): HTMLSpanElement => {
    const s = document.createElement('span');
    s.style.cssText = 'width:1px;height:20px;background:rgba(245,207,122,0.28);margin:0 1px;';
    return s;
  };

  const btnMove = makeBtn('✋ Move', 'Drag trees, signs, games, critters, friends (1)', () => setTool('move'), 'dev-tool-move');
  const btnPathsVis = makeBtn('👁 Paths', 'Toggle walkable trail & hitbox overlay', () => {
    showPaths = !showPaths;
    refreshToolbar();
  }, 'dev-toggle-paths');
  const btnEditPaths = makeBtn('✏ Paths', 'Drag trail nodes, click two nodes to link/unlink, double-click to add node (2)', () => setTool('paths'), 'dev-tool-paths');
  const btnComment = makeBtn('💬 Pin', 'Click map to pin numbered comments (3)', () => setTool('comment'), 'dev-tool-comment');
  const btnDraw = makeBtn('🎨 Draw', 'Freehand world-space drawing (4)', () => setTool('draw'), 'dev-tool-draw');
  const btnSnap = makeBtn('📸 Snap', 'Capture annotated region screencap', () => captureRegionSnap(), 'dev-tool-snap');

  const btnAddSpruce = makeBtn('➕ Spruce', 'Drop a new 3D snowy spruce at camera center', () => spawnTree('spruce'), 'dev-add-spruce');
  const btnAddFir = makeBtn('➕ Fir', 'Drop a new 3D snowy fir at camera center', () => spawnTree('fir'), 'dev-add-fir');

  const btnZoomOut = makeBtn('−', 'Zoom out', () => setZoom(zoomLevel - 0.15));
  const zoomLabel = document.createElement('span');
  zoomLabel.style.cssText = 'font-size:11.5px;font-weight:700;min-width:36px;text-align:center;color:#f5cf7a;';
  zoomLabel.textContent = '100%';
  const btnZoomIn = makeBtn('+', 'Zoom in', () => setZoom(zoomLevel + 0.15));
  const btnHome = makeBtn('⌂ Plaza', 'Center camera on Ramble Hollow plaza', () => {
    adapter.focusOn({ x: 765, y: 500 });
    adapter.syncTilesAt({ x: 765, y: 500 });
  });

  const btnExport = makeBtn('📦 Patch', 'View, copy, download, or save layout patch & report', () => openExportModal(), 'dev-tool-export');
  const btnReset = makeBtn('↺ Reset', 'Reset all Dev Map edits back to defaults', () => {
    if (!window.confirm('Reset all Dev Map edits, pins, drawings, and snaps?')) return;
    clearDevMapPatch();
    patch = emptyDevMapPatch();
    selectedObjId = null;
    selectedNodeId = null;
    linkFromNodeId = null;
    adapter.resetAllToDefaults();
    refreshToolbar();
    showToast('Reset to canonical map layout');
  }, 'dev-tool-reset');
  const btnSoundAudit = makeBtn(
    '🔊 Sound',
    'Open Sound Audit & Phoneme Recording Studio (?soundAudit=1)',
    () => {
      const url = new URL(window.location.href);
      url.searchParams.set('soundAudit', '1');
      window.location.assign(`${url.pathname}${url.search}`);
    },
    'dev-tool-sound-audit',
  );
  const btnVoiceStudio = makeBtn(
    '🎙 Voice',
    'Open the Voice Studio: record every spoken line (?voiceStudio=1)',
    () => {
      const url = new URL(window.location.href);
      url.searchParams.set('voiceStudio', '1');
      window.location.assign(`${url.pathname}${url.search}`);
    },
    'dev-tool-voice-studio',
  );
  const btnDone = makeBtn('✕ Done', 'Exit Dev Map Mode (Shift+D)', () => setActive(false), 'dev-tool-done');

  toolbar.append(
    btnMove,
    btnPathsVis,
    btnEditPaths,
    btnComment,
    btnDraw,
    btnSnap,
    sep(),
    btnAddSpruce,
    btnAddFir,
    sep(),
    btnZoomOut,
    zoomLabel,
    btnZoomIn,
    btnHome,
    sep(),
    btnSoundAudit,
    btnVoiceStudio,
    btnExport,
    btnReset,
    btnDone,
  );

  // ── Secondary Sub-Bar (Draw palette / Tree inspector / Live coords) ─────────
  const subbar = document.createElement('div');
  subbar.id = 'ramble-dev-map-subbar';
  subbar.style.cssText = [
    'position:fixed;bottom:14px;left:50%;transform:translateX(-50%);pointer-events:auto;',
    'display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:7px 14px;border-radius:14px;',
    'background:rgba(18,28,48,0.94);border:1.5px solid rgba(138,216,255,0.58);',
    'box-shadow:0 8px 22px rgba(8,14,28,0.45);color:#eaf4ff;font-size:12.5px;max-width:calc(100vw - 28px);',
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
    const left = Math.max(12, Math.min(window.innerWidth - 284, clientX + 12));
    const top = Math.max(68, Math.min(window.innerHeight - 190, clientY - 24));
    commentPop.style.left = `${left}px`;
    commentPop.style.top = `${top}px`;
    commentPop.style.display = 'block';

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
        persist();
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
      persist();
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
    modalBackdrop.style.display = 'flex';
    const counts = countPatchChanges(patch);
    const tsCode = generateTypeScriptPatch(patch);
    const jsonCode = JSON.stringify(patch, null, 2);

    const card = document.createElement('div');
    card.style.cssText = [
      'width:min(820px,96vw);max-height:86vh;overflow:auto;padding:20px;border-radius:18px;',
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
    copyTs.style.cssText = btnStyle(true);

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

    const dlJson = makeBtn('⬇ JSON Patch', 'Download raw JSON layout patch', () => {
      downloadBlob(`ramble-hollow-map-patch-${Date.now()}.json`, jsonCode, 'application/json');
      showToast('Downloaded JSON patch');
    });

    const saveDisk = makeBtn('💾 Save to Repo (.dev-map-layout.json)', 'Save directly to disk via local Vite dev server', () => {
      if (import.meta.hot) {
        import.meta.hot.send('ramble:save-dev-map', patch);
        showToast('Saved to .dev-map-layout.json on disk!');
      } else {
        downloadBlob(`ramble-hollow-map-patch-${Date.now()}.json`, jsonCode, 'application/json');
        showToast('Downloaded patch JSON (disk save runs on local `npm run dev`)');
      }
    });

    actions.append(copyTs, copyJson, dlHtml, dlJson, saveDisk);

    const pre = document.createElement('pre');
    pre.style.cssText =
      'background:#0c1322;border:1px solid #304770;border-radius:10px;padding:12px;font-size:12px;overflow:auto;max-height:240px;color:#d8ecff;margin:0 0 14px;';
    pre.textContent = tsCode;

    card.append(header, summary, actions, pre);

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
  const getCanvasRect = (): DOMRect => scene.game.canvas.getBoundingClientRect();

  const paintingToOverlay = (pt: Pt, rect: DOMRect): Pt => {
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
    patch.trees[id] = edit;
    selectedObjId = id;
    setTool('move');
    persist();
    showToast(`Added ${kind} at (${at.x}, ${at.y})`);
  };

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
    } else if (obj.kind === 'sign') {
      patch.signs[obj.id] = pt;
    } else if (obj.kind === 'game') {
      patch.games[obj.id] = pt;
    } else if (obj.kind === 'critter') {
      patch.critters[obj.id] = pt;
    } else if (obj.kind === 'friend') {
      patch.friends[obj.id] = pt;
    } else if (obj.kind === 'prop') {
      patch.props[obj.id] = pt;
    }
    persist();
  };

  const findObjectAt = (pt: Pt): DevEditableObject | null => {
    const objs = adapter.getObjects();
    let best: DevEditableObject | null = null;
    let bestD = Infinity;
    for (const o of objs) {
      if (o.hidden) continue;
      // For tall vertical objects (trees, signs, friends), bias hit center slightly above foot
      const cy = o.kind === 'tree' ? o.pt.y - (o.treeMeta?.h ?? 160) * 0.34 : o.kind === 'sign' || o.kind === 'friend' ? o.pt.y - 42 : o.pt.y;
      const d = Math.hypot(pt.x - o.pt.x, pt.y - cy);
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

  // ── Toolbar & Context Sub-Bar Rendering ─────────────────────────────────────
  const refreshToolbar = (): void => {
    const counts = countPatchChanges(patch);
    btnMove.style.cssText = btnStyle(tool === 'move');
    btnPathsVis.style.cssText = btnStyle(showPaths);
    btnEditPaths.style.cssText = btnStyle(tool === 'paths');
    btnComment.style.cssText = btnStyle(tool === 'comment');
    btnDraw.style.cssText = btnStyle(tool === 'draw');
    btnSnap.textContent = counts.snaps > 0 ? `📸 Snap (${counts.snaps})` : '📸 Snap';
    btnExport.textContent = counts.total > 0 ? `📦 Patch (${counts.total})` : '📦 Patch';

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
      const undo = makeBtn('↶ Undo', 'Undo last stroke', () => {
        patch.strokes.pop();
        persist();
      });
      const clear = makeBtn('🧹 Clear Draw', 'Clear all drawings', () => {
        patch.strokes = [];
        persist();
      });
      contextArea.append(undo, clear);
      return;
    }

    if (tool === 'paths') {
      const addPtBtn = makeBtn('➕ Add Point', 'Drop a new trail waypoint at camera center (connects from selected node)', () => {
        const at = cameraCenterPainting();
        const newId = `custom${customCounter++}`;
        patch.trailNodes[newId] = at;
        if (selectedNodeId && effectiveTrailGraph(patch, TRAIL_NODES, TRAIL_EDGES).nodes[selectedNodeId]) {
          toggleTrailEdge(patch, selectedNodeId, newId, TRAIL_EDGES);
        }
        selectedNodeId = newId;
        linkFromNodeId = newId;
        persist();
        showToast(`Added trail point "${newId}" at (${at.x}, ${at.y})`);
      });
      contextArea.appendChild(addPtBtn);

      const isCustomSel = Boolean(selectedNodeId && !Object.hasOwn(TRAIL_NODES, selectedNodeId) && Object.hasOwn(patch.trailNodes, selectedNodeId));
      if (isCustomSel && selectedNodeId) {
        const targetId = selectedNodeId;
        const delPtBtn = makeBtn(`🗑 Delete ${targetId}`, 'Delete selected custom trail point', () => {
          if (deleteCustomTrailNode(patch, targetId, TRAIL_NODES)) {
            selectedNodeId = null;
            if (linkFromNodeId === targetId) linkFromNodeId = null;
            persist();
            showToast(`Deleted trail point "${targetId}"`);
          }
        });
        delPtBtn.style.cssText = btnStyle(false, true);
        contextArea.appendChild(delPtBtn);
      }

      const hint = document.createElement('span');
      hint.style.cssText = 'color:#cde2ff;';
      hint.textContent = linkFromNodeId
        ? `Linking from "${linkFromNodeId}" — click another node to link/unlink (Esc cancels)`
        : 'Drag node · Click 2 nodes to link/unlink · Click any path line to split · Double-click to add point';
      contextArea.appendChild(hint);
      return;
    }

    if (tool === 'comment') {
      const hint = document.createElement('span');
      hint.style.cssText = 'color:#ffd59e;';
      hint.textContent = `Click anywhere to drop pin #${patch.comments.length + 1} · Click an existing pin to edit/delete`;
      contextArea.appendChild(hint);
      return;
    }

    // Move tool inspector
    const objs = adapter.getObjects();
    const sel = selectedObjId ? objs.find((o) => o.id === selectedObjId && !o.hidden) : null;
    if (sel) {
      const badge = KIND_BADGE[sel.kind];
      const info = document.createElement('span');
      info.style.cssText = `color:${badge.color};font-weight:700;`;
      info.textContent = `${badge.tag}: ${sel.label} (${Math.round(sel.pt.x)}, ${Math.round(sel.pt.y)})`;
      contextArea.appendChild(info);

      if (sel.kind === 'tree' && sel.treeMeta && sel.updateTree) {
        const meta = sel.treeMeta;
        const flipBtn = makeBtn('↔ Flip', 'Flip tree horizontally', () => {
          meta.flip = !meta.flip;
          const edit: DevTreeEdit = { id: sel.id, x: sel.pt.x, y: sel.pt.y, kind: meta.kind, h: meta.h, flip: meta.flip, added: meta.added };
          sel.updateTree!(edit);
          patch.trees[sel.id] = edit;
          persist();
        });
        const smaller = makeBtn('− Size', 'Shrink tree height', () => {
          meta.h = Math.max(70, meta.h - 14);
          const edit: DevTreeEdit = { id: sel.id, x: sel.pt.x, y: sel.pt.y, kind: meta.kind, h: meta.h, flip: meta.flip, added: meta.added };
          sel.updateTree!(edit);
          patch.trees[sel.id] = edit;
          persist();
        });
        const bigger = makeBtn('+ Size', 'Grow tree height', () => {
          meta.h = Math.min(320, meta.h + 14);
          const edit: DevTreeEdit = { id: sel.id, x: sel.pt.x, y: sel.pt.y, kind: meta.kind, h: meta.h, flip: meta.flip, added: meta.added };
          sel.updateTree!(edit);
          patch.trees[sel.id] = edit;
          persist();
        });
        const removeBtn = makeBtn('🗑 Remove', 'Hide/remove this tree', () => {
          sel.hidden = true;
          sel.setHidden?.(true);
          patch.trees[sel.id] = {
            id: sel.id,
            x: sel.pt.x,
            y: sel.pt.y,
            kind: meta.kind,
            h: meta.h,
            flip: meta.flip,
            hidden: true,
            added: meta.added,
          };
          selectedObjId = null;
          persist();
          showToast(`Removed ${sel.label}`);
        });
        removeBtn.style.cssText = btnStyle(false, true);
        contextArea.append(flipBtn, smaller, bigger, removeBtn);
      }
    } else {
      const hint = document.createElement('span');
      hint.style.cssText = 'color:#c6d9f5;';
      hint.textContent = 'Drag any tree, sign, game, critter, friend, or prop (kettle, bells, drifts…) · Drag open snow to pan · Scroll to zoom';
      contextArea.appendChild(hint);
    }

    const hiddenTrees = objs.filter((o) => o.kind === 'tree' && o.hidden);
    if (hiddenTrees.length > 0) {
      const restore = makeBtn(`♻ Restore Hidden (${hiddenTrees.length})`, 'Restore all hidden trees', () => {
        for (const t of hiddenTrees) {
          t.hidden = false;
          t.setHidden?.(false);
          if (patch.trees[t.id]) patch.trees[t.id]!.hidden = false;
        }
        persist();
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
    const pt = clientToPainting(e.clientX, e.clientY);
    cursorPaintingPt = roundPt(pt);

    if (tool === 'draw') {
      dragMode = 'draw';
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
      openCommentPop(e.clientX, e.clientY, hitPin ?? undefined, pt);
      return;
    }

    if (tool === 'paths') {
      const hitNode = findNodeAt(pt);
      if (hitNode) {
        dragMode = 'node';
        dragNodeId = hitNode;
        selectedNodeId = hitNode;
        const graph = effectiveTrailGraph(patch, TRAIL_NODES, TRAIL_EDGES);
        const npt = graph.nodes[hitNode]!;
        dragOffset = { x: npt.x - pt.x, y: npt.y - pt.y };
        panLastClient = { x: e.clientX, y: e.clientY };
        return;
      }
      const hitEdge = !linkFromNodeId ? findEdgeAt(pt) : null;
      if (hitEdge) {
        const newId = `custom${customCounter++}`;
        splitTrailEdge(patch, hitEdge.a, hitEdge.b, newId, hitEdge.pt, TRAIL_EDGES);
        dragMode = 'node';
        dragNodeId = newId;
        selectedNodeId = newId;
        dragOffset = { x: hitEdge.pt.x - pt.x, y: hitEdge.pt.y - pt.y };
        panLastClient = { x: e.clientX, y: e.clientY };
        hoveredEdge = null;
        persist();
        showToast(`Split ${hitEdge.a} ↔ ${hitEdge.b} with "${newId}"`);
        return;
      }
      if (e.shiftKey) {
        const newId = `custom${customCounter++}`;
        patch.trailNodes[newId] = roundPt(pt);
        selectedNodeId = newId;
        persist();
        showToast(`Added trail node "${newId}"`);
        return;
      }
      linkFromNodeId = null;
      dragMode = 'pan';
      panLastClient = { x: e.clientX, y: e.clientY };
      refreshToolbar();
      return;
    }

    // Move tool: check if pointer grabbed an editable object
    const hitObj = findObjectAt(pt);
    if (hitObj) {
      selectedObjId = hitObj.id;
      dragMode = 'object';
      dragObj = hitObj;
      dragOffset = { x: hitObj.pt.x - pt.x, y: hitObj.pt.y - pt.y };
      refreshToolbar();
      return;
    }

    selectedObjId = null;
    dragMode = 'pan';
    panLastClient = { x: e.clientX, y: e.clientY };
    refreshToolbar();
  });

  overlayCanvas.addEventListener('dblclick', (e) => {
    if (!active || tool !== 'paths') return;
    e.preventDefault();
    const pt = roundPt(clientToPainting(e.clientX, e.clientY));
    if (findNodeAt(pt)) return;
    const newId = `custom${customCounter++}`;
    patch.trailNodes[newId] = pt;
    if (linkFromNodeId) {
      toggleTrailEdge(patch, linkFromNodeId, newId, TRAIL_EDGES);
    }
    selectedNodeId = newId;
    linkFromNodeId = newId;
    persist();
    showToast(`Added trail node "${newId}" at (${pt.x}, ${pt.y})`);
  });

  overlayCanvas.addEventListener('pointermove', (e) => {
    if (!active) return;
    const pt = clientToPainting(e.clientX, e.clientY);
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

    if (dragMode === 'node' && dragNodeId) {
      if (Math.hypot(e.clientX - panLastClient.x, e.clientY - panLastClient.y) > 4) {
        patch.trailNodes[dragNodeId] = roundPt({ x: pt.x + dragOffset.x, y: pt.y + dragOffset.y });
      }
      return;
    }

    if (dragMode === 'pan') {
      const rect = getCanvasRect();
      const cam = scene.cameras.main;
      const dxCss = e.clientX - panLastClient.x;
      const dyCss = e.clientY - panLastClient.y;
      panLastClient = { x: e.clientX, y: e.clientY };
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
    if (dragMode === 'draw' && activeStroke) {
      activeStroke = null;
      persist();
    } else if (dragMode === 'object' && dragObj) {
      recordObjectMove(dragObj);
      dragObj = null;
    } else if (dragMode === 'node' && dragNodeId) {
      const movedPx = Math.hypot(e.clientX - panLastClient.x, e.clientY - panLastClient.y);
      if (movedPx <= 4) {
        // Pure click on a trail node -> connect/disconnect edge!
        if (!linkFromNodeId) {
          linkFromNodeId = dragNodeId;
        } else if (linkFromNodeId === dragNodeId) {
          linkFromNodeId = null;
        } else {
          const action = toggleTrailEdge(patch, linkFromNodeId, dragNodeId, TRAIL_EDGES);
          showToast(action === 'added' ? `Linked ${linkFromNodeId} ↔ ${dragNodeId}` : `Removed edge ${linkFromNodeId} ↔ ${dragNodeId}`);
          linkFromNodeId = null;
          persist();
        }
      } else {
        persist();
      }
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
    if (e.key === '1') setTool('move');
    else if (e.key === '2') setTool('paths');
    else if (e.key === '3') setTool('comment');
    else if (e.key === '4') setTool('draw');
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && patch.strokes.length > 0) {
      e.preventDefault();
      patch.strokes.pop();
      persist();
    } else if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') {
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
        const p = p2o(o.pt);
        if (p.x < -120 || p.x > rect.width + 120 || p.y < -120 || p.y > rect.height + 120) continue;
        const isSel = o.id === selectedObjId;
        const isHov = o.id === hoveredObjId;
        const badge = KIND_BADGE[o.kind];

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
          const text = `${o.label} (${Math.round(o.pt.x)}, ${Math.round(o.pt.y)})`;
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
  };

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
