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
