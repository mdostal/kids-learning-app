import type Phaser from 'phaser';
import { line, lineGroup } from '../../content';
import { rack, starter, stitch, orders, missing, type Pattern, type Part } from '../../core/lantern/tailor';
import { services } from '../../services';
import { pageRect } from '../../ui/stayWide';
import { rackTile } from '../../ui/studioRack';
import { paintFriend, swatches, token } from './tailorArt';
import './tailor.css';
import { pauseNow } from '../pauseNow';

const symbols = {
  velvet: '◆', fleece: '●', felt: '▲',
  button: '⊞', spots: '⠿', stripes: '☰', cross: '×  ×', flower: '✿ ✿', dash: '≋ ≋',
};
function icon(scene: Phaser.Scene, tile: HTMLButtonElement, part: Part, p: Pattern) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 100;
  tile.append(canvas);
  const c = canvas.getContext('2d')!;
  c.translate(50,50);
  if (part === 'body' || part === 'ears') {
    const sample = document.createElement('canvas');
    sample.width = 256;
    sample.height = 320;
    paintFriend(scene, sample.getContext('2d')!, p, false);
    if (part === 'body') c.drawImage(sample,-40,-50,80,100);
    else c.drawImage(sample, 38, 0, 180, 158, -50,-44,100,88);
  } else if (part === 'heart') {
    c.scale(p.heart === 'oak' ? 2.6 : 2, 2.6);
    token(c, p.heart);
  } else {
    c.font = part === 'cheeks' ? 'bold 33px sans-serif' : 'bold 58px sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    if (part === 'fur') {
      c.fillStyle = swatches[p.fur];
      c.beginPath();
      c.roundRect(-42,-42,84,84,22);
      c.fill();
    }
    c.fillStyle = part === 'cheeks' ? '#a34056' : '#483647';
    c.fillText(symbols[p[part]], 0, 2, 94);
  }
}

export function openTailor(scene: Phaser.Scene, calm: boolean, finish: () => void) {
  const { progress, lines } = services(scene);
  const saved = progress.child.tailor;
  let completed = saved?.goals ?? 0;
  let lesson: 0 | 1 = completed === 1 ? 1 : 0;
  let free = completed === 2;
  const p = { ...(saved?.pattern ?? starter) };
  const still = calm || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const room = document.createElement('div');
  room.className = 'tailor';
  room.setAttribute('role', 'dialog');
  const stage = document.createElement('section');
  const tools = document.createElement('div');
  const picture = document.createElement('canvas');
  picture.width = 256;
  picture.height = 320;
  const shelf = document.createElement('aside');
  const actions = document.createElement('div');
  stage.append(tools, picture, actions);
  room.append(stage, shelf);
  const cues = lineGroup('tailor.');
  function say(key: string) {
    const id = cues.find(id => id === 'tailor.' + key);
    if (id) lines.say(id);
  }
  function button(parent: HTMLElement, name: string, symbol = '') {
    const b = document.createElement('button');
    b.setAttribute('aria-label', name);
    b.textContent = symbol;
    parent.append(b);
    return b;
  }
  const back = button(tools, 'Back', '↩');
  const mode = button(tools, 'Free play', '🎨');
  const repeat = button(tools, 'Listen', '🔊');
  const help = button(tools, 'Help', '?');
  const sew = button(actions, 'Stitch', '🪡');
  sew.dataset.sew = '';
  const tiles = new Map<string, HTMLButtonElement>();
  function refresh(sewn = false) {
    paintFriend(scene, picture.getContext('2d')!, p, sewn);
    room.dataset.mode = free ? 'free' : lesson ? 'deep' : 'light';
    mode.setAttribute('aria-pressed', String(free));
    for (const [key, tile] of tiles) {
      tile.setAttribute('aria-pressed', String(Object.values<string>(p).includes(key)));
      tile.toggleAttribute('data-clue', !free && Object.values<string>(orders[lesson]).includes(key));
    }
  }
  for (const part of Object.keys(rack) as Part[]) {
    const row = document.createElement('div');
    shelf.append(row);
    for (const value of rack[part]) {
      const tile = button(row, value);
      tiles.set(value, tile);
      icon(scene, tile, part, { ...starter, [part]: value });
      rackTile(tile, picture, () => {
        Object.assign(p, { [part]: value });
        refresh();
        if (part === 'ears' || part === 'heart') {
          const slot = part === 'ears' ? 'earStyle' : 'wood';
          lines.setSlot(slot, value);
          say(part);
          lines.setSlot(slot, '');
        } else say(value);
      });
    }
  }
  const prompt = () => say(free ? 'free' : lesson ? 'deep' : 'light');
  repeat.onclick = prompt;
  mode.onclick = () => { free = !free; refresh(); prompt(); };
  let hand: HTMLElement | undefined;
  function demonstrate() {
    hand?.remove();
    const part = missing(p, lesson)[0];
    const order: Partial<Pattern> = orders[lesson];
    const tile = free ? tiles.get('flower')! : part ? tiles.get(order[part]!)! : sew;
    const from = pageRect(tile);
    const to = pageRect(picture);
    const finger = document.createElement('span');
    hand = finger;
    finger.dataset.guide = '';
    finger.textContent = '👆';
    finger.style.left = from.x + 12 + 'px';
    finger.style.top = from.y + 36 + 'px';
    room.append(finger);
    const move = still || tile === sew
      ? 'none' : `translate(${to.x + to.width/2-from.x}px,${to.y+to.height/2-from.y}px)`;
    finger.animate([{transform:'none'}, {transform:move}, {transform:move}], {duration:1800, iterations:2}).onfinish = () => finger.remove();
  }
  help.onclick = () => { say('help'); demonstrate(); };
  sew.onclick = () => {
    const result = stitch(p, free ? null : lesson, completed);
    if (!result) { prompt(); demonstrate(); return; }
    progress.wearPlush(result);
    completed = result.goals;
    if (!free) {
      free = lesson === 1;
      lesson = lesson ? 0 : 1;
    }
    refresh(true);
    if (!still) picture.animate([
      { transform: 'scale(.92)' }, { transform: 'scale(1.06)' }, { transform: 'scale(1)' },
    ], { duration: 480, easing: 'ease-out' });
    if (free) lines.say(line('tailor.done'));
    else prompt();
    sew.textContent = '✓';
  };
  room.addEventListener('pointerdown', () => { hand?.remove(); sew.textContent = '🪡'; });
  const close = () => { room.remove(); lines.stop(); };
  back.onclick = () => {
    scene.events.off('shutdown', close);
    close();
    scene.scene.resume();
    finish();
  };
  scene.events.once('shutdown', close);
  pauseNow(scene);
  document.body.append(room);
  refresh();
  prompt();
}
