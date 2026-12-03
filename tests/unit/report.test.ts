import { describe, expect, it } from 'vitest';
import { newChild, type Child, type SkillRecord } from '../../src/core/progress';
import { childReport, dayWords } from '../../src/core/report';
import { isOpen, PLACES, starTotal } from '../../src/core/places';

const rec = (level: number, day: string): SkillRecord => ({ level, best: level, rounds: [], since: 0, day });

function kid(over: Partial<Child> = {}): Child {
  return { ...newChild('c1', 'fox'), ...over };
}

describe('childReport (Progress page)', () => {
  it('lists every open place with its star total, and nothing played for a new child', () => {
    const r = childReport(kid());
    expect(r.areas.map((a) => a.id)).toEqual(PLACES.filter(isOpen).map((p) => p.id));
    for (const a of r.areas) {
      expect(a.stars).toBe(0);
      expect(a.total).toBe(starTotal(PLACES.find((p) => p.id === a.id)!));
      expect(a.atTop).toBe(0);
      expect(a.lastDay).toBeNull();
    }
    expect(r.skills).toEqual([]);
  });

  it('counts stars, activities at their top level and the last day per place', () => {
    const r = childReport(
      kid({
        done: ['christmas/tree', 'christmas/count', 'hanukkah/menorah'],
        skills: { 'christmas/tree': rec(1, '2026-12-01'), 'christmas/count': rec(0, '2026-12-02') },
      }),
    );
    const xmas = r.areas.find((a) => a.id === 'christmas')!;
    expect(xmas.stars).toBe(2);
    expect(xmas.atTop).toBe(1);
    expect(xmas.lastDay).toBe('2026-12-02');
    expect(r.areas.find((a) => a.id === 'hanukkah')!.stars).toBe(1);
  });

  it('gives each practiced skill its level in words from the latest activity and up to three recent ones', () => {
    const r = childReport(
      kid({
        skills: {
          'christmas/count': rec(0, '2026-11-20'),
          'hanukkah/menorah': rec(1, '2026-12-02'),
          'hanukkah/latkes': rec(0, '2026-11-25'),
          'kwanzaa/kinara': rec(0, '2026-11-01'),
        },
      }),
    );
    const count = r.skills.find((s) => s.id === 'count')!;
    expect(count.label).toBe('Counts things');
    expect(count.level).toBe('top level (2 of 2) in Light the menorah');
    expect(count.recent.map((p) => p.name)).toEqual(['Light the menorah', 'Flip the latkes', 'Count the cookies']);
  });

  it('ignores records for activities that no longer exist', () => {
    expect(childReport(kid({ skills: { 'christmas/gone': rec(0, '2026-12-01') } })).skills).toEqual([]);
  });
});

describe('dayWords', () => {
  it('writes a day for grown-ups', () => {
    expect(dayWords('2026-12-02')).toBe('Dec 2, 2026');
    expect(dayWords('nope')).toBe('nope');
  });
});
