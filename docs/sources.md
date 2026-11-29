# Sources

Holiday facts go here with a link and the date read. Every fact a child hears is listed, with the line that says it.

## Christmas world (PANT-1545)

All read 2026-11-29.

| Line | What the child hears | Checked against |
|---|---|---|
| `christmas.arrive` | It's Christmas, and it's snowy here. | "Snowy" describes this world's own picture, not a claim about every Christmas (see `christmas.coloring.done`). |
| `christmas.tree.done` | Christmas trees are evergreen, so they stay green all winter. | [Wikipedia: Christmas tree](https://en.wikipedia.org/wiki/Christmas_tree): "a decorated tree, usually an evergreen conifer, such as a spruce, pine or fir". Evergreen: keeps its leaves (needles) all year. |
| `christmas.count.done` | Lots of families hang ornaments on their Christmas tree. | [Wikipedia: Christmas tree](https://en.wikipedia.org/wiki/Christmas_tree) (decorated with lights, ornaments, garlands, a star or angel on top); [History.com: History of Christmas](https://www.history.com/topics/christmas/history-of-christmas) (trees and decorations as customs). |
| `christmas.presents.done` | At Christmas, people give presents to show they care. | [Wikipedia: Christmas](https://en.wikipedia.org/wiki/Christmas): gift giving is one of the main customs; [History.com: History of Christmas](https://www.history.com/topics/christmas/history-of-christmas). |
| `christmas.coloring.done` | In some places, like Australia, Christmas comes in summer. | [Study Australia: Christmas in Australia](https://www.studyaustralia.gov.au/) (Christmas falls in the Australian summer; the seasons are reversed in the southern hemisphere). |
| (picture) | A star on top of the tree (decorate, count and coloring pictures). | [Wikipedia: Christmas tree](https://en.wikipedia.org/wiki/Christmas_tree) (tree-topper: a star or an angel). |

Britannica's Christmas page returned 403 on 2026-11-29, so it is not used.

### Words

- Color words (`christmas.tree.find.*`, `christmas.tree.again.*`): red, blue, yellow, purple, orange. The hint compares each to something a small child knows (a strawberry, the sea, the sun, grapes, an orange). Each color word is drawn in its matching palette color (`src/scenes/activities/shapes.ts`, `COLOR`).
- Crayon colors (coloring page): red, blue, yellow, purple, orange, green, brown, white. Shown, not spoken: any color is right.
- Number words (`numbers.1` to `numbers.10`): One to Ten, spoken when the guide counts along with the child (the second hint after a wrong number).
- Presents: paper in red, blue, yellow, purple or orange. Bows are gold in Easy; in Hard a bow is one of the five paper colors (never the same as its own paper). Shown, not spoken: the hints say "paper" and "bow", not a color.

## Hanukkah world (PANT-1546)

Read 2026-11-29. Every fact the Hanukkah world says or shows is listed here, with where it is used. **A second reviewer checks these facts before the world ships** (ticket acceptance).

| Fact as the app uses it | Where in the app | Source |
| --- | --- | --- |
| Hanukkah lasts eight nights. One candle is lit on the first night and one more each night, so all eight are lit on the eighth night. | Menorah activity (night 1 to 8), lines `hanukkah.arrive`, `hanukkah.menorah.*` | [Chabad: How to Celebrate Chanukah](https://www.chabad.org/holidays/chanukah/article_cdo/aid/102911/jewish/How-to-Celebrate-Chanukah.htm) |
| The menorah has nine lights: eight candles plus the shamash, the "helper" candle used to light the others. The shamash stands apart from the row (higher). | Menorah art (shamash raised in the middle), lines `hanukkah.menorah.shamash*` | [Chabad: How to Celebrate Chanukah](https://www.chabad.org/holidays/chanukah/article_cdo/aid/102911/jewish/How-to-Celebrate-Chanukah.htm), [Chabad: How to Light the Menorah](https://www.chabad.org/holidays/chanukah/article_cdo/aid/603798/jewish/How-to-Light-the-Chanukah-Menorah.htm) |
| The first night's candle goes on the right; each night a new candle is added to its left. The newest (leftmost) candle is lit first, then the others left to right. | Menorah, Hard: candles go in from the right and are lit from the left (newest first); hint lines `hanukkah.menorah.hint.from-right`, `hanukkah.menorah.hint.from-left` | [Chabad: How to Light the Menorah](https://www.chabad.org/holidays/chanukah/article_cdo/aid/603798/jewish/How-to-Light-the-Chanukah-Menorah.htm) |
| The dreidel has four Hebrew letters: nun, gimel, hei, shin. | Dreidel art and activity | [My Jewish Learning: How to Play Dreidel](https://www.myjewishlearning.com/article/how-to-play-dreidel/) |
| In the game: nun means nothing happens; gimel means take the whole pot; hei means take half the pot (with an odd number, half plus one, i.e. round up); shin means put one in. | Dreidel rules (`src/core/hanukkah/dreidel.ts`), lines `hanukkah.dreidel.*` | [My Jewish Learning: How to Play Dreidel](https://www.myjewishlearning.com/article/how-to-play-dreidel/) |
| Everyone puts one piece in the pot at the start, and again whenever the pot is empty or has only one piece left. | Dreidel pot refill | [My Jewish Learning: How to Play Dreidel](https://www.myjewishlearning.com/article/how-to-play-dreidel/) |
| The letters stand for "Nes gadol haya sham": a great miracle happened there. (In Israel, pei replaces shin: "a great miracle happened here".) | Line `hanukkah.dreidel.miracle`. We use the shin dreidel (outside Israel) and say so in this table. | [My Jewish Learning: How to Play Dreidel](https://www.myjewishlearning.com/article/how-to-play-dreidel/), [Chabad: How to Celebrate Chanukah](https://www.chabad.org/holidays/chanukah/article_cdo/aid/102911/jewish/How-to-Celebrate-Chanukah.htm) |
| Players play with small pieces such as nuts, raisins, pennies or chocolate. We use chocolate coins (gelt), a common Hanukkah treat. | Dreidel pot shows chocolate coins | [My Jewish Learning: How to Play Dreidel](https://www.myjewishlearning.com/article/how-to-play-dreidel/), [Chabad: How to Celebrate Chanukah](https://www.chabad.org/holidays/chanukah/article_cdo/aid/102911/jewish/How-to-Celebrate-Chanukah.htm) (gelt) |
| Because the Hanukkah miracle was about oil (a little oil that lasted eight days), people eat foods fried in oil, like potato latkes and jelly doughnuts (sufganiyot). | Latkes activity, lines `hanukkah.latkes.*` | [Chabad: How to Celebrate Chanukah](https://www.chabad.org/holidays/chanukah/article_cdo/aid/102911/jewish/How-to-Celebrate-Chanukah.htm), [My Jewish Learning (The Nosher): Why do we eat latkes on Hanukkah?](https://www.myjewishlearning.com/the-nosher/why-do-we-eat-latkes-on-hanukkah/) |
| Potato latkes are pancakes of grated potato fried in oil until golden, then flipped. They are often eaten with applesauce or sour cream (some people eat them plain). | Latkes steps (grate, mix, fry until golden, flip) and toppings (both are right) | [Chabad: Traditional Chanukah Potato Latkes](https://www.chabad.org/recipes/recipe_cdo/aid/2742159/jewish/Traditional-Chanukah-Potato-Latkes.htm) (grate, fry until golden, flip), [My Jewish Learning (The Nosher): How to assemble a latke snack tray](https://www.myjewishlearning.com/the-nosher/how-to-assemble-a-latke-snack-tray/) ("Traditional latke accompaniments are applesauce and sour cream") |
| Hanukkah 2026 begins at sundown on Friday, December 4 and ends at nightfall on Saturday, December 12. | README and this file only (the app does not show dates) | [My Jewish Learning: Hanukkah 2026](https://www.myjewishlearning.com/article/hanukkah/) |

Choices we made on purpose:

- **Hot oil is for grown-ups.** The latkes pan is pretend, and Nubbin says so (`hanukkah.latkes.safe`).
- **Nothing mixed or stereotyped:** the world is only about Hanukkah. No Christmas trees, snow or Santa-like characters, and no religious text is shown. The dreidel letters are drawn as simple shapes of the Hebrew letters, with their names spoken.
- **Customs vary between families** (for example, some round hei down or play with nuts instead of gelt). We follow the common rules above and do not say other ways are wrong.
