/**
 * The grown-ups' Progress page (plan section 3), as plain data: per place,
 * stars found out of the total, how many activities are at their top level and
 * the last day played; per skill, the level in words and what was practiced
 * recently. The parent area only lays this out. Pure: no DOM, no Phaser.
 */

import { isOpen, PLACES } from './places';
import { activityKey, type Child } from './progress';
import { gameName } from './gameList';
import { KINDS, kindSkills, levelWords, SKILLS } from './skills';
import { allActivities, findWorld, type ActivityKind } from './worlds';

export interface AreaReport {
  id: string;
  name: string;
  stars: number;
  total: number;
  /** Activities whose level is their top level. */
  atTop: number;
  /** Activities that have levels at all (have been or can be played). */
  activities: number;
  /** "YYYY-MM-DD", or null when never played. */
  lastDay: string | null;
}

export interface Practiced {
  name: string;
  day: string;
}

export interface SkillReport {
  id: string;
  label: string;
  /** The level in words, from the activity played most recently with this skill (and that activity's name). */
  level: string;
  /** Up to three activities with this skill, most recent first. */
  recent: Practiced[];
}

export interface ChildReport {
  areas: AreaReport[];
  skills: SkillReport[];
}

/** How many activities a skill report lists as practiced recently. */
export const RECENT = 3;

interface Played {
  name: string;
  kind: ActivityKind;
  level: number;
  day: string;
}

export function childReport(child: Child): ChildReport {
  const played: Played[] = [];
  const areas: AreaReport[] = [];
  for (const place of PLACES) {
    const world = findWorld(place.id);
    if (!world || !isOpen(place)) continue;
    const acts = allActivities(world);
    let atTop = 0;
    let lastDay: string | null = null;
    for (const a of acts) {
      if (!a.kind) continue;
      const rec = child.skills[activityKey(world.id, a.id)];
      if (!rec) continue;
      const def = KINDS[a.kind];
      if (rec.level >= def.levels - 1) atTop++;
      if (!lastDay || rec.day > lastDay) lastDay = rec.day;
      played.push({ name: gameName(a.kind), kind: a.kind, level: rec.level, day: rec.day });
    }
    const done = new Set(child.done);
    areas.push({
      id: place.id,
      name: place.name,
      stars: acts.filter((a) => done.has(activityKey(world.id, a.id))).length,
      total: acts.length,
      atTop,
      activities: acts.filter((a) => a.kind).length,
      lastDay,
    });
  }

  const skills: SkillReport[] = [];
  for (const skill of Object.values(SKILLS)) {
    // Newest first; on the same day, the order the activities were first played (stable sort keeps it).
    const mine = played.filter((p) => kindSkills(p.kind).includes(skill.id)).sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0));
    const latest = mine[0];
    if (!latest) continue;
    skills.push({
      id: skill.id,
      label: skill.label,
      level: `${levelWords(latest.level, KINDS[latest.kind].levels)} in ${latest.name}`,
      recent: mine.slice(0, RECENT).map((p) => ({ name: p.name, day: p.day })),
    });
  }
  return { areas, skills };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-12-02" -> "Dec 2, 2026" (fixed English, so it reads the same on every device). */
export function dayWords(day: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) return day;
  return `${MONTHS[Number(m[2]) - 1] ?? m[2]} ${Number(m[3])}, ${m[1]}`;
}
