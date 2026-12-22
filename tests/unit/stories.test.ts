import { paintedPlace } from '../../src/core/lantern/places';
import { describe, expect, it } from 'vitest';
import { line } from '../../src/content';
import { FRIEND_IDS } from '../../src/core/lantern/friends';
import { TRAIL_NODES } from '../../src/core/lantern/homeMap';
import {
  BEAT_TRIGGERS,
  BUTTON_STORY, mittenReplayDue, sewingOpen,
  beatDone,
  heldProp,
  storyOpen,
  basket,
  findStory,
  isStoryId,
  MITTEN_DROP,
  MITTEN_STORY,
  nextBeat,
  propPlace,
  STAR_STORY,
  STORIES,
  STORY_IDS,
  STORY_LINES,
} from '../../src/core/lantern/stories';
import { findTile, inBlock, LAUNCH_BLOCK, tileAt } from '../../src/core/lantern/worldMap';
import { WORLD_THINGS } from '../../src/core/lantern/worldThings';
import { Progress } from '../../src/core/progress';
import type { KeyValueStore } from '../../src/core/sound';

function memoryStore(): KeyValueStore {
  const data = new Map<string, string>();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      data.set(k, v);
    },
  };
}

describe('lantern stories data (PANT-2382)', () => {
  it('every story has a unique id, a known friend, a painted launch tile, and 3 to 5 beats', () => {
    expect(STORIES.length).toBeGreaterThan(0);
    expect(new Set(STORY_IDS).size).toBe(STORY_IDS.length);
    for (const story of STORIES) {
      expect(isStoryId(story.id)).toBe(true);
      expect(findStory(story.id)).toBe(story);
      expect([...FRIEND_IDS, 'crab'], story.id).toContain(story.friend);
      expect(inBlock(LAUNCH_BLOCK, story.tile.col, story.tile.row), `${story.id} tile`).toBe(true);
      expect(findTile(story.tile.col, story.tile.row), `${story.id} tile`).toBeDefined();
      expect(story.beats.length, story.id).toBeGreaterThanOrEqual(3);
      expect(story.beats.length, story.id).toBeLessThanOrEqual(5);
    }
    expect(isStoryId('no-such-story')).toBe(false);
    expect(findStory('no-such-story')).toBeUndefined();
  });

  it('every beat names a real trail junction, a real world thing (for tapThing), and a prop spot on the story tile', () => {
    for (const story of STORIES) {
      for (const [i, beat] of story.beats.entries()) {
        const label = `${story.id} beat ${i + 1}`;
        expect(BEAT_TRIGGERS, label).toContain(beat.trigger);
        expect(Object.hasOwn(TRAIL_NODES, beat.node), `${label} node ${beat.node}`).toBe(true);
        if (beat.trigger === 'tapThing') {
          const thing = WORLD_THINGS.find((t) => t.id === beat.thing);
          expect(thing, `${label} thing ${beat.thing}`).toBeDefined();
          expect(tileAt(thing!.area), `${label} thing tile`).toEqual(story.tile);
          expect(beat.taps ?? 1, `${label} taps`).toBeGreaterThanOrEqual(1);
        }
        if (beat.prop && typeof beat.prop === 'object' && 'lie' in beat.prop) {
          expect(tileAt(beat.prop.lie), `${label} prop tile`).toEqual(story.tile);
        }
      }
    }
  });

  it('every story line exists in the line catalog and is 8 words or fewer', () => {
    expect(STORY_LINES.length).toBeGreaterThan(0);
    for (const id of STORY_LINES) {
      const text = line(id);
      expect(text.length, id).toBeGreaterThan(0);
      const words = text.trim().split(/\s+/);
      expect(words.length, `${id}: "${text}"`).toBeLessThanOrEqual(8);
    }
  });

  it('tracks nextBeat, propPlace, and beatDone across Story 1', () => {
    expect(nextBeat(MITTEN_STORY, undefined)).toBe(MITTEN_STORY.beats[0]);
    expect(nextBeat(MITTEN_STORY, { beat: 5, keepsake: true })).toBeUndefined();

    expect(propPlace(MITTEN_STORY, 0)).toBeUndefined();
    expect(propPlace(MITTEN_STORY, 1)).toBeUndefined();
    expect(propPlace(MITTEN_STORY, 2)).toEqual({ lie: MITTEN_DROP });
    expect(propPlace(MITTEN_STORY, 3)).toBe('hold');
    expect(propPlace(MITTEN_STORY, 4)).toBe('worn');
    expect(propPlace(MITTEN_STORY, 5)).toBe('worn');

    // Beat 1: tapFriend
    expect(beatDone(MITTEN_STORY.beats[0]!, { trigger: 'tapFriend' })).toBe(true);
    expect(beatDone(MITTEN_STORY.beats[0]!, { trigger: 'tapProp' })).toBe(false);
    // Beat 2: tapThing firs-west x2
    expect(beatDone(MITTEN_STORY.beats[1]!, { trigger: 'tapThing', thing: 'firs-west', tapCount: 1 })).toBe(false);
    expect(beatDone(MITTEN_STORY.beats[1]!, { trigger: 'tapThing', thing: 'firs-west', tapCount: 2 })).toBe(true);
    expect(beatDone(MITTEN_STORY.beats[1]!, { trigger: 'tapThing', thing: 'sled', tapCount: 2 })).toBe(false);
    // Beat 3: tapProp
    expect(beatDone(MITTEN_STORY.beats[2]!, { trigger: 'tapProp' })).toBe(true);
    // Beat 4: reachFriend (either walking up or tapping the friend)
    expect(beatDone(MITTEN_STORY.beats[3]!, { trigger: 'reachFriend' })).toBe(true);
    expect(beatDone(MITTEN_STORY.beats[3]!, { trigger: 'tapFriend' })).toBe(true);
    // Beat 5: tapThing sled x1
    expect(beatDone(MITTEN_STORY.beats[4]!, { trigger: 'tapThing', thing: 'sled', tapCount: 1 })).toBe(true);
  });
});

