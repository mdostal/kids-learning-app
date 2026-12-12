/**
 * Who walks (W2d). The guide is the default. A met friend may take the walk.
 * Every choice is a skin on the one shared round-creature rig, so the walk
 * clips never change with the skin.
 */
import { CAST_SKINS, type CastSkin } from '../../lantern/rig';
import { FIRST_FRIEND_ID, FRIENDS, GUIDE_ID } from './cast';

const SKINS = new Set<string>(CAST_SKINS);

export function isWalkerSkin(id: string): id is CastSkin {
  return SKINS.has(id);
}

/** The guide, plus friends this child has met. Unknown ids are dropped. */
export function walkChoices(met: readonly string[]): CastSkin[] {
  const allowed = new Set(met);
  const friends = FRIENDS.filter((f) => allowed.has(f.id)).map((f) => f.id);
  return [GUIDE_ID, ...friends];
}

/** The walker to use: the saved choice when it is still allowed, otherwise the guide. */
export function resolvedWalker(saved: string | undefined, met: readonly string[]): CastSkin {
  const choices = walkChoices(met);
  return saved && choices.includes(saved as CastSkin) ? (saved as CastSkin) : GUIDE_ID;
}

/**
 * Pick who walks next. The guide is always allowed. A friend is allowed only
 * when they have been met. Anything else leaves the current walker alone
 * (or the guide, when the current one is not allowed).
 */
export function chooseWalker(current: string | undefined, next: string, met: readonly string[]): CastSkin {
  const choices = walkChoices(met);
  if (choices.includes(next as CastSkin)) return next as CastSkin;
  return resolvedWalker(current, met);
}

export const DEFAULT_WALKER = GUIDE_ID;
export const FIRST_WALK_FRIEND = FIRST_FRIEND_ID;
