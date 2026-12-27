import type { LinePlayer } from '../../../src/core/lines';

/** One line the game asked for, as the table check reads it (docs/dev.md "The table check"). */
export interface SpokenLine {
  id: string;
  text: string;
  /** False when the sound was off or not yet unlocked: the line was asked for and nothing was heard. */
  spoken: boolean;
  startedAt: number;
  /** When it stopped being said, by itself or cut short. Unset while it is being said. */
  endedAt?: number;
  /** The line that cut it short, or 'stop' when the game stopped it with no new line. Unset when it ended by itself. */
  cutBy?: string;
}

/**
 * Keep a list of every line asked of this player: when it began, when it ended and what cut it.
 * It wraps the game's own line player for the dialog part of the check (dialog.ts) and changes
 * nothing that is said; the game itself never loads it. `now` is the clock the times are read from.
 */
export function logSpeech(lines: LinePlayer, now: () => number): SpokenLine[] {
  const log: SpokenLine[] = [];
  let open: SpokenLine | undefined;
  let asking: string | undefined;
  let stopping = false;
  // The player stops the old line inside say(): these two tell a cut from a line that ended by itself.
  const say = lines.say.bind(lines);
  const stop = lines.stop.bind(lines);
  lines.say = (id, speaker) => {
    const was = asking;
    asking = id;
    try {
      return say(id, speaker);
    } finally {
      asking = was;
    }
  };
  lines.stop = () => {
    stopping = true;
    try {
      stop();
    } finally {
      stopping = false;
    }
  };
  lines.onCaption((line, spoken) => {
    const entry: SpokenLine = { id: line.id, text: line.text, spoken, startedAt: now() };
    if (!spoken) entry.endedAt = entry.startedAt;
    log.push(entry);
    if (spoken) open = entry;
  });
  lines.onSpeak((line, speaking) => {
    if (speaking || open?.id !== line.id) return;
    open.endedAt = now();
    if (asking) open.cutBy = asking;
    else if (stopping) open.cutBy = 'stop';
    open = undefined;
  });
  return log;
}
