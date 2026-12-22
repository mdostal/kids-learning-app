import { lineGroup } from '../content';
import {
  WeatherConductor, noteOf, palettes, rainbow, shapes, weathers,
  type CloudShape, type Goal, type Outcome, type Palette, type Season, type Weather,
} from '../core/lantern/weather';
import { Tones, type Tone } from '../core/sound';
import type { Services } from '../services';
import './weather.css';

const weatherIcons: Record<Weather, string> = { sun: '☀️', cumulus: '☁️', drizzle: '🌧️', flurry: '❄️', breeze: '🍃', aurora: '🌌' };
const seasonIcons: Record<Season, string> = { spring: '🌷', summer: '🏖️', autumn: '🍂', winter: '⛄' };
/** Pastel ribbon colours, soft enough that nothing ever flashes. */
export const ribbonShades: Record<Palette, [string, string, string]> = {
  sunset: ['#ffb3a7', '#ffd59e', '#ffc4e1'],
  peach: ['#ffd1a9', '#ffe9a8', '#f9b8c8'],
  sea: ['#a8e6e2', '#a9c8ff', '#c9b8ff'],
  frost: ['#cdeffd', '#b8d8ff', '#d9c8ff'],
};
const DROPS = 14;
/** How long each spark glows in the sky show. */
const BEAT = 420;

/** A cloud as flat SVG: a puff, a heart or a bunny. */
export function cloudSvg(shape: CloudShape): string {
  const body =
    shape === 'heart' ? '<path d="M60 86 C20 60 10 40 26 24 C40 12 56 20 60 32 C64 20 80 12 94 24 C110 40 100 60 60 86Z"/>'
    : shape === 'bunny' ? '<ellipse cx="44" cy="20" rx="9" ry="22"/><ellipse cx="66" cy="20" rx="9" ry="22"/><circle cx="55" cy="46" r="20"/><ellipse cx="62" cy="72" rx="34" ry="20"/><circle cx="98" cy="74" r="8"/>'
    : '<circle cx="34" cy="56" r="22"/><circle cx="60" cy="40" r="28"/><circle cx="88" cy="56" r="22"/><rect x="30" y="56" width="62" height="22" rx="11"/>';
  return `<svg viewBox="0 0 120 96" aria-hidden="true"><g fill="#fffdf8" stroke="#c8d8ee" stroke-width="3">${body}</g></svg>`;
}

/** A soft chime for a lantern-spark: the note, then its octave fading out. */
export function sparkTones(freq: number): Tone[] {
  return [{ freq, ms: 90, vol: 0.4 }, { freq: freq * 2, ms: 260, vol: 0.18 }];
}

