import { describe, expect, it } from 'vitest';
import { FIRST_FRIEND_ID, GUIDE_ID } from '../../src/core/lantern/cast';
import { chooseWalker, resolvedWalker, walkChoices } from '../../src/core/lantern/walker';
import { Progress, parseProgress } from '../../src/core/progress';
import { CAST_SKINS, roundCreature } from '../../src/lantern/rig';
import { Puppet } from '../../src/puppet/puppet';
import { parseRig } from '../../src/puppet/schema';

function memory() {
  const bag = new Map<string, string>();
  return {
    getItem: (k: string) => bag.get(k) ?? null,
    setItem: (k: string, v: string) => {
      bag.set(k, v);
    },
  };
}

describe('who walks (PANT-2144)', () => {
  it('defaults to the guide and switches only to a met friend', () => {
    expect(resolvedWalker(undefined, [])).toBe(GUIDE_ID);
    expect(walkChoices([])).toEqual([GUIDE_ID]);
    expect(chooseWalker(undefined, FIRST_FRIEND_ID, [])).toBe(GUIDE_ID);
    expect(chooseWalker(undefined, 'nope', [FIRST_FRIEND_ID])).toBe(GUIDE_ID);
    expect(chooseWalker(GUIDE_ID, FIRST_FRIEND_ID, [FIRST_FRIEND_ID])).toBe(FIRST_FRIEND_ID);
    expect(chooseWalker(FIRST_FRIEND_ID, 'puff', [FIRST_FRIEND_ID])).toBe(FIRST_FRIEND_ID);
    expect(chooseWalker(FIRST_FRIEND_ID, 'puff', [FIRST_FRIEND_ID, 'puff'])).toBe('puff');
    expect(chooseWalker('puff', GUIDE_ID, ['puff'])).toBe(GUIDE_ID);
  });

  it('remembers the walker on the device for that child, and reset returns the guide', () => {
    const store = memory();
    const p = new Progress(store);
    expect(p.walker).toBe(GUIDE_ID);
    expect(p.setWalker(FIRST_FRIEND_ID, [])).toBe(false);
    expect(p.walker).toBe(GUIDE_ID);
    expect(p.setWalker(FIRST_FRIEND_ID, [FIRST_FRIEND_ID])).toBe(true);
    expect(p.walker).toBe(FIRST_FRIEND_ID);
    expect(new Progress(store).walker).toBe(FIRST_FRIEND_ID);
    expect(parseProgress(store.getItem('kla.progress')).children[0].walker).toBe(FIRST_FRIEND_ID);

    const sib = p.addChild('owl');
    expect(sib).toBeTruthy();
    p.selectChild(sib!);
    expect(p.walker).toBe(GUIDE_ID);
    p.selectChild('c1');
    expect(p.walker).toBe(FIRST_FRIEND_ID);

    p.reset();
    expect(p.walker).toBe(GUIDE_ID);
    expect(new Progress(store).walker).toBe(GUIDE_ID);
  });

  it('a skin swap stays on the one shared walk rig', () => {
    const rig = parseRig(roundCreature);
    const guide = new Puppet(rig, GUIDE_ID);
    const friend = new Puppet(rig, FIRST_FRIEND_ID);
    expect(guide.rig).toBe(friend.rig);
    expect(Object.keys(rig.clips)).toContain('walk');
    guide.setSkin(FIRST_FRIEND_ID);
    expect(guide.skin).toBe(FIRST_FRIEND_ID);
    expect(guide.rig.clips.walk).toBe(rig.clips.walk);
    expect(CAST_SKINS).toContain(FIRST_FRIEND_ID);
  });
});
