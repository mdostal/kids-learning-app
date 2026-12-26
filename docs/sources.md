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

## Holiday decorating (PANT-1659)

Read 2026-12-02. The facts the six decorating activities say or show. Facts already checked above (the menorah's nine lights and night order, the seven candles, mazao and muhindi, the Christmas tree) are not repeated; rows that reuse them point back.

| Line | What the child hears | Checked against |
|---|---|---|
| `maker.window.custom`, `maker.window.done`, `hanukkah.zone.window-street` | The menorah stands in the window so people outside can see its light. | [Chabad: How to Celebrate Chanukah](https://www.chabad.org/holidays/chanukah/article_cdo/aid/102911/jewish/How-to-Celebrate-Chanukah.htm) ("placed in a doorway or window"); [Chabad: How to Light the Menorah](https://www.chabad.org/holidays/chanukah/article_cdo/aid/603798/jewish/How-to-Light-the-Chanukah-Menorah.htm) ("on a windowsill facing a public thoroughfare"); [Wikipedia: Hanukkah](https://en.wikipedia.org/wiki/Hanukkah) ("lamps are set up at a prominent window or near the door leading to the street", so passers-by see them). |
| `maker.window.goal.night.1` to `8` | Night n: n candles, then light the shamash. | As for the menorah rows above (Hanukkah world). |
| `maker.window.decorate` | Dreidels, gelt and blue and white paper. | Dreidel and gelt: as above ([Wikipedia: Hanukkah](https://en.wikipedia.org/wiki/Hanukkah): "playing the game of dreidel", "Hanukkah gelt is often given to children"). Blue and white: [TIME: Why Are Blue and White the Colors of Hanukkah?](https://time.com/5458247/hanukkah-colors-blue-white/) (a modern, mostly American decorating custom, not a religious rule; so the game offers it as decoration and says nothing about its meaning). |
| `maker.table.intro`, `maker.table.more` | The mkeka goes down first, then the other symbols on it. | [Official Kwanzaa Website: The Celebration](https://officialkwanzaawebsite.org/the-celebration.html) ("the mkeka (mat) is placed down and all of the other symbols are placed on it or immediately next to it"). |
| `maker.table.symbol.mkeka` | The mat is the foundation we build on. | [Official Kwanzaa Website: The Symbols](https://officialkwanzaawebsite.org/the-symbols.html) ("symbolic of our tradition and history and therefore, the foundation on which we build"). |
| `maker.table.symbol.kinara` | The kinara stands for our roots, the people who came before us. | Same page ("symbolic of our roots, our parent people -- continental Africans"). Shortened for small children; see the note below. |
| `maker.table.symbol.mishumaa` | Seven candles, one for each of the seven principles. | Same page (the Nguzo Saba); as for `kwanzaa.kinara.done`. |
| `maker.table.symbol.mazao` | The crops stand for the rewards of working together. | Same page ("the rewards of productive and collective labor"). |
| `maker.table.symbol.muhindi` | The corn stands for children and the future. | Same page ("our children and our future which they embody"). |
| `maker.table.symbol.kikombe`, `maker.table.goal.unity-cup` | The unity cup stands for staying together. | Same page ("the foundational principle and practice of unity"). |
| `maker.table.symbol.zawadi` | Gifts honor parents' love and work, and promises children keep. | Same page ("the labor and love of parents and the commitments made and kept by the children"). |
| `maker.table.done`, `maker.table.decorate` | All seven symbols are on the table. | Same page: seven primary symbols (mazao, mkeka, kinara, muhindi, kikombe cha umoja, mishumaa saba, zawadi). |
| (BD-02 activity) | Decorating a gingerbread house with sweets and icing is a Christmas custom. | [Wikipedia: Gingerbread house](https://en.wikipedia.org/wiki/Gingerbread_house) ("covered with a variety of candies and icing"; "popular Christmas decorations"). |
| `maker.tree.*` | A star on top, ornaments and garlands on the tree. | As for the Christmas tree rows above. |

### Notes

- **The kinara's meaning** is "our parent people, continental Africans" on the official page. The line says "our roots, the people who came before us", which a 3 to 6 year old can follow; the fact checker may prefer to name Africa.
- **The table's cloth patterns** are our own stripes and blocks in red, black and green (the official page: "a table is then spread with a beautiful piece of African cloth"). They are not copies of any real kente or other named cloth.
- **The window** shows the menorah from the menorah activity. In L2 and L3 Nubbin names a night (picked at random: nights 2 to 5, then 4 to 8) and the child puts in that many candles and lights the shamash; L3 asks for the real order, as the menorah activity's Hard does.
- **The snow friend and the sticker scene** say no holiday facts. The sticker scene's talking button only gives an idea to tell a grown-up; nothing is recorded (README kids-safety rules).

## Finds everywhere (PANT-1663)

Written 2026-12-03. The nature facts Whisper Woods, Shell Shore and the hub's finds say. They are common nature facts; the pages below are the ones to check them against, and they have **not been re-read for this PR** (left for the fact check).

| Line | What the child hears | To check against |
|---|---|---|
| `shore.tide-pool-count.again.starfish` | A starfish has five arms. | [Wikipedia: Starfish](https://en.wikipedia.org/wiki/Starfish) (most species have five arms; some have more, see the note). |
| `shore.tide-pool-count.again.crab` | A crab has big claws. | [Wikipedia: Crab](https://en.wikipedia.org/wiki/Crab) (the first pair of legs are claws, chelae). |
| `shore.tide-pool-count.again.snail` | A sea snail has a curly shell. | [Wikipedia: Sea snail](https://en.wikipedia.org/wiki/Sea_snail) (a coiled shell). |
| `shore.tide-pool-count.intro`, `shore.tide-pool-count.done` | We take pictures and leave the sea friends in their home. | Tide pool manners: look, don't take (e.g. [NOAA: tide pools](https://oceanservice.noaa.gov/facts/tidepool.html) and park-service tide pool rules). |
| `woods.zone.firefly-glen`, `finds.daily.found.firefly` | Fireflies glow. | [Wikipedia: Firefly](https://en.wikipedia.org/wiki/Firefly) (bioluminescence). |
| `woods.firefly-numbers.done` | We open the jar and let the fireflies fly home. | Catch-and-release is the usual advice for children catching fireflies (same page and its sources). |
| `woods.leaf-sort.is.*` | Round, pointy and three-part leaves; green and orange leaves. | Leaf shapes as children see them, not botany terms; three-part (trifoliate) leaves: [Wikipedia: Leaf](https://en.wikipedia.org/wiki/Leaf). Autumn color: [Wikipedia: Autumn leaf color](https://en.wikipedia.org/wiki/Autumn_leaf_color). |

### Notes

- **Five arms** is true of most starfish, not all (some have many more). The drawn starfish all have five, and the line says "it has five arms" about the one in the pool.
- **The leaves are our own drawings** (round, pointy, three-part), not a named tree's leaf, so no species is named or got wrong.
- **Color hunt** gives every color its own mark (a dot, a stripe, a ring and so on) as well as its color, so a child who can't tell two colors apart can still match them. It says no facts.
- **Nothing is taken from the tide pools**: the child "takes a picture" for the field book, and the shelf gets the photo.

## Learning walks (PANT-1669)

Written 2026-12-03. The few facts the learning walks say. They are everyday facts for small children; they have **not been re-read for this PR** (left for the fact check).

| Line | What the child hears | To check against |
|---|---|---|
| `woods.season-sort.is.*`, `woods.season-sort.done` | Flowers bloom in spring, shells at the beach in summer, acorns and apples in the fall, snowmen and sleds in winter; the seasons go around every year. | [Wikipedia: Season](https://en.wikipedia.org/wiki/Season) (temperate seasons), [Wikipedia: Acorn](https://en.wikipedia.org/wiki/Acorn) (oaks drop acorns in autumn). |
| `woods.shape-walk.done` | Wheels are round, and doors are rectangles. | Everyday shapes; no source needed. |
| `shore.rhyme-basket.intro`, `.done` | Rhymes sound the same at the end, like dog and log. | [Wikipedia: Rhyme](https://en.wikipedia.org/wiki/Rhyme). |

### Notes

- **Seasons are the temperate, northern ones** (snow in winter, beach in summer). A child near the equator or in the southern hemisphere has different weather in those months; the activity names the seasons, not months, so nothing it says is wrong there, but the pictures fit a northern temperate year.
- **The scavenger list and treasure map** say no facts; the treasure is a toy chest and nothing is dug up from a real beach.
- **All pictures are our own drawings** (the season things, shape things, landmarks and the chest), drawn in code or as SVGs in `docs/art/`.

## Sight words (PANT-1666)

Written 2026-12-03. Sight word pop (SP-12) and sight word memory (SP-13) use the Dolch pre-primer (40 words) and primer (52 words) lists, in `content/words/sight.json`.

| What | Source | Rights |
|---|---|---|
| Dolch pre-primer and primer word lists | Edward W. Dolch, *Problems in Reading* (1948), and his 1936 list in *The Elementary School Journal*; reprinted widely, e.g. [Wikipedia: Dolch word list](https://en.wikipedia.org/wiki/Dolch_word_list). | Public domain: a list of common words is a fact, not a creative work, and the lists are free to use. |

### Notes

- **Words are as written in the lists**: "I" stays a capital. Each word's spoken line is `words.sight.<word>` in `content/lines/words.json`; a few add a short example ("For. A gift for you.") where the word alone is hard to hear.
- **Pictures for memory cards** (L3) are only color patches (red, blue, yellow) and dot counts (one, two, three), which say no facts.
- **Word families, bigger words and compound words** are our own word lists (`content/words/families.json`, `big.json`, `compound.json`); the art for their pictures is original (`docs/art/`).

## Maker Barn, the jigsaw and the seasonal tree (PANT-1670)

Written 2026-12-03. Story K16: build a house (BD-06), my room (BD-07), the pattern quilt (BD-09), the hub's seasonal tree (BD-10) and the jigsaw (CA-10).

| Line or rule | What the child hears or sees | To check against |
|---|---|---|
| `seasonOf` in `src/core/activities/maker/season.ts`; `maker.season-tree.intro.*` | The tree's season from the date: winter December to February, spring March to May, summer June to August, autumn September to November. | Meteorological seasons (northern hemisphere): [NOAA NCEI: Meteorological versus astronomical seasons](https://www.ncei.noaa.gov/news/meteorological-versus-astronomical-seasons) and [Wikipedia: Season, meteorological](https://en.wikipedia.org/wiki/Season#Meteorological). |
| `maker.season-tree.intro.*`, `SEASON_PIECES` | Snowflakes, mittens and icicles in winter; blossoms, raindrops and ladybugs in spring; suns, bees, kites and shells in summer; red and orange leaves and acorns in autumn. | Everyday season pictures, not science claims. Acorns ripen and fall in autumn: [Wikipedia: Acorn](https://en.wikipedia.org/wiki/Acorn). Leaves turn red and orange in autumn: [Wikipedia: Autumn leaf color](https://en.wikipedia.org/wiki/Autumn_leaf_color). |
| `maker.block-house.block.*` | A square, a triangle, a long rectangle and a circle. | Basic shape names, as in the shape activities. |
| `maker.my-room.goal.*`, `maker.block-house.goal.*` | Next to, under, on, above, on the left, on the right, beside. | Position words only: the rules measure them in `room.ts` and `house.ts`, no facts. |

### Notes

- **Seasons run the other way in the southern hemisphere**, so the date alone would be wrong there. A grown-up can pick the season in the grown-ups' area (one setting on the device, `kla.season`), and the pick wins over the date.
- **December**: the corner tree is the winter tree, and Winter Lane's trees stay the Christmas world's. The corner sits past Learning Lane's last door, so the two never share a screen.
- **The quilt and the jigsaw say no facts.** Each quilt color has its own mark (dots, stripes, a cross, a ring) so color is never the only cue. The jigsaw's pictures are the worlds' own scenes or the child's saved pictures.

## Music Pond (PANT-1671)

Written 2026-12-03. Rainbow xylophone (CA-05), sound match (CA-06), rhythm drums (CA-07) and the breathing buddy (CA-08) use no recorded or sampled sound.

### Notes

- **All sounds are made in code**: notes, drum hits and the sound-match sounds are Web Audio oscillator tunes built in `src/core/tune.ts` and played by `src/core/sound.ts`. There are no audio files, so there is nothing to license.
- **Tunes to copy are random short note runs** from the eight bars, not songs, so no melody belongs to anyone.
- **Art** (xylophone, ear, frog drum, breath cloud) is original, drawn for this app (`docs/art/`, see its README).

## Real-world map (PANT-1827)

Read 2026-12-09. Location only. No food, festival or religious line is spoken here. A person from each culture has not reviewed these lines; do not treat that check as done. Land shapes on the page are our own, not a copied coastline. Dots start at the coordinates below and are then spread so a finger can tap each one.

| Line | What the child hears | Checked against |
|---|---|---|
| `guide.geo.open` | This is the real world. Tap a country! | Our own line. The page is the real-world map, not the play world. |
| `guide.geo.japan` | Japan is a country of islands in East Asia. | [Wikipedia: Japan](https://en.wikipedia.org/wiki/Japan), read 2026-12-09: "Country in East Asia"; an island country. Dot starts at 36 N, 138 E, the page's coordinate. |
| `guide.geo.china` | China is a large country in East Asia. | [Wikipedia: China](https://en.wikipedia.org/wiki/China): country in East Asia. Dot starts at 35 N, 104 E. |
| `guide.geo.korea` | Korea is on a peninsula in East Asia. | [Wikipedia: Korea](https://en.wikipedia.org/wiki/Korea): the peninsula in East Asia. The line does not say one country, because two countries share it. Dot starts at 37 N, 128 E. |
| `guide.geo.greece` | Greece is a country in southern Europe, by the sea. | [Wikipedia: Greece](https://en.wikipedia.org/wiki/Greece): country in Southern Europe, on the Mediterranean. Dot starts at 39 N, 22 E. |
| `guide.geo.italy` | Italy is a country in southern Europe. Sicily is part of it. | [Wikipedia: Italy](https://en.wikipedia.org/wiki/Italy), read 2026-12-09: country in Southern Europe. [Wikipedia: Sicily](https://en.wikipedia.org/wiki/Sicily): the largest island in the Mediterranean, a region of Italy. Dot starts at 42 N, 12 E. |
| `guide.geo.finland` | Finland is a country in northern Europe. | [Wikipedia: Finland](https://en.wikipedia.org/wiki/Finland): country in Northern Europe. Dot starts at 64 N, 26 E. |
| `guide.geo.norway` | Norway is a country in northern Europe. | [Wikipedia: Norway](https://en.wikipedia.org/wiki/Norway): country in Northern Europe. Dot starts at 62 N, 8 E. |
| `guide.geo.india` | India is a large country in South Asia. | [Wikipedia: India](https://en.wikipedia.org/wiki/India), read 2026-12-09: country in South Asia. Dot starts at 21 N, 78 E. |

Village links stay empty until that area exists (`village` on each place in `src/core/geography.ts`). India is linked to the Diwali place (`diwali`, PANT-1819), Greece is linked to `greece` (PANT-1823), Italy is linked to `italy` (PANT-1824), Norway is linked to `norway` (PANT-1826), Finland is linked to `finland` (PANT-1825), and China is linked to `china` (PANT-1821). Adding a country is a new row here and a new place there.

## Diwali place (PANT-1819)

Read 2026-12-09. Every spoken fact in `content/lines/diwali.json` is listed below. **A person from a community that celebrates Diwali has not reviewed these lines yet**; do not treat that check as done. Religious practice is described plainly ("People come here to...") and is not a game to win. Art (flag stripes, lamps, rangoli, temple shape, fox) is original shapes drawn in code, not copied pictures.

| Line | What the child hears | Checked against |
|---|---|---|
| `diwali.arrive` | Welcome to Diwali, the festival of lights! People light little clay lamps. | [Wikipedia: Diwali](https://en.wikipedia.org/wiki/Diwali), read 2026-12-09: festival of lights; celebrations include lighting diyas. [Wikipedia: Diya (lamp)](https://en.wikipedia.org/wiki/Diya_(lamp)): clay oil lamp; the name Diwali comes from Sanskrit *deepavali*, a row of lights. |
| `diwali.food` | Families share sweets at Diwali, and they give them to friends. | [Wikipedia: Diwali](https://en.wikipedia.org/wiki/Diwali): celebrations include gifts and partaking in a feast and sweets. |
| `diwali.landmark.diyas` | A diya is a small clay lamp. People light rows of them at Diwali. | [Wikipedia: Diya (lamp)](https://en.wikipedia.org/wiki/Diya_(lamp)): oil lamp of clay (also brass); houses are decorated with diyas at Diwali; *deepavali* means a row of lights. |
| `diwali.landmark.rangoli` | Rangoli is a pattern on the floor, made with colored powder or petals. | [Wikipedia: Rangoli](https://en.wikipedia.org/wiki/Rangoli), read 2026-12-09: patterns on the floor using coloured powder, sand or flower petals; usually made during Diwali, often at the entrance. |
| `diwali.landmark.mandir` | This is a mandir, a Hindu temple. People come here to pray. | Mandir is the common name for a Hindu temple. [Wikipedia: Diwali](https://en.wikipedia.org/wiki/Diwali): observed by Hindus (also Jains, Sikhs, and some Buddhists); celebrations include puja (worship and prayer). The line does not say only Hindus use a mandir, and it does not score prayer. |
| `diwali.landmark.home` | Before Diwali, families clean the house and hang lights by the door. | [Wikipedia: Diwali](https://en.wikipedia.org/wiki/Diwali): celebrations include home cleansing and decoration, and diya lighting. [Wikipedia: Diya (lamp)](https://en.wikipedia.org/wiki/Diya_(lamp)): small diyas placed along boundaries and entrances. |
| `diwali.game.count` | How many lamps are lit? Tap three. | Our own counting ask. The lamps are diyas, already sourced above. Not a religious score. |
| `diwali.game.match` | Find the rangoli that matches the one by the door. | Our own pattern ask. Rangoli is sourced above. The patterns are our own shapes. |
| `diwali.game.share` | Share three sweets. Tap the plate three times. | Our own sharing ask. Sharing sweets is sourced on `diwali.food`. |
| `diwali.game.count-done` | Three lamps! A row of lights. | Completion line. "Row of lights" is the meaning of *deepavali*, sourced on `diwali.arrive`. |
| `diwali.game.match-done` | That pattern matches. You found the rangoli. | Our own completion line. |
| `diwali.game.share-done` | Three sweets shared. Friends get some too. | Our own completion line. Sharing sweets is sourced on `diwali.food`. |
| `diwali.game.try` | Not that one. Try again. | Our own retry line. No fact. |
| `diwali.all-done` | You walked through every part of our Diwali place! | Our own completion line. The place is our condensed area, not a real city. |

## Greek village (PANT-1823)

Read 2026-12-09. Every spoken fact in the Greek village (`content/lines/greece.json`) is listed below. **A person from Greek / Greek Orthodox culture has not reviewed these lines yet**; do not treat that cultural review as done. Religious practice is described plainly and respectfully ("People come here to..."). All illustrations (flag, landmarks, traditions, owl guide) are original shapes drawn in code.

| Line | What the child hears | Checked against |
|---|---|---|
| `greece.arrive` | Yassas! Welcome to Greece by the blue sea! Here is the flag and warm spanakopita. | Greeting "Yassas" (*Γεια σας*, polite hello in Greek); Greek flag (nine blue and white stripes with white cross in the canton): [Wikipedia: Flag of Greece](https://en.wikipedia.org/wiki/Flag_of_Greece). |
| `greece.food` | Spanakopita is a crispy pie filled with spinach and cheese. People in Greece also share olives and warm bread. | [Wikipedia: Spanakopita](https://en.wikipedia.org/wiki/Spanakopita) (Greek savory spinach pie with phyllo and feta cheese). |
| `greece.landmark.parthenon` | This is the Parthenon, a tall marble temple on a rocky hill in Athens, built long, long ago. | [UNESCO World Heritage Centre: Acropolis, Athens](https://whc.unesco.org/en/list/404/) (marble temple on the Acropolis of Athens, 5th century BC). |
| `greece.landmark.island-house` | On Greek islands, many houses are painted bright white with blue doors to stay cool in the sunshine. | [Visit Greece: Cyclades](https://www.visitgreece.gr/islands/cyclades/) (traditional Cycladic whitewashed architecture with blue domes and doors). |
| `greece.landmark.orthodox-church` | This is a Greek Orthodox church. People come here to light a candle, sing hymns, and pray. | [Greek Orthodox Archdiocese of America (GOARCH): Lighting Candles](https://www.goarch.org/-/lighting-candles) and [Introduction to the Divine Liturgy](https://www.goarch.org/-/the-divine-liturgy) (beeswax candles, hymns, and prayer in Orthodox worship). |
| `greece.landmark.epidaurus` | This is the ancient theatre of Epidaurus. Even a whisper on stage carries all the way back! | [UNESCO World Heritage Centre: Sanctuary of Asklepios at Epidaurus](https://whc.unesco.org/en/list/491/) (ancient Greek theatre renowned for its acoustics). |
| `greece.landmark.harbour` | Painted wooden fishing boats called kaikia rock gently in the harbour by the Aegean Sea. | [Wikipedia: Kaiki](https://en.wikipedia.org/wiki/Kaiki) (traditional Greek painted wooden fishing boat in the Aegean). |
| `greece.tradition.pascha` | At Greek Orthodox Easter, called Pascha, families dye eggs red and gently tap them together. | [Greek Orthodox Archdiocese of America (GOARCH): Red Eggs at Pascha](https://www.goarch.org/-/red-eggs-at-pascha) (red eggs and the *tsougrisma* egg-tapping tradition at Pascha). |
| `greece.tradition.nameday` | In Greece, many people celebrate their name day, the special feast day of the saint they are named after. | [Greek Orthodox Archdiocese of America (GOARCH): Name Days](https://www.goarch.org/-/name-days) (celebrating the feast day of one's patron saint). |
| `greece.tradition.epiphany` | At Epiphany in winter, people gather by the sea for the blessing of the waters. | [Greek Orthodox Archdiocese of America (GOARCH): Theophany / Epiphany](https://www.goarch.org/-/theophany) (Great Blessing of the Waters on January 6). |
| `greece.all-done` | Efharisto! You explored every landmark in our Greek village! | "Efharisto" (*Ευχαριστώ*, thank you in Greek); completion line for our app. |

## Norwegian village (PANT-1826)

Read 2026-12-09. Every spoken fact in the Norwegian village (`content/lines/norway.json`) is listed below. **A person from Norway has not reviewed these lines yet**; do not treat that cultural review as done. Religious practice is described plainly ("People come to church to..."). Art (flag, landmarks, traditions, puffin) is original shapes drawn in code, not copied pictures.

| Line | What the child hears | Checked against |
|---|---|---|
| `norway.arrive` | Welcome to Norway! Here is the flag, and a waffle for the national day. | Flag: red field with a white-bordered navy Nordic cross shifted to the hoist: [Wikipedia: Flag of Norway](https://en.wikipedia.org/wiki/Flag_of_Norway), read 2026-12-09. Waffles on the national day: [Wikipedia: Constitution Day (Norway)](https://en.wikipedia.org/wiki/Constitution_Day_(Norway)), read 2026-12-09. |
| `norway.food` | On Norway's national day, people eat waffles, ice cream and hot dogs. | [Wikipedia: Constitution Day (Norway)](https://en.wikipedia.org/wiki/Constitution_Day_(Norway)), read 2026-12-09: "people eat hot dogs, waffles and ice cream". |
| `norway.landmark.stave` | Urnes Stave Church is a wooden church by the Sognefjord. People still come for some weddings. | [UNESCO: Urnes Stave Church](https://whc.unesco.org/en/list/58/), read 2026-12-09: wooden stave church by the Sognefjord, 12th–13th centuries; no longer a parish church, still used for some christenings and weddings. |
| `norway.landmark.fjord` | A fjord is a deep sea inlet between steep mountains. Geirangerfjord is one in western Norway. | [UNESCO: West Norwegian Fjords](https://whc.unesco.org/en/list/1195/), read 2026-12-09: "Fjord, a word of Norwegian origin, refers to a long, deep inlet of the sea between high cliffs"; Geirangerfjord in south-western Norway. |
| `norway.landmark.opera` | The Oslo Opera House has a white sloping roof that people can walk up, by the harbour. | [Wikipedia: Oslo Opera House](https://en.wikipedia.org/wiki/Oslo_Opera_House), read 2026-12-09: at the head of the Oslofjord; "The roof of the building angles to ground level, creating a large plaza that invites pedestrians to walk up". |
| `norway.landmark.palace` | In Oslo the children's parade passes the Royal Palace. The royal family waves from the balcony. | [Wikipedia: Constitution Day (Norway)](https://en.wikipedia.org/wiki/Constitution_Day_(Norway)), read 2026-12-09: in Oslo the children's parade passes the Royal Palace and the royal family greet them from the balcony. |
| `norway.landmark.eidsvoll` | The Norwegian constitution was signed at Eidsvoll on 17 May 1814. | [Wikipedia: Constitution Day (Norway)](https://en.wikipedia.org/wiki/Constitution_Day_(Norway)), read 2026-12-09: signed at Eidsvoll on 17 May 1814. |
| `norway.tradition.may17` | On 17 May, Norway's Constitution Day, children walk in parades through their towns. | Same page, read 2026-12-09: public holiday on 17 May; children's parades are the central celebration. |
| `norway.tradition.bunad` | A bunad is a traditional Norwegian outfit. Many people wear one on Constitution Day. | Same page, read 2026-12-09: participants wear the bunad, the national costume. |
| `norway.tradition.hurra` | In the parade, children shout hurra and wave small flags. | Same page, read 2026-12-09: children shout "Hurra!" and carry hand-held flags. |
| `norway.all-done` | You visited every landmark in our Norwegian village! | Completion line for our app. No fact. |

## Italian and Sicilian village (PANT-1824)

Read 2026-12-10. Every spoken fact in the Italian and Sicilian village (`content/lines/italy.json`) is listed below. **A person from Italian / Sicilian culture has not reviewed these lines yet**; do not treat that cultural review as done. Traditions are described plainly and respectfully. All illustrations (flag, landmarks, traditions, swallow guide) are original shapes drawn in code.

| Line | What the child hears | Checked against |
|---|---|---|
| `italy.arrive` | Ciao! Welcome to Italy and the island of Sicily! Here is the flag and warm pizza. | Greeting "Ciao" (informal hello in Italian); Italian tricolore flag (three equal vertical pales of green, white, and red): [Wikipedia: Flag of Italy](https://en.wikipedia.org/wiki/Flag_of_Italy), read 2026-12-10. |
| `italy.food` | Pizza Margherita comes from Naples, with red tomatoes, white mozzarella cheese, and green basil. | [Wikipedia: Pizza Margherita](https://en.wikipedia.org/wiki/Pizza_Margherita), read 2026-12-10 (Neapolitan pizza topped with tomatoes, mozzarella, and basil, evoking the colors of the Italian flag). |
| `italy.landmark.colosseum` | This is the Colosseum in Rome, a giant round stone arena built nearly two thousand years ago. | [UNESCO World Heritage Centre: Historic Centre of Rome](https://whc.unesco.org/en/list/91/) and [Wikipedia: Colosseum](https://en.wikipedia.org/wiki/Colosseum), read 2026-12-10 (elliptical amphitheatre in Rome, completed in 80 AD). |
| `italy.landmark.venice` | In Venice, narrow boats called gondolas glide along water canals instead of roads. | [UNESCO World Heritage Centre: Venice and its Lagoon](https://whc.unesco.org/en/list/394/) and [Wikipedia: Gondola](https://en.wikipedia.org/wiki/Gondola), read 2026-12-10 (traditional flat-bottomed Venetian rowing boat used on the city's canals). |
| `italy.landmark.pisa` | This is the Leaning Tower of Pisa, a white marble bell tower that tilts to one side. | [UNESCO World Heritage Centre: Piazza del Duomo, Pisa](https://whc.unesco.org/en/list/395/) and [Wikipedia: Leaning Tower of Pisa](https://en.wikipedia.org/wiki/Leaning_Tower_of_Pisa), read 2026-12-10 (freestanding bell tower known for its tilt). |
| `italy.landmark.etna` | On the island of Sicily rises Mount Etna, one of the tallest active volcanoes in Europe. | [UNESCO World Heritage Centre: Mount Etna](https://whc.unesco.org/en/list/1427/), read 2026-12-10 (active stratovolcano on the east coast of Sicily, Italy). |
| `italy.landmark.agrigento` | In Agrigento on Sicily, ancient stone temples still stand on a sunny ridge by the sea. | [UNESCO World Heritage Centre: Archaeological Area of Agrigento](https://whc.unesco.org/en/list/831/), read 2026-12-10 (Valley of the Temples on a ridge in Agrigento, Sicily). |
| `italy.tradition.passeggiata` | In the evening, families stroll together through the town square for a walk called the passeggiata. | [Wikipedia: Passeggiata](https://en.wikipedia.org/wiki/Passeggiata), read 2026-12-10 (traditional Italian evening stroll through the town centre or piazza). |
| `italy.tradition.carretto` | In Sicily, artists paint wooden carts called carretti in bright colors with flowers and stories. | [Wikipedia: Sicilian cart](https://en.wikipedia.org/wiki/Sicilian_cart), read 2026-12-10 (ornate, colorfully painted horse-drawn wooden cart traditional to Sicily). |
| `italy.tradition.befana` | In January, many Italian families celebrate Epiphany with La Befana, a friendly folk figure who leaves sweets. | [Wikipedia: Befana](https://en.wikipedia.org/wiki/Befana), read 2026-12-10 (Italian folklore figure who delivers sweets to children on Epiphany Eve, January 5–6). |
| `italy.all-done` | Grazie! You explored every landmark in Italy and Sicily! | "Grazie" (thank you in Italian); completion line for our app. |

## Finnish village (PANT-1825)

Read 2026-12-10. Every spoken fact in the Finnish village (`content/lines/finland.json`) is listed below. **A person from Finland has not reviewed these lines yet**; do not treat that cultural review as done. Religious practice is described plainly ("People come here in the summer."). Art (flag, landmarks, traditions, lake bird) is original shapes drawn in code, not copied pictures. Sources are UNESCO and thisisFINLAND, published by Finland's Ministry for Foreign Affairs.

| Line | What the child hears | Checked against |
|---|---|---|
| `finland.arrive` | Welcome to Finland! Here is the flag, blue like the lakes and white like the snow, and a Karelian pasty. | Flag: blue cross on white; Zacharias Topelius called the colours "the blue of our lakes and the white snow of our winters": [thisisFINLAND: The Finnish flag](https://finland.fi/facts-stats-and-info/the-finnish-flag/), read 2026-12-10. Karelian pasty: see `finland.food`. |
| `finland.food` | A Karelian pasty is a small rye pie filled with rice. People eat them all over Finland. | [thisisFINLAND: Rolling out pies, rye bread and other essential eastern Finnish recipes](https://finland.fi/life-society/rolling-out-pies-rye-bread-and-other-essential-eastern-finnish-recipes/), read 2026-12-10: "The Karelian pasty, a small, thin-crusted pie filled with rice, is available in every grocery store across the nation." |
| `finland.landmark.suomenlinna` | Suomenlinna is a sea fortress on islands by Helsinki's harbour. People live there now. | [UNESCO: Fortress of Suomenlinna](https://whc.unesco.org/en/list/583/), read 2026-12-10: sea fortress on islands at the entrance of Helsinki's harbour; a district of Helsinki with inhabitants. |
| `finland.landmark.church` | Petäjävesi Old Church is a wooden church in central Finland, built of logs. People come here in the summer. | [UNESCO: Petäjävesi Old Church](https://whc.unesco.org/en/list/584/), read 2026-12-10: Lutheran country church in central Finland, built of logs 1763–1765; used only in the summer. |
| `finland.landmark.saimaa` | Lake Saimaa is a huge maze of lakes in eastern Finland. | Same thisisFINLAND recipes page, read 2026-12-10: "Lake Saimaa is an extensive, magnificent labyrinth of interconnected lakes, bays and islands" in eastern Finland. |
| `finland.landmark.sauna` | A sauna is a warm wooden room. People in Finland wash there and sit in the steam. | [UNESCO: Sauna culture in Finland](https://ich.unesco.org/en/RL/sauna-culture-in-finland-01596), read 2026-12-10: sauna culture involves washing; steam (löyly) from water on heated stones; in homes or public places. |
| `finland.landmark.cottage` | Many people in Finland have a cottage by the water, where they swim and go to the sauna. | [thisisFINLAND: Enjoying Midsummer the Finnish way](https://finland.fi/life-society/enjoying-midsummer-the-finnish-way/), read 2026-12-10: "Many Finns spend Midsummer at a waterside cottage where they can swim, relax and visit the sauna." |
| `finland.tradition.juhannus` | At Juhannus, midsummer, people light a bonfire by the water. | Same page, read 2026-12-10: Finnish name Juhannus; bonfires are an age-old Midsummer Eve ritual that continues today. |
| `finland.tradition.loyly` | In the sauna, people pour water on hot stones to make steam, called loyly. | UNESCO sauna page, read 2026-12-10: "löyly, the spirit or steam released by casting water onto a stack of heated stones." Spoken as "loyly" so a child can hear it. |
| `finland.tradition.homes` | Saunas are in many Finnish homes, not only at the cottage. | UNESCO sauna page, read 2026-12-10: sauna culture "can take place in homes or public places"; "With 3.3 million saunas in a country of 5.5 million inhabitants." |
| `finland.all-done` | You visited every landmark in our Finnish village! | Completion line for our app. No fact. |

## Chinese village (PANT-1821)

Read 2026-12-10. Every spoken fact in the Chinese village (`content/lines/china.json`) is listed below. **A person from China has not reviewed these lines yet**; do not treat that cultural review as done. Religious practice is described plainly ("Emperors came here to pray..."). Art (flag, landmarks, customs, magpie) is original shapes drawn in code, not copied pictures. The spoken lines do not describe the flag.

| Line | What the child hears | Checked against |
|---|---|---|
| `china.arrive` | Welcome to China! Here is the flag, and a bowl of rice. | Our own welcome. Rice as a food the canal carried: [UNESCO: The Grand Canal](https://whc.unesco.org/en/list/1443/), read 2026-12-10: "supplying rice to feed the population". |
| `china.food` | Boats on the Grand Canal carried rice so people could eat. | Same page, read 2026-12-10: transporting grain and supplying rice to feed the population. |
| `china.landmark.great-wall` | The Great Wall is a long wall in northern China, built long ago to guard the land. | [UNESCO: The Great Wall](https://whc.unesco.org/en/list/438/), read 2026-12-10: continuously built on the northern border as a military defence, 3rd century BC to the 17th century. Chinese description on the same page. |
| `china.landmark.forbidden-city` | The Forbidden City is a huge palace in Beijing. Emperors lived here for hundreds of years. | [UNESCO: Imperial Palaces of the Ming and Qing Dynasties](https://whc.unesco.org/en/list/439/), read 2026-12-10: the Forbidden City in Beijing, seat of supreme power for over five centuries (1416-1911). |
| `china.landmark.suzhou-garden` | In Suzhou, gardens tuck hills, ponds and plants into a small home. | [UNESCO: Classical Gardens of Suzhou](https://whc.unesco.org/en/list/813/), read 2026-12-10: classical garden design recreates natural landscapes in miniature; limited to the space within a single residence, with water, stones and plants. |
| `china.landmark.temple-of-heaven` | The Temple of Heaven is in Beijing. Emperors came here to pray for a good harvest. | [UNESCO: Temple of Heaven](https://whc.unesco.org/en/list/881/), read 2026-12-10: in Beijing; Ming and Qing emperors offered sacrifice to heaven and prayed for bumper harvests. |
| `china.landmark.grand-canal` | The Grand Canal is a long waterway from Beijing to the south. Boats still use it. | [UNESCO: The Grand Canal](https://whc.unesco.org/en/list/1443/), read 2026-12-10: from Beijing in the north to Zhejiang in the south; still in use as a major means of communication. |
| `china.tradition.harvest` | At the Temple of Heaven, an emperor prayed to heaven for a good harvest. | Same Temple of Heaven page, read 2026-12-10. |
| `china.tradition.rice` | Rice travelled on the Grand Canal to feed people far from the fields. | Same Grand Canal page, read 2026-12-10: supplying rice to feed the population. |
| `china.tradition.home-garden` | A Suzhou garden sits inside a home, a tiny world of water, stones and plants. | Same Suzhou gardens page, read 2026-12-10: a microcosm of the natural world inside a residence, with water, stones and plants. |
| `china.all-done` | You explored every landmark in our Chinese village! | Completion line for our app. No fact. |

## Japanese village (PANT-1820)

Read 2026-12-14. Every spoken fact in the Japanese village (`content/lines/japan.json`) is listed below. **A person from Japan has not reviewed these lines yet**; do not treat that cultural review as done. Religious practice is described plainly and respectfully ("People come here to pause and give thanks."). Art (flag, landmarks, customs, bush warbler guide) is original shapes drawn in code, not copied pictures.

| Line | What the child hears | Checked against |
|---|---|---|
| `japan.arrive` | Konnichiwa! Welcome to Japan! Here is the flag, and a warm rice ball. | Greeting "Konnichiwa" (daytime hello in Japanese); Japanese flag (red sun disc on white): [Japan National Tourism Organization (JNTO)](https://www.japan.travel/en/guide/basic-information/), read 2026-12-14. |
| `japan.food` | Onigiri is a rice ball shaped by hand, often wrapped in crisp seaweed. | [Japan National Tourism Organization (JNTO): Japanese Food](https://www.japan.travel/en/guide/japanese-food/), read 2026-12-14 (onigiri are hand-formed rice balls commonly wrapped in nori seaweed). |
| `japan.landmark.garden` | A Japanese garden in Kyoto uses stones, water, and trees to make a quiet place. | [UNESCO: Historic Monuments of Ancient Kyoto](https://whc.unesco.org/en/list/688/), read 2026-12-14 (Kyoto's historic gardens compose stones, water, and vegetation into tranquil landscapes). |
| `japan.landmark.shrine` | A Shinto shrine has a red torii gate. People come here to pause and give thanks. | [JNTO: Shrines and Temples](https://www.japan.travel/en/guide/shrines-and-temples/), read 2026-12-14 (Shinto shrines are marked by torii gates and are places where people visit to pray and offer gratitude). |
| `japan.landmark.onsen` | An onsen is a natural hot spring bath from volcanic hills, like Hakone and Beppu. | [JNTO: Onsen Guide](https://www.japan.travel/en/guide/onsen/), read 2026-12-14 (onsen are geothermally heated natural hot springs found across volcanic regions including Hakone and Beppu). |
| `japan.landmark.historic-house` | In Shirakawa-go, old wooden farmhouses have steep thatched roofs to shed heavy winter snow. | [UNESCO: Historic Villages of Shirakawa-go and Gokayama](https://whc.unesco.org/en/list/734/), read 2026-12-14 (gassho-zukuri wooden farmhouses with steep thatched roofs designed to withstand heavy snowfall). |
| `japan.landmark.tokyo-tower` | Tokyo Tower is a tall red and white lattice tower standing in the heart of Tokyo. | [Tokyo Tower Official Site](https://www.tokyotower.co.jp/en/), read 2026-12-14 (communications and observation lattice tower painted international orange/red and white in Minato, Tokyo). |
| `japan.tradition.greetings` | In Japan, people often bow gently and say Konnichiwa to greet each other. | [JNTO: Etiquette in Japan](https://www.japan.travel/en/plan/manners/), read 2026-12-14 (bowing is the customary greeting alongside spoken greetings such as Konnichiwa). |
| `japan.tradition.shoes-off` | People take off their shoes at the doorway, called a genkan, to keep homes clean. | [JNTO: Etiquette in Japan](https://www.japan.travel/en/plan/manners/), read 2026-12-14 (shoes are removed at the sunken entryway, genkan, before stepping into indoor living spaces). |
| `japan.tradition.festivals` | In spring, families gather under blooming cherry trees for hanami, watching the pink petals fall. | [JNTO: Cherry Blossoms (Sakura)](https://www.japan.travel/en/see-and-do/cherry-blossom-viewing/), read 2026-12-14 (hanami is the spring custom of gathering beneath blooming cherry trees). |
| `japan.all-done` | Arigato! You explored every landmark in our Japanese village! | "Arigato" (thank you in Japanese); completion line for our app. |

## Korean village (PANT-1822)

Read 2026-12-14. Every spoken fact in the Korean village (`content/lines/korea.json`) is listed below. **A person from Korea has not reviewed these lines yet**; do not treat that cultural review as done. Religious practice is described plainly ("People come here to pray..."). Art (flag, landmarks, customs, red-crowned crane) is original shapes drawn in code, not copied pictures. The spoken lines do not describe the flag.

| Line | What the child hears | Checked against |
|---|---|---|
| `korea.arrive` | Welcome to Korea! Here is the flag, and a bowl of kimchi. | Our own welcome. Kimchi as a shared Korean food: [UNESCO: Kimjang, making and sharing kimchi in the Republic of Korea](https://ich.unesco.org/en/RL/kimjang-making-and-sharing-kimchi-in-the-republic-of-korea-00881), read 2026-12-14. |
| `korea.food` | Kimchi is spiced vegetables that Korean families make together and share at meals. | Same UNESCO Kimjang page, read 2026-12-14: preparing and preserving spiced vegetables collectively across families and communities to share at meals. |
| `korea.landmark.gyeongbokgung` | Gyeongbokgung is a grand palace in Seoul, with a big wooden hall and stone courtyard. | [Korea Heritage Service: Gyeongbokgung Palace](https://english.cha.go.kr/chaen/search/selectGeneralSearchDetail.do?sCcebKdcd=13&ccebAsno=01170000&sCcebCtcd=11), read 2026-12-14: main royal palace of the Joseon dynasty in Seoul, centered on Geunjeongjeon wooden throne hall and its stone courtyard. |
| `korea.landmark.hanok-village` | A hanok is a traditional Korean home with a curved tile roof and a warm heated floor. | [UNESCO: Historic Villages of Korea: Hahoe and Yangdong](https://whc.unesco.org/en/list/1324/), read 2026-12-14: traditional Korean hanok timber-framed houses with tiled roofs and underfloor heating. |
| `korea.landmark.bulguksa` | Bulguksa is a mountain temple in Gyeongju. People come here to pray and enjoy the quiet. | [UNESCO: Seokguram Grotto and Bulguksa Temple](https://whc.unesco.org/en/list/736/), read 2026-12-14: Buddhist temple on Mount Tohamsan in Gyeongju, built in the 8th century. |
| `korea.landmark.hwaseong` | Hwaseong Fortress is a long stone wall with arched gates built around Suwon. | [UNESCO: Hwaseong Fortress](https://whc.unesco.org/en/list/817/), read 2026-12-14: late 18th-century stone fortification wall with four main gates surrounding Suwon. |
| `korea.landmark.jeju` | Jeju is an island south of Korea, with a tall volcano and blue sea all around. | [UNESCO: Jeju Volcanic Island and Lava Tubes](https://whc.unesco.org/en/list/1264/), read 2026-12-14: volcanic island off the southern coast of Korea centered on Mount Hallasan. |
| `korea.tradition.ondol` | In many Korean homes, warm air under the floor keeps rooms cozy in winter. | [Korea Heritage Service: Ondol Culture](https://english.cha.go.kr/), read 2026-12-14: traditional Korean underfloor heating (National Intangible Cultural Heritage) channeling warm air beneath the floor. |
| `korea.tradition.hangul` | Hangul is the Korean alphabet. King Sejong helped make it so everyone could learn to read. | [UNESCO Memory of the World: Hunminjeongeum Manuscript](https://www.unesco.org/en/memory-world/hunminjeongeum-manuscript), read 2026-12-14: created under King Sejong in the 15th century so all people could easily learn to read and write. |
| `korea.tradition.chuseok` | At Chuseok, families gather in autumn to give thanks for the harvest and share sweet rice cakes. | [National Folk Museum of Korea: Chuseok](https://folkency.nfm.go.kr/en/topic/detail/4134), read 2026-12-14: autumn harvest holiday where families gather, give thanks for the harvest, and make and share songpyeon (rice cakes). |
| `korea.all-done` | You explored every landmark in our Korean village! | Completion line for our app. No fact. |

## Sentences and spelling bee words (PANT-1672)

Written 2026-12-03. The sentence builder's sentences (`content/words/sentences.json`), the spelling bee's sentence for each word (`letters.bee.say.<word>` in `content/lines/letters.json`) and the card words (love, joy, hi) are our own writing. The bee's sight words (`content/words/bee.json`) are common words from the Dolch lists above. The card fronts' holiday icons (fir tree, menorah, kinara) are the original art already used for those holidays (`docs/art/`); they show no religious text.


## Sticker book play pages: holiday stickers (sticker-playscape)

Written 2026-12-18. The free-play stickers (`content/stickers.json`) include holiday things. Each has a spoken name only (`content/lines/stickers.json`, `stickers.name.<id>`): no sticker says a fact. Every picture and name is checked here against sources the worlds above already use (read 2026-11-29). All pictures are original painted felt shapes made with `tools/stickers/` (no photos or traced art), and each was looked at full size before it shipped.

| Sticker (id) | What it shows, and its spoken name | Checked against |
|---|---|---|
| `hanukkah-menorah` | A menorah with nine lights: eight in a row and the shamash raised apart. "A menorah." | Hanukkah world above: [Chabad: How to Celebrate Chanukah](https://www.chabad.org/holidays/chanukah/article_cdo/aid/102911/jewish/How-to-Celebrate-Chanukah.htm) (eight candles and the shamash). |
| `hanukkah-dreidel` | A spinning top with plain sides. No letters are drawn, so there are no wrong or garbled Hebrew letters (the first take had letter-like marks and was redrawn). "A dreidel." | [My Jewish Learning: How to Play Dreidel](https://www.myjewishlearning.com/article/how-to-play-dreidel/). |
| `hanukkah-latkes`, `hanukkah-sufganiyah`, `hanukkah-oil-jug` | Potato latkes with applesauce; a jelly doughnut; a small clay oil jug. "Latkes.", "A jelly doughnut.", "A little oil jug." | [Chabad: How to Celebrate Chanukah](https://www.chabad.org/holidays/chanukah/article_cdo/aid/102911/jewish/How-to-Celebrate-Chanukah.htm) (the oil that lasted eight days; foods fried in oil), [The Nosher: Why do we eat latkes on Hanukkah?](https://www.myjewishlearning.com/the-nosher/why-do-we-eat-latkes-on-hanukkah/). |
| `hanukkah-gelt` | A bag of chocolate coins in plain gold foil, with no writing. "Gelt." | [Chabad: How to Celebrate Chanukah](https://www.chabad.org/holidays/chanukah/article_cdo/aid/102911/jewish/How-to-Celebrate-Chanukah.htm) (gelt). |
| `hanukkah-candle` | One blue-and-white candle. "A candle." | A plain candle; no claim is made. Kept apart from Christmas stickers on its own place tab. |
| `kwanzaa-kinara` | A kinara with exactly seven candles: three red on the left, the black one in the middle, three green on the right (the first take had five candles and was redrawn). "A kinara." | [Official Kwanzaa Website: The Celebration](https://officialkwanzaawebsite.org/the-celebration.html) (black in the center, three red on the left, three green on the right). |
| `kwanzaa-mazao`, `kwanzaa-muhindi`, `kwanzaa-mkeka`, `kwanzaa-unity-cup` | A basket of crops; two ears of corn; a woven mat; a carved wooden cup. "Mazao, the harvest.", "Ears of corn.", "A mkeka mat.", "The unity cup." | [Official Kwanzaa Website: The Symbols](https://officialkwanzaawebsite.org/the-symbols.html) (mazao, muhindi, mkeka, kikombe cha umoja). |
| `kwanzaa-zawadi` | A picture book tied with a red, black and green ribbon. "Zawadi, a gift." | [Official Kwanzaa Website: The Symbols](https://officialkwanzaawebsite.org/the-symbols.html) (zawadi, gifts: "symbolic of the labor and love of parents and the commitments made and kept by the children"; read 2026-12-18). The book is our choice of gift; the site does not name one. |
| `kwanzaa-bendera` | A flag with three equal stripes: red on top, black in the middle, green at the bottom. "A bendera flag." | [Official Kwanzaa Website: The Symbols](https://officialkwanzaawebsite.org/the-symbols.html) (bendera: "black for the people, red for their struggle, and green for the future"; read 2026-12-18); [Wikipedia: Pan-African flag](https://en.wikipedia.org/wiki/Pan-African_flag) (horizontal red, black, green from the top). |
| `xmas-tree`, `xmas-star`, `xmas-ornaments` | A decorated evergreen with a star on top; a gold star; three baubles. | [Wikipedia: Christmas tree](https://en.wikipedia.org/wiki/Christmas_tree) (evergreen; ornaments; a star or angel on top). |
| `xmas-present`, `xmas-stocking`, `xmas-wreath`, `xmas-candy-cane`, `xmas-gingerbread`, `xmas-sleigh`, `xmas-reindeer`, `xmas-snowman`, `xmas-mitten` | Common Christmas and winter things. Each name is only the thing's name ("A stocking.", "A reindeer."...). | [Wikipedia: Christmas](https://en.wikipedia.org/wiki/Christmas) (gift giving, decorations); [History.com: History of Christmas](https://www.history.com/topics/christmas/history-of-christmas). Snowmen and mittens are winter things, not only Christmas ones; no line says otherwise. |

Choices we made on purpose:

- **Each holiday keeps its own stickers.** They sit on their own place tabs in the tray. Children may put any sticker next to any other on a play page, as they would with paper stickers, but the app never makes a holiday scene that mixes them.
- **No writing on any sticker**, so no script (Hebrew letters, words on gelt, labels) can be drawn wrong.
- **Swahili names** (mazao, mkeka, zawadi, bendera, kinara) use the browser voice until recorded voices arrive, so pronunciation is approximate. A Swahili speaker should check them, as for the Kwanzaa world above.

## Story props and the Dress-up House room (painted placeholders)

Written 2026-12-19. These pictures replace stand-ins that were drawn in code: the story props on the home map and in the Dress-up House (the soup story's wash tub, pot and soup, the turnips and basket, the shell story's sand mounds, crab and shells, the button story's button, vest, boots, mirror and sewing basket), the three errand keepsakes in the sticker book, and the Dress-up House room itself (a flat Pillow drawing until now). They show everyday things and state no facts, so there is nothing to check against a source.

- **Made at build time, never in the app.** Gemini 3 Pro Image painted them from written prompts and the game's own painted art as style references. A person picked each take full size and reviews every picture before merge (the kids-safety rule for generative art). Nothing is generated while a child plays.
- **Where each came from.** Story props: the prompts and generation records are in `art/story/` (`common.txt`, `sheet-<id>.prompt.txt`, each kept sheet's `.meta.json`), which frame came from which cell is in `art/story/picks.json`, and `tools/lantern/story/` holds the tools (see its README). The room: `art/places/dress-up-house.prompt.txt` and its `.meta.json`; the record for each shipped file is in `public/assets/lantern/manifest.json`.
- **Original designs only.** No characters, brands or logos, and no writing. The room passed the originality check (`tools/lantern/places/check.py`).
- **The code drawings stay** as the fallback when a painting has not loaded.

## Reading path: phonics order, pure sounds and decodable text (reading-path)

Written 2026-12-19. The reading path (`src/core/activities/letters/readingPath.ts`, `.pHive/epics/reading-path/`) puts the Reading Cabin's phonics units in one line of stones: Sounds, Blend, Words, Sentences and tiny Stories, unit by unit. It builds on the units in `phonemeLadder.ts` (docs/plan/phonics-core.md).

| Fact | Source | Notes |
| :--- | :--- | :--- |
| The teaching order of the sounds: s a t p, then i n m d, g o c k, ck e u r, h b f ff l ll ss (Phase 2), then j v w x, y z zz qu, and ch sh th ng (Phase 3), with ai ee oa oo and others later | Department for Education and Skills (England), *Letters and Sounds: Principles and Practice of High Quality Phonics* (2007), Phase 2 and Phase 3 | Our units 1–7 follow these sets, regrouped: u1 s a t p i n, u2 m d g o, u3 c k ck e, u4 u r h b, u5 f l ff ll ss, u6 j v w x y z qu, u7 sh ch th ng wh. `wh` is taught early here, as many US programmes do; Letters and Sounds puts it in Phase 5. |
| The tricky words: the, to, I, no, go, into (end of Phase 2), and he, she, we, me, be, was, you, they, all, are, my, her (Phase 3) | *Letters and Sounds* (2007), Phases 2 and 3 | The path's Words stones teach them at the same points (design proposal P1): u5 the to I no go into, u6 he we me be, u7 she was you they all are. `she` waits for u7, where `sh` is taught (our u6 has no `sh`). `my` and `her` wait until `y` as /igh/ and `er` are taught. |
| Pure sounds: say /t/ as a short puff, not "tuh", so that blended sounds make the word | Department for Education (England), *The reading framework* (2021, updated 2023), the section on teaching phonics | This is why the stop clips are being re-recorded (`docs/plan/phonics-voiceover-script.md`). `tests/unit/pureSounds.test.ts` stops any new "uh" line. |
| Systematic synthetic phonics, with blending from the first sounds, as the first way to teach early reading | Jim Rose, *Independent Review of the Teaching of Early Reading* (DfES, 2006) | This is why the stages come round with every unit: words, sentences and stories are read with the sounds as soon as they are taught. |
| Texts a beginner reads should be decodable: made only of the letter-sound pairs already taught, plus the tricky words already taught | *The reading framework* (2023), the section on decodable books | The path's Blend and Words stones are checked word by word (`tests/unit/pathWords.test.ts`); Sentences and Stories will be checked the same way (design section 3). |
| Systematic phonics teaching helps children learn to read, more than teaching that is not systematic, for kindergarten and first grade | National Reading Panel (US), *Teaching Children to Read* (NICHD, 2000), chapter 2 | Supports the step-by-step path with mastery checks. |

### Notes

- The words, sentences and stories on the path are our own writing (proposal P2). Lists of letter-sound pairs and tricky words are teaching facts, not creative works.
- Adjacent consonants (spin, ant, drum) come in Phase 4 of *Letters and Sounds*, after the Phase 3 sounds. The path keeps them for u8, the blends unit.
- The stars per stone are our own design (a "gentle mastery check"). Two stars mean each sound was found right on the first try in two different sittings, the first time it was asked that sitting (until 1.1.2: twice ever, which random tapping reached); three stars add the ladder's mastery rule of 3 first-try hits over 2 or more sittings.
