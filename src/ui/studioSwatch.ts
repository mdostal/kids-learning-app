export function swatch(symbol: string, color: string) {
  const chip = document.createElement('span');
  chip.style.backgroundColor = color;
  chip.textContent = symbol;
  return chip;
}

export function goalCard(card: HTMLElement, chips: HTMLElement[], cursor: number) {
  card.replaceChildren(...chips);
  chips[cursor]?.classList.add('current');
}
