/**
 * The open phonics sound library: which English sounds it has, how each is spelled, and which Sound Audit takes
 * (`?soundAudit=1`, ids from src/core/phoneticGuide.ts) record it. Read by build-phonics-library.mjs; pure data.
 *
 * One file per sound (the phoneme), whatever its spelling: c, k and ck are one /k/ file. `takes` are the audit rows
 * that recorded the sound, best first; the build uses the first good one (not waiting on a re-take).
 * `blends` and `song` are extra files: two sounds said together, and the stretched sounds of the Hush Song.
 */

/** Teaching order: the game's phonics ladder (SOUNDS in phonemeLadder.ts, SATPIN first), then the sounds it adds. */
export const TEACHING_ORDER = [
  ...['s', 'a', 't', 'p', 'i', 'n', 'm', 'd', 'g', 'o', 'c', 'k', 'ck', 'e', 'u', 'r', 'h', 'b', 'f', 'l', 'ff', 'll', 'ss'],
  ...['j', 'v', 'w', 'x', 'y', 'z', 'qu', 'sh', 'ch', 'th', 'ng', 'wh', 'st', 'sp', 'sn', 'tr', 'bl', 'gr', 'fl', 'cr'],
  ...['ge', 'ce', 'a_e', 'i_e', 'o_e', 'u_e', 'ai', 'ee', 'oa', 'oo'],
  ...['th.voiced', 'oo.short', 'ar', 'or', 'er', 'ou', 'oi', 'aw', 'air', 'ear', 'zh', 'schwa'],
];

const C = (key, takes, spellings) => ({ key, kind: 'consonant', takes, spellings });
const V = (key, takes, spellings) => ({ key, kind: 'vowel', takes, spellings });

/** The sounds of English phonics: 25 consonants and 21 vowels (the common 44, plus air/ear counted apart and the schwa). */
export const SOUNDS = [
  C('b', ['b'], ['b', 'bb']),
  C('d', ['d'], ['d', 'dd', 'ed']),
  C('f', ['f', 'ff'], ['f', 'ff', 'ph']),
  C('g', ['g'], ['g', 'gg']),
  C('h', ['h'], ['h']),
  C('j', ['j', 'ge'], ['j', 'g', 'ge', 'dge']),
  C('k', ['k', 'c', 'ck'], ['c', 'k', 'ck', 'ch']),
  C('l', ['l', 'll'], ['l', 'll', 'le']),
  C('m', ['m'], ['m', 'mm', 'mb']),
  C('n', ['n'], ['n', 'nn', 'kn', 'gn']),
  C('p', ['p'], ['p', 'pp']),
  C('r', ['r'], ['r', 'rr', 'wr']),
  C('s', ['s', 'ss', 'ce'], ['s', 'ss', 'c', 'ce', 'se']),
  C('t', ['t'], ['t', 'tt', 'ed']),
  C('v', ['v'], ['v', 've']),
  C('w', ['w'], ['w']),
  C('y', ['y'], ['y']),
  C('z', ['z'], ['z', 'zz', 's', 'se']),
  C('ch', ['ch'], ['ch', 'tch']),
  C('sh', ['sh'], ['sh', 'ti', 'ci']),
  C('th', ['th'], ['th']),
  C('th-voiced', ['th.voiced'], ['th']),
  C('zh', ['zh'], ['s', 'si', 'ge']),
  C('ng', ['ng'], ['ng', 'n']),
  C('wh', ['wh'], ['wh']),
  V('short-a', ['a'], ['a']),
  V('short-e', ['e'], ['e', 'ea']),
  V('short-i', ['i'], ['i', 'y']),
  V('short-o', ['o'], ['o', 'a']),
  V('short-u', ['u'], ['u', 'o']),
  V('long-a', ['a_e', 'ai'], ['a_e', 'ai', 'ay', 'a', 'eigh']),
  V('long-e', ['ee'], ['ee', 'ea', 'e', 'y', 'ie', 'e_e']),
  V('long-i', ['i_e'], ['i_e', 'igh', 'y', 'ie', 'i']),
  V('long-o', ['o_e', 'oa'], ['o_e', 'oa', 'ow', 'o']),
  V('long-u', ['u_e'], ['u_e', 'ew', 'ue', 'u']),
  V('oo-long', ['oo'], ['oo', 'ew', 'ue', 'u_e']),
  V('oo-short', ['oo.short'], ['oo', 'u']),
  V('ow', ['ou'], ['ou', 'ow']),
  V('oy', ['oi'], ['oi', 'oy']),
  V('aw', ['aw'], ['aw', 'au', 'a']),
  V('ar', ['ar'], ['ar']),
  V('or', ['or'], ['or', 'ore', 'oar']),
  V('er', ['er'], ['er', 'ir', 'ur']),
  V('air', ['air'], ['air', 'are', 'ear']),
  V('ear', ['ear'], ['ear', 'eer', 'ere']),
  V('schwa', ['schwa'], ['a', 'e', 'i', 'o', 'u']),
];

/** Two sounds said close together (qu is /kw/, x is /ks/). */
export const BLENDS = ['qu', 'x', 'st', 'sp', 'sn', 'tr', 'bl', 'gr', 'fl', 'cr'].map((t) => ({ key: `blend-${t}`, kind: 'blend', takes: [t], spellings: [t] }));

/** Stretched and bounced sounds for songs and games. */
export const SONG = [
  { key: 'song-b-bounce', kind: 'song', takes: ['b.bounce'], spellings: ['b'] },
  { key: 'song-sh-long', kind: 'song', takes: ['sh.long'], spellings: ['sh'] },
  { key: 'song-ch-bounce', kind: 'song', takes: ['ch.bounce'], spellings: ['ch'] },
];

export const LIBRARY = [...SOUNDS, ...BLENDS, ...SONG];

/** Where a library entry sits in the teaching order: its earliest take. */
export const orderOf = (entry) => Math.min(...entry.takes.map((t) => TEACHING_ORDER.indexOf(t)).filter((i) => i >= 0));

/**
 * Guide words fit for anyone's use: drops the game's own references (the old voice, its unit numbers, where a take
 * was recorded). Pure.
 */
export function publicText(s) {
  return String(s ?? '')
    .replace(/\s*\(what the old Leda clip says\)/g, '')
    .replace(/\s*\(that is recorded separately under "[^"]+"\)/g, '')
    .replace(/\s*[—-]+\s*that is recorded separately under "[^"]+"/g, '')
    .replace(/\bUnit \d+ /g, '')
    .replace(/\s+([.,;])/g, '$1')
    .trim();
}
