#!/usr/bin/env python3
"""Draws the game signs that show what a game asks (PANT-2044, Check C7).

Founder playtest (2026-12-05): "we still don't have games with icons that match
and make sense". The Big Letters cabin's tracing games showed a kite, a banner
and a rainbow: nice things, but nothing on them said "trace a letter". Each sign
drawn here shows the game itself:

- a tracing card for every tracing game: writing lines, the game's own letter
  (or path) in pale, its first stroke already traced in red from a green start
  dot, so the sign reads "trace this";
- a picture of the task for letter and number games whose old sign was only a
  creature or a thing (a bee, a lily pad, a turtle, a buoy, a seal).

Each letter on a card is one the game really teaches (src/core/activities/writing/tracing.ts).
Run from the repo root: python3 tools/signs/make_signs.py. Writes docs/art/<name>.svg.
Only palette colors (docs/art/palette.json); tests/unit/art.test.ts checks that.
"""

from pathlib import Path

INK = '#2b3a55'
WHITE = '#ffffff'
CREAM = '#fff3d6'
LINE = '#7cc8ff'  # portal: the writing lines
MID = '#9fdaff'  # skyHigh: the dashed middle line
GUIDE = '#9aa9c0'  # silverDark: the letter still to trace, a pale lane with a dashed white middle
TRACED = '#e85d5d'  # berry: the part already traced
START = '#6fd14f'  # leaf: where the finger starts
SUN = '#ffd34d'
BLUE = '#4a8fe0'
SKY = '#bfe8ff'
GRASS = '#8fd16a'
WOOD = '#a0643a'
STONE = '#cfd8e6'
WATER = '#7cc8ff'

ART = Path(__file__).resolve().parents[2] / 'docs' / 'art'


def svg(comment: str, body: str) -> str:
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">\n'
        f'  <!-- {comment} -->\n{body}</svg>\n'
    )


def card(lower: bool) -> str:
    """The writing card: white, ink edge, a top and base line in blue and a dashed middle line (higher for capitals)."""
    mid = 60 if lower else 63
    return (
        f'  <rect x="10" y="12" width="108" height="104" rx="14" fill="{WHITE}" stroke="{INK}" stroke-width="5"/>\n'
        f'  <path d="M20 30 H108 M20 96 H108" stroke="{LINE}" stroke-width="3" stroke-linecap="round"/>\n'
        f'  <path d="M20 {mid} H108" stroke="{MID}" stroke-width="2" stroke-dasharray="6 6"/>\n'
    )


def start_of(d: str) -> tuple[str, str]:
    x, y = d.split()[0][1:], d.split()[1]
    return x, y


def trace_card(name: str, comment: str, traced: list[str], dotted: list[str], lower: bool = False, plain: bool = False) -> None:
    """A tracing card: `traced` strokes drawn solid red (from a green start dot), `dotted` strokes still to trace (a pale lane)."""
    body = '' if plain else card(lower)
    if plain:
        body += f'  <rect x="10" y="12" width="108" height="104" rx="14" fill="{WHITE}" stroke="{INK}" stroke-width="5"/>\n'
    for d in dotted:
        body += f'  <path d="{d}" fill="none" stroke="{GUIDE}" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>\n'
        body += f'  <path d="{d}" fill="none" stroke="{WHITE}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="4 7"/>\n'
    for d in traced:
        body += f'  <path d="{d}" fill="none" stroke="{TRACED}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>\n'
    x, y = start_of(traced[0])
    body += f'  <circle cx="{x}" cy="{y}" r="7" fill="{START}" stroke="{INK}" stroke-width="3"/>\n'
    write(name, svg(comment, body))


def tile(x: float, y: float, w: float, h: float, fill: str, glyph: str = '', dashed: bool = False) -> str:
    """A letter or number tile with a glyph path already in tile coordinates."""
    edge = f' stroke-dasharray="8 7"' if dashed else ''
    out = f'  <rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{fill}" stroke="{INK}" stroke-width="5"{edge}/>\n'
    if glyph:
        out += f'  <path d="{glyph}" fill="none" stroke="{INK}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>\n'
    return out


