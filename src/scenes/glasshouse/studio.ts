import type Phaser from 'phaser';
import { line } from '../../content';
import { services } from '../../services';
import {
  advance,
  display,
  habitats,
  pieces,
  place,
  target,
  type Globe,
  type Placement,
} from '../../core/activities/calm/globe';
import { pageRect } from '../../ui/stayWide';
import { studioRack } from '../../ui/studioRack';
import { artwork, draw, icon } from './art';
import './studio.css';
import { pauseNow } from '../pauseNow';

const cues = [
  line('glass.pebbles'),
  line('glass.soil'),
  line('glass.moss'),
  line('glass.flower'),
  line('glass.cactus'),
  line('glass.pine'),
  line('glass.shell'),
];

export function openGlasshouse(scene: Phaser.Scene, calm: boolean, closed: () => void): void {
  const { lines, progress } = services(scene);
  const art = artwork(scene);
  const dialog = document.createElement('dialog');
  dialog.className = 'glasshouse';
  dialog.ariaLabel = 'Cloud Meadow Glasshouse';
  const left = document.createElement('aside'),
    right = document.createElement('aside');
  const dome = document.createElement('canvas');
  dome.width = dome.height = 500;
  dome.className = 'dome';
  const rack = document.createElement('nav');
  dialog.append(left, dome, rack, right);
  document.body.append(dialog);
  const button = (side: HTMLElement, name: string, symbol: string, action: () => void) => {
    const b = document.createElement('button');
    b.ariaLabel = name;
    b.textContent = symbol;
    b.onclick = action;
    side.append(b);
    return b;
  };
  let state = progress.globe;
  let preview: Placement[] | undefined;
  let timer = 0,
    frame = 0,
    tilt = 0;
  const snow = Array.from({ length: 56 }, () => ({ x: Math.random() - 0.5, y: Math.random() - 0.5, vx: 0, vy: 0 }));
  const render = () => draw(dome.getContext('2d')!, art, preview ?? display(state), dialog.dataset.habitat!, snow);
  const prompt = () => (state.free ? line('glass.free') : cues[state.step]);
  const update = (next: Globe, cue?: string) => {
    clearTimeout(timer);
    preview = undefined;
    if (state !== next) progress.setGlobe(next);
    state = next;
    dialog.dataset.habitat = state.free ? 'cloud' : habitats[state.step];
    dialog.dataset.goal = target(state) ?? 'free';
    toggle.textContent = state.free ? '📖' : '★';
    undo.hidden = !state.free;
    const ctx = sample.getContext('2d')!;
    ctx.clearRect(0, 0, 100, 100);
    icon(ctx, target(state) ?? 'star', art);
    render();
    if (cue) lines.say(cue);
  };
  button(left, 'Close', '×', () => dialog.close());
  const toggle = button(left, 'Switch game', '★', () => {
    update({ ...state, free: !state.free });
    lines.say(prompt());
  });
  const undo = button(left, 'Undo', '↶', () => update({ ...state, garden: state.garden.slice(0, -1) }, line('glass.undo')));
  button(right, 'Show me', '?', () => {
    lines.say(line('glass.help'));
    const tile = rack.querySelector<HTMLButtonElement>('[aria-label="' + (target(state) ?? 'star') + '"]')!;
    if (calm) return tile.focus();
    const from = pageRect(tile),
      to = pageRect(dome);
    tile.firstElementChild!.animate(
      [
        { translate: '0 0' },
        {
          translate: to.x + to.width / 2 - from.x - from.width / 2 + 'px ' + (to.y + to.height / 2 - from.y - from.height / 2) + 'px',
        },
      ],
      { duration: 1400, iterations: 2 },
    );
  });
  const goal = button(right, 'Hear goal', '', () => lines.say(prompt()));
  goal.className = 'goal';
  const sample = document.createElement('canvas');
  sample.width = sample.height = 100;
  goal.append(sample);
  const orient = (event: DeviceOrientationEvent) => {
    const angle = ((screen.orientation?.angle ?? 0) * Math.PI) / 180;
    tilt = Math.max(-1, Math.min(1, ((event.gamma ?? 0) * Math.cos(angle) + (event.beta ?? 0) * Math.sin(angle)) / 40));
  };
  const motion = window.DeviceOrientationEvent as typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> };
  const listen = () => {
    if (dialog.open) window.addEventListener('deviceorientation', orient);
  };
  dome.onclick = () => {
    lines.say(line('glass.shake'));
    if (calm) return;
    if (motion?.requestPermission)
      motion
        .requestPermission()
        .then((result) => {
          if (result === 'granted') listen();
        })
        .catch(() => {
          /* Tap still works. */
        });
    for (const f of snow) {
      f.vx = -f.y * 3 + Math.random() * 2 - 1;
      f.vy = f.x * 3 - 1 - Math.random() * 2;
    }
  };
  studioRack(
    rack,
    dome,
    pieces,
    (ctx, piece) => icon(ctx, piece, art),
    (piece, point) => {
      if (preview) return;
      const item = { piece, ...(point ?? { x: [0, -1, 1, -0.5, 0.5][state.garden.length % 5], y: 0 }) };
      const next = place(state, item);
      if (next === state) return void lines.say(prompt());
      if (state.free) return update(next);
      if (state.step < 3) return update(next, cues[next.step]);
      preview = [...display(state), { piece, x: 0, y: 0 }];
      render();
      timer = window.setTimeout(() => update(next, next.free ? line('glass.done') : cues[next.step]), 1100);
    },
  );
  pauseNow(scene);
  dialog.showModal();
  update(state, prompt());
  if (!calm) {
    if (!motion?.requestPermission) listen();
    let then = performance.now();
    const animate = (now: number) => {
      const dt = Math.min(0.05, (now - then) / 1000);
      then = now;
      for (const f of snow) advance(f, dt, tilt);
      render();
      frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
  }
  const cleanup = () => {
    scene.events.off('shutdown', cleanup);
    window.removeEventListener('deviceorientation', orient);
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    lines.stop();
    dialog.onclose = null;
    dialog.close();
    dialog.remove();
  };
  scene.events.once('shutdown', cleanup);
  dialog.onclose = () => {
    cleanup();
    closed();
    scene.scene.resume();
  };
}
