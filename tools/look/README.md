# The train table's code-drawn look (tools/look)

Stills of the redone train table, for the founder to judge the look before any of it is built
(epic `train-table`, design-discussion.md 3.7, story 2). Everything in the stills is drawn by code that the
build story can lift: no emoji, no picture files.

| File | What it is |
|---|---|
| `trainLook.ts` | The renderer. Plain drawing on a `CanvasRenderingContext2D`. Its only imports are two types from the game. |
| `page.ts`, `index.html` | The scenes: table states handed to the renderer, picked with `?scene=<name>&w=<width>&h=<height>`. |
| `shoot.mjs` | Draws every scene in a headless browser, saves PNGs, and lays the comparison pictures side by side. |

## Make the stills

```sh
LOOK_OUT=/pantheon/scratch/kids-learning-app/train-look/stills \
LOOK_TODAY=<a picture of today's table> LOOK_PAINTED=<a painted mock> \
  node tools/look/shoot.mjs
```

It serves this folder on port 4394 (`LOOK_PORT`) while it runs and stops when done. It writes only to
`LOOK_OUT` and to `LOOK_WORK` (default: `work` beside `LOOK_OUT`). It fails if the square is not the
design's (130 at 1180 by 820, 110 at 1024 by 768) or anything a child presses is under 88 px.

Out: `<scene>-<width>.png` for `empty`, `her-railway`, `a-loop`, `turning`, `left-hand` at both sizes;
`a-loop-grooves-1180.png` (the same loop with the rail drawn as a grooved plank); `pieces-1180.png` (every
piece at every turn, and the train at eight headings, for checking); `compare.png` (today, code-drawn, the
game's painted props); `compare-painted.png` (code-drawn beside the painted mock).

To look at a scene by hand: `npx vite tools/look --port 4394`, then `http://localhost:4394/?scene=a-loop`.

## What the renderer is told

`drawLook(g, table, width, height)` draws the whole screen. `drawTable` is the part the game will draw on
its one canvas (the mat and everything on it); `drawBarButton` and `drawRack` are the pictures for the real
buttons round it. `lookLayout` holds the sum from the design's size table.

A `LookTable` says, for each square, its ground and its piece: a kind and the sides its rail ends on. The
renderer never asks the rules anything, so a change to how track joins does not touch it. It also takes the
train (the squares of its route and how far along it is), one glowing loose end, one turn mark, the held
tool, the hand and the "Words on signs" switch.

## How it is drawn

- **The view.** The ground is a flat grid seen from above. A thing with height is drawn standing up towards
  the top of the screen, half as tall as it is, so its top and the face towards the child both show.
- **Rails.** Every rail of the table is stroked together, layer by layer (shadow and near edge, light edge,
  top, sleepers, rails), so the two sides of a join are the same pixels and no seam can show. A curve is a
  quarter circle about its square's corner. A joined edge shows a hairline and a round peg in its hole; a
  loose end stops short and shows its bare peg.
- **The train.** The engine and wagon are stacks of thin slices, turned to the rail's heading and laid one
  above the other up the screen. That gives them sides at any angle with no pictures. Each sits on two
  points of the rail, so it swings through a curve. The friend in the wagon is always upright.
- **Order.** The mat; then what lies under the rails; the rails; then row by row from the back: what stands
  behind the train, the train, what stands in front of or over it (tunnels, the shed, a bridge's near rail).

## Known limits

- A tunnel or a shed whose rail runs left to right shows its doorway as a narrow oval, a cheat: seen
  squarely it would be edge-on.
- A curve inside a tunnel is drawn, but its mouths sit where a straight's would.
- Light does not fall from one thing onto another: there are soft shadows on the mat, nothing more.
- There is no wood grain. A painted grain would be one small picture laid on as the plank's pattern.
