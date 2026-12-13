import { describe, expect, it } from 'vitest';
import { line } from '../../src/content';
import { FRIEND_IDS } from '../../src/core/lantern/friends';
import { TRAIL_NODES } from '../../src/core/lantern/homeMap';
import {
  BEAT_TRIGGERS,
  beatDone,
  findStory,
  isStoryId,
  MITTEN_DROP,
  MITTEN_STORY,
  nextBeat,
  propPlace,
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
      expect(FRIEND_IDS, story.id).toContain(story.friend);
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
      expect(p.storyProgress('mitten')).toEqual({ beat: i, keepsake: false });
    }
    // Beat 5 earns keepsake for the first time.
    expect(p.advanceStory('mitten')).toBe(true);
    expect(p.storyProgress('mitten')).toEqual({ beat: 5, keepsake: true });
    expect(p.storyKeepsakes).toEqual(['mitten']);
    // Extra advance is ignored.
    expect(p.advanceStory('mitten')).toBe(false);
    expect(p.advanceStory('unknown')).toBe(false);

    // Reload from store preserves story state.
    const reloaded = new Progress(store);
    expect(reloaded.storyProgress('mitten')).toEqual({ beat: 5, keepsake: true });
    expect(reloaded.storyKeepsakes).toEqual(['mitten']);

    // Replay resets beat to 0 while keeping the keepsake; re-finishing returns false.
    reloaded.replayStory('mitten');
    expect(reloaded.storyProgress('mitten')).toEqual({ beat: 0, keepsake: true });
    expect(reloaded.storyKeepsakes).toEqual(['mitten']);
    for (let i = 1; i <= 5; i++) expect(reloaded.advanceStory('mitten')).toBe(false);
    expect(reloaded.storyProgress('mitten')).toEqual({ beat: 5, keepsake: true });

    // Reset clears stories.
    reloaded.reset();
    expect(reloaded.storyProgress('mitten')).toBeUndefined();
    expect(reloaded.storyKeepsakes).toEqual([]);
  });
});