describe('Progress story persistence (PANT-2382)', () => {
  it('saves beat progress per child, earns keepsake once, supports replay, and survives reload', () => {
    const store = memoryStore();
    const p = new Progress(store);
    expect(p.storyProgress('mitten')).toBeUndefined();
    expect(p.storyKeepsakes).toEqual([]);

    // Advance beats 1..4: no keepsake yet.
    for (let i = 1; i <= 4; i++) {
      expect(p.advanceStory('mitten')).toBe(false);
      expect(p.storyProgress('mitten')).toMatchObject({ beat: i, keepsake: false });
    }
    // Beat 5 earns keepsake for the first time.
    expect(p.advanceStory('mitten')).toBe(true);
    expect(p.storyProgress('mitten')).toMatchObject({ beat: 5, keepsake: true });
    expect(p.storyKeepsakes).toEqual(['mitten']);
    // Extra advance is ignored.
    expect(p.advanceStory('mitten')).toBe(false);
    expect(p.advanceStory('unknown')).toBe(false);

    // Reload from store preserves story state.
    const reloaded = new Progress(store);
    expect(reloaded.storyProgress('mitten')).toMatchObject({ beat: 5, keepsake: true });
    expect(reloaded.storyKeepsakes).toEqual(['mitten']);

    // Replay resets beat to 0 while keeping the keepsake; re-finishing returns false.
    reloaded.replayStory('mitten');
    expect(reloaded.storyProgress('mitten')).toMatchObject({ beat: 0, keepsake: true });
    expect(reloaded.storyKeepsakes).toEqual(['mitten']);
    for (let i = 1; i <= 5; i++) expect(reloaded.advanceStory('mitten')).toBe(false);
    expect(reloaded.storyProgress('mitten')).toMatchObject({ beat: 5, keepsake: true });

    // Reset clears stories.
    reloaded.reset();
    expect(reloaded.storyProgress('mitten')).toBeUndefined();
    expect(reloaded.storyKeepsakes).toEqual([]);
  });
});

describe('practical life stories', () => {
  it('opens one friend at a time and preserves every counted step without paying twice', () => {
    const store = memoryStore();
    let p = new Progress(store);
    for (const [i, story] of STORIES.entries()) {
      expect(story.id).toMatch(/^[a-z]+$/);
      expect(story.after).toBe(STORIES[i-1]?.id);
      expect(storyOpen(story, p.child.stories ?? {})).toBe(true);
      if (STORIES[i+1]) expect(storyOpen(STORIES[i+1], p.child.stories ?? {})).toBe(false);
      const start = p.hearts;
      for (const [j, beat] of story.beats.entries()) {
        if (beat.countLines) expect(beat.countLines).toHaveLength((beat.taps ?? 1)-1);
        for (let k=1; k<(beat.taps ?? 1); k++) {
          p.stepStory(story.id, beat.target === 'turnips' ? 3-k : undefined);
          const before = p.storyProgress(story.id);
          p = new Progress(store);
          expect(p.storyProgress(story.id)).toEqual(before);
          expect(p.hearts).toBe(start+j);
          if (beat.target === 'turnips') expect(before?.picked).toBe(k === 1 ? 4 : 6);
          if (beat.trigger === 'bringTo') expect(heldProp(p.child.stories!)).toBeUndefined();
        }
        p.advanceStory(story.id);
        p = new Progress(store);
        expect(p.storyProgress(story.id)).toMatchObject({ beat: j+1, step: 0 });
      }
      expect(p.hearts).toBe(start+story.beats.length+2);
      expect(heldProp(p.child.stories!)).toBeUndefined();
      p.replayStory(story.id);
      for (let play = 0; play < story.beats.length; play++) p.advanceStory(story.id);
      expect(p.hearts).toBe(start+2*story.beats.length+2);
      expect(p.storyProgress(story.id)?.plays).toBe(2);
    }
  });

  it('washes one root per stroke and only a clean basket reaches the pot', () => {
    expect([0,1,2].map(step => basket({ beat: 2, step, keepsake: false }))).toEqual(['basketmmm','basketcmm','basketccm']);
    expect(basket({beat: 3, keepsake: false})).toBe('basketccc');
    expect(beatDone(STORIES[1].beats[2], {trigger: 'rub', target: 'pot', tapCount: 3})).toBe(false);
  });
});

