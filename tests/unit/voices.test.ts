import { describe, expect, it, vi } from 'vitest';
import {
  buildCatalog,
  ClipVoice,
  GUIDE_VOICE_PROFILE,
  LinePlayer,
  NativeTtsVoice,
  TtsVoice,
  type ClipAudio,
  type Line,
  type NativeSpeaker,
  type SpeakGate,
  type SpeechLike,
  type Voice,
} from '../../src/core/lines';
import { CAST, FIRST_FRIEND_ID, FRIENDS, GUIDE_ID } from '../../src/core/lantern/cast';
import {
  bindCastVoices,
  CHARACTER_VOICES,
  createCastVoices,
  voiceSpecFor,
} from '../../src/core/lantern/voices';

function fakeGate(unlocked = true, muted = false): SpeakGate {
  const listeners = new Set<(m: boolean) => void>();
  return {
    unlocked,
    muted,
    onMuteChange: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

function fakeVoice(id: string) {
  const voice = {
    id,
    spoken: [] as string[],
    cancels: 0,
    pending: [] as (() => void)[],
    speak: vi.fn((line: Line, onEnd: () => void) => {
      voice.spoken.push(line.id);
      voice.pending.push(onEnd);
    }),
    cancel: vi.fn(() => void voice.cancels++),
  };
  return voice satisfies Voice;
}

const catalog = buildCatalog({
  '/content/lines/guide.json': {
    lines: {
      welcome: { text: 'Welcome!' },
      'giggle.1': { text: 'Hehe!' },
      'giggle.2': { text: 'Hihi!' },
      clip: { text: 'Hello!', audio: 'audio/voice/nubbin/hello.ogg' },
    },
  },
});

describe('W2f per-character voices (PANT-2146)', () => {
  it('gives every character in CAST its own distinct voice id and profile', () => {
    const voiceIds = new Set<string>();
    const pitchRateKeys = new Set<string>();

    for (const member of CAST) {
      const spec = voiceSpecFor(member.id);
      expect(spec.characterId).toBe(member.id);
      expect(spec.voiceId).toBe(member.voiceId);
      expect(spec.profile.id).toBe(member.voiceId);
      expect(spec.role).toBe(member.role);
      expect(spec.greetingStyle.length).toBeGreaterThan(0);

      voiceIds.add(spec.voiceId);
      pitchRateKeys.add(`${spec.profile.pitch}:${spec.profile.rate}`);
    }

    expect(voiceIds.size).toBe(CAST.length);
    expect(pitchRateKeys.size).toBe(CAST.length);
    expect(Object.keys(CHARACTER_VOICES)).toHaveLength(CAST.length);
  });

  it('keeps the guide clear instructional voice and gives the first friend a different voice id', () => {
    const guideSpec = voiceSpecFor(GUIDE_ID);
    const firstFriendSpec = voiceSpecFor(FIRST_FRIEND_ID);

    expect(guideSpec.profile).toEqual(GUIDE_VOICE_PROFILE);
    expect(guideSpec.profile.rate).toBe(0.9);
    expect(guideSpec.profile.pitch).toBe(1.25);

    expect(firstFriendSpec.voiceId).not.toBe(guideSpec.voiceId);
    expect(firstFriendSpec.profile.pitch).not.toBe(guideSpec.profile.pitch);

    for (const friend of FRIENDS) {
      expect(voiceSpecFor(friend.id).voiceId).not.toBe(guideSpec.voiceId);
    }
  });

  it('selects the speaking character voice in LinePlayer (guide vs first friend use different voice ids)', () => {
    const voices = createCastVoices((profile) => fakeVoice(profile.id));
    const guideVoice = voices.get(GUIDE_ID)!;
    const firstFriendVoice = voices.get(FIRST_FRIEND_ID)!;

    expect(guideVoice.id).toBe('voice.lantern');
    expect(firstFriendVoice.id).toBe('voice.nubbin');
    expect(guideVoice.id).not.toBe(firstFriendVoice.id);

    const player = new LinePlayer(catalog, guideVoice, fakeGate());
    bindCastVoices(player, voices);

    // Default / guide speaks with the guide's voice.
    expect(player.voiceFor().id).toBe(guideVoice.id);
    player.say('guide.welcome');
    expect((guideVoice as ReturnType<typeof fakeVoice>).spoken).toEqual(['guide.welcome']);
    expect((firstFriendVoice as ReturnType<typeof fakeVoice>).spoken).toEqual([]);

    // Speaking as the first friend interrupts the guide and uses the first friend's voice.
    player.sayAs(FIRST_FRIEND_ID, 'guide.giggle.1');
    expect((guideVoice as ReturnType<typeof fakeVoice>).cancels).toBe(1);
    expect((firstFriendVoice as ReturnType<typeof fakeVoice>).spoken).toEqual(['guide.giggle.1']);

    // Switching the active speaker routes subsequent say() calls to that character's voice.
    player.setSpeaker(FIRST_FRIEND_ID);
    expect(player.speaker).toBe(FIRST_FRIEND_ID);
    expect(player.voiceFor().id).toBe(firstFriendVoice.id);
    player.sayOneOf(['guide.giggle.1', 'guide.giggle.2'], () => 1);
    expect((firstFriendVoice as ReturnType<typeof fakeVoice>).spoken).toEqual(['guide.giggle.1', 'guide.giggle.2']);

    // Interrupting the friend with the guide cancels the friend's voice.
    player.setSpeaker(GUIDE_ID);
    player.say('guide.welcome');
    expect((firstFriendVoice as ReturnType<typeof fakeVoice>).cancels).toBe(2);
    expect((guideVoice as ReturnType<typeof fakeVoice>).spoken).toEqual(['guide.welcome', 'guide.welcome']);
  });

  it('lets recorded clips drop in per character without affecting other characters', () => {
    const voices = createCastVoices((profile) => fakeVoice(profile.id));
    const playedClips: string[] = [];
    const makeAudio = (src: string): ClipAudio => {
      playedClips.push(src);
      const a: ClipAudio = {
        play: () => Promise.resolve(),
        pause: () => undefined,
        onended: null,
        onerror: null,
      };
      return a;
    };

    const guideVoice = voices.get(GUIDE_ID)!;
    const nubbinFallback = voices.get(FIRST_FRIEND_ID)!;
    const player = new LinePlayer(catalog, guideVoice, fakeGate());
    bindCastVoices(player, voices);

    // Drop in a ClipVoice for Nubbin only.
    player.registerVoice(FIRST_FRIEND_ID, new ClipVoice(nubbinFallback, makeAudio));
    expect(player.voiceFor(FIRST_FRIEND_ID).id).toBe('voice.nubbin');

    player.sayAs(FIRST_FRIEND_ID, 'guide.clip');
    expect(playedClips).toEqual(['audio/voice/nubbin/hello.ogg']);

    // Guide still uses its own voice.
    player.say('guide.welcome');
    expect((guideVoice as ReturnType<typeof fakeVoice>).spoken).toEqual(['guide.welcome']);
  });

  it('placeholder TTS voices stay on-device (no network fetch) and apply each character profile', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const utterances: SpeechSynthesisUtterance[] = [];
    const synth: SpeechLike = {
      speak: (u) => void utterances.push(u),
      cancel: vi.fn(),
    };
    const makeUtterance = (text: string) => ({ text }) as unknown as SpeechSynthesisUtterance;

    const webVoices = createCastVoices((profile) => new TtsVoice(synth, makeUtterance, profile));
    const player = new LinePlayer(catalog, webVoices.get(GUIDE_ID)!, fakeGate());
    bindCastVoices(player, webVoices);

    player.say('guide.welcome');
    player.sayAs(FIRST_FRIEND_ID, 'guide.giggle.1');

    expect(utterances).toHaveLength(2);
    expect(utterances[0].pitch).toBe(voiceSpecFor(GUIDE_ID).profile.pitch);
    expect(utterances[0].rate).toBe(voiceSpecFor(GUIDE_ID).profile.rate);
    expect(utterances[1].pitch).toBe(voiceSpecFor(FIRST_FRIEND_ID).profile.pitch);
    expect(utterances[1].rate).toBe(voiceSpecFor(FIRST_FRIEND_ID).profile.rate);
    expect(utterances[0].pitch).not.toBe(utterances[1].pitch);

    // NativeTtsVoice also applies each character's profile on-device.
    const nativeCalls: { rate: number; pitch: number }[] = [];
    const speaker: NativeSpeaker = {
      speak: (opts) => {
        nativeCalls.push({ rate: opts.rate, pitch: opts.pitch });
        return Promise.resolve();
      },
      stop: () => Promise.resolve(),
    };
    new NativeTtsVoice(speaker, voiceSpecFor(FIRST_FRIEND_ID).profile).speak({ id: 'x', text: 'Hehe!' }, () => {});
    expect(nativeCalls).toEqual([
      { rate: voiceSpecFor(FIRST_FRIEND_ID).profile.rate, pitch: voiceSpecFor(FIRST_FRIEND_ID).profile.pitch },
    ]);

    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});
