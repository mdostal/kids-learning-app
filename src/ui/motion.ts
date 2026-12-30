import './motion.css';

/**
 * One pill behind a row of tabs that slides to the picked one (`aria-selected`). The row has to stay in the
 * page while the pick changes. Its places are the row's own (offsetLeft), so a turned page does not matter.
 * Returns the way to stop.
 */
export function pillGlide(list: HTMLElement): () => void {
  const pill = document.createElement('span');
  pill.className = 'mt-pill';
  pill.setAttribute('aria-hidden', 'true');
  list.classList.add('mt-pill-list');
  list.prepend(pill);

  const place = (): void => {
    const tab = list.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!tab || tab.offsetWidth === 0) return;
    for (const [name, px] of [['x', tab.offsetLeft], ['y', tab.offsetTop], ['w', tab.offsetWidth], ['h', tab.offsetHeight]] as const)
      pill.style.setProperty(`--mt-pill-${name}`, `${px}px`);
    // Its first place is drawn before it may slide.
    if (!('ready' in pill.dataset)) requestAnimationFrame(() => (pill.dataset.ready = ''));
  };

  const picked = new MutationObserver(place);
  picked.observe(list, { subtree: true, attributeFilter: ['aria-selected'] });
  const sized = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place);
  sized?.observe(list);
  place();
  return () => {
    picked.disconnect();
    sized?.disconnect();
    pill.remove();
  };
}