export function openWeatherConductor({ progress, lines, sound }: Services, resume: () => void) {
  const game = new WeatherConductor(progress.child.weather);
  const calm = progress.child.calm || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dialog = document.createElement('dialog');
  dialog.className = 'weather';
  dialog.classList.toggle('calm', calm);
  dialog.ariaLabel = 'Sky Deck Weather Conductor';
  let then: { id: string; next: () => void } | undefined;
  let demo: Animation | undefined;
  let show: ReturnType<typeof setTimeout> | undefined;
  const cues = lineGroup('weather.');
  const offSpeak = lines.onSpeak((line, speaking) => {
    if (speaking || then?.id !== line.id) return;
    const { next } = then;
    then = undefined;
    next();
  });

  function say(key: string, next?: () => void) {
    then = undefined;
    const id = 'weather.' + key;
    if (!cues.includes(id)) return;
    const spoken = lines.say(id);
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
  const play = control(bar, 'Sky show', '🎼');
  const clear = control(bar, 'Clear', '🧹');

  // The sky is one big button: in free play a tap hangs a lantern-spark where it lands.
  const sky = control(dialog, 'Sky', '', 'sky');
  const aurora = add('div', sky, 'aurora');
  const sun = add('div', sky, 'sun');
  const arc = add('div', sky, 'rainbow');
  const cloud = add('div', sky, 'cloud');
  const rain = add('div', sky, 'rain');
  const snow = add('div', sky, 'snow');
  const breeze = add('div', sky, 'breeze');
  for (let i = 0; i < DROPS; i++) {
    for (const [layer, css] of [[rain, 'drop'], [snow, 'flake']] as const) {
      const bit = add('i', layer, css);
      bit.style.left = `${4 + ((i * 37) % 92)}%`;
      bit.style.animationDelay = `${-((i * 0.53) % 3).toFixed(2)}s`;
    }
  }
  for (let i = 0; i < 3; i++) add('i', breeze).style.top = `${22 + i * 18}%`;
  const sparks = add('div', sky, 'sparks');
  const reaction = add('span', sky, 'reaction');

  const rack = add('div', dialog, 'weather-rack');
  const weatherButtons = new Map<Weather, HTMLButtonElement>();
  for (const w of weathers) {
    const button = control(rack, w, weatherIcons[w], 'weather-button');
    weatherButtons.set(w, button);
    button.onclick = () => chooseWeather(w);
  }
  const paletteButtons = new Map<Palette, HTMLButtonElement>();
  for (const p of palettes) {
    const button = control(rack, p, '', 'palette');
    button.style.setProperty('--ribbon', `linear-gradient(135deg, ${ribbonShades[p].join(', ')})`);
    paletteButtons.set(p, button);
    button.onclick = () => choosePalette(p);
  }
  const shapeButtons = new Map<CloudShape, HTMLButtonElement>();
  for (const s of shapes) {
    const button = control(rack, `${s} cloud`, cloudSvg(s), 'shape');
    shapeButtons.set(s, button);
    button.onclick = () => chooseShape(s);
  }

  function cardPicture(goal: Goal | undefined): string {
    if (!goal) return '🎨🌈';
    if (goal.kind === 'word') return weatherIcons[goal.weather];
    if (goal.kind === 'cause') return goal.weather === 'sun' ? '🌧️➕❓' : goal.weather === 'breeze' ? '😴☁️' : '🥶☁️';
    if (goal.kind === 'season') return seasonIcons[goal.season];
    return goal.mood === 'warm' ? '🔥🎨' : '❄️🎨';
  }
  function draw() {
    demo?.cancel();
    const s = game.sky;
    dialog.dataset.lesson = game.lesson?.id ?? 'free';
    mode.ariaLabel = game.free ? 'Guided play' : 'Free play';
    mode.textContent = game.free ? '📋' : '🌈';
    play.hidden = clear.hidden = !game.free;
    card.innerHTML = cardPicture(game.goal);
    for (const w of weathers) sky.dataset[w] = String(w === 'aurora' ? s.ribbons.length > 0 : s.on.includes(w));
    sky.dataset.rainbow = String(rainbow(s));
    cloud.innerHTML = cloudSvg(s.shape);
    aurora.replaceChildren(...s.ribbons.map((p, i) => {
      const ribbon = document.createElement('i');
      ribbon.style.background = `linear-gradient(90deg, transparent, ${ribbonShades[p].join(', ')}, transparent)`;
      ribbon.style.top = `${8 + i * 11}%`;
      return ribbon;
    }));
    sparks.replaceChildren(...s.sparks.map(p => {
      const spark = document.createElement('i');
      spark.textContent = '✨';
      spark.style.left = `${p.x}%`;
      spark.style.top = `${p.y}%`;
      return spark;
    }));
    for (const button of [...weatherButtons.values(), ...paletteButtons.values(), ...shapeButtons.values()]) button.classList.remove('hint');
    for (const button of shapeButtons.values()) button.hidden = !game.free;
    for (const [w, button] of weatherButtons) button.ariaPressed = String(game.free && sky.dataset[w] === 'true');
    for (const [s2, button] of shapeButtons) button.ariaPressed = String(s.shape === s2);
  }
  function prompt() {
    const goal = game.goal;
    if (!goal) return say('free');
    if (goal.kind === 'word') return say('word-' + goal.weather);
    if (goal.kind === 'cause') return say('cause-' + goal.weather);
    if (goal.kind === 'season') return say('season-' + goal.season);
    say('mood-' + goal.mood);
  }
  function persist() {
    progress.setWeather(game.save());
  }
  function stopShow() {
    if (show !== undefined) clearTimeout(show);
    show = undefined;
    for (const el of sparks.children) el.classList.remove('lit');
  }
  function cheer(text: string) {
    reaction.textContent = text;
    if (calm) return;
    reaction.animate([{ translate: '0 24px', opacity: 0 }, { translate: '0 0', opacity: 1 }], 650);
  }
  /** React to a lesson step; `was` is the goal it answered. */
  function after(outcome: Outcome, was: Goal | undefined) {
    if (!outcome) return prompt();
    sound.play(Tones.chime);
    persist();
    draw();
    cheer(was?.kind === 'cause' && was.weather === 'sun' ? '🌈' : '✨');
    const next = () => {
      if (outcome === 'ok') prompt();
      else if (outcome === 'light' || outcome === 'all') say(outcome);
      else say('lesson', prompt);
    };
    if (was?.kind === 'cause') return say('made-' + was.weather, next);
    if (was?.kind === 'word' && outcome === 'ok') return say('yes', next);
    next();
  }
  function chooseWeather(w: Weather) {
    stopShow();
    if (game.free) {
      game.weather(w);
      sound.play(Tones.chime);
      persist();
      draw();
      return;
    }
    const was = game.goal;
    after(game.weather(w), was);
  }
  function choosePalette(p: Palette) {
    stopShow();
    if (game.free) {
      game.paint(p);
      sound.play(Tones.chime);
      persist();
      draw();
      return;
    }
    const was = game.goal;
    after(game.paint(p), was);
  }
  function chooseShape(s: CloudShape) {
    stopShow();
    if (!game.shape(s)) return prompt();
    sound.play(Tones.chime);
    persist();
    draw();
  }
  function wiggle(target: HTMLElement) {
    target.classList.add('hint');
    if (!calm) demo = target.animate([{ rotate: '0deg' }, { rotate: '-12deg' }, { rotate: '12deg' }, { rotate: '0deg' }], { duration: 700, iterations: 3 });
  }

  sky.onclick = (e: MouseEvent) => {
    if (!game.free) return prompt();
    stopShow();
    const r = sky.getBoundingClientRect();
    const x = r.width ? ((e.clientX - r.left) / r.width) * 100 : 50;
    const y = r.height ? ((e.clientY - r.top) / r.height) * 100 : 50;
    const note = game.spark(x, y);
    if (note === false) return;
    sound.play(sparkTones(note));
    persist();
    draw();
  };
  play.onclick = () => {
    stopShow();
    const list = game.sky.sparks;
    if (!list.length) return say('first');
    say('show');
    // Each spark glows and chimes in the order it was hung: the child's own little tune.
    const beat = (i: number) => {
      const el = sparks.children[i];
      if (!el || !list[i]) {
        stopShow();
        return;
      }
      sparks.children[i - 1]?.classList.remove('lit');
      el.classList.add('lit');
      sound.play(sparkTones(noteOf(list[i])));
      show = setTimeout(() => beat(i + 1), BEAT);
    };
    show = setTimeout(() => beat(0), BEAT);
  };
  mode.onclick = () => {
    stopShow();
    game.toggle();
    persist();
    draw();
    prompt();
  };
  clear.onclick = () => {
    stopShow();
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
    if (goal.kind === 'mood') wiggle(paletteButtons.get(goal.mood === 'warm' ? 'sunset' : 'sea')!);
    else wiggle(weatherButtons.get(goal.weather)!);
  };
  back.onclick = () => dialog.close();
  dialog.onclose = () => {
    demo?.cancel();
    stopShow();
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
