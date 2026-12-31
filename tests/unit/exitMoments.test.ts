import { describe, expect, it } from 'vitest';
import {
  EXIT_MOMENT_MAX_MS,
  EXIT_MOMENTS,
  EXIT_PARTICLE_POOL,
  ExitMomentRun,
  exitFrame,
  exitFromQuery,
  momentFor,
  planExitMoment,
  shouldAutoArrive,
  SPILL_PEAK,
  type ArrivalFacts,
  type ExitMomentId,
  type ExitVariant,
} from '../../src/core/lantern/exitMoments';
import { exitDoor, HOME_SPOTS, spotNode, TRAIL_NODES } from '../../src/core/lantern/homeMap';
import { PAINTED_PLACES, paintedPlace } from '../../src/core/lantern/places';

const IDS = Object.keys(EXIT_MOMENTS) as ExitMomentId[];
const VARIANTS: ExitVariant[] = ['rich', 'lite', 'reduced'];
const PLACE_OF: Record<ExitMomentId, string> = {
  'light-spill': 'christmas',
  'snow-flump': 'snow-yard',
  'outfit-shake': 'dress-up-house',
  'flour-puff': 'gingerbread-lane',
};

describe('exit moments: which one plays', () => {
  it('picks the moment from the place the child walked out of', () => {
    expect(momentFor('snow-yard')).toBe('snow-flump');
    expect(momentFor('window-street')).toBe('snow-flump');
    expect(momentFor('dress-up-house')).toBe('outfit-shake');
    expect(momentFor('house')).toBe('outfit-shake');
    expect(momentFor('gingerbread-lane')).toBe('flour-puff');
  });

  it('plays the warm light spill everywhere else', () => {
    expect(momentFor(undefined)).toBe('light-spill');
    expect(momentFor('christmas')).toBe('light-spill');
    expect(momentFor('letters')).toBe('light-spill');
    expect(momentFor('nope')).toBe('light-spill');
  });

  it('the place ids it knows are real painted places', () => {
    expect(paintedPlace('christmas', 'snow-yard')?.id).toBe('snow-yard');
    const ids = new Set(PAINTED_PLACES.map((p) => p.id));
    for (const id of ['snow-yard', 'window-street', 'gingerbread-lane', 'dress-up-house']) expect(ids.has(id)).toBe(true);
  });
});

describe('exit moments: short and light', () => {
  it.each(IDS)('%s lasts no longer than 850 ms, and nothing shows after it', (id) => {
    expect(EXIT_MOMENTS[id].durationMs).toBeLessThanOrEqual(EXIT_MOMENT_MAX_MS);
    for (const variant of VARIANTS) {
      const plan = planExitMoment(PLACE_OF[id], variant);
      expect(plan.durationMs).toBeLessThanOrEqual(EXIT_MOMENT_MAX_MS);
      expect(plan.particles).toBeLessThanOrEqual(EXIT_PARTICLE_POOL);
      const end = exitFrame(plan, plan.durationMs);
      expect(end.spill).toBe(0);
      expect(end.rim).toBe(0);
      expect(end.disc).toBe(0);
      expect(end.clump.visible).toBe(false);
      expect(end.guide).toEqual({ angle: 0, sx: 1, sy: 1 });
      expect(end.particles.every((p) => !p.visible)).toBe(true);
    }
  });

  it.each(IDS)('%s shows something from its first frames (it starts at once)', (id) => {
    const plan = planExitMoment(PLACE_OF[id], 'rich');
    let seen = false;
    for (let t = 0; t <= 120 && !seen; t += 10) {
      const f = exitFrame(plan, t);
      seen = f.spill > 0 || f.disc > 0 || f.clump.visible || f.guide.angle !== 0 || f.particles.some((p) => p.visible);
    }
    expect(seen).toBe(true);
  });

  it('the light spill rises to its peak, holds and fades', () => {
    const plan = planExitMoment('christmas', 'rich');
    expect(exitFrame(plan, 0).spill).toBe(0);
    expect(exitFrame(plan, 300).spill).toBeCloseTo(SPILL_PEAK);
    expect(exitFrame(plan, 600).spill).toBeGreaterThan(0);
    expect(exitFrame(plan, 600).spill).toBeLessThan(SPILL_PEAK);
    expect(exitFrame(plan, 300).rim).toBeGreaterThan(0);
  });

  it('every particle stays inside the pool and ends by the moment\'s end', () => {
    for (const id of IDS) {
      const plan = planExitMoment(PLACE_OF[id], 'rich');
      for (let t = 0; t < plan.durationMs; t += 5) {
        const f = exitFrame(plan, t);
        f.particles.forEach((p, i) => {
          if (p.visible) expect(i).toBeLessThan(plan.particles);
        });
      }
    }
  });

  it('the same frame comes out the same every time (no randomness)', () => {
    const plan = planExitMoment('gingerbread-lane', 'rich');
    expect(exitFrame(plan, 333)).toEqual(exitFrame(plan, 333));
  });
});

