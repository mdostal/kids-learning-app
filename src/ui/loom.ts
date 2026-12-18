import { lineGroup } from '../content';
import { Loom, dyes, fibers, prints, patternStamp } from '../core/lantern/loom';
import type { Services } from '../services';
import { rackItem } from './studioRack';
import { goalCard, swatch } from './studioSwatch';
import './loom.css';

function button(parent: HTMLElement, name: string, icon: string, tap?: () => void) {
  const b = document.createElement('button');
  b.ariaLabel = name;
  b.textContent = icon;
  if (tap) b.onclick = tap;
  parent.append(b);
  return b;
}

function chip(n: number) {
  const [, mark, tint] = dyes[n];
  return swatch(mark, tint);
}

export function loomDoor({ progress, lines }: Services, skin: () => string, pause: () => void, resume: () => void) {
  const door = button(document.body, 'Silk Road dye loom', '🧶', open);
  door.className = 'loom-door';
  const dialog = document.createElement('dialog');
  dialog.className = 'loom';
  dialog.ariaLabel = 'Silk Road bazaar pavilion';
  document.body.append(dialog);
  const game = new Loom();
  const calm = progress.child.calm || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cues = lineGroup('loom.');
  function say(id: string, choice = '', next = '') {
    lines.setSlot('choice', choice);
    lines.setSlot('next', next);
    lines.setSlot('style', prints[game.print]);
    if (cues.includes('loom.' + id)) lines.say('loom.' + id);
    for (const slot of ['choice', 'next', 'style']) lines.setSlot(slot, '');
  }
  function open() {
    pause();
    dialog.showModal();
    draw();
    repeat();
  }
  function close(wear = false) {
    if (wear) {
      const id = skin();
      progress.setOutfit(id, { ...progress.outfitOf(id), hat: true, fabric: game.recipe, preferFabric: true });
    }
    lines.stop();
    dialog.close();
    resume();
    if (wear) say('wear');
  }
  dialog.oncancel = e => { e.preventDefault(); close(); };
  function row(tag: string) {
    const el = document.createElement(tag);
    dialog.append(el);
    return el;
  }
  const bar = row('header');
  button(bar, 'Back', '↩', () => close());
  const goal = button(bar, 'Repeat', '', repeat);
  const mode = button(bar, 'Free play', '🎨', () => { game.toggle(); draw(); repeat(); });
  button(bar, 'Help', '?', help);
  const wear = button(bar, 'Wear fabric', '🧢', () => close(true));
  const bench = row('section');
  const materials = row('aside');
  bench.append(materials);
  const cloth = document.createElement('canvas');
  cloth.width = 384;
  cloth.height = 216;
  bench.append(cloth);
  const tools = row('aside');
  bench.append(tools);
  const send = button(tools, 'Send order', '🐪', () => { game.finish(); draw(); repeat(); });
  const clear = button(tools, 'Clear', '🧹', () => { game.clear(); draw(); repeat(); });
  const rack = row('footer');
  const vats = dyes.slice(0,4).map(([name], i) => {
    const vat = button(rack, name, '');
    vat.append(chip(i));
    function dip() {
      game.dip(i);
      draw();
      if (game.free) {
        if (game.bath !== null) say('first', name);
        else say('choice', dyes[Number(game.threads.slice(-1))][0]);
      } else repeat();
    }
    rackItem(vat, [cloth], dip, () => dip());
    return vat;
  });
  const textures = fibers.map((name, i) => button(materials, name, ['〰','🧶','⋮⋮⋮'][i], () => {
    const free = game.free;
    game.choose(i);
    draw();
    say(free ? 'choice' : game.free ? 'unlock' : 'feel', name);
  }));
  const stamps = prints.map((name, i) => button(rack, name, ['☰','▦','⫷','⋀','🌀'][i], () => {
    game.print = i;
    draw();
    say('choice', name);
  }));
  const hand = row('i');
  hand.textContent = '👆';
  const ready = () => !game.free && game.threads === game.order;
  function repeat() {
    if (game.free) say('free');
    else if (game.stage === 1) say('fiber');
    else if (game.order) say(ready() ? 'ready' : 'order', '', dyes[game.next]?.[0]);
    else if (game.bath === 0 || game.bath === 1) say('second', dyes[game.bath][0], dyes[1-game.bath][0]);
    else say('mix');
  }
  function help() {
    repeat();
    const target = game.free ? vats[0] : ready() ? send : game.order ? vats[game.next]
      : game.stage === 1 ? textures[1] : vats[game.bath === 0 ? 1 : 0];
    const start = target.getBoundingClientRect();
    const end = cloth.getBoundingClientRect();
    hand.hidden = false;
    hand.style.left = start.x + start.width/2 - 28 + 'px';
    hand.style.top = start.y + 32 + 'px';
    if (!calm) {
      const move = vats.includes(target) ? 'translate(' + (end.x + end.width/2 - start.x - start.width/2) +
        'px,' + (end.y + end.height/2 - start.y - 32) + 'px)' : 'scale(.7)';
      hand.getAnimations().forEach(a => a.cancel());
      hand.animate([{transform:'none'}, {transform:move}, {transform:'none'}], {duration:1800, iterations:2});
    }
  }
  function draw() {
    hand.hidden = true;
    const { free, stage, bath, threads, order } = game;
    mode.textContent = free ? '🐪' : '🎨';
    mode.ariaLabel = free ? 'Guided orders' : 'Free play';
    wear.disabled = !game.recipe;
    send.hidden = !ready();
    clear.hidden = !free;
    textures.forEach((b,i) => {
      b.hidden = !free && stage !== 1;
      b.ariaPressed = String(game.fiber === i);
    });
    stamps.forEach((b,i) => {
      b.hidden = !free;
      b.ariaPressed = String(game.print === i);
    });
    vats.forEach((b,i) => {
      b.disabled = !free && (stage === 1 || ready());
      b.ariaPressed = String(bath === i);
    });
    if (free) goalCard(goal, [...threads].map(n => chip(+n)), -1);
    else if (order) {
      goalCard(goal, [...order].map(n => chip(+n)), threads.length);
      goal.prepend(['☰','▦','⫷'][stage-2]);
    } else if (stage === 1) goal.textContent = '🧶';
    else goal.replaceChildren(chip(0), '+', chip(1), '→', chip(4));
    if (!goal.childNodes.length) goal.textContent = '🔊';
    const ctx = cloth.getContext('2d')!;
    const { width, height } = cloth;
    ctx.fillStyle = '#fffbed';
    ctx.fillRect(0,0,width,height);
    const recipe = bath === null ? game.recipe : '' + game.print + game.fiber + bath;
    if (!recipe) return;
    const stamp = patternStamp(recipe);
    const image = ctx.createImageData(width,height);
    for (let y=0; y<height; y++) for (let x=0; x<width; x++) {
      const offset = (y*width+x)*4;
      image.data.set(stamp(x/width,y/height),offset);
      image.data[offset+3] = 255;
    }
    ctx.putImageData(image,0,0);
  }
  return {
    hide: () => { door.hidden = true; },
    show: () => { door.hidden = false; },
    remove: () => { door.remove(); dialog.remove(); },
  };
}
