import { describe, expect, it, vi } from 'vitest';
import { BUILD, UpdateWatch } from '../../src/core/update';

describe('the build name', () => {
  it('every build has a name', () => {
    expect(BUILD).toMatch(/^[\w-]+$/);
  });
});

describe('moving a device on to the newer version', () => {
  function watch() {
    const apply = vi.fn();
    const seen: string[] = [];
    return { w: new UpdateWatch(apply, (s) => seen.push(s)), apply, seen };
  }

  it('says so at once, then is ready, and one tap changes over', () => {
    const { w, apply, seen } = watch();
    expect(w.state).toBe('none');
    w.sawNewer();
    expect(w.state).toBe('getting');
    w.fetchedNewer();
    expect(w.state).toBe('ready');
    expect(apply).not.toHaveBeenCalled();
    w.tap();
    expect(apply).toHaveBeenCalledTimes(1);
    expect(seen).toEqual(['getting', 'ready', 'updating']);
  });

  it('a tap while it is still being fetched changes over the moment it arrives', () => {
    const { w, apply } = watch();
    w.sawNewer();
    w.tap();
    expect(w.state).toBe('updating');
    expect(apply).not.toHaveBeenCalled();
    w.fetchedNewer();
    expect(apply).toHaveBeenCalledTimes(1);
  });

  it('nothing changes under a child who has not tapped', () => {
    const { w, apply } = watch();
    w.sawNewer();
    w.fetchedNewer();
    w.sawNewer();
    w.fetchedNewer();
    expect(w.state).toBe('ready');
    expect(apply).not.toHaveBeenCalled();
  });

  it('a version fetched before the server was asked is ready straight away', () => {
    const { w } = watch();
    w.fetchedNewer();
    expect(w.state).toBe('ready');
    w.sawNewer();
    expect(w.state).toBe('ready');
  });

  it('a fetch that fails forgets an earlier tap: the game never reloads by itself later', () => {
    const { w, apply } = watch();
    w.sawNewer();
    w.tap();
    w.fetchFailed();
    expect(w.state).toBe('getting');
    w.fetchedNewer();
    expect(w.state).toBe('ready');
    expect(apply).not.toHaveBeenCalled();
    w.tap();
    expect(apply).toHaveBeenCalledTimes(1);
  });

  it('changes over once, however many times it is told the version arrived', () => {
    const { w, apply } = watch();
    w.sawNewer();
    w.tap();
    w.fetchedNewer();
    w.fetchedNewer();
    w.tap();
    expect(apply).toHaveBeenCalledTimes(1);
  });

  it('a tap with no news does nothing', () => {
    const { w, apply } = watch();
    w.tap();
    expect(w.state).toBe('none');
    expect(apply).not.toHaveBeenCalled();
  });
});
