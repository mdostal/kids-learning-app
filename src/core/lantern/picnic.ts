export const motifs = ['heart', 'star', 'leaf'] as const;
export type Motif = typeof motifs[number];
export const settings = ['cup', 'plate', 'spoon', 'tray', 'napkin', 'saucer', 'teapot'] as const;
export type Item = typeof settings[number] | Motif | 'scone' | 'sandwich' | 'tart';
export const guests = ['pip', 'puff', 'plum'] as const;

function table() {
  return guests.map(() => ({ items: new Set<Item>(), scones: 0 }));
}

export class Picnic {
  free = false;
  private guided = table();
  private sandbox = table();
  private step = 0;

  get seats() { return this.free ? this.sandbox : this.guided; }
  get goal(): Item | undefined {
    if (this.free) return;
    if (this.step < settings.length) return settings[this.step];
    if (this.step === settings.length) return 'scone';
    return motifs[this.guided.findIndex(s => !motifs.some(m => s.items.has(m)))];
  }

  accepts(item: Item, index: number): boolean {
    const seat = this.seats[index];
    if (!seat) return false;
    if (this.free) return true;
    if (this.step > settings.length) return item === motifs[index] && !seat.items.has(item);
    return item === this.goal && (item === 'scone' ? seat.scones < 2 : !seat.items.has(item));
  }

  serve(item: Item, index: number): boolean {
    if (!this.accepts(item, index)) return false;
    const seat = this.seats[index];
    if (item === 'scone') seat.scones = seat.scones % 2 + 1;
    else {
      if (motifs.some(m => item === m) || item === 'cup') {
        for (const m of motifs) seat.items.delete(m);
        seat.items.delete('cup');
      }
      seat.items.add(item);
    }
    if (this.free) return true;
    // Settings for each guest, then one shared tray and pot, and linens and saucers for each.
    if (this.step > settings.length) {
      if (!this.goal) {
        this.free = true;
        this.step = 0;
        this.guided = table();
      }
    } else if (item === 'tray' || item === 'teapot' || !this.seats.some((_, i) => this.accepts(item, i))) {
      this.step++;
      if (item === 'teapot') this.free = true;
    }
    return true;
  }

  clear() {
    if (this.free) this.sandbox = table();
  }
}
