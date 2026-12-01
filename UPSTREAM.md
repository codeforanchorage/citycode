# Upstream

The `game/` folder is a copy of micropolisJS, taken without its git history.

| | |
|---|---|
| Repository | https://github.com/graememcc/micropolisJS |
| Branch | `main` |
| Commit | `f13a1624d111d235e804bd80f48ba7c9f66a8e0f` |
| Commit date | 2025-07-13 |
| Commit subject | Ensure Microplis Public Name License link works on Github pages |
| Copied on | 2026-11-27 |
| Author | Graeme McCutcheon |
| Licence | GPLv3 with additional terms (`game/LICENSE`, `game/COPYING`) plus the Micropolis Public Name License (`game/MicropolisPublicNameLicense.md`) |

The first commit that adds `game/` to this repository is the unmodified upstream tree at that commit. Every later change to a file under `game/` is ours and shows in `git log -- game/`.

## What we have changed

Each of these files carries a "Modified for CityCode" line at the top saying what changed. (Lines dated November 2026 were written when the game was called Plat & Ballot.)

| File | Change |
|---|---|
| `src/baseTool.js` | Every tool asks for a permit before it changes the map |
| `src/buildingTool.js` | When the ground is not clear, notes the tiles a building would cover, so that the permit check can still answer |
| `src/worldEffects.js` | Can list the tiles a tool is about to write |
| `src/gameTools.js` | Each tool's permit request. The tools that zone homes, shops and industry are gone: the player paints districts instead (`src/districtTool.js`), and the town's planner zones lots itself |
| `src/bulldozerTool.js` | A click on any part of a building knocks it down |
| `src/zoneUtils.js` | The engine asks for a permit before a zone grows |
| `src/residential.js` | The engine asks for a permit before it builds a house, and treats a block as full of houses once it has as many as its lot size allows |
| `src/game.js` | A game belongs to a town; a new game opens with the town building itself, tools locked; the Zones view and the panel of refusals; the ordinance cards, their window and their tools; the comparison of towns; the Ghosts view; the district tools; the town's planner carries on after the opening; the town's goals, the Goals panel and the end report at the deadline |
| `src/budget.js` | A temporary tax from an ordinance card is collected alongside the town's own, into a fund kept apart; counts the yearly tax collections; a town's roads can cost more to keep up |
| `src/valves.js` | A temporary tax from an ordinance card weighs on demand like the town's own tax |
| `src/simulation.js` | Can be stepped one phase at a time and asked for demand; the census is given the budget (see below); a loaded game knows its population at once |
| `package.json`, `package-lock.json` | Added the `check`, `compare`, `build:no-extras` and `preview` scripts; `build` checks the site it has built; the minifier webpack already used is named as a dependency so that it can be configured |
| `src/splashScreen.js` | The game starts in a town the player picks from a list, on that town's map, with its goals; the N key hides any extra towns; "Try this town again" comes back with the town picked |
| `src/mapGenerator.js` | A town can shape its terrain: water, land and woods painted over what the generator made |
| `webpack.config.js` | Extra towns and cards, kept in folders named `extra` that are not in the repository, are built in only where those folders exist, and the `CITYCODE_EXTRAS=0` build flag and `--env extras=0` leave them out even then; file names in the built site are lowercase (`license.txt`, `copying.txt`); a `.nojekyll` file is written; the name licence is copied into the site; the build id comes from the commit being built, and a copy with no git history still builds |
| `src/random.ts` | The random source can be seeded |
| `src/text.js` | Permit messages and ordinance tool messages; the welcome message names our game; the line that opens the player's turn; how a goal stands, in a line |
| `src/storage.js` | Saved games use our own storage key, and a game saved under the key used before the rename still loads; a browser that refuses storage, or a save that cannot be read, no longer stops the game |
| `index.html`, `css/style.css` | Our title, the toy notice, the status line, the ordinance cards window and the ordinance tool buttons, the town picker and its introduction, the comparison window; the district tools in place of the zone tools; the Ghosts switch and count; the Goals panel, the town's goals on the picker, and the end report; the permit panel's buttons come first so that they stay put; the news banner is one colour for all news; the notices shown on a small screen and on a touchscreen are reworded; the share button and the name form are removed; the text font is no longer fetched from Google Fonts, and falls back to the reader's own sans-serif |
| `about.html`, `name_license.html` | Page description and icon; a note that this is a modified version, and what it adds; the appeals for donations and the social media link are taken out |
| `test/bounds.ts` | Two tests skipped, which fail in micropolisJS as it stands |
| `jest.config.js` | Renamed to `jest.config.cjs`, unchanged inside, so that `npm test` runs |

Files we added are listed in `README.md`.

## Upstream problems we have fixed

- `src/simulation.js` read an undefined variable `budget` when it took a census. In a browser that resolved to the page element with that id, so the game ran, but it failed outside a browser. It now passes the simulation's own budget.

## Upstream problems we have left alone

- `src/inputStatus.js` removes every jQuery `mousedown` handler from the map when the mouse leaves it, not only its own. Our own listener is bound without jQuery for that reason.
- Two tests in `test/bounds.ts` fail upstream: they look for asserts that `src/bounds.ts` has commented out. We skip them, so that `npm test` can gate the published site.
- `src/nagWindow.js` is removed, with the window that asked for donations after half an hour of play. The authors are still credited in the footer of every page.
- `npm run lint` needs tslint, which is not in `package.json`.

To compare with upstream later:

```
git clone https://github.com/graememcc/micropolisJS.git upstream-check
cd upstream-check
git checkout f13a1624d111d235e804bd80f48ba7c9f66a8e0f
```

See `LICENSE-NOTES.md` for what the licences require of us.
