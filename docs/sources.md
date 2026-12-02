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

## Kwanzaa world (PANT-1547)

All read 2026-11-29. The main source is the Official Kwanzaa Website (Maulana Karenga, who created Kwanzaa in 1966), checked against National Geographic Kids and History.com.

| Line | What the child hears | Checked against |
|---|---|---|
| `kwanzaa.arrive` | "Habari gani?" means "what's the news?", in Swahili. | [Official Kwanzaa Website: The Greetings](https://officialkwanzaawebsite.org/the-greetings.html) (the greeting during Kwanzaa; the answer is the principle of the day); [Wikipedia: Kwanzaa](https://en.wikipedia.org/wiki/Kwanzaa) ("What's the news?"). |
| `kwanzaa.kinara.intro`, `kwanzaa.kinara.intro-hard`, `kwanzaa.kinara.hint` | One candle a day; the black candle in the middle is lit first, then the others from left to right. | [Official Kwanzaa Website: The Celebration](https://officialkwanzaawebsite.org/the-celebration.html) (black candle in the center, three red on the left, three green on the right; the black candle is lit first, then the candles from left to right); [National Geographic Kids: Kwanzaa](https://kids.nationalgeographic.com/celebrations/article/kwanzaa) (same layout, one candle a day). |
| `kwanzaa.kinara.day1` to `day7` | The seven principles in day order, each with a kid-sized meaning: Umoja (unity), Kujichagulia (self-determination), Ujima (collective work and responsibility), Ujamaa (cooperative economics), Nia (purpose), Kuumba (creativity), Imani (faith). | [Official Kwanzaa Website: Roots and Branches](https://officialkwanzaawebsite.org/roots-and-branches.html) (the Nguzo Saba, in order, with Karenga's wording); [National Geographic Kids: Kwanzaa](https://kids.nationalgeographic.com/celebrations/article/kwanzaa) (child-friendly wording). |
| `kwanzaa.kinara.done` | Seven candles, one for each day and principle. | [Official Kwanzaa Website: The Symbols](https://officialkwanzaawebsite.org/the-symbols.html) (mishumaa saba, the seven candles, stand for the seven principles). |
| `kwanzaa.harvest.ask.corn` | Each ear of corn stands for a child. | [Official Kwanzaa Website: The Symbols](https://officialkwanzaawebsite.org/the-symbols.html) (muhindi: children and the future); [National Geographic Kids: Kwanzaa](https://kids.nationalgeographic.com/celebrations/article/kwanzaa) (one ear of corn for each child in the family). |
| `kwanzaa.harvest.done` | Mazao, the crops, remind us of the harvest and of working together. | [Official Kwanzaa Website: The Symbols](https://officialkwanzaawebsite.org/the-symbols.html) (mazao: the harvest and the rewards of collective work); [History.com: Kwanzaa](https://www.history.com/articles/kwanzaa-history) (mazao are crops). |
| `kwanzaa.pattern.done` | Black is for the people, red for their struggle, green for hope. | [Official Kwanzaa Website: The Celebration](https://officialkwanzaawebsite.org/the-celebration.html) and [The Symbols](https://officialkwanzaawebsite.org/the-symbols.html) (bendera colors: black for the people, red for their struggle, green for the future and the hope that comes from their struggle). |
| `kwanzaa.coloring.intro` | The kinara candles are red, black and green. | As for the kinara above. |
| `kwanzaa.coloring.done` | Kwanzaa runs from December 26 to January 1. | [National Geographic Kids: Kwanzaa](https://kids.nationalgeographic.com/celebrations/article/kwanzaa); [History.com: Kwanzaa](https://www.history.com/articles/kwanzaa-history) (2026: Dec 26 to Jan 1, 2027). |
| (pictures) | The kinara holding seven candles, the mkeka mat, the basket of fruit (mazao), ears of corn (muhindi), the unity cup (kikombe cha umoja). | [Official Kwanzaa Website: The Symbols](https://officialkwanzaawebsite.org/the-symbols.html). Drawn as original simple shapes; no photos or traced art. |

### Notes for the fact check

- **Which candle is which principle.** The guide only names the principle of each day as that day's candle is lit, and never says "this candle is Umoja". The official lighting order (black first, then left to right) does not line up candle-by-candle with a color reading of the principles. We follow the official order and keep it to "one candle a day". Not verified: whether other lighting orders are common; the fact checker may know.
- **Kwanzaa is cultural, not religious.** [Roots and Branches](https://officialkwanzaawebsite.org/roots-and-branches.html): "Kwanzaa is not a religious holiday, but a cultural one". No line calls it religious. Imani is said as "we believe in our people, our families and our teachers", following Karenga's wording, not as religious faith.
- **Corn counting.** Muhindi stands for children, so Easy and Hard count ears of corn and pieces of fruit (mazao); the corn question says "each ear of corn stands for a child".
- **Bead colors** red, black and green come from the bendera (flag) colors. The pattern game doesn't say which tradition the beads come from; it is a pattern game in Kwanzaa's colors.

### Words

- Swahili words the child hears: Habari gani, Umoja, Kujichagulia, Ujima, Ujamaa, Nia, Kuumba, Imani, Mazao. The placeholder voice is the browser's English TTS, so pronunciation is approximate until real voices are recorded (README, Content and voice). A Swahili speaker should check the recordings.
- Bead color words (`kwanzaa.pattern.red/black/green`): spoken only in the count-along hint. Each bead also has its own shape (red circle, black square, green triangle), so the game works without telling colors apart.
- Crayon colors (Kwanzaa coloring page): red, black, green, yellow, orange, brown, purple, blue. In Easy the candles come already colored red, black and green; in Hard the child colors them (any color is right, as on every coloring page).

## Letter Garden holiday words (PANT-1548)

Each holiday word's meaning line (`content/lines/words.json`) restates a fact already sourced above. It adds nothing new.

| Line | What the child hears | Source |
| --- | --- | --- |
| `words.meaning.fir` | A fir is an evergreen tree, so it stays green all winter. Lots of families decorate one. | Christmas world: `christmas.tree.done` row ([Wikipedia: Christmas tree](https://en.wikipedia.org/wiki/Christmas_tree), fir named as a usual tree). |
| `words.meaning.hat` | A warm hat keeps your head cozy on a snowy Christmas day. | No holiday fact (everyday winter clothing). |
| `words.meaning.gift` | At Christmas, people give gifts to show they care. | Christmas world: `christmas.presents.done` row. |
| `words.meaning.star` | Lots of families put a star on top of their Christmas tree. | Christmas world: tree-topper picture row. |
| `words.meaning.sled` | In the snowy Christmas world, you ride a sled through the maze! | About this app's maze (`christmas.maze.*`), not a holiday fact. |
| `words.meaning.candle` | On Hanukkah, one more candle is lit each night, for eight nights. | Hanukkah world: eight nights row ([Chabad](https://www.chabad.org/holidays/chanukah/article_cdo/aid/102911/jewish/How-to-Celebrate-Chanukah.htm)). |
| `words.meaning.gelt` | Gelt are chocolate coins. At Hanukkah, children play the dreidel game for gelt. | Hanukkah world: dreidel pieces row (My Jewish Learning, Chabad). |
| `words.meaning.corn` | At Kwanzaa, each ear of corn stands for a child. | Kwanzaa world: `kwanzaa.harvest.ask.corn` row. |
| `words.meaning.cup` | This is the unity cup, kikombe cha umoja, one of the symbols of Kwanzaa. | Kwanzaa world: symbols picture row ([Official Kwanzaa Website: The Symbols](https://officialkwanzaawebsite.org/the-symbols.html)). |

## Holiday finds (PANT-1658)

Read 2026-12-02. The facts the six walk-and-collect finds say, in each world's second zone. Facts already checked above (the dreidel letters and their game meanings, what the letters stand for, muhindi and mazao) are not repeated; the lines that reuse them point back to those rows.

| Line | What the child hears | Checked against |
|---|---|---|
| `christmas.wreath-walk.done` | Many families hang a wreath of evergreen branches at Christmas. | [Wikipedia: Christmas wreath](https://en.wikipedia.org/wiki/Christmas_wreath) ("constructed of evergreens"; "Christmas wreaths are often hung on doors or walls"). |
| `christmas.wreath-walk.hint.holly` | Holly has green leaves and red berries. | [Wikipedia: Christmas wreath](https://en.wikipedia.org/wiki/Christmas_wreath), note on holly ("with its green leaves, its prickly points, and its red berries"). The religious meaning in that note is not said. |
| `christmas.ornament-hunt.done` | The ornaments hang on the Christmas tree. | As for `christmas.count.done` above. |
| `hanukkah.zone.window-street` | Menorahs shine in the windows. | [Chabad: How to Celebrate Chanukah](https://www.chabad.org/holidays/chanukah/article_cdo/aid/102911/jewish/How-to-Celebrate-Chanukah.htm) (the menorah is "placed in a doorway or window"). |
| `hanukkah.gelt-hunt.intro`, `hanukkah.gelt-hunt.done` | Chocolate coins, called gelt, are a Hanukkah treat. | [Wikipedia: Hanukkah gelt](https://en.wikipedia.org/wiki/Hanukkah_gelt) (chocolate coins in gold foil; "Parents often give children chocolate gelt to play dreidel with"); [Chabad: How to Celebrate Chanukah](https://www.chabad.org/holidays/chanukah/article_cdo/aid/102911/jewish/How-to-Celebrate-Chanukah.htm) (gelt, gifts of money, given to children). |
| `hanukkah.dreidel-letters.means.*`, `hanukkah.dreidel-letters.done` | What each letter means in the game, and that they stand for "a great miracle happened there". | As for the dreidel rows above (My Jewish Learning). |
| `kwanzaa.corn-for-each.done`, `kwanzaa.corn-for-each.intro` | Each ear of corn stands for a child; one for each child in the family. | As for `kwanzaa.harvest.ask.corn` above (Official Kwanzaa Website: The Symbols; National Geographic Kids). |
| `kwanzaa.harvest-walk.intro`, `kwanzaa.harvest-walk.done` | Mazao, the crops, remind us of the harvest and of working together. | As for `kwanzaa.harvest.done` above. |

### Notes

- **Gelt is both money and chocolate.** The game shows chocolate coins and says so, the version children most often get; it doesn't say real money is wrong.
- **Fruit, vegetable or grain** (Hard harvest sort) uses only items that sit clearly in one group (apple and banana, carrot and greens, wheat). Corn and tomatoes are left out of the sort, so no item sits on the botany-versus-kitchen line.
- **The corn family** is drawn with varied skin and hair; the game asks only how many children there are.
