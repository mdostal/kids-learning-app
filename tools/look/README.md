# The train table's code-drawn look (tools/look)

Stills of the redone train table, for the founder to judge the look before any of it is built
(epic `train-table`, design-discussion.md draft 3: sections 2, 3.2, 3.4 and 3.7; story 2). Everything in the
stills is drawn by code that the build story can lift: no emoji, no picture files.

| File | What it is |
|---|---|
| `src/ui/train/look.ts` | The renderer, which the game draws its table with too. Plain drawing on a `CanvasRenderingContext2D`. Its only imports are two types from the game. |
| `page.ts`, `index.html` | The scenes: table states handed to the renderer, picked with `?scene=<name>&w=<width>&h=<height>`. The two lessons are built from the game's own lesson boards. |
| `shoot.mjs` | Draws every scene in a headless browser, saves PNGs, checks the sizes, and lays the comparison pictures side by side. |
| `shootGame.mjs` | Pictures of the real table in the built game, in each state at each window size, to hold beside the stills (below). |

## Make the stills

```sh
LOOK_OUT=/pantheon/scratch/kids-learning-app/train-look/stills-d3 LOOK_PORT=4401 \
LOOK_TODAY=<a picture of today's table> LOOK_PAINTED=<a painted mock-up, or a folder of them> \
  node tools/look/shoot.mjs
```

It serves this folder on `LOOK_PORT` (default 4394) while it runs and stops when done. It writes only to
`LOOK_OUT` and to `LOOK_WORK` (default: `work` beside `LOOK_OUT`). `LOOK_ONLY=a-loop,empty` shoots only
those scenes and skips the comparison pictures.

It fails if a size is not the design's:

| Window | Square | Lesson square | Buttons | Rack |
|---|---|---|---|---|
| 1180 by 820 | 120 | 140 | 88 (GO 120 by 88) | 184 by 376 |
| 1024 by 768 | 100 | 134 | 88 | 184 by 376 |
| 960 by 600 | 92 | 114 | 88 | 184 by 376 |
| 844 by 390, the small form | 60 | 68 | 56 (reported, not failed) | 120 by 248 |

It also fails if two buttons overlap, if anything pressed is outside the 12 px margin, or if anything
pressed is within 12 px of the window's bottom edge. The measured sizes of every still are written to
`sizes.txt` in `LOOK_OUT`.

Out, as `<scene>-<width>.png`:

| Scene | Sizes | What it shows |
|---|---|---|
| `empty` | 1180, 1024 | A first visit: the engine on its home mark, Track in her hand, the caption, the Cards dot. |
| `her-railway` | 1180, 1024 | A line she built, over the river twice on plank decks; the engine on its end; GO ringed. |
| `a-loop` | 1180, 1024, 960, 844 | A loop over the river (a bridge piece and a plank deck) and under the hill (the stone arch), a cottage stop, a tunnel piece, a chime, the train running with two friends. |
| `turning` | 1180, 1024 | The Turn tool in her hand and a piece part of the way through its quarter turn. |
| `rubber` | 1180, 1024 | The Rubber in her hand and the pop of a lifted piece. |
| `left-hand` | 1180, 1024 | The rack on the left; the bar is the same. |
| `lesson-1` | 1180, 1024, 960 | Lesson 1 after two steps: the gap and the right rack piece glow; the bar shows five buttons. |
| `lesson-2` | 1180, 1024, 960 | Lesson 2 at its last step, with the three block-built stops and their sign pictures. |
| `no-words` | 1180 | The loop with "Words on signs" off. |
| `pieces` | 1180 | Every piece at every turn and the train at eight headings, for checking. |

`compare.png` is today's table, the code-drawn loop and the game's painted props; `compare-painted.png` is
the code-drawn loop beside the painted mock-ups.

To look at a scene by hand: `npx vite tools/look --port 4401`, then `http://localhost:4401/?scene=a-loop`.

## Pictures of the game