describe('exit moments: Lite and reduced motion', () => {
  it('Lite has half the particles of Rich, same moment', () => {
    for (const id of IDS) {
      const rich = planExitMoment(PLACE_OF[id], 'rich');
      const lite = planExitMoment(PLACE_OF[id], 'lite');
      expect(lite.id).toBe(rich.id);
      expect(lite.particles).toBe(EXIT_MOMENTS[id].particles.lite);
      expect(lite.particles).toBeLessThanOrEqual(Math.ceil(rich.particles / 2));
    }
  });

  it('reduced motion always gets the light spill: no particles, no rim, the guide stays still', () => {
    for (const id of IDS) {
      const plan = planExitMoment(PLACE_OF[id], 'reduced');
      expect(plan).toMatchObject({ id: 'light-spill', particles: 0, rim: false });
      for (let t = 0; t < plan.durationMs; t += 10) {
        const f = exitFrame(plan, t);
        expect(f.guide).toEqual({ angle: 0, sx: 1, sy: 1 });
        expect(f.rim).toBe(0);
        expect(f.particles.every((p) => !p.visible)).toBe(true);
      }
    }
  });

  it('the guide wiggles gently (±4°) and squashes only a little', () => {
    const shake = planExitMoment('dress-up-house', 'rich');
    const flump = planExitMoment('snow-yard', 'rich');
    for (let t = 0; t < 850; t += 5) {
      expect(Math.abs(exitFrame(shake, t).guide.angle)).toBeLessThanOrEqual(4);
      const g = exitFrame(flump, t).guide;
      expect(g.sx).toBeLessThanOrEqual(1.06);
      expect(g.sy).toBeGreaterThanOrEqual(0.92);
    }
  });
});

describe('exit moments: a tap cancels', () => {
  it('plays out and is done', () => {
    const run = new ExitMomentRun(planExitMoment('snow-yard', 'rich'));
    expect(run.advance(16)).not.toBeNull();
    expect(run.advance(1000)).toBeNull();
    expect(run.state).toBe('done');
    expect(run.cancel()).toBe(false);
  });

  it('a tap stops it at once, and nothing more is drawn', () => {
    const run = new ExitMomentRun(planExitMoment('gingerbread-lane', 'rich'));
    expect(run.advance(200)).not.toBeNull();
    expect(run.cancel()).toBe(true);
    expect(run.state).toBe('cancelled');
    expect(run.advance(16)).toBeNull();
    expect(run.cancel()).toBe(false);
  });
});

describe('a building exit never replays the arrival', () => {
  const start: ArrivalFacts = {
    guideStill: false,
    autoDevEdit: false,
    arrivedFrom: false,
    sessionArrivalPlayed: false,
    asking: false,
    swoop: null,
    webdriver: false,
  };

  it('the startup arrival runs on a fresh session', () => {
    expect(shouldAutoArrive(start)).toBe(true);
  });

  it('never when the child walks out of a building, even when forced', () => {
    expect(shouldAutoArrive({ ...start, arrivedFrom: true })).toBe(false);
    expect(shouldAutoArrive({ ...start, arrivedFrom: true, swoop: '1' })).toBe(false);
  });

  it('keeps the other rules: once a session, ?swoop=0, tests and the still guide', () => {
    expect(shouldAutoArrive({ ...start, sessionArrivalPlayed: true })).toBe(false);
    expect(shouldAutoArrive({ ...start, asking: true, swoop: '1' }), 'kept for the child who is picked').toBe(false);
    expect(shouldAutoArrive({ ...start, swoop: '0' })).toBe(false);
    expect(shouldAutoArrive({ ...start, webdriver: true })).toBe(false);
    expect(shouldAutoArrive({ ...start, webdriver: true, swoop: '1' })).toBe(true);
    expect(shouldAutoArrive({ ...start, guideStill: true })).toBe(false);
    expect(shouldAutoArrive({ ...start, autoDevEdit: true })).toBe(false);
  });
});

describe('the door the moment plays at', () => {
  it('is the painted front door where one is set, the spot\'s trail node otherwise', () => {
    for (const spot of HOME_SPOTS) {
      expect(exitDoor(spot)).toEqual(spot.door ?? TRAIL_NODES[spotNode(spot)]);
    }
    expect(HOME_SPOTS.some((s) => s.door)).toBe(true);
  });
});

describe('?exitFrom= (look at a moment without walking in)', () => {
  it('reads the world and zone', () => {
    expect(exitFromQuery('?exitFrom=christmas.snow-yard')).toEqual({ at: 'christmas', from: 'snow-yard' });
    expect(exitFromQuery('?exitFrom=house')).toEqual({ at: 'house' });
    expect(exitFromQuery('?swoop=0')).toBeUndefined();
    expect(exitFromQuery('')).toBeUndefined();
  });
});
