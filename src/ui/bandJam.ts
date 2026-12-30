import { lineGroup } from '../content';
import {
  BandJam, DEGREES, LIGHT, STEPS, beatVoices, instrumentTones, isBeatVoice, isMelodyVoice, melodyVoices, pinTune, stepMs, stepTones,
  type Choice, type Instrument,
} from '../core/lantern/bandJam';
import type { Tone } from '../core/sound';
import type { Services } from '../services';
import { rackItem } from './studioRack';
import './bandJam.css';
import { pageRect } from './stayWide';

/** The pins, low to high, as rainbow colours: their names are what a child hears and reads. */
export const pinColors = ['red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink'] as const;
const answers: Record<'high' | 'low' | 'fast' | 'slow', string> = { high: '🐦⬆️', low: '🐻⬇️', fast: '🐇', slow: '🐢' };
const pictures: Partial<Record<Instrument, string>> = { bell: '🔔', drum: '🥁' };
const band = ['pip', 'puff', 'plum'] as const;

/**
 * The Music Box & Forest Band Jam Studio (PANT-2833), opened from the Chime Bridge Pavilion
 * sign at the Music Pond. Guided Light, Guided Deeper and free play; see src/core/lantern/bandJam.ts.
 */
export function openBandJam({ progress, lines, sound }: Services, resume: () => void) {
  const game = new BandJam(progress.child.jam);
  // Free play opens once Light is done; a returning child starts there.
  game.free = game.step >= LIGHT.length;
  const calm = progress.child.calm || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dialog = document.createElement('dialog');
  dialog.className = 'band-jam';
  dialog.ariaLabel = 'Chime Bridge Pavilion';
  let selected: Instrument | number | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;
  let demoTimer: ReturnType<typeof setTimeout> | undefined;
  let at = -1;
  let demo: Animation | undefined;
  const cues = lineGroup('band.');
  function say(key: string, instrument?: Instrument) {
    if (instrument) lines.setSlot('instrument', instrument);
    const id = 'band.' + key;
    if (cues.includes(id)) lines.say(id);
    lines.setSlot('instrument', '');
  }
  function play(lists: readonly Tone[][]) {
    for (const tones of lists) sound.play(tones);
  }
  function add<K extends keyof HTMLElementTagNameMap>(tag: K, parent: HTMLElement, css = '') {
    const el = document.createElement(tag);
    el.className = css;
    parent.append(el);
    return el;
  }
  function control(parent: HTMLElement, name: string, picture: string, css = '') {
    const el = add('button', parent, css);
    el.ariaLabel = name;
    el.textContent = picture;
    return el;
  }
  /** A flat picture of an instrument: emoji where every tablet has one, drawn in CSS where not. */
  function instrumentPicture(parent: HTMLElement, inst: Instrument) {
    const icon = add('span', parent, 'inst ' + inst);
    icon.textContent = pictures[inst] ?? '';
  }

  const bar = add('header', dialog);
  const back = control(bar, 'Back', '↩️');
  const card = control(bar, 'Repeat', '', 'card');
  const mode = control(bar, 'Free play', '');
  const help = control(bar, 'Help', '❓');
  const playButton = control(bar, 'Play', '▶️');
  const tempo = control(bar, 'Tempo', '');
  const clear = control(bar, 'Clear', '🧹');

  const stage = add('div', dialog, 'stage');
  const plushies = band.map(name => {
    const p = add('span', stage, 'plush');
    p.style.backgroundImage = 'url(assets/lantern/plush/' + name + '.webp)';
    return p;
  });
  const box = add('div', dialog, 'music-box');
  const notes = Array.from({ length: STEPS }, (_, i) => control(box, 'note ' + (i + 1), '', 'note'));
  const beats = Array.from({ length: STEPS }, (_, i) => control(box, 'beat ' + (i + 1), '', 'beat'));

  const rack = add('div', dialog, 'jam-rack');
  const kit = add('div', rack, 'kit');
  const lower = add('div', rack, 'pins');
  const instButtons = new Map<Instrument, HTMLButtonElement>();
  for (const inst of [...melodyVoices, ...beatVoices]) {
    const button = control(kit, inst, '');
    instrumentPicture(button, inst);
    instButtons.set(inst, button);
    rackItem(button, isBeatVoice(inst) ? beats : notes, () => pickInstrument(inst), i => {
      if (isBeatVoice(inst)) layBeat(i, inst);
      else pickInstrument(inst);
    });
  }
  const pins = Array.from({ length: DEGREES }, (_, d) => {
    const button = control(lower, pinColors[d] + ' pin', '', 'pin');
    button.dataset.degree = String(d);
    rackItem(button, notes, () => tapPin(d), i => {
      selected = d;
      setNote(i, d);
    });
    return button;
  });
  const answerButtons = (Object.keys(answers) as (keyof typeof answers)[]).map(choice => {
    const button = control(lower, choice, answers[choice], 'answer');
    button.onclick = () => choose(choice);
    return [choice, button] as const;
  });
  notes.forEach((note, i) => note.onclick = () => {
    if (typeof selected === 'number') setNote(i, selected);
    else if (game.echoNext !== undefined) say('help');
  });
  beats.forEach((beat, i) => beat.onclick = () => layBeat(i, isBeatVoice(selected) ? selected : 'drum'));

  function save() { progress.setJam(game.save); }
  function draw() {
    demo?.cancel();
    const lesson = game.lesson;
    const shown = game.shown;
    dialog.dataset.stage = game.stage;
    dialog.dataset.lesson = lesson?.kind ?? 'free';
    dialog.dataset.step = String(game.step);
    mode.ariaLabel = game.free ? 'Guided play' : 'Free play';
    mode.textContent = game.free ? '📋' : '🌈';
    playButton.hidden = game.stage === 'light';
    playButton.ariaLabel = timer ? 'Stop' : 'Play';
    playButton.textContent = timer ? '⏸️' : '▶️';
    tempo.hidden = clear.hidden = !game.free;
    tempo.textContent = answers[game.song.tempo];
    card.replaceChildren();
    if (!lesson) card.textContent = '🌈🎶';
    else if (lesson.kind === 'pitch' || lesson.kind === 'tempo') card.textContent = '👂🎵';
    else if (lesson.kind === 'name') instrumentPicture(card, lesson.answer);
    else card.textContent = lesson.kind === 'echo' ? '👀🎵' : '🎵🥁';
    const light = game.stage === 'light';
    for (const [choice, button] of answerButtons) {
      button.hidden = !light;
      button.classList.toggle('hint', lesson !== undefined && 'answer' in lesson && lesson.answer === choice);
    }
    pins.forEach((pin, d) => {
      pin.hidden = light;
      pin.ariaPressed = String(selected === d);
      pin.classList.toggle('hint', game.echoNext === d);
    });
    for (const [inst, button] of instButtons) {
      button.ariaPressed = String(selected === inst || (game.free && inst === game.song.voice));
      button.classList.toggle('hint', (lesson?.kind === 'name' && lesson.answer === inst) ||
        (lesson?.kind === 'layer' && inst === 'drum'));
    }
    const wanted = game.beatsWanted;
    notes.forEach((note, i) => {
      const d = shown.melody[i];
      note.dataset.degree = d === null ? '' : String(d);
      note.classList.toggle('done', lesson?.kind === 'echo' && i < game.echoed);
      note.classList.toggle('now', i === at);
      note.style.setProperty('--h', d === null ? '0' : String(1 - d / (DEGREES * 1.6)));
    });
    beats.forEach((beat, i) => {
      beat.replaceChildren();
      const b = shown.beats[i];
      if (b) instrumentPicture(beat, b);
      beat.dataset.beat = b ?? '';
      beat.classList.toggle('hint', wanted.includes(i));
      beat.classList.toggle('now', i === at);
    });
    dialog.dataset.playing = String(!!timer);
  }

  function cheer() {
    if (calm) return;
    plushies.forEach((p, i) => p.animate([{ translate: '0 0' }, { translate: '0 -24px' }, { translate: '0 0' }],
      { duration: 420, delay: i * 90 }));
  }
  /** The lesson's cue, then (a moment later, after the words) its sound to listen to. */
  function prompt() {
    clearTimeout(demoTimer);
    const lesson = game.lesson;
    if (!lesson) return say('free');
    say(lesson.kind === 'name' ? lesson.answer : lesson.kind);
    demoTimer = setTimeout(listen, 2400);
  }
  function listen() {
    const lesson = game.lesson;
    if (lesson?.kind === 'pitch') play(instrumentTones('bell', lesson.answer === 'high' ? 7 : 0, calm));
    else if (lesson?.kind === 'tempo') sound.play(pinTune('xylophone', [0, 2, 4, 2, 0, 2, 4, 2], lesson.answer === 'fast' ? 200 : 620, calm));
    else if (lesson?.kind === 'echo') sound.play(pinTune('bell', lesson.melody, calm ? 700 : 560, calm));
    else if (lesson?.kind === 'layer' && !timer) toggle();
  }
  /** After a right step: on to the next lesson, or a finish line when a stage ends. */
  function advanced(stageBefore: string) {
    stop();
    cheer();
    save();
    draw();
    if (stageBefore === 'light' && game.free) say('light-done');
    else if (stageBefore === 'deeper' && game.free) { say('deeper-done'); toggle(); }
    else { say('yes'); clearTimeout(demoTimer); demoTimer = setTimeout(prompt, 1600); }
  }
  function choose(choice: Choice) {
    const before = game.stage;
    if (game.answer(choice)) return advanced(before);
    if (game.stage === 'light') {
      say('again');
      clearTimeout(demoTimer);
      demoTimer = setTimeout(listen, 1500);
    }
  }
  function pickInstrument(inst: Instrument) {
    play(instrumentTones(inst, 4, calm));
    if (game.stage === 'light') return choose(inst);
    selected = inst;
    if (game.free && isMelodyVoice(inst)) {
      game.song.voice = inst;
      save();
    }
    draw();
    if (game.free) say('pick', inst);
  }
  function tapPin(d: number) {
    play(instrumentTones(game.free ? game.song.voice : 'bell', d, calm));
    if (game.free) { selected = d; return draw(); }
    const before = game.stage;
    if (game.pin(d)) {
      if (game.lesson?.kind === 'echo' && game.echoed > 0) return draw();
      return advanced(before);
    }
    if (game.echoNext !== undefined) {
      say('again');
      clearTimeout(demoTimer);
      demoTimer = setTimeout(listen, 1500);
    }
  }
  function setNote(i: number, d: number) {
    if (!game.free) return tapPin(d);
    if (game.setNote(i, d)) {
      play(instrumentTones(game.song.voice, d, calm));
      save();
      draw();
    }
  }
  function layBeat(i: number, voice: Instrument) {
    if (!isBeatVoice(voice)) return;
    const before = game.stage;
    const wasLayer = game.lesson?.kind === 'layer';
    if (!game.layBeat(i, voice)) {
      if (wasLayer) say('layer');
      return;
    }
    play(instrumentTones(voice, 0, calm));
    if (game.free && before === 'free') { save(); return draw(); }
    if (game.stage !== before || game.lesson?.kind !== 'layer') return advanced(before);
    draw();
  }

  function tick() {
    at = (at + 1) % STEPS;
    play(stepTones(game.shown, at, calm));
    draw();
  }
  function stop() {
    clearInterval(timer);
    timer = undefined;
    at = -1;
  }
  function toggle() {
    if (timer) {
      stop();
      draw();
      return say('stop');
    }
    const ms = stepMs(game.free ? game.song.tempo : 'slow', calm);
    // The plushies bob once a step, in time with the drum (band.css).
    dialog.style.setProperty('--step', ms + 'ms');
    timer = setInterval(tick, ms);
    tick();
    if (game.free) say('play');
  }

  mode.onclick = () => {
    stop();
    game.free = !game.free;
    selected = undefined;
    draw();
    prompt();
  };
  playButton.onclick = toggle;
  tempo.onclick = () => {
    game.song.tempo = game.song.tempo === 'slow' ? 'fast' : 'slow';
    save();
    if (timer) { stop(); toggle(); }
    draw();
    say(game.song.tempo);
  };
  clear.onclick = () => { stop(); game.clear(); selected = undefined; save(); draw(); say('clear'); };
  card.onclick = prompt;
  help.onclick = () => {
    say('help');
    const lesson = game.lesson;
    // Guided: wiggle the right answer (or drag a drum to its beat); free play: drag a pin onto the drum.
    let from: HTMLButtonElement | undefined = pins[0];
    let to: HTMLButtonElement | undefined = notes[0];
    if (lesson?.kind === 'echo') [from, to] = [pins[game.echoNext ?? 0], undefined];
    else if (lesson?.kind === 'layer') [from, to] = [instButtons.get('drum'), beats[game.beatsWanted[0] ?? 0]];
    else if (lesson) {
      const answer = lesson.answer;
      from = isMelodyVoice(answer) || isBeatVoice(answer) ? instButtons.get(answer) : answerButtons.find(([c]) => c === answer)?.[1];
      to = undefined;
    }
    if (!from || calm) return;
    if (!to) {
      demo = from.animate([{ scale: '1' }, { scale: '1.15' }, { scale: '1' }], { duration: 700, iterations: 3 });
      return;
    }
    const a = pageRect(from);
    const b = pageRect(to);
    const x = b.x + b.width / 2 - a.x - a.width / 2;
    const y = b.y + b.height / 2 - a.y - a.height / 2;
    demo = from.animate([{ translate: '0 0' }, { translate: x + 'px ' + y + 'px' }], { duration: 1450, iterations: 2 });
  };
  back.onclick = () => dialog.close();
  dialog.onclose = () => {
    stop();
    clearTimeout(demoTimer);
    demo?.cancel();
    lines.stop();
    save();
    dialog.remove();
    resume();
  };
  document.body.append(dialog);
  dialog.showModal();
  draw();
  if (game.step === 0 && !game.free) say('welcome');
  if (game.step === 0 && !game.free) demoTimer = setTimeout(prompt, 3800);
  else prompt();
  return () => dialog.close();
}
