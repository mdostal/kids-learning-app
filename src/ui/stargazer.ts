import { pagePoint, pageRect } from './stayWide';
import { lineGroup } from '../content';
import {
  SKY_H, SKY_W, Stargazer, creatures, nebulas, phases, starCount,
  type Creature, type Lesson, type NebulaColor, type Outcome, type Phase, type Star,
} from '../core/lantern/stargazer';
import { Tones } from '../core/sound';
import type { Services } from '../services';
import './stargazer.css';

export const nebulaShades: Record<NebulaColor, string> = { pink: '#ff8fc7', teal: '#4fd6c8', violet: '#a77bff', gold: '#ffd166' };
const creatureIcons: Record<Creature, string> = { bear: '🐻', fish: '🐟', dragon: '🐉', bunny: '🐰', owl: '🦉' };
const moonIcons: Record<Phase, string> = { crescent: '🌒', half: '🌓', full: '🌕' };
/** What each lesson's finished stars are called when they are joined. */
const shapeNames: Record<Lesson['id'], string> = {
  kite: 'kite', crown: 'crown', dipper: 'dipper', bear: 'bear',
  'letter-m': 'letter M', triangle: 'triangle', 'letter-z': 'letter Z', square: 'square', moon: 'moon',
};
/** A held free-play tool: making stars, or one nebula paint. */
type Tool = 'star' | NebulaColor;

/** The sky's lines and nebula clouds as flat SVG in sky units. */
export function skySvg(stars: readonly Star[], lines: [number, number][], nebulae: { x: number; y: number; color: NebulaColor }[] = []): string {
  const clouds = nebulae.map(n => `<ellipse cx="${n.x}" cy="${n.y}" rx="22" ry="13" fill="${nebulaShades[n.color]}" opacity="0.45"/>`);
  const joins = lines.map(([a, b]) => `<line x1="${stars[a].x}" y1="${stars[a].y}" x2="${stars[b].x}" y2="${stars[b].y}"/>`);
  return `<svg viewBox="0 0 ${SKY_W} ${SKY_H}" preserveAspectRatio="none" aria-hidden="true">${clouds.join('')}<g class="joins">${joins.join('')}</g></svg>`;
}

