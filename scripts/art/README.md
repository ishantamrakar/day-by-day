# The garden's art

The glass plants (`art/flora/`) and creatures (`art/life/`) are modelled in three.js and baked to WebP. The app never
loads anything in here. Rebuilding with no changes gives the shipped files byte for byte (checked 2026-12-26 on an M3;
another GPU may differ by a hair), so a change in `git status` after a bake is a change you made.

    node scripts/art/flora/bake.mjs        # every plant and manifest.json, about 50 s
    node scripts/art/life/bake.mjs         # every creature and creatures.json, about 100 s
    node scripts/art/life/bake.mjs fox     # just one; for plants: --only=dawnpane,seed

`--out=folder` bakes somewhere else, to compare first. A plant bake without `--only` empties `sprites/` before writing.
Needs a GPU, the repo's Playwright, and `python3` with Pillow and numpy. three.js is in `vendor/` (MIT) so that a new
version can't change the art. Shapes are seeded: the same every time.

## Plants

- `species.js`: how each grows, for sizes 0, 1, 2 (small, shrub, tree). `geom.js`: panes, stems, berries, bells.
  `render.js`: light and glass, lit from the upper left.
- One neutral grey set, coloured in the app (`js/ui/garden/tint.js`). If the glass or light changes, run `flora/fit.mjs`
  and copy its two curves there.
- `node scripts/art/flora/preview.mjs "sp=dawnpane&z=2&px=6&col=fb5607" out.png` draws one large.
- `CLEAR` in `species.js`: how clear each plant's panes are, 0 to 1.
- `frames.json` pins each plant's crop, foot and perches, so restyling the glass never moves one in the app. Shape
  changed on purpose? Delete its keys there.
- Wilting and withered plants are their own bakes. A lost one is an outline drawn from the healthy one.
- `<species>-0@focus`, `seed@focus` and `seedling@focus` are the same plants, denser, for being drawn large.
- Braidstem's `mask` marks where its second area's colour goes; `glow` (Lanternbell, seed) is drawn over the plant.
- **A new species:** a function in `species.js`, its name in `SPECIES`, a value in `CLEAR`; then its rules in
  `js/core/garden.js` and words in `js/ui/garden/plot-words.js`.

## Creatures

- `creatures3d.js`: each has `px` (size), `clips` (frames and speed) and `build(pose, K)`. `sculpt.js` makes the shapes.
- **A new visitor:** add it to `CREATURES`, bake it, then give it an entry in `js/ui/garden/visitors.js` (when it comes,
  how often, what it does).
- **Turning round** needs a clip of its own: `round` for one on its feet, `about` for one on a branch. Each goes from the
  side view to straight at you, and the app plays it back mirrored, so nobody is ever flipped. End it exactly face on.
  Without one, a creature banks as fliers do, thin for a moment.
