import { lineGroup } from '../content';
import { Picnic, guests, motifs, settings, type Item } from '../core/lantern/picnic';
import type { Services } from '../services';
import { rackItem } from './studioRack';
import './picnic.css';
import { pageRect } from './stayWide';

export const marks = { heart: '🩷', star: '⭐', leaf: '🍃' };
const icons: Partial<Record<Item, string>> = {
  cup: '🍵', spoon: '🥄', teapot: '🫖',
  sandwich: '🥪',  heart: '🍵🩷', star: '🍵⭐', leaf: '🍵🍃',
};

export function openPicnic({ progress, lines }: Services, resume: () => void) {
  const game = new Picnic();
  const calm = progress.child.calm || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dialog = document.createElement('dialog');
  dialog.className = 'picnic';
  dialog.ariaLabel = 'Pine-Needle Picnic Glade';
  let cloth = progress.child.picnicCloth ?? 'heart';
  let selected: Item | undefined;
  let demo: Animation | undefined;
  const cues = lineGroup('picnic.');
  function say(key: string, item?: Item, index?: number) {
    const names: Partial<Record<Item, string>> = {
      heart: 'pink heart cup', star: 'yellow star cup', leaf: 'green leaf cup', tart: 'berry tart',
    };
    if (item) lines.setSlot('dish', names[item] ?? item);
    if (index !== undefined) lines.setSlot('guest', guests[index]);
    if (key === 'scone') lines.setSlot('left', String(6 - game.seats.reduce((n, seat) => n + seat.scones, 0)));
    const id = 'picnic.' + key;
    if (cues.includes(id)) lines.say(id);
    for (const slot of ['dish', 'guest', 'left']) lines.setSlot(slot, '');
  }
  function add<K extends keyof HTMLElementTagNameMap>(tag: K, parent: HTMLElement, css = '') {
    const el = document.createElement(tag);
    el.className = css;
    parent.append(el);
    return el;
  }
  function control(parent: HTMLElement, name: string, picture: string) {
    const el = add('button', parent);
    el.ariaLabel = name;
    el.textContent = picture;
    return el;
  }
  // Flat symbols at the same scale on the rack, goal card and place mats.
  function picture(parent: HTMLElement, item: Item) {
    const icon = add('span', parent, 'dish ' + item);
    icon.textContent = icons[item] ?? '';
  }
  const bar = add('header', dialog);
  const back = control(bar, 'Back', '↩️');
  const card = control(bar, 'Repeat', '');
  const mode = control(bar, 'Free play', '');
  const help = control(bar, 'Help', '❓');
  const clear = control(bar, 'Clear', '🧹');
  const table = add('div', dialog, 'places');
  const seats = guests.map((guest, i) => {
    const seat = control(table, guest, '');
    const plush = add('span', seat, 'guest');
    plush.style.backgroundImage = 'url(assets/lantern/plush/' + guest + '.webp)';
    const badge = add('span', seat, 'badge');
    const dishes = add('span', seat, 'dishes');
    const reaction = add('span', seat, 'reaction');
    seat.onclick = () => serve(selected ?? game.goal ?? 'teapot', i);
    return { seat, plush, badge, dishes, reaction };
  });
  const rack = add('div', dialog, 'picnic-rack');
  const choices = new Map<Item, HTMLButtonElement>();
  const clothButton = control(rack, 'Tablecloth', '');
  const targets = seats.map(s => s.seat);
  for (const item of [...settings, 'scone', ...motifs, 'sandwich', 'tart'] as const) {
    const button = control(rack, item, '');
    picture(button, item);
    choices.set(item, button);
    rackItem(button, targets, () => {
      selected = item;
      draw();
      say('pick', item);
    }, i => serve(item, i));
  }

  function draw() {
    demo?.cancel();
    dialog.dataset.cloth = cloth;
    clothButton.textContent = marks[cloth];
    mode.ariaLabel = game.free ? 'Guided play' : 'Free play';
    mode.textContent = game.free ? '📋' : '🌈';
    clear.hidden = !game.free;
    const goal = game.goal;
    const left = 6 - game.seats.reduce((n, seat) => n + seat.scones, 0);
    card.textContent = goal ? '' : '🌈 ';
    for (let n = 0; n < (goal === 'scone' ? left : 1); n++) picture(card, goal ?? selected ?? 'teapot');
    for (const [item, button] of choices) {
      button.classList.toggle('hint', item === goal);
      button.ariaPressed = String(item === selected);
    }
    seats.forEach(({ seat, badge, dishes, plush, reaction }, i) => {
      const { items, scones } = game.seats[i];
      seat.classList.toggle('hint', !!goal && game.accepts(goal, i));
      badge.textContent = marks[motifs[i]];
      dishes.replaceChildren();
      for (const item of items) picture(dishes, item);
      for (let n = 0; n < scones; n++) picture(dishes, 'scone');
      reaction.textContent = '';
      plush.style.backgroundPosition = '0 0';
    });
  }
  function prompt() { say(game.goal ?? 'free'); }
  function serve(item: Item, i: number) {
    const wasFree = game.free;
    const accepted = game.serve(item, i);
    if (!wasFree) selected = undefined;
    else selected = item;
    draw();
    if (!accepted) return prompt();
    const { plush, reaction } = seats[i];
    plush.style.backgroundPosition = item === 'tart' ? '100% 100%' : '100% 0';
    reaction.textContent = item === 'teapot' ? '♨️🍵' : item === 'tart' ? '🫐😋' :
      item === 'sandwich' ? '🥪🤭' : item === 'scone' ? '😆' : '💕';
    if (!calm) {
      plush.animate([{ rotate: '-6deg' }, { rotate: '6deg' }, { rotate: '0deg' }], 480);
      reaction.animate([{ translate: '0 24px', opacity: 0 }, { translate: '0 0', opacity: 1 }], 650);
    }
    if (wasFree) say(item === 'teapot' ? 'pour' : item === 'scone' ? 'munch' :
      item === 'sandwich' || item === 'tart' ? item : 'serve', item, i);
    else if (game.free && item !== 'teapot') say('finish');
    else prompt();
  }
  clothButton.onclick = () => {
    cloth = motifs[(motifs.indexOf(cloth) + 1) % motifs.length];
    progress.setPicnicCloth(cloth);
    draw();
    say('cloth');
  };
  mode.onclick = () => { game.free = !game.free; selected = undefined; draw(); prompt(); };
  clear.onclick = () => { game.clear(); selected = undefined; draw(); say('clear'); };
  card.onclick = prompt;
  help.onclick = () => {
    selected = game.goal ?? 'teapot';
    draw();
    say('help');
    if (calm) return;
    const from = choices.get(selected)!;
    const a = pageRect(from);
    const b = pageRect(targets.find((_, i) => game.accepts(selected!, i))!);
    const x = b.x + b.width / 2 - a.x - a.width / 2;
    const y = b.y + b.height / 2 - a.y - a.height / 2;
    demo = from.animate([{ translate: '0 0' }, { translate: x + 'px ' + y + 'px' }], { duration: 1450, iterations: 2 });
  };
  back.onclick = () => dialog.close();
  dialog.onclose = () => {
    demo?.cancel();
    lines.stop();
    dialog.remove();
    resume();
  };
  document.body.append(dialog);
  dialog.showModal();
  draw();
  prompt();
  return () => dialog.close();
}
