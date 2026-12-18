import type Phaser from 'phaser';
import { lineGroup } from '../content';
import { CAST } from '../core/lantern/cast';
import { plushSpecFor } from '../core/lantern/plushSprites';
import { dyes, prints, rack, Runway, type Cloth, type Piece } from '../core/runway';
import { supplies } from '../core/studioSupplies';
import type { CastSkin } from '../lantern/rig';
import type { Services } from '../services';
import { colors, cutout, dress, swatch, symbols } from './runwayArt';
import { rackItem } from './studioRack';
import { goalCard, swatch as tintSwatch } from './studioSwatch';
import './runway.css';

const cues = lineGroup('runway.');
const trays = {
  top:'👕', bottom:'👖', full:'👗', coat:'🧥', shoes:'👢', trim:'🧣',
  vanity:'🎀', paint:'🎨', friends:'🐾', gifts:'🎁',
};

function tile(draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 100;
  draw(canvas.getContext('2d')!);
  return canvas;
}

export function openRunway(scene: Phaser.Scene, { progress, lines }: Services, finish: (skin: CastSkin) => void) {
  const child = progress.child;
  const game = new Runway(child.runway);
  const dialog = document.createElement('dialog');
  dialog.className = 'runway';
  dialog.setAttribute('aria-label','Runway Atelier');
  const calm = child.calm || matchMedia('(prefers-reduced-motion: reduce)').matches;
  let tray: keyof typeof trays = 'top';
  let hint: HTMLElement | undefined;

  function say(key: string) {
    const [verb,...item] = key.split(' ');
    const order = ['find','tea','ranch','parade'].includes(verb);
    const label = CAST.find(friend => friend.id === key)?.name ?? key;
    const id = order ? 'runway.' + verb : 'runway.' + key;
    lines.setSlot('garment', order ? item.join(' ') : label);
    lines.sayAs('pip', cues.includes(id) ? id : 'runway.name');
    lines.setSlot('garment','');
  }

  function portrait(skin: CastSkin, preview = false) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 320;
    const c = canvas.getContext('2d')!;
    const atlas = scene.textures.get(plushSpecFor(skin)!.key).getSourceImage() as HTMLImageElement;
    c.drawImage(atlas,0,0,256,320,0,0,256,320);
    if (preview) dress(c,skin,game.look);
    return canvas;
  }

  function render(cue?: string) {
    dialog.replaceChildren();
    hint = undefined;
    const goal = game.goal;
    const skin = game.book.model;
    const gifts = supplies(child,skin);
    function row(name: string) {
      const r = document.createElement('div');
      r.className = name;
      dialog.append(r);
      return r;
    }
    function button(r: HTMLElement, key: string, icon: string | HTMLElement, fn?: () => void) {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-label',key);
      b.append(icon);
      if (fn) b.onclick = fn;
      r.append(b);
      return b;
    }
    const bar = row('controls');
    button(bar,goal ? 'free play' : 'learn',goal ? '🎨' : '🧺',() => {
      if (game.free) game.guide(); else game.free = true;
      render();
    });
    button(bar,'help','?',() => {
      say(goal?.cue ?? 'free');
      hint?.classList.add('hint');
      if (!calm && hint) {
        const from = hint.getBoundingClientRect(), to = mirror.getBoundingClientRect();
        const hand = document.createElement('span');
        hand.textContent = '👆';
        hand.style.cssText = 'position:fixed;pointer-events:none;z-index:8;font-size:58px';
        hand.style.left = (from.left + 28) + 'px';
        hand.style.top = (from.top + 35) + 'px';
        dialog.append(hand);
        const dx = to.left + to.width/2 - from.left - 28;
        const dy = to.top + to.height*.7 - from.top - 35;
        const demo = hand.animate([{translate:'0 0'}, {translate:dx + 'px ' + dy + 'px'}], {duration:1350,iterations:2});
        demo.onfinish = () => hand.remove();
      }
    });
    const mirror = row('mirror');
    const model = portrait(skin,true);
    mirror.append(model);
    button(bar,'twirl','↻',() => {
      if (!calm) model.animate([{transform:'rotateY(0deg)'},{transform:'rotateY(360deg)'}],900);
      say('twirl');
    });
    if (!goal) button(bar,'undo','⌫',() => { game.look = game.look.slice(0,-1); render('undo'); });
    button(bar,'walk home','🏡',() => dialog.close());
    const shelf = row('shelf');
    const choices = row('choices');

    function choose(value: Piece | Partial<Cloth>, name: string) {
      if (!game.choose(value)) { say(name); hint?.classList.add('hint'); return; }
      render(game.goal ? undefined : goal ? 'free' : name);
    }
    function card(key:string, icon:string | HTMLElement, fn:()=>void) {
      const b = button(choices,key,icon);
      rackItem(b,[mirror],fn,fn);
      if (!hint || goal?.want === key) hint = b;
      return b;
    }
    const picture = (piece: Piece, cloth: Cloth = game.cloth) => tile(c => cutout(c,{ ...cloth,piece }));
    function garment(piece: Piece) {
      const b = card(piece,picture(piece),() => choose(piece,piece));
      b.setAttribute('aria-pressed', String(game.look.some(l => l.piece === piece)));
    }
    function paint() {
      for (const dye of dyes) {
        card(dye,tintSwatch(symbols[dye], colors[dye]),() => choose({ dye },dye));
      }
      if (!goal) for (const print of prints)
        card(print,tile(c => swatch(c,{ dye:game.cloth.dye, print })),() => choose({ print },print));
    }
    if (goal) {
      const want = goal.want;
      const target = button(shelf,'goal','',() => say(goal.cue));
      goalCard(target, [want === 'color' ? '🌈' : picture(want)]);
      shelf.prepend(goal.scene);
      if (want === 'color') paint(); else goal.choices.forEach(garment);
    } else {
      for (const [name,icon] of Object.entries(trays)) {
        if (name === 'gifts' && !gifts.fabric && !gifts.layers.length) continue;
        const b = button(shelf,name,icon,() => { tray = name as keyof typeof trays; render(name); });
        b.setAttribute('aria-pressed',String(name === tray));
      }
      switch (tray) {
        case 'paint': paint(); break;
        case 'vanity': [...rack.hair,...rack.hat,...rack.nails].forEach(garment); break;
        case 'friends':
          for (const {id} of CAST) card(id,portrait(id),() => { game.book.model = id; render(id); });
          break;
        case 'gifts': {
          const fabric = gifts.fabric;
          if (fabric) card('fabric',tile(c => swatch(c,{ ...game.cloth,fabric })),() => choose({ fabric },'fabric'));
          for (const l of gifts.layers) card(l.piece,picture(l.piece,l),() => {
            game.cloth = { dye:l.dye,print:l.print };
            choose(l.piece,l.piece);
          });
          break;
        }
        default: rack[tray].forEach(garment);
      }
    }
    progress.setRunway(game.book);
    say(cue ?? goal?.cue ?? 'free');
  }

  dialog.onclose = () => {
    lines.stop();
    dialog.remove();
    finish(game.book.model);
  };
  document.body.append(dialog);
  dialog.showModal();
  render();
  return () => { dialog.onclose = null; dialog.close(); dialog.remove(); lines.stop(); };
}
