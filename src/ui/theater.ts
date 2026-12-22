import { lineGroup } from '../content';
import {
  MIDDLE, NEAR, PLACES, SHOWN, STORIES, TheaterStudio, actors, backdrops, effects, fableOf, props, shadowScale,
  type Actor, type Backdrop, type Feeling, type Cue, type Effect, type Goal, type Outcome, type Prop, type Stage,
} from '../core/lantern/theater';
import { Tones } from '../core/sound';
import type { Services } from '../services';
import { rackItem } from './studioRack';
import './theater.css';

export const actorIcons: Record<Actor, string> = { bunny: '🐰', fox: '🦊', bear: '🐻', owl: '🦉' };
export const propIcons: Record<Prop, string> = { balloon: '🎈', teddy: '🧸', lantern: '🏮', bed: '🛏️' };
const backdropIcons: Record<Backdrop, string> = { sunny: '☀️🌳', rainy: '🌧️🌲', snowy: '❄️⛄', night: '🌙🏰' };
const effectIcons: Record<Effect, string> = { drum: '🥁', whoosh: '💨', giggle: '😆', toot: '🎺', bell: '🔔' };
const effectTones = { drum: Tones.stomp, whoosh: Tones.swing, giggle: Tones.giggle, toot: Tones.toot, bell: Tones.chime };
const feelingFaces: Record<Feeling, string> = { happy: '😊', sad: '😢', scared: '😨', sleepy: '😴' };
const names: Record<string, string> = { pip: 'Pip', bramble: 'Bramble' };
/** A recorded show plays one cue this often. */
const BEAT_MS = 800;

