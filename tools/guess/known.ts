/*
 * A list of known failures that is held exactly (docs/dev.md "The guess sweep", "The scribble sweep").
 *
 * Both sweeps keep a file of the lines that fail today and pass only when what they find is that
 * list, line for line. This is the part the two share: telling the new lines and the gone lines
 * apart, and writing the file one line a failure.
 */

export interface Compared<T> {
  /** Found now and not on the list: something broke, or the list was never told. */
  fresh: T[];
  /** On the list and not found now: it passes, so the line comes off the list. */
  gone: T[];
}

/**
 * The failures found against the list of known ones. The two must be the same lines exactly.
 * `keyOf`: what makes two lines the same line (what was seen is never part of it).
 * `inRun`: was this listed line looked at by this run? A run of a few games says nothing about the others.
 */
export function compareLines<T>(found: readonly T[], known: readonly T[], keyOf: (line: T) => string, inRun: (line: T) => boolean): Compared<T> {
  const have = new Set(found.map(keyOf));
  const listed = new Set(known.map(keyOf));
  return { fresh: found.filter((f) => !listed.has(keyOf(f))), gone: known.filter((f) => inRun(f) && !have.has(keyOf(f))) };
}

/** The file's text: one line a failure, so a change to the list reads as lines added and lines gone. */
export function knownText(about: string, lines: readonly object[]): string {
  return `{\n  "about": ${JSON.stringify(about)},\n  "failures": [\n${lines.map((f) => '    ' + JSON.stringify(f)).join(',\n')}\n  ]\n}\n`;
}
