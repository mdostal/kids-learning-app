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
    let start: PointerEvent | undefined;
    tile.onpointerdown = (e) => {
      if (!e.isPrimary) return;
      start = e;
      tile.setPointerCapture(e.pointerId);
      tile.style.zIndex = '1';
    };
    tile.onpointermove = (e) => {
      if (start?.pointerId !== e.pointerId) return;
      picture.style.translate = e.clientX - start.clientX + 'px ' + (e.clientY - start.clientY) + 'px';
    };
    tile.onlostpointercapture = () => {
      start = undefined;
      picture.style.translate = '';
      tile.style.zIndex = '';
    };
    tile.onpointerup = (e) => {
      if (start?.pointerId !== e.pointerId) return;
      if (Math.hypot(e.clientX - start.clientX, e.clientY - start.clientY) < 24) return choose(choice);
      const box = board.getBoundingClientRect();
      const norm = (v: number) => Math.max(-1, Math.min(1, v));
      if (e.clientX >= box.left - 48 && e.clientX <= box.right + 48 && e.clientY >= box.top - 48 && e.clientY <= box.bottom + 48)
        choose(choice, {
          x: norm((4 * (e.clientX - box.left)) / box.width - 2),
          y: norm((4 * (e.clientY - box.top)) / box.height - 2),
        });
    };
    tile.onclick = (e) => {
      if (e.detail === 0) choose(choice);
    };
  }
}