export function openPuppetTheater({ progress, lines, sound }: Services, resume: () => void) {
  const game = new TheaterStudio(progress.child.theater);
  const calm = progress.child.calm || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dialog = document.createElement('dialog');
  dialog.className = 'theater';
  dialog.ariaLabel = 'Puppet Theater';
  // Free play holds one actor or one prop until it is put on the stage.
  let held: { actor?: Actor; prop?: Prop } = {};
  let then: { id: string; next: () => void } | undefined;
  let demo: Animation | undefined;
  let replay: ReturnType<typeof setTimeout> | undefined;
  const cues = lineGroup('theater.');
  const offSpeak = lines.onSpeak((line, speaking) => {
    if (speaking || then?.id !== line.id) return;
    const { next } = then;
    then = undefined;
    next();
  });

  function say(key: string, slots: Record<string, string> = {}, next?: () => void) {
    then = undefined;
    const id = 'theater.' + key;
    if (!cues.includes(id)) return next?.();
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
  const record = control(bar, 'Record', '⏺️');
  const play = control(bar, 'Play', '▶️');
  const clear = control(bar, 'Clear', '🧹');

  const stage = add('div', dialog, 'stage');
  const backdrop = control(stage, 'Backdrop', '', 'backdrop');
  const places = add('div', stage, 'places');
  const actorButtons: HTMLButtonElement[] = [];
  const propButtons: HTMLButtonElement[] = [];
  for (let i = 0; i < PLACES; i++) {
    const place = add('div', places, 'place');
    actorButtons.push(control(place, `place ${i + 1}`, '', 'actor'));
    propButtons.push(control(place, `prop ${i + 1}`, '', 'held-prop'));
  }
  const cardRow = add('div', stage, 'cards');
  const cardButtons = SHOWN.map((_, i) => control(cardRow, `card ${i + 1}`, '', 'story-card'));
  const shadowBox = add('div', stage, 'shadowbox');
  const sheet = add('div', shadowBox, 'sheet');
  const shadow = add('span', sheet, 'shadow');
  const puppet = add('span', shadowBox, 'puppet');
  add('span', shadowBox, 'lamp').textContent = '💡';
  add('div', stage, 'spot');
  add('div', stage, 'curtain left');
  add('div', stage, 'curtain right');
  const reaction = add('span', stage, 'reaction');

  const rack = add('div', dialog, 'theater-rack');
  const closer = control(rack, 'Closer to the light', '🔦⬅️', 'slide');
  const farther = control(rack, 'Back to the sheet', '➡️🧺', 'slide');
  const backdropButtons = new Map<Backdrop, HTMLButtonElement>();
  for (const b of backdrops) {
    const button = control(rack, b, backdropIcons[b], 'scene');
    button.dataset.backdrop = b;
    backdropButtons.set(b, button);
    button.onclick = () => chooseBackdrop(b);
  }
  const propRack = new Map<Prop, HTMLButtonElement>();
  for (const p of props) {
    const button = control(rack, p, propIcons[p], 'prop');
    propRack.set(p, button);
    rackItem(button, actorButtons, () => chooseProp(p), i => onPlace(i, { prop: p }));
  }
  const actorRack = new Map<Actor, HTMLButtonElement>();
  for (const a of actors) {
    const button = control(rack, a, actorIcons[a], 'puppet-pick free-only');
    actorRack.set(a, button);
    rackItem(button, actorButtons, () => chooseActor(a), i => onPlace(i, { actor: a }));
  }
  for (const e of effects) {
    const button = control(rack, e, effectIcons[e], 'free-only');
    button.onclick = () => { if (!replaying()) act(game.effect(e), { kind: 'effect', effect: e }); };
  }
  const applause = control(rack, 'Applause', '👏', 'free-only');
  const pull = control(rack, 'Curtain', '🎭', 'free-only');
  const velvet = control(rack, 'Curtain color', '', 'free-only velvet');
  const spot = control(rack, 'Spotlight', '🔦', 'free-only');

  function cardPicture(goal: Goal | undefined): string {
    if (!goal) return '🎭';
    if (goal.kind === 'part') return { setting: '🏞️', character: '🐰', prop: '🎈' }[goal.part] + '❓';
    if (goal.kind === 'beat') return ['1️⃣', '2️⃣', '3️⃣'][goal.beat] + '❓';
    if (goal.kind === 'shadow') return goal.size === 'big' ? '👤⬆️' : '👤⬇️';
    if (goal.kind === 'backdrop') return '🖼️❓';
    return feelingFaces[fableOf(game.lesson)!.beats[goal.beat].feeling] + '❓';
  }
  /** Draw the stage: the studio's, or a frame of a show being replayed. */
  function draw(view: Stage = game.stage) {
    demo?.cancel();
    const goal = game.goal;
    const lesson = game.lesson?.id ?? 'free';
    dialog.dataset.lesson = lesson;
    dialog.dataset.replay = String(!!replay);
    stage.dataset.backdrop = view.backdrop ?? 'blank';
    stage.dataset.curtain = view.curtain;
    stage.dataset.spot = view.spot;
    stage.dataset.open = String(view.open);
    mode.ariaLabel = game.free ? 'Guided play' : 'Free play';
    mode.textContent = game.free ? '📋' : '🌈';
    record.hidden = play.hidden = clear.hidden = !game.free;
    record.ariaPressed = String(game.recording);
    play.ariaPressed = String(!!replay);
    card.innerHTML = cardPicture(goal);
    backdrop.innerHTML = view.backdrop ? `<span>${backdropIcons[view.backdrop]}</span>` : '';
    backdrop.classList.toggle('hint', goal?.kind === 'part' && goal.part === 'setting');
    view.cast.forEach((role, i) => {
      actorButtons[i].textContent = role ? actorIcons[role.actor] : '';
      actorButtons[i].dataset.actor = role?.actor ?? '';
      propButtons[i].textContent = role?.prop ? propIcons[role.prop] : '';
      propButtons[i].hidden = !role?.prop;
      actorButtons[i].classList.toggle('hint', goal?.kind === 'part' && goal.part === 'character' && i === MIDDLE);
      propButtons[i].classList.toggle('hint', goal?.kind === 'part' && goal.part === 'prop' && i === MIDDLE);
    });
    // Story cards: the current story, laid ones marked with their place in the story.
    const story = goal?.kind === 'beat' ? goal.story : 0;
    cardButtons.forEach((el, i) => {
      const beat = SHOWN[i];
      el.textContent = STORIES[story][beat];
      el.dataset.laid = game.laid.includes(beat) ? String(beat + 1) : '';
      el.classList.remove('hint');
    });
    shadowBox.style.setProperty('--near', String(game.near / NEAR));
    shadow.style.scale = String(shadowScale(game.near));
    puppet.textContent = shadow.textContent = '🐰';
    for (const el of [closer, farther, ...backdropButtons.values(), ...propRack.values(), ...actorRack.values()]) el.classList.remove('hint');
    for (const [a, el] of actorRack) el.ariaPressed = String(held.actor === a);
    for (const [p, el] of propRack) el.ariaPressed = String(game.free && held.prop === p);
    velvet.dataset.curtain = view.curtain;
    spot.dataset.spot = view.spot;
  }
  function prompt() {
    const goal = game.goal;
    if (!goal) return say('free');
    if (goal.kind === 'part') return say('words-' + goal.part);
    if (goal.kind === 'beat') return say('order-' + goal.beat);
    if (goal.kind === 'shadow') return say('shadow-' + goal.size);
    const fable = fableOf(game.lesson)!;
    if (goal.kind === 'backdrop') return say(`${fable.id}-${goal.beat}`);
    say('feel-' + fable.beats[goal.beat].feeling, { actor: names[fable.id] });
  }
  function persist() {
    progress.setTheater(game.save());
  }
  function cheer(text: string) {
    reaction.textContent = text;
    if (calm) return;
    stage.animate([{ scale: '1' }, { scale: '1.02' }, { scale: '1' }], 420);
    reaction.animate([{ translate: '0 24px', opacity: 0 }, { translate: '0 0', opacity: 1 }], 650);
  }
  /** React to a lesson step; `was` is the goal it answered. */
  function after(outcome: Outcome, was: Goal | undefined, by?: 1 | -1) {
    if (!outcome) {
      draw();
      return prompt();
    }
    sound.play(Tones.sparkle);
    persist();
    draw();
    cheer('✨');
    const next = () => {
      if (outcome === 'light' || outcome === 'all') say(outcome);
      else prompt();
    };
    if (was?.kind === 'shadow' && outcome === 'ok') return say(by === 1 ? 'bigger' : 'smaller');
    if (was?.kind === 'beat' && was.beat === 2) {
      cheer('📖');
      return say('told', {}, next);
    }
    if (outcome === 'ok') return prompt();
    cheer('👏');
    sound.play(Tones.clap);
    if (was?.kind === 'prop') return say('bow', {}, next);
    next();
  }
  /** A free-play change: play its sound, keep it, draw it. */
  function act(outcome: Outcome, cue: Cue) {
    if (!outcome) return;
    perform(cue, game.stage);
    persist();
    draw();
  }
  /** The sound or words a cue makes, on the stage it lands on. */
  function perform(cue: Cue, view: Stage) {
    if (cue.kind === 'effect') sound.play(effectTones[cue.effect]);
    else if (cue.kind === 'clap') {
      sound.play(Tones.clap);
      cheer('👏');
    } else if (cue.kind === 'curtain') {
      sound.play(Tones.swing);
      say(cue.open ? 'open' : 'close');
    } else if (cue.kind === 'say') {
      const role = view.cast[cue.place];
      if (role) say('silly-' + cue.line, { actor: role.actor });
    } else sound.play(Tones.pick);
  }
  function replaying() { return !!replay; }
  function stopReplay() {
    if (replay) clearTimeout(replay);
    replay = undefined;
  }
  function chooseBackdrop(b: Backdrop) {
    if (replaying()) return;
    if (game.free) return act(game.backdrop(b), { kind: 'backdrop', backdrop: b });
    const was = game.goal;
    after(game.backdrop(b), was);
  }
  function chooseProp(p: Prop) {
    if (replaying()) return;
    if (game.free) {
      held = { prop: p };
      draw();
      return say('pick-prop', { prop: p });
    }
    const was = game.goal;
    after(game.prop(p), was);
  }
  function chooseActor(a: Actor) {
    if (replaying() || !game.free) return;
    held = { actor: a };
    draw();
    say('pick-actor', { actor: a });
  }
  /** A tap on a place on the stage, or an actor or prop slid onto it. */
  function onPlace(i: number, use: { actor?: Actor; prop?: Prop } = {}, part: 'character' | 'prop' = 'character') {
    if (replaying()) return;
    if (!game.free) {
      const was = game.goal;
      if (use.prop) return after(game.prop(use.prop), was);
      if (was?.kind === 'part') return after(game.tapPart(part, i), was);
      return prompt();
    }
    if (use.actor || use.prop) held = use;
    if (held.actor) {
      const actor = held.actor;
      held = {};
      return act(game.cast(i, actor), { kind: 'actor', place: i, actor });
    }
    if (held.prop) {
      const prop = held.prop;
      const done = game.prop(prop, i);
      if (!done) return say('first');
      held = {};
      return act(done, { kind: 'prop', place: i, prop });
    }
    const line = game.silly(i);
    if (line === undefined) return say('first');
    persist();
    draw();
    const role = game.stage.cast[i];
    if (role) say('silly-' + line, { actor: role.actor });
    if (!calm) actorButtons[i].animate([{ translate: '0 0' }, { translate: '0 -18px' }, { translate: '0 0' }], 380);
  }
  function wiggle(target: HTMLElement) {
    target.classList.add('hint');
    if (!calm) demo = target.animate([{ rotate: '0deg' }, { rotate: '-12deg' }, { rotate: '12deg' }, { rotate: '0deg' }], { duration: 700, iterations: 3 });
  }

  actorButtons.forEach((el, i) => { el.onclick = () => onPlace(i); });
  propButtons.forEach((el, i) => { el.onclick = () => onPlace(i, {}, 'prop'); });
  backdrop.onclick = () => {
    if (replaying()) return;
    if (game.free) return;
    const was = game.goal;
    if (was?.kind === 'part') after(game.tapPart('setting'), was);
    else prompt();
  };
  cardButtons.forEach((el, i) => {
    el.onclick = () => {
      const was = game.goal;
      after(game.card(i), was);
    };
  });
  closer.onclick = () => { const was = game.goal; after(game.slide(1), was, 1); };
  farther.onclick = () => { const was = game.goal; after(game.slide(-1), was, -1); };
  applause.onclick = () => { if (!replaying()) act(game.clap(), { kind: 'clap' }); };
  pull.onclick = () => { if (!replaying()) act(game.pull(), { kind: 'curtain', open: game.stage.open }); };
  velvet.onclick = () => { if (!replaying()) act(game.drape(), { kind: 'drape', curtain: game.stage.curtain }); };
  spot.onclick = () => { if (!replaying()) act(game.light(), { kind: 'spot', spot: game.stage.spot }); };
  mode.onclick = () => {
    stopReplay();
    held = {};
    game.toggle();
    persist();
    draw();
    prompt();
  };
  record.onclick = () => {
    if (replaying() || !game.record()) return;
    persist();
    draw();
    if (game.recording) cheer('🔴');
    say(game.recording ? 'record' : 'stop');
  };
  play.onclick = () => {
    if (replaying()) {
      stopReplay();
      return draw();
    }
    if (game.recording) game.record();
    const frames = game.frames();
    if (!frames.length) {
      draw();
      return say('none');
    }
    persist();
    say('play');
    let at = 0;
    const tick = () => {
      if (at >= frames.length) {
        replay = undefined;
        cheer('👏');
        sound.play(Tones.clap);
        return draw();
      }
      const { stage: view, cue } = frames[at++];
      replay = setTimeout(tick, BEAT_MS);
      draw(view);
      perform(cue, view);
    };
    replay = setTimeout(tick, BEAT_MS);
    draw(game.show!.start);
  };
  clear.onclick = () => {
    if (replaying()) return;
    game.clear();
    held = {};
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
    if (goal.kind === 'part') wiggle(goal.part === 'setting' ? backdrop : goal.part === 'character' ? actorButtons[MIDDLE] : propButtons[MIDDLE]);
    else if (goal.kind === 'beat') wiggle(cardButtons[SHOWN.indexOf(goal.beat as 0 | 1 | 2)]);
    else if (goal.kind === 'shadow') wiggle(goal.size === 'big' ? closer : farther);
    else if (goal.kind === 'backdrop') wiggle(backdropButtons.get(goal.backdrop)!);
    else wiggle(propRack.get(goal.prop)!);
  };
  back.onclick = () => dialog.close();
  dialog.onclose = () => {
    stopReplay();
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
