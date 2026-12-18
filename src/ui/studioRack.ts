/** A short tap applies to the selected piece. Longer gestures snap to the
 * nearest destination within a finger's width. Pointer capture keeps a drag
 * alive across the gaps between cards. */
export function rackGesture<T extends string>(
  card: HTMLButtonElement, targets: Map<T, HTMLElement>, apply: (target?: T) => void,
): void {
  card.onpointerdown = start => {
    if (!start.isPrimary || start.button !== 0) return;
    card.setPointerCapture(start.pointerId);
    let dragging = false;
    card.onpointermove = event => {
      if (event.pointerId !== start.pointerId) return;
      const dx = event.clientX - start.clientX;
      const dy = event.clientY - start.clientY;
      if (Math.hypot(dx, dy) > 12) dragging = true;
      if (dragging) {
        card.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
        card.style.zIndex = '2';
      }
    };
    card.onlostpointercapture = () => {
      card.style.transform = card.style.zIndex = '';
      card.onpointermove = card.onpointerup = null;
    };
    card.onpointerup = event => {
      if (event.pointerId !== start.pointerId) return;
      if (!dragging) return apply();
      let nearest: T | undefined;
      let distance = Infinity;
      for (const [id, element] of targets) {
        const r = element.getBoundingClientRect();
        const { clientX: x, clientY: y } = event;
        if (x < r.left - 36 || x > r.right + 36 || y < r.top - 36 || y > r.bottom + 36) continue;
        const d = Math.hypot(r.left + r.width / 2 - x, r.top + r.height / 2 - y);
        if (d < distance) { distance = d; nearest = id; }
      }
      if (nearest) apply(nearest);
    };
  };
  card.onclick = event => { if (event.detail === 0) apply(); };
}