describe('the sewing nook', () => {
  it('keeps every story target inside the room and clear of the shop and other taps', () => {
    const room = paintedPlace('house', 'main')!;
    const spots = room.storySpots!;
    for (const beat of BUTTON_STORY.beats) expect(spots[beat.target]).toBeDefined();
    for (const a of Object.values(spots)) {
      expect(Math.abs(a.x - 590) + a.width / 2).toBeLessThan(590);
      expect(Math.abs(a.y - 410) + a.height / 2).toBeLessThan(410);
      for (const b of [room.wayBack, ...Object.values({...room.props, ...room.seats, ...spots})]) {
        if (a === b) continue;
        expect(Math.max(Math.abs(a.x-b.x)-(a.width+b.width)/2, Math.abs(a.y-b.y)-(a.height+b.height)/2)).toBeGreaterThanOrEqual(24);
      }
    }
  });

  it('offers one Nubbin replay per location, leaving unfinished sewing alone', () => {
    const today = '2026-12-16';
    const finished = { beat: 5, keepsake: true, day: '2026-12-15' };
    const both = { mitten: finished, button: finished };
    expect(mittenReplayDue({ mitten: finished }, today)).toBe(true);
    expect(mittenReplayDue({ mitten: { ...finished, day: today } }, today)).toBe(false);
    expect(mittenReplayDue({ mitten: { ...finished, beat: 2 } }, today)).toBe(false);
    expect(mittenReplayDue({ ...both, button: { ...finished, beat: 3 } }, today)).toBe(false);
    expect(mittenReplayDue(both, today)).toBe(true);
    expect(sewingOpen(both, today)).toBe(false);
    expect(sewingOpen({ ...both, mitten: { ...finished, day: today } }, today)).toBe(true);
  });

  it('reserves Nubbin only while sewing and releases the button on the first basket tap', () => {
    const saves = { mitten: {beat: 5, keepsake: true}, shell: {beat: 4, keepsake: true} };
    expect(sewingOpen({mitten: saves.mitten})).toBe(false);
    expect(sewingOpen(saves)).toBe(true);
    expect(sewingOpen({...saves, mitten: {beat: 0, keepsake: true}})).toBe(false);
    const button = {beat: 3, step: 0, keepsake: false};
    expect(heldProp({...saves, button})?.key).toBe('button');
    expect(heldProp({...saves, button: {...button, step: 1}})).toBeUndefined();
    expect(sewingOpen({...saves, button: {beat: 5, keepsake: true}})).toBe(false);
    expect(sewingOpen({...saves, button: {beat: 5, keepsake: true, day: '2026-12-15'}}, '2026-12-16')).toBe(true);
  });
});

describe('the tumbled star story (PANT-2656)', () => {
  it('places every beat target on cloud-meadow-sky and counts three right-tuft bounces', () => {
    const sky = paintedPlace('calm', 'main')!;
    expect(sky.id).toBe('cloud-meadow-sky');
    const spots = sky.storySpots!;
    for (const beat of STAR_STORY.beats) {
      expect(beat.target).toBeDefined();
      expect(spots[beat.target!], beat.target).toBeDefined();
    }
    expect(beatDone(STAR_STORY.beats[1]!, { trigger: 'tapTuft', target: 'tuft-right', tapCount: 2 })).toBe(false);
    expect(beatDone(STAR_STORY.beats[1]!, { trigger: 'tapTuft', target: 'tuft-right', tapCount: 3 })).toBe(true);
    expect(beatDone(STAR_STORY.beats[1]!, { trigger: 'tapTuft', target: 'tuft-left', tapCount: 3 })).toBe(false);
  });
});