export function openStargazer({ progress, lines, sound }: Services, resume: () => void) {
  const game = new Stargazer(progress.child.stargazer);
  const calm = progress.child.calm || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dialog = document.createElement('dialog');
  dialog.className = 'stargazer';
  dialog.ariaLabel = 'Star Hill';
  dialog.classList.toggle('calm', calm);
  let tool: Tool = 'star';
  let then: { id: string; next: () => void } | undefined;
  let demo: Animation | undefined;
  const cues = lineGroup('stargazer.');
  const offSpeak = lines.onSpeak((line, speaking) => {
    if (speaking || then?.id !== line.id) return;
    const { next } = then;
    then = undefined;
    next();
  });

  function say(key: string, slots: Record<string, string> = {}, next?: () => void) {
    then = undefined;
    const id = 'stargazer.' + key;
    if (!cues.includes(id)) return;
    for (const [k, v] of Object.entries(slots)) lines.setSlot(k, v);
    const spoken = lines.say(id);
    for (const k of Object.keys(slots)) lines.setSlot(k, '');
    if (next) {
      if (spoken) then = { id, next };
      else next();
    }
  }
  function add<K extends keyof HTMLElementTagNameMap>(tag: K, parent: HTMLElement, css = '') {
    const el = document.createElement(tag);
    el.className = css;
    parent.append(el);
    return el;
  }
  function control(parent: HTMLElement, name: string, picture = '', css = '') {
    const el = add('button', parent, css);
    el.ariaLabel = name;
    el.innerHTML = picture;
    return el;
  }

  const bar = add('header', dialog);
  const back = control(bar, 'Back', '↩️');
  const card = control(bar, 'Repeat');
  const mode = control(bar, 'Free play');
  const help = control(bar, 'Help', '❓');
  const clear = control(bar, 'Clear', '🧹');

  const stage = add('div', dialog, 'stage');
  const sky = add('div', stage, 'sky');
  const drawing = add('div', sky, 'drawing');
  const moonShow = add('span', sky, 'moon-show');
  const creatureShow = add('span', sky, 'creature');
  let starButtons: HTMLButtonElement[] = [];
  const reaction = add('span', stage, 'reaction');

  const rack = add('div', dialog, 'star-rack');
  const moonButtons = new Map<Phase, HTMLButtonElement>();
  for (const p of phases) {
    const b = control(rack, `${p} moon`, moonIcons[p], 'moon');
    b.onclick = () => chooseMoon(p);
    moonButtons.set(p, b);
  }
  const starTool = control(rack, 'Make stars', '✨', 'tool');
  starTool.onclick = () => chooseTool('star');
  const paintButtons = new Map<NebulaColor, HTMLButtonElement>();
  for (const c of nebulas) {
    const b = control(rack, `${c} cloud`, '☁️', 'paint');
    b.style.setProperty('--c', nebulaShades[c]);
    b.onclick = () => chooseTool(c);
    paintButtons.set(c, b);
  }
  const creatureButtons = new Map<Creature, HTMLButtonElement>();
  for (const c of creatures) {
    const b = control(rack, c, creatureIcons[c], 'name');
    b.onclick = () => chooseCreature(c);
    creatureButtons.set(c, b);
  }

  /** Lay out the stars as buttons: the glowing next star, and the star held to be joined. */
  function placeStars(stars: readonly Star[], glow?: number, held?: number) {
    if (starButtons.length !== stars.length) {
      for (const b of starButtons) b.remove();
      starButtons = stars.map((_, i) => {
        const b = control(sky, `star ${i + 1}`, '', 'star');
        b.onclick = e => {
          e.stopPropagation();
          onStar(i);
        };
        return b;
      });
    }
    stars.forEach((star, i) => {
      const b = starButtons[i];
      b.style.left = `${(star.x / SKY_W) * 100}%`;
      b.style.top = `${(star.y / SKY_H) * 100}%`;
      b.classList.toggle('hint', glow === i);
      b.ariaPressed = String(held === i);
    });
  }
  /** Draw the studio; `done` shows a whole finished lesson instead of the live one. */
  function draw(done?: Lesson) {
    demo?.cancel();
    const lesson = done ?? game.lesson;
    const goal = done ? undefined : game.goal;
    dialog.dataset.lesson = lesson?.id ?? 'free';
    mode.ariaLabel = game.free ? 'Guided play' : 'Free play';
    mode.textContent = game.free ? '📋' : '🌈';
    clear.hidden = !game.free;
    card.innerHTML = !goal ? '🔭' : goal.kind === 'moon' ? moonIcons[goal.phase] + '❓' : `⭐ ${game.counted}/${lesson ? starCount(lesson) : 0}`;
    const stars = done ? done.stars : game.stars;
    const path = done ? done.goals.flatMap(g => (g.kind === 'star' ? [g.star] : [])) : [];
    const joins: [number, number][] = done ? path.slice(1).map((star, i) => [path[i], star]) : game.lines;
    drawing.innerHTML = skySvg(stars, joins, game.free ? game.sky.nebulae : []);
    placeStars(stars, goal?.kind === 'star' ? goal.star : undefined, game.free ? game.held : undefined);
    moonShow.textContent = goal?.kind === 'moon' ? moonIcons[goal.phase] : '';
    const creature = game.free ? game.sky.creature : undefined;
    creatureShow.textContent = creature ? creatureIcons[creature] : '';
    for (const b of rack.querySelectorAll('button')) b.classList.remove('hint');
    for (const b of moonButtons.values()) b.hidden = goal?.kind !== 'moon';
    for (const b of [starTool, ...paintButtons.values(), ...creatureButtons.values()]) b.hidden = !game.free;
    starTool.ariaPressed = String(tool === 'star');
    for (const [c, b] of paintButtons) b.ariaPressed = String(tool === c);
    for (const [c, b] of creatureButtons) b.ariaPressed = String(creature === c);
  }
  function prompt() {
    const goal = game.goal;
    if (!goal) return say('free');
    if (goal.kind === 'moon') return say('moon-' + goal.phase);
    say(game.lesson!.id);
  }
  function persist() {
    progress.setStargazer(game.save());
  }
  function cheer(text: string) {
    reaction.textContent = text;
    if (calm) return;
    reaction.animate([{ translate: '0 24px', opacity: 0 }, { translate: '0 0', opacity: 1 }], 650);
  }
  /** React to a lesson step; `lesson` is the lesson it answered. */
  function after(outcome: Outcome, lesson: Lesson, counted: number) {
    if (!outcome) {
      draw();
      return prompt();
    }
    sound.play(Tones.sparkle);
    persist();
    if (outcome === 'ok') {
      draw();
      if (game.goal?.kind === 'moon') return say('moon-' + game.goal.phase);
      if (game.counted > counted) say('count', { n: String(game.counted) });
      return;
    }
    const next = () => {
      draw();
      if (outcome === 'light' || outcome === 'all') say(outcome);
      else prompt();
    };
    cheer('🌟');
    if (lesson.id === 'moon') return next();
    // Keep the finished constellation on show while it is named.
    draw(lesson);
    say('joined', { n: String(starCount(lesson)), shape: shapeNames[lesson.id] }, next);
  }
  function onStar(i: number) {
    if (!game.free) {
      const lesson = game.lesson!;
      const counted = game.counted;
      return after(game.tapStar(i), lesson, counted);
    }
    const held = game.held;
    if (!game.tapStar(i)) return say('full');
    sound.play(held === undefined ? Tones.tap : Tones.sparkle);
    persist();
    draw();
    if (game.held !== undefined) say('hold');
  }
  function chooseMoon(p: Phase) {
    const lesson = game.lesson;
    if (!lesson) return;
    after(game.moon(p), lesson, 0);
  }
  function chooseTool(t: Tool) {
    if (!game.free) return prompt();
    tool = t;
    draw();
    if (t === 'star') say('pick-star');
    else say('pick-nebula', { color: t });
  }
  function chooseCreature(c: Creature) {
    if (!game.name(c)) return prompt();
    sound.play(Tones.sparkle);
    persist();
    draw();
    if (!calm) creatureShow.animate([{ opacity: 0.2, scale: '0.6' }, { opacity: 1, scale: '1.15' }, { opacity: 1, scale: '1' }], 900);
    say('named', { creature: c });
  }
  // Wait for movement before capturing so a tap still reaches the star button.
  let stroke: { id: number; last: Star; started: boolean } | undefined;
  let dragged = false;
  function skyPoint(e: MouseEvent): Star {
    const r = pageRect(sky);
    const point = pagePoint(e, sky);
    return { x: (point.x - r.left) * SKY_W / r.width, y: (point.y - r.top) * SKY_H / r.height };
  }
  function dab({ x, y }: Star) {
    if (tool !== 'star') return game.paint(x, y, tool);
    // Snap to a nearby star so a loop can close without piling up touch targets.
    let i = game.stars.findIndex(s => Math.hypot(s.x - x, s.y - y) < 10);
    if (i === -1) {
      if (!game.place(x, y)) return false;
      i = game.stars.length - 1;
    } else if (game.held !== undefined && game.held !== i && !game.tapStar(i)) return false;
    if (game.held === undefined) game.tapStar(i);
    return true;
  }
  sky.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0) return;
    dragged = false;
    if (game.free) stroke = { id: e.pointerId, last: skyPoint(e), started: false };
  };
  sky.onpointermove = e => {
    if (!stroke || stroke.id !== e.pointerId || !game.free || !e.buttons) return;
    const at = skyPoint(e);
    const { x, y } = stroke.last;
    if (at.x < 0 || at.x > SKY_W || at.y < 0 || at.y > SKY_H) return;
    if (Math.hypot(at.x - x, at.y - y) < (tool === 'star' ? 15 : 8)) return;
    if (!stroke.started) {
      sky.setPointerCapture(e.pointerId);
      stroke.started = dragged = true;
      game.held = undefined;
      if (!dab(stroke.last)) return say('full');
    }
    stroke.last = at;
    if (!dab(at)) return say('full');
    draw();
  };
  function finishStroke(e: PointerEvent) {
    if (stroke?.id !== e.pointerId) return;
    if (stroke.started) {
      game.held = undefined;
      persist();
      draw();
      sound.play(Tones.sparkle);
    }
    stroke = undefined;
  }
  sky.onpointerup = sky.onpointercancel = finishStroke;
  // A touched star loses its implicit capture when the sky takes over the drag.
  sky.onlostpointercapture = e => {
    if (e.target === sky) finishStroke(e);
  };
  sky.addEventListener('click', e => {
    if (dragged && e.detail) e.stopImmediatePropagation();
    dragged = false;
  }, true);

  /** A tap on the dark sky (free play): a new star, or a nebula cloud. */
  sky.onclick = e => {
    if (!game.free) return prompt();
    const { x, y } = skyPoint(e);
    const done = tool === 'star' ? game.place(x, y) : game.paint(x, y, tool);
    if (!done) return say('full');
    sound.play(Tones.sparkle);
    persist();
    draw();
  };
  function wiggle(target: HTMLElement) {
    target.classList.add('hint');
    if (!calm) demo = target.animate([{ rotate: '0deg' }, { rotate: '-12deg' }, { rotate: '12deg' }, { rotate: '0deg' }], { duration: 700, iterations: 3 });
  }

  mode.onclick = () => {
    game.toggle();
    persist();
    draw();
    prompt();
  };
  clear.onclick = () => {
    game.clear();
    persist();
    draw();
    say('clear');
  };
  card.onclick = prompt;
  help.onclick = () => {
    const goal = game.goal;
    draw();
    say('help');
    if (!goal) return;
    wiggle(goal.kind === 'moon' ? moonButtons.get(goal.phase)! : starButtons[goal.star]);
  };
  back.onclick = () => dialog.close();
  dialog.onclose = () => {
    demo?.cancel();
    then = undefined;
    offSpeak();
    lines.stop();
    persist();
    dialog.remove();
    resume();
  };
  document.body.append(dialog);
  dialog.showModal();
  draw();
  prompt();
  return () => dialog.close();
}
