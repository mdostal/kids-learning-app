import { describe, expect, it } from 'vitest';
import { Progress } from '../../src/core/progress';
import {
  LIGHT, NOTES, RIBBONS, SEASON_WEATHER, SPARKS, WeatherConductor, lessons, moodOf, noteOf, rainbow, readSky, readWeatherSave,
  type Goal,
} from '../../src/core/lantern/weather';

/** Answer one goal the way a child tapping the right button would. */
function answer(game: WeatherConductor, goal: Goal) {
  if (goal.kind === 'mood') return game.paint(goal.mood === 'warm' ? 'peach' : 'frost');
  return game.weather(goal.weather);
}

function finishLesson(game: WeatherConductor) {
  let out = answer(game, game.goal!);
  while (out === 'ok') out = answer(game, game.goal!);
  return out;
}

describe('weather conductor rules (PANT-2844)', () => {
  it('names the sky words one by one; a wrong word does nothing', () => {
    const game = new WeatherConductor();
    expect(game.lesson?.id).toBe('words');
    const words = lessons[0].goals.map(g => (g.kind === 'word' ? g.weather : ''));
    expect(words).toEqual(['cumulus', 'drizzle', 'flurry', 'breeze', 'aurora', 'sun']);
    expect(game.weather('sun')).toBe(false);
    expect(game.paint('sea')).toBe(false);
    expect(game.weather('cumulus')).toBe('ok');
    expect(game.sky.on).toContain('cumulus');
    expect(game.goal).toEqual({ kind: 'word', weather: 'drizzle' });
    game.weather('drizzle');
    game.weather('flurry');
    game.weather('breeze');
    expect(game.weather('aurora')).toBe('ok');
    expect(game.sky.ribbons.length).toBeGreaterThan(0);
    expect(game.weather('sun')).toBe('lesson');
    expect(game.lesson?.id).toBe('causes');
  });

  it('cause and effect: sun and rain make a rainbow, then Guided Light opens free play', () => {
    const game = new WeatherConductor({ step: 1 });
    expect(game.sky.on).toEqual(['cumulus', 'drizzle']);
    expect(rainbow(game.sky)).toBe(false);
    expect(game.weather('flurry')).toBe(false);
    expect(game.weather('sun')).toBe('ok');
    expect(rainbow(game.sky)).toBe(true);
    expect(game.weather('breeze')).toBe('ok');
    expect(game.sky.on).toContain('breeze');
    expect(game.weather('flurry')).toBe('light');
    expect(game.step).toBe(LIGHT);
    expect(game.free).toBe(true);
  });

  it('conducts the four seasons in order, each with its own weather', () => {
    const game = new WeatherConductor({ step: 2 });
    expect(game.lesson?.id).toBe('seasons');
    expect(lessons[2].goals.map(g => (g.kind === 'season' ? g.season : ''))).toEqual(['spring', 'summer', 'autumn', 'winter']);
    expect(game.weather('flurry')).toBe(false);
    expect(game.weather(SEASON_WEATHER.spring)).toBe('ok');
    expect(game.sky.on).toEqual(['drizzle']);
    expect(game.weather('sun')).toBe('ok');
    // Each season sets its own sky, so summer is only sun.
    expect(game.sky.on).toEqual(['sun']);
    game.weather('breeze');
    expect(game.weather('flurry')).toBe('lesson');
    expect(game.lesson?.id).toBe('moods');
  });

  it('matches warm and cool palettes to the mood; finishing every lesson opens free play', () => {
    const game = new WeatherConductor({ step: 3 });
    expect(game.goal).toEqual({ kind: 'mood', mood: 'warm' });
    expect(game.paint('sea')).toBe(false);
    expect(game.weather('sun')).toBe(false);
    expect(game.paint('sunset')).toBe('ok');
    expect(game.sky.ribbons).toEqual(['sunset']);
    expect(game.paint('peach')).toBe(false);
    game.paint('frost');
    game.paint('sea');
    expect(game.paint('peach')).toBe('all');
    expect(game.step).toBe(0);
    expect(game.free).toBe(true);
  });

  it('every lesson can be finished, and the last returns to the first', () => {
    const game = new WeatherConductor();
    const outcomes = lessons.map(() => {
      game.free = false;
      return finishLesson(game);
    });
    expect(outcomes).toEqual(['lesson', 'light', 'lesson', 'all']);
  });

  it('sorts palettes into warm and cool moods', () => {
    expect(moodOf('sunset')).toBe('warm');
    expect(moodOf('peach')).toBe('warm');
    expect(moodOf('sea')).toBe('cool');
    expect(moodOf('frost')).toBe('cool');
  });

  it('free play keeps its own sky, so switching never solves a lesson', () => {
    const game = new WeatherConductor();
    game.toggle();
    game.weather('cumulus');
    game.toggle();
    expect(game.goal).toEqual({ kind: 'word', weather: 'cumulus' });
    expect(game.sky.on).toEqual([]);
  });

  it('free play toggles weather, paints up to three ribbons, shapes the cloud and hangs sparks', () => {
    const game = new WeatherConductor();
    expect(game.shape('heart')).toBe(false);
    expect(game.spark(10, 10)).toBe(false);
    game.toggle();
    game.weather('sun');
    game.weather('drizzle');
    expect(rainbow(game.sky)).toBe(true);
    game.weather('sun');
    expect(rainbow(game.sky)).toBe(false);
    game.weather('aurora');
    expect(game.sky.ribbons).toEqual(['sea']);
    game.weather('aurora');
    expect(game.sky.ribbons).toEqual([]);
    for (const p of ['sunset', 'peach', 'sea', 'frost'] as const) game.paint(p);
    expect(game.sky.ribbons).toEqual(['peach', 'sea', 'frost']);
    expect(game.sky.ribbons.length).toBe(RIBBONS);
    expect(game.shape('bunny')).toBe('ok');
    expect(game.sky.shape).toBe('bunny');
    expect(game.sky.on).toContain('cumulus');
    expect(game.spark(150, -20)).toBe(NOTES[NOTES.length - 1]);
    expect(game.sky.sparks.at(-1)).toEqual({ x: 100, y: 0 });
    expect(game.spark(Number.NaN, 4)).toBe(false);
    for (let i = 0; i < SPARKS + 3; i++) game.spark(i, 50);
    expect(game.sky.sparks.length).toBe(SPARKS);
    expect(game.sky.sparks[0]).toEqual({ x: 3, y: 50 });
    game.clear();
    expect(game.sky).toEqual({ on: [], ribbons: [], shape: 'puff', sparks: [] });
  });

  it('sparks chime higher the higher they hang', () => {
    expect(noteOf({ x: 0, y: 100 })).toBe(NOTES[0]);
    expect(noteOf({ x: 0, y: 0 })).toBe(NOTES[NOTES.length - 1]);
    const heights = [90, 70, 50, 30, 10].map(y => noteOf({ x: 50, y }));
    expect([...heights].sort((a, b) => a - b)).toEqual(heights);
  });

  it('round-trips the step and the free sky', () => {
    const game = new WeatherConductor({ step: 2 });
    game.toggle();
    game.weather('flurry');
    game.paint('peach');
    game.shape('heart');
    game.spark(20, 30);
    const again = new WeatherConductor(readWeatherSave(JSON.parse(JSON.stringify(game.save()))));
    expect(again.step).toBe(2);
    again.toggle();
    expect(again.sky).toEqual({ on: ['cumulus', 'flurry'], ribbons: ['peach'], shape: 'heart', sparks: [{ x: 20, y: 30 }] });
  });

  it('nothing worth keeping is undefined', () => {
    expect(readWeatherSave(new WeatherConductor().save())).toBeUndefined();
    expect(readWeatherSave(null)).toBeUndefined();
    expect(readWeatherSave('x')).toBeUndefined();
  });

  it('bounds and checks whatever localStorage holds', () => {
    expect(readWeatherSave({ step: 99, sky: { on: ['sun', 'lava', 'sun'] } })).toEqual({ step: 0, sky: { on: ['sun'], ribbons: [], shape: 'puff', sparks: [] } });
    expect(readWeatherSave({ step: 1.5 })).toBeUndefined();
    const sky = readSky({
      on: 'sun',
      ribbons: ['sea', 'neon', 'frost', 'peach', 'sunset'],
      shape: 'dragon',
      sparks: [{ x: 500, y: -4 }, { x: 'a', y: 1 }, null, ...Array.from({ length: 20 }, (_, i) => ({ x: i, y: i }))],
    });
    expect(sky?.on).toEqual([]);
    expect(sky?.ribbons).toEqual(['frost', 'peach', 'sunset']);
    expect(sky?.shape).toBe('puff');
    expect(sky?.sparks.length).toBe(SPARKS);
    expect(sky?.sparks.every(s => s.x >= 0 && s.x <= 100 && s.y >= 0 && s.y <= 100)).toBe(true);
  });

  it('readSky deep-copies', () => {
    const live = { on: ['sun' as const], ribbons: [], shape: 'puff' as const, sparks: [{ x: 1, y: 2 }] };
    const copy = readSky(live)!;
    copy.sparks[0].x = 50;
    copy.on.push('drizzle');
    expect(live.sparks[0].x).toBe(1);
    expect(live.on).toEqual(['sun']);
  });
});

describe('weather conductor progress (PANT-2844)', () => {
  it('keeps the conductor per child and clears it on reset', () => {
    let data = '';
    const store = { getItem: () => data, setItem: (_: string, value: string) => { data = value; } };
    const p = new Progress(store);
    const game = new WeatherConductor({ step: 2 });
    game.free = true;
    game.weather('sun');
    p.setWeather(game.save());
    expect(new Progress(store).child.weather?.sky?.on).toEqual(['sun']);
    expect(new Progress(store).child.weather?.step).toBe(2);
    p.selectChild(p.addChild('owl')!);
    expect(p.child.weather).toBeUndefined();
    p.setWeather(new WeatherConductor().save());
    expect(p.child.weather).toBeUndefined();
    p.setWeather(game.save());
    p.reset();
    expect(new Progress(store).child.weather).toBeUndefined();
  });
});
