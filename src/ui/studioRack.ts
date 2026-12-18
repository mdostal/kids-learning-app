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
