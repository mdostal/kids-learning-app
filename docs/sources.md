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
