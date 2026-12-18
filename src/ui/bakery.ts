import { lineGroup } from '../content';
import { Bakery, type Item } from '../core/lantern/bakery';
import type { Services } from '../services';
import { rackItem } from './studioRack';
import { icon, pastry } from './bakeryArt';
import './bakery.css';

const names: Partial<Record<Item, string>> = {
  rose: 'Pink heart frosting', lime: 'Green star frosting', sky: 'Blue diamond frosting',
  gingerbread: 'Gingerbread cookie', eyes: 'Googly eyes', berry: 'Strawberry',
};

export function openBakery({ progress, lines }: Services, resume: () => void) {
  const child = progress.child;
  const game = new Bakery(!!child.bakeryUnlocked, child.bakeryCake);
  const calm = child.calm || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cues = lineGroup('bakery.');
  const dialog = document.createElement('dialog');
  dialog.className = 'bakery';
  dialog.ariaLabel = 'Village Hearth Bakery';
  const header = document.createElement('header');
  const card = document.createElement('div');
  const counter = document.createElement('main');
  const guest = document.createElement('div');
  const plate = document.createElement('div');
  const rack = document.createElement('footer');
  dialog.append(header, counter, rack);
  counter.append(guest, plate);
  let demo: Animation | undefined;

  function button(label: string, picture: HTMLCanvasElement) {
    const b = document.createElement('button');
    b.ariaLabel = label;
    b.append(picture);
    return b;
  }

  const exit = button('home', icon('home'));
  const mode = button('free play', icon('palette'));
  const help = button('help', icon('help'));
  header.append(exit, mode, card, help);

  function speak(key: string) {
    const id = 'bakery.' + key;
    if (cues.includes(id)) lines.say(id);
  }

  function hint() {
    demo?.cancel();
    const example = rack.querySelector('button[aria-label="' + (game.free ? 'layer' : game.goal) + '"]')!;
    example.classList.add('hint');
    speak(game.free ? 'free' : game.served ? game.goal : game.cue);
    if (calm) return;
    const a = example.getBoundingClientRect(), b = plate.getBoundingClientRect();
    const x = b.left + b.width / 2 - a.left - a.width / 2;
    const y = b.top + b.height / 2 - a.top - a.height / 2;
    demo = example.animate([{ transform: 'none' }, { transform: 'translate(' + x + 'px,' + y + 'px)' },
      { transform: 'none' }], { duration: 1800, easing: 'ease-in-out' });
  }

  function pick(item: Item) {
    if (!game.apply(item)) return hint();
    if (game.free || game.served) progress.saveBakery(game.cake, game.index >= 0);
    render(item);
    if (game.served && !game.free) {
      lines.setSlot('measure', lines.get('bakery.' + game.goal).text);
      speak('next');
      lines.setSlot('measure', '');
    } else if (game.free && !game.served && item !== 'star') {
      lines.setSlot('choice', item === 'layer' ? game.cake.layers === 1 ? 'One layer' : game.cake.layers + ' layers' : names[item] ?? item);
      speak('pick');
      lines.setSlot('choice', '');
    } else speak(game.cue);
  }

  function render(action?: Item) {
    demo?.cancel();
    mode.ariaLabel = game.free ? 'orders' : 'free play';
    mode.replaceChildren(icon(game.free ? 'book' : 'palette'));
    card.replaceChildren();
    if (!game.free) {
      const steps = game.index < 0 || game.index === 3 ? [game.goal] : game.order;
      for (const step of steps) {
        const picture = icon(step);
        if (step === game.goal) picture.className = 'current';
        card.append(picture);
      }
    }
    guest.style.backgroundImage = 'url(./assets/lantern/plush/' + (game.guest % 2 ? 'puff' : 'plum') + '.webp)';
    guest.style.backgroundPosition = game.served ? '100% 0' : '0 0';
    const mixing = !game.free && (game.index < 0 || game.index === 1);
    const food = icon(mixing ? 'bowl' : 'cupcake', game.index === 1 ? game.order[0] === 'half' ? 1 : 2 : game.step);
    if (!mixing) {
      const p = food.getContext('2d')!;
      p.clearRect(0, 0, 100, 100);
      pastry(p, game.cake);
    }
    plate.replaceChildren(food);
    if (!calm && action === 'serve') {
      const distance = guest.getBoundingClientRect().left - plate.getBoundingClientRect().left;
      food.animate([{ transform: 'none' }, { transform: 'translateX(' + distance + 'px) scale(.42)' },
        { transform: 'translateX(' + distance + 'px) scale(.42)' }, { transform: 'none' }], { duration: 1300 });
    } else if (!calm && action === 'whisk') {
      const whisk = icon('whisk');
      plate.append(whisk);
      whisk.animate([{ transform: 'translate(-12%, -15%) rotate(-30deg)' },
        { transform: 'translate(12%, -10%) rotate(10deg)' }], {
        duration: 240, direction: 'alternate', iterations: 4,
      }).onfinish = () => whisk.remove();
    } else if (!calm) food.animate([{ transform: 'scale(.86) rotate(-9deg)' }, { transform: 'none' }], { duration: 380 });
    rack.replaceChildren();
    for (const item of game.rack) {
      const b = button(item, icon(item));
      rackItem(b, [plate, guest], () => pick(item), () => pick(item));
      rack.append(b);
    }
  }

  help.onclick = hint;
  mode.onclick = () => { game.toggle(); render(); speak(game.cue); };
  exit.onclick = () => dialog.close();
  dialog.onclose = () => {
    demo?.cancel();
    lines.stop();
    dialog.remove();
    resume();
  };
  document.body.append(dialog);
  dialog.showModal();
  render();
  speak(game.cue);
  return () => dialog.close();
}
