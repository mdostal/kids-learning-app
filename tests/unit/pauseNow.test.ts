import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({ default: { Scenes: { Events: { RESUME: 'resume', SHUTDOWN: 'shutdown' } } } }));
import { pauseNow } from '../../src/scenes/pauseNow';

function fakeScene(enabled = true) {
  const heard = new Map<string, Set<() => void>>();
  const input = { enabled };
  return {
    input,
    scene: { pause: vi.fn() },
    events: {
      once: (e: string, fn: () => void) => (heard.get(e) ?? heard.set(e, new Set()).get(e)!).add(fn),
      off: (e: string, fn: () => void) => heard.get(e)?.delete(fn),
    },
    tell: (e: string) => [...(heard.get(e) ?? [])].forEach((fn) => fn()),
    left: () => [...heard.values()].reduce((n, s) => n + s.size, 0),
  };
}

describe('pauseNow', () => {
  it.each(['resume', 'shutdown'])('stops the scene hearing taps at once, until its %s', (event) => {
    const s = fakeScene();
    pauseNow(s);
    expect(s.scene.pause).toHaveBeenCalledOnce();
    expect(s.input.enabled).toBe(false);
    s.tell(event);
    expect(s.input.enabled).toBe(true);
    expect(s.left()).toBe(0);
  });

  it('leaves a scene that heard nothing before as it was', () => {
    const s = fakeScene(false);
    pauseNow(s);
    s.tell('resume');
    expect(s.input.enabled).toBe(false);
  });

  it('paused twice and resumed once, it hears taps again, and can rest again', () => {
    const s = fakeScene();
    pauseNow(s);
    pauseNow(s);
    expect(s.scene.pause).toHaveBeenCalledTimes(2);
    s.tell('resume');
    expect(s.input.enabled).toBe(true);
    pauseNow(s);
    expect(s.input.enabled).toBe(false);
    s.tell('resume');
    expect(s.input.enabled).toBe(true);
  });

  it('is how every scene pauses itself', () => {
    const files = (dir: string): string[] => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? files(join(dir, n)) : n.endsWith('.ts') ? [join(dir, n)] : []));
    const bare = files('src').filter((f) => !f.endsWith('pauseNow.ts') && /\.scene\.pause\(\)/.test(readFileSync(f, 'utf8')));
    expect(bare).toEqual([]);
  });
});
