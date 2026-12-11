/**
 * Per-character voice definitions for the Lantern cast (PANT-2146).
 *
 * The guide (Lantern Sprite) keeps the clear instructional voice already in use.
 * Each friend gets a distinct, warm on-device placeholder voice for greetings
 * and giggles (mostly nonverbal, per docs/lantern/cast.md). Recorded clips can
 * drop in per character later through the same Voice/LinePlayer seam without
 * touching scene code. Nothing is fetched during play.
 */
import type { CastSkin } from '../../lantern/rig';
import {
  createBrowserVoice,
  GUIDE_VOICE_PROFILE,
  type LinePlayer,
  type Voice,
  type VoiceProfile,
} from '../lines';
import { CAST, type CastRole } from './cast';

export interface CharacterVoiceSpec {
  readonly characterId: CastSkin;
  readonly voiceId: string;
  readonly role: CastRole;
  readonly profile: VoiceProfile;
  /** Nonverbal greeting/giggle character note (per docs/lantern/cast.md). */
  readonly greetingStyle: string;
}

export const CHARACTER_VOICES: Readonly<Record<CastSkin, CharacterVoiceSpec>> = {
  lantern: {
    characterId: 'lantern',
    voiceId: 'voice.lantern',
    role: 'guide',
    profile: GUIDE_VOICE_PROFILE,
    greetingStyle: 'clear warm instructional guide voice',
  },
  nubbin: {
    characterId: 'nubbin',
    voiceId: 'voice.nubbin',
    role: 'friend',
    profile: { id: 'voice.nubbin', rate: 0.96, pitch: 1.38, lang: 'en-US' },
    greetingStyle: 'bouncy warm giggle',
  },
  puff: {
    characterId: 'puff',
    voiceId: 'voice.puff',
    role: 'friend',
    profile: { id: 'voice.puff', rate: 0.86, pitch: 1.48, lang: 'en-US' },
    greetingStyle: 'soft airy hum',
  },
  sprout: {
    characterId: 'sprout',
    voiceId: 'voice.sprout',
    role: 'friend',
    profile: { id: 'voice.sprout', rate: 0.94, pitch: 1.15, lang: 'en-US' },
    greetingStyle: 'gentle bright chirp',
  },
  plum: {
    characterId: 'plum',
    voiceId: 'voice.plum',
    role: 'friend',
    profile: { id: 'voice.plum', rate: 0.88, pitch: 1.05, lang: 'en-US' },
    greetingStyle: 'cozy mellow chuckle',
  },
  pip: {
    characterId: 'pip',
    voiceId: 'voice.pip',
    role: 'friend',
    profile: { id: 'voice.pip', rate: 1.02, pitch: 1.56, lang: 'en-US' },
    greetingStyle: 'light playful squeak-giggle',
  },
  bramble: {
    characterId: 'bramble',
    voiceId: 'voice.bramble',
    role: 'friend',
    profile: { id: 'voice.bramble', rate: 0.92, pitch: 0.98, lang: 'en-US' },
    greetingStyle: 'warm woodsy hum',
  },
};

export function voiceSpecFor(characterId: CastSkin): CharacterVoiceSpec {
  return CHARACTER_VOICES[characterId];
}

/** Build one Voice per cast member using the supplied factory (defaults to on-device browser TTS). */
export function createCastVoices(
  makeVoice: (profile: VoiceProfile) => Voice = (profile) => createBrowserVoice(null, profile),
): ReadonlyMap<CastSkin, Voice> {
  const voices = new Map<CastSkin, Voice>();
  for (const member of CAST) {
    voices.set(member.id, makeVoice(CHARACTER_VOICES[member.id].profile));
  }
  return voices;
}

/** Register every cast member's voice on the LinePlayer so each speaker uses its own voice. */
export function bindCastVoices(player: LinePlayer, voices: ReadonlyMap<string, Voice>): void {
  for (const [characterId, voice] of voices) {
    player.registerVoice(characterId, voice);
  }
}
