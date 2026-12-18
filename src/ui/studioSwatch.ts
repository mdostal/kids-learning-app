export function swatch(symbol: string, color: string) {
  const chip = document.createElement('span');
  chip.style.backgroundColor = color;
  chip.textContent = symbol;
  return chip;
}

export function goalCard(card: HTMLElement, chips: (HTMLElement | string)[], cursor = -1) {
  card.replaceChildren(...chips);
  const current = chips[cursor];
  if (current instanceof HTMLElement) current.classList.add('current');
}
