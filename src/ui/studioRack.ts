/** Tap anywhere on a tile or drag it into the generously padded work area. */
export function rackTile(tile: HTMLButtonElement, target: HTMLElement, choose: () => void) {
  let start: PointerEvent | undefined;
  tile.onpointerdown = e => {
    if (!e.isPrimary) return;
    start = e;
    tile.setPointerCapture(e.pointerId);
  };
  tile.onpointermove = e => {
    if (start?.pointerId !== e.pointerId) return;
    tile.style.zIndex = '2';
    tile.style.transform = `translate(${e.clientX-start.clientX}px,${e.clientY-start.clientY}px)`;
  };
  tile.onlostpointercapture = () => {
    tile.style.transform = tile.style.zIndex = '';
    start = undefined;
  };
  tile.onpointerup = e => {
    if (start?.pointerId !== e.pointerId) return;
    const r = target.getBoundingClientRect();
    const near = e.clientX >= r.left-56 && e.clientX <= r.right+56 && e.clientY >= r.top-56 && e.clientY <= r.bottom+56;
    if (near || Math.hypot(e.clientX-start.clientX, e.clientY-start.clientY) <= 60) choose();
  };
  tile.onclick = e => { if (!e.detail) choose(); };
}