The stills above are drawings of what the table should look like. `shootGame.mjs` takes pictures of the
table itself: it opens the built game in a headless browser, opens the train table over the first place
(the tools' hook `window.__klaOpenStudio`, docs/dev.md "The table check"), puts it in each state and saves
`<state>-<width>.png`, with the measured square of each in `sizes.txt`.

```sh
npm run build && npx vite preview --port 4400 --strictPort &     # the built game, on your own port
LOOK_OUT=/pantheon/scratch/kids-learning-app/<task>/shots GAME_URL=http://localhost:4400/ \
  node tools/look/shootGame.mjs
```

`LOOK_ONLY=railway,lesson` takes only those states; `LOOK_SIZES=1180x820,960x600` only those windows
(default: 1180 by 820, 1024 by 768, 960 by 600 and 844 by 390). It writes only to `LOOK_OUT`, starts no
server of its own and stops none, and exits 1 if the page threw an error. Each state is the child's own
save, written to the page's storage before the game loads, and a few presses:

| State | What it shows |
|---|---|
| `empty` | A first visit: the empty mat, the engine on its home mark, the dot on Cards. |
| `railway` | Her railway (a ring with a switch, a spur over the river, a cottage, a chime), with the words on the bar. |
| `lesson`, `lesson-2` | Lesson 1 two steps in (the bridge is asked for); Lesson 2 after its first piece. |
| `cards` | The card tray, with Lesson 2 still locked. |
| `calm` | Calm Mode: a press on laid track as a ring, and the Rubber's picture on an empty square. |
| `left` | A left-handed child: the rack on the left, the bar the same. |
| `captions` | Captions on: the words being said, under the table (over the mat's bottom edge at 960 by 600). |
| `ride` | The train on its way with two friends. |

## What the renderer is told

`drawLook(g, table, width, height)` draws the whole screen. `drawTable` is the part the game will draw on
its one canvas (the mat and everything on it); `drawBarButton`, `drawRack` and `drawCaption` are the
pictures for the real buttons and the strip round it. `lookLayout` holds the sums of the design's size
table.

A `LookTable` says, for each square, its ground and its piece: a kind and the sides its rail ends on. The
renderer never asks the rules anything, so a change to how track joins does not touch it. It also takes:

- the train: the squares of its route, how far along it is, and the friends in the wagon (up to four);
- `home`, the square of the home mark printed on the mat;
- `held`, the rack item with the ring; `glow` and `glowItem`, a loose end or a lesson's gap and its piece;
- `spin` on a piece that is part of the way through a quarter turn, and `pop`, a square just rubbed out;
- `running` (GO's red square), `ring` (GO's ring), `dot` (the Cards button's dot), `caption`;
- `lesson`, the lesson's rack pieces: the mat is then sized as a lesson's and the bar shows only Back, Say
  again, Cards, Whistle and GO;
- the hand and the "Words on signs" switch.

The ground refuses nothing, so the renderer decides two things from the ground alone: plain track on a
river square lies on a plank deck, and plain track on a hill square runs under the hill through a stone
arch. The Bridge and Tunnel pieces are drawn as the toy's own bridge and tunnel wherever they lie.

## How it is drawn

- **The view.** The ground is a flat grid seen from above. A thing with height is drawn standing up towards
  the top of the screen, at 0.62 of its height (`K`), so its top and the face towards the child both show.
- **Light.** One lamp, up and to the left. Every top has a soft highlight on its lamp side that falls away
  to shade (`lit`); every face towards the child is darker towards the table; things cast a soft shadow on
  the mat.
- **Rails.** Every rail of the table is stroked together, layer by layer (shadow and near edge, light edge,
  top, sleepers, rails), so the two sides of a join are the same pixels and no seam can show. A curve is a
  quarter circle about its square's corner. A joined edge shows a hairline and a round peg in its hole; a
  loose end stops short and shows its bare peg. A plank deck is the same line stroked wide and dashed, so
  its boards lie across the rail on a curve too.
- **The train.** The engine and wagon are stacks of thin slices, turned to the rail's heading and laid one
  above the other up the screen. That gives them sides at any angle with no pictures. The wheels stand on
  the two rails. Each vehicle sits on two points of the rail, so it swings through a curve. Friends in the
  wagon are always upright.
- **Order.** The mat with its home mark; then what lies under the rails; the rails; then row by row from
  the back: what stands behind the train, the train, what stands in front of or over it (hills and
  tunnels, a bridge's near side, the stop at the end of a line).
- **Small form.** Bar buttons and rack items are drawn in an 88 px frame and scaled, so the 56 px ones are
  the same pictures.

## Known limits

- A hill mouth on the left or right of its square is a ring seen a little from the front, a cheat: seen
  squarely it would be edge-on. A mouth at the back of a hill is hidden by the hill.
- A curve inside a tunnel or a hill is drawn, but its mouths sit where a straight's would.
- The lessons' stops (bakery, cabin, shore) are drawn for rail that runs left to right, as the lessons have
  it.
- On the home mark the engine stands alone: there is no rail behind it for the wagon, and the mark is in
  the mat's first column.
- Light does not fall from one thing onto another: there are soft shadows on the mat, nothing more.
- There is no wood grain. A painted grain would be one small picture laid on as the plank's pattern.
- The bar's words are 15 px, not the size table's 16: at 16, "Say again" and "New table" reach the edges of
  an 88 px button in the fonts tried.