def glyph(d: str, x: float, y: float, s: float) -> str:
    """Moves and scales a glyph drawn in a small unit box: every number pair in `d` becomes (x + s*a, y + s*b)."""
    out, nums, cmd = [], [], ''
    for tok in d.replace(',', ' ').split():
        if tok[0].isalpha():
            cmd = tok[0]
            out.append(cmd)
            tok = tok[1:]
            if not tok:
                continue
        nums.append(float(tok))
        if cmd in 'HV':
            v = nums.pop()
            out.append(f'{x + s * v:g}' if cmd == 'H' else f'{y + s * v:g}')
        elif len(nums) == 2:
            a, b = nums
            nums = []
            out.append(f'{x + s * a:g} {y + s * b:g}')
    return ' '.join(out)


# Glyphs in a unit box: digits and capitals 10 wide by 16 tall, small letters 16 tall with the x-height from 6 to 16.
DIGIT = {
    '1': 'M2.5 3.5 L6 0 V16',
    '2': 'M1 4 C1 -1 9 -1 9 4 C9 8 4 11 1 16 H9.5',
    '3': 'M1 2 C3 -1 9 -1 9 3.5 C9 6.5 6 8 4 8 C7 8 9.5 9.5 9.5 12 C9.5 17 2 17 0.5 14',
    '4': 'M7 16 V0 L0.5 11 H10',
    '6': 'M8.5 1 C3 1 1 6 1 10.5 C1 14 3 16 5.2 16 C8 16 9.5 14 9.5 11 C9.5 8 7.5 6.5 5.2 6.5 C3 6.5 1.2 8 1 10.5',
}
BIG_A = 'M5 0 L0 16 M5 0 L10 16 M2 10.5 H8'
SMALL_A = 'M9 8 C7.5 5.5 1 5.5 1 11 C1 16.5 7.5 16.5 9 13 M9 6 V16'
SMALL_M = 'M0.5 6 V16 M0.5 9 C1.5 5 6 5 6 9 V16 M6 9 C7 5 11.5 5 11.5 9 V16'


