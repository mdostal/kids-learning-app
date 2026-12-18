import { expect, it } from 'vitest';
import { Progress } from '../../src/core/progress';
import { goals, pieces, rack, readWardrobe, Runway } from '../../src/core/runway';
import { supplies } from '../../src/core/studioSupplies';
import { patternStamp } from '../../src/core/studioPrint';
import { lineGroup } from '../../src/content';

it('names all clothes and prompts, gently retries, then opens free play at two', () => {
  const g = new Runway();
  const cues = lineGroup('runway.');
  expect(new Set([...rack.top,...rack.bottom,...rack.coat,...rack.full,...rack.shoes]).size).toBeGreaterThanOrEqual(40);
  expect(new Set(pieces).size).toBe(pieces.length);
  expect(cues).toContain('runway.name');
  for (const goal of goals) expect(cues).toContain('runway.' + goal.cue.split(' ')[0]);
  expect(g.choose('pants')).toBe(false);
  expect(g.look).toEqual([]);
  g.choose('shirt');
  expect(g.free).toBe(false);
  g.choose('pants');
  expect(g.free).toBe(true);
  g.choose('kimono');
  expect(g.look.map(l => l.piece)).toEqual(['kimono']);
  g.guide();
  expect(g.goal?.want).toBe('dress');
  for (const goal of goals.slice(2)) {
    expect(g.choose(goal.want === 'color' ? { dye:'mint' } : goal.want)).toBe(true);
    if (goal.want === 'color') expect(g.look[0].dye).toBe('mint');
    if (goal.want === 'dress') expect(g.look.map(l => l.piece)).toEqual(['dress']);
    else if (goal.want === goal.choices.at(-1)) expect(g.look.map(l => l.piece)).toEqual(goal.choices);
  }
  expect(g.free).toBe(true);
  g.guide();
  expect(g.goal?.want).toBe('shirt');
});

it('keeps layers independent and isolates children, copies, reload and reset', () => {
  let data = '';
  const p = new Progress({getItem:()=>data,setItem:(_,v)=>{ data=v; }});
  const id = p.childId;
  const g = new Runway();
  g.choose('shirt');
  g.choose('pants');
  g.choose({print:'hearts'});
  g.choose('bow');
  g.choose('curls');
  g.choose('paw polish');
  p.setRunway(g.book);
  g.look.pop();
  p.load();
  expect(p.child.runway?.looks.puff?.map(l => l.print)).toEqual(['plain','hearts','hearts','hearts','hearts']);
  p.selectChild(p.addChild('owl')!);
  expect(p.child.runway).toBeUndefined();
  p.selectChild(id);
  expect(p.child.runway?.step).toBe(2);
  p.reset();
  expect(p.child.runway).toBeUndefined();
  expect(readWardrobe({step:-1,model:'pip'})).toBeUndefined();
  expect(readWardrobe({step:1,model:'pip',looks:{pip:[null,{piece:'fake'}]}})?.looks.pip).toEqual([]);
});

it('accepts sibling studio recipes and rejects malformed fabric', () => {
  const child = {outfits:{pip:{fabric:'120123',knit:{hat:'beret',stripes:['blue']}}},cobbler:{left:{shape:'cowboy',dye:'sun'},right:{shape:'rain',dye:'leaf'}}};
  const gifts = supplies(child,'pip');
  expect(gifts.layers.map(l => l.piece)).toEqual(['beret','cowboy boots','rain boots']);
  expect(gifts.fabric).toBe('120123');
  expect(patternStamp(gifts.fabric!)(.4,.5).every(Number.isFinite)).toBe(true);
  child.outfits.pip.fabric = 'evil';
  expect(supplies(child,'pip').fabric).toBeUndefined();
});
