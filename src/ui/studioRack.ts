/** Tap to pick up or slide onto a large seat. Resolve overlapping margins by distance. */
export function rackItem(button: HTMLButtonElement, targets: HTMLElement[], pick: () => void, drop: (i: number, event: PointerEvent) => void, tap = 32, margin = 36) {
  let start: PointerEvent | undefined;
  button.onpointerdown = e => {
    if (!e.isPrimary) return;
    start = e;
    button.setPointerCapture(e.pointerId);
  };
  button.onpointermove = e => {
    if (start?.pointerId !== e.pointerId) return;
    button.style.translate = (e.clientX - start.clientX) + 'px ' + (e.clientY - start.clientY) + 'px';
    button.style.zIndex = '5';
  };
  button.onlostpointercapture = () => {
    start = undefined;
    button.style.translate = button.style.zIndex = '';
  };
  button.onpointerup = e => {
    if (start?.pointerId !== e.pointerId) return;
    if (Math.hypot(e.clientX - start.clientX, e.clientY - start.clientY) < tap) return pick();
    let best = -1, nearest = Infinity;
    targets.forEach((target, i) => {
      const r = target.getBoundingClientRect();
      const dx = Math.abs(e.clientX - r.x - r.width / 2);
      const dy = Math.abs(e.clientY - r.y - r.height / 2);
      if (dx <= r.width / 2 + margin && dy <= r.height / 2 + margin && Math.hypot(dx, dy) < nearest) {
        nearest = Math.hypot(dx, dy);
        best = i;
      }
    });
    if (best >= 0) drop(best, e);
  };
  button.onclick = e => { if (!e.detail) pick(); };
}

export function rackTile(tile: HTMLButtonElement, target: HTMLElement, choose: () => void) {
  rackItem(tile, [target], choose, choose, 60, 56);
}

export function rackGesture<T extends string>(
  card: HTMLButtonElement, targets: Map<T, HTMLElement>, apply: (target?: T) => void,
) {
  const keys = [...targets.keys()];
  rackItem(card, [...targets.values()], () => apply(), i => apply(keys[i]), 12);
}
/** Big picture buttons support a tap anywhere on the tile or a forgiving drop on the board. */
export function studioRack<T extends string>(
  rack: HTMLElement,
  board: HTMLElement,
  choices: readonly T[],
  paint: (ctx: CanvasRenderingContext2D, choice: T) => void,
  choose: (choice: T, point?: { x: number; y: number }) => void,
): void {
  for (const choice of choices) {
    const tile = document.createElement('button');
    tile.ariaLabel = choice;
    const picture = document.createElement('canvas');
    picture.width = picture.height = 100;
    paint(picture.getContext('2d')!, choice);
    tile.append(picture);
    rack.append(tile);
    rackItem(tile, [board], () => choose(choice), (_, e) => {
      const box = board.getBoundingClientRect();
      const norm = (v: number) => Math.max(-1, Math.min(1, v));
      choose(choice, {
        x: norm((4 * (e.clientX - box.left)) / box.width - 2),
        y: norm((4 * (e.clientY - box.top)) / box.height - 2),
      });
    }, 24, 48);
  }
}