def main() -> None:
    # Big Letters (Doodle Path, main): one card per game, the letter from that game's own set.
    trace_card('trace-zigzag', 'Sign (warm-up lines, WR-01): a tracing card with a zigzag path in pale, its first leg traced from the green start dot.',
               ['M22 88 L40 42'], ['M40 42 L58 88 L76 42 L94 88 L106 58'], plain=True)
    trace_card('trace-triangle', 'Sign (trace shapes, WR-02): a tracing card with a triangle in pale, one side traced from the green start dot.',
               ['M64 26 L28 96'], ['M28 96 H100 L64 26'], plain=True)
    trace_card('trace-big-e', 'Sign (big letters with lines, WR-03): a capital E in pale on writing lines, its down stroke traced from the green start dot.',
               ['M44 30 V96'], ['M44 30 H86', 'M44 63 H78', 'M44 96 H86'])
    trace_card('trace-big-a', 'Sign (big letters with slants, WR-04): a capital A in pale on writing lines, its first slant traced from the green start dot.',
               ['M64 30 L40 96'], ['M64 30 L88 96', 'M50 72 H78'])
    trace_card('trace-big-d', 'Sign (big letters with curves, WR-05): a capital D in pale on writing lines, its down stroke traced from the green start dot.',
               ['M44 30 V96'], ['M44 30 H58 C94 30 94 96 58 96 H44'])
    trace_card('trace-two', 'Sign (trace numbers, WR-06): the number 2 in pale on writing lines, its top curve traced from the green start dot.',
               ['M44 44 C44 24 84 24 84 46'], ['M84 46 C84 64 60 76 44 96 H88'])
    # Little Letters.
    trace_card('trace-small-a', 'Sign (round little letters, WR-07): a small a in pale on writing lines, its round c stroke traced from the green start dot.',
               ['M82 68 C76 56 48 56 48 78 C48 100 76 100 82 86'], ['M82 60 V96'], lower=True)
    trace_card('trace-small-t', 'Sign (little letters going down, WR-08): a small t in pale on writing lines, its down stroke traced from the green start dot.',
               ['M60 34 V86 C60 96 70 98 80 92'], ['M46 60 H76'], lower=True)
    trace_card('trace-small-n', 'Sign (little letters with humps, WR-09): a small n in pale on writing lines, its down stroke traced from the green start dot.',
               ['M48 60 V96'], ['M48 74 C52 54 82 54 82 72 V96'], lower=True)
    trace_card('trace-small-e', 'Sign (more little letters, WR-10): a small e in pale on writing lines, its middle bar traced from the green start dot.',
               ['M46 78 H82'], ['M82 78 C82 58 48 56 46 76 C44 98 72 100 82 90'], lower=True)
    trace_card('trace-big-small', 'Sign (letter partners, WR-11): a big A traced in red beside a small a still in pale: write big, then small.',
               ['M38 30 L20 96', 'M38 30 L56 96', 'M26 73 H50'], ['M100 68 C95 56 72 56 72 78 C72 100 95 100 100 86', 'M100 60 V96'], lower=True)
    # Loop Lane (cursive).
    trace_card('trace-loops', 'Sign (loops and swings, WR-13): a tracing card with a row of joined loops in pale, the first loop traced from the green start dot.',
               ['M18 92 C34 92 44 44 36 40 C26 36 28 92 48 92'],
               ['M48 92 C64 92 74 44 66 40 C56 36 58 92 78 92 C94 92 104 44 96 40 C86 36 88 92 110 92'], lower=True)
    trace_card('trace-cursive-u', 'Sign (swing-up letters, WR-14): a joined-up small u in pale on writing lines, its swing up traced from the green start dot.',
               ['M24 94 C36 92 44 76 48 60'], ['M48 60 C46 78 44 94 58 94 C70 94 76 72 78 60 C76 78 74 94 86 94 C94 94 100 90 104 84'], lower=True)
    trace_card('trace-cursive-a', 'Sign (over and around letters, WR-15): a joined-up small a in pale on writing lines, its round part traced from the green start dot.',
               ['M80 66 C74 54 48 54 46 76 C44 96 72 96 80 66'], ['M80 66 C78 80 76 94 88 94 C94 94 100 90 104 84'], lower=True)
    trace_card('trace-cursive-c', 'Sign (joined-up big letters, WR-16): a joined-up capital C with its little top curl, in pale on writing lines, the curl traced from the green start dot.',
               ['M66 46 C68 32 92 30 90 42'], ['M90 42 C86 26 40 26 38 62 C36 96 76 100 98 84'])
    trace_card('trace-cursive-join', 'Sign (join the letters, WR-17): two joined-up small e letters in a row, the first traced from the green start dot and the join and second e in pale.',
               ['M20 90 C36 88 52 78 52 68 C52 58 38 58 36 72 C34 88 46 94 58 92'], ['M58 92 C74 88 86 78 86 68 C86 58 72 58 70 72 C68 88 80 94 104 88'], lower=True)

    # Letter Garden: the letter games whose sign was a creature or a pot.
    write('letter-pair-tiles', svg(
        'Sign (big and little letters): a big A tile and a small a tile side by side, joined by a red link: they go together.',
        tile(6, 32, 48, 64, CREAM, glyph(BIG_A, 18.5, 44, 2.5))
        + tile(74, 32, 48, 64, SKY, glyph(SMALL_A, 86, 36, 2.5))
        + f'  <path d="M58 64 H70" stroke="{TRACED}" stroke-width="7" stroke-linecap="round"/>\n'))
    write('letter-sound', svg(
        'Sign (letter sounds): a small m tile with sound waves coming out of it: the letter makes a sound.',
        tile(10, 30, 66, 70, CREAM, glyph(SMALL_M, 23, 28, 3.4))
        + f'  <path d="M88 50 C96 58 96 72 88 80 M100 40 C114 54 114 76 100 90" fill="none" stroke="{BLUE}" stroke-width="7" stroke-linecap="round"/>\n'))
    write('first-sound-apple', svg(
        'Sign (first sound): a small a tile and a red apple, an arrow from the letter to the apple: apple starts with a.',
        tile(8, 40, 46, 56, CREAM, glyph(SMALL_A, 18, 38, 2.6))
        + f'  <path d="M58 68 H72" stroke="{INK}" stroke-width="5" stroke-linecap="round"/>\n'
        + f'  <path d="M66 61 L74 68 L66 75" fill="none" stroke="{INK}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>\n'
        + f'  <path d="M100 52 C112 44 124 56 120 74 C117 90 108 98 100 94 C92 98 83 90 80 74 C76 56 88 44 100 52 Z" fill="{TRACED}" stroke="{INK}" stroke-width="5" stroke-linejoin="round"/>\n'
        + f'  <path d="M100 52 C100 44 102 38 106 34" fill="none" stroke="{WOOD}" stroke-width="5" stroke-linecap="round"/>\n'
        + f'  <path d="M104 40 C110 32 120 34 120 38 C114 44 108 44 104 40 Z" fill="{GRASS}" stroke="{INK}" stroke-width="3" stroke-linejoin="round"/>\n'
        + f'  <circle cx="90" cy="64" r="4" fill="{WHITE}"/>\n'))

    # Counting Cove: the number games whose sign was a turtle, a buoy, a seal or bare stones.
    dots = ''.join(f'  <circle cx="{x}" cy="{y}" r="9" fill="{INK}"/>\n' for x, y in [(42, 54), (86, 54), (64, 78), (42, 102), (86, 102)])
    write('dot-flash', svg(
        'Sign (quick look): a card with five dots, like a dice face, and a wide-open eye above it: look quickly, how many?',
        f'  <rect x="18" y="32" width="92" height="88" rx="14" fill="{WHITE}" stroke="{INK}" stroke-width="5"/>\n' + dots
        + f'  <path d="M38 18 C50 2 78 2 90 18 C78 32 50 32 38 18 Z" fill="{WHITE}" stroke="{INK}" stroke-width="4" stroke-linejoin="round"/>\n'
        + f'  <circle cx="64" cy="18" r="7" fill="{BLUE}" stroke="{INK}" stroke-width="3"/>\n'))
    write('number-gap', svg(
        'Sign (missing numbers): number tiles 1 and 3 with an empty dashed tile between them: which number goes in the gap?',
        tile(6, 36, 32, 56, CREAM, glyph(DIGIT['1'], 13.5, 49, 1.9))
        + tile(48, 36, 32, 56, SUN, dashed=True)
        + tile(90, 36, 32, 56, CREAM, glyph(DIGIT['3'], 96.5, 49, 1.9))))
    write('number-steps', svg(
        'Sign (small to big): number tiles 1, 2 and 3 standing as steps, each one taller: put the numbers in order.',
        tile(8, 70, 34, 46, CREAM, glyph(DIGIT['1'], 16.5, 80, 1.6))
        + tile(47, 48, 34, 68, SKY, glyph(DIGIT['2'], 56, 69, 1.6))
        + tile(86, 26, 34, 90, SUN, glyph(DIGIT['3'], 95, 58, 1.6))))
    stones = ''
    for x, n in [(26, '2'), (64, '4'), (102, '6')]:
        stones += f'  <ellipse cx="{x}" cy="88" rx="21" ry="17" fill="{STONE}" stroke="{INK}" stroke-width="5"/>\n'
        stones += f'  <path d="{glyph(DIGIT[n], x - 5.5, 79, 1.1)}" fill="none" stroke="{INK}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>\n'
    write('skip-stones', svg(
        'Sign (skip counting): three stepping stones marked 2, 4 and 6 in the water, with hop arcs over the numbers in between.',
        f'  <rect x="4" y="80" width="120" height="34" rx="16" fill="{WATER}"/>\n' + stones
        + f'  <path d="M30 66 C36 40 58 40 62 64 M68 66 C74 40 96 40 100 64" fill="none" stroke="{TRACED}" stroke-width="5" stroke-linecap="round" stroke-dasharray="2 9"/>\n'))


def write(name: str, text: str) -> None:
    (ART / f'{name}.svg').write_text(text)
    print('wrote', name)


if __name__ == '__main__':
    main()
