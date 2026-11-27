# Plat & Ballot

A browser city game about zoning. The town builds itself for a while, then you pick up the tools and find out what the zoning code will not let you build.

**A toy, not a forecast.** Every town is made up. Nothing here predicts anything about a real place.

Plat & Ballot is a modified version of [micropolisJS](https://github.com/graememcc/micropolisJS) by Graeme McCutcheon, a JavaScript port of the open-source city simulator Micropolis. It keeps that game's engine, tools and tile art, and adds zoning districts, a permit check and (later) ordinance cards.

![Mill Lakes in 1920, after building itself for twenty years: a street grid of houses, shops and towers between two lakes, with the status line reading "YOUR TURN".](docs/screenshot.jpg)

## Where it stands

Working now, in one town (Mill Lakes):

- A new game opens with the town building itself for 20 game years, in about a minute, while the tools are locked. A year counter and a line of news show what is happening. A town planner lays streets and zones lots as demand appears, and the engine fills them in. Then the tools unlock.
- The same town with the same rules always builds the same way, tile for tile.
- A Zones view tints the map by district, with a key that says what each district is zoned for.
- A permit panel counts the player's permits: approved, denied, and the denials by reason. It also counts the lots where the town's own builders were refused. The counts are saved with the game.
- Every lot belongs to a district with rules. The districts are data, in `game/data/towns/mill.json`.
- Every build goes through one permit check. A refusal names the rule in a plain sentence, for example: `PERMIT DENIED. This lot is zoned for houses only. You asked for apartments.` It also names the ordinance card that would change the rule, if there is one.
- The town's own growth obeys the same check, so house lots stay houses.
- An Apartments tool, so that a player can ask for more than the zoning allows.

Not built yet: playable ordinance cards, the other five towns, and the comparison view. `CLAUDE.md` is the full brief.

![The Zones view: the map tinted by district, with the key and the permit counts in a panel on the right.](docs/zones.jpg)

## Run it

You need Node.js and npm. It was last built and tested with Node.js 24.

```
cd game
npm ci
npm run dev        # then open http://localhost:8080/
```

Other commands, all run from `game/`:

| Command | What it does |
|---|---|
| `npm run build` | Writes the finished static site to `game/dist/` |
| `npm test` | Runs the unit tests, including the permit rules for Mill Lakes. Two tests in `test/bounds.ts` fail; they come from micropolisJS and fail there too |
| `npm run check` | Runs the real engine with no browser: checks that growth obeys the zoning, and that a town's opening builds the same town twice |
| `node tools/out/opening.cjs mill map` | After `npm run check`: runs Mill Lakes' opening and prints the finished town as text |
| `node tools/out/terrain.cjs mill` | After `npm run check`: prints a town's terrain and districts as text |

## What is where

| Path | What is in it |
|---|---|
| `game/` | The game: micropolisJS plus our changes |
| `game/data/towns/` | One file per town: its terrain seed, its districts and their rules, and the district map |
| `game/data/cards/` | One file per ordinance card |
| `game/src/permits.ts` | `checkPermit`, the one function that decides what may be built |
| `game/src/zoning.ts` | Turns a town file into a district map |
| `game/src/towns.js` | Loads the town and card files |
| `game/src/planner.js` | The town planner: lays streets and zones lots during the opening, through the same tools and permits as the player |
| `game/src/opening.js` | Runs the opening: steps the simulation and the planner together, at any speed, with the same result |
| `game/src/permitRequests.js` | What each tool asks the permit office for |
| `game/src/zonesView.js` | The Zones view: a tinted layer over the map |
| `game/src/permitPanel.js` | The permit counts, and the switch and key for the Zones view |
| `game/src/seededRandom.ts` | Seeded random numbers, so a town's terrain is the same every time |
| `game/test/permits.ts` | Tests for the permit rules |
| `game/tools/` | Command-line checks that run the engine without a browser |
| `mock/` | The one-page prototype that came before this project. It does not use Micropolis |
| `UPSTREAM.md` | Which micropolisJS commit `game/` started from, and which of its files we have changed |
| `LICENSE-NOTES.md` | A plain-language summary of what the licences require |

## Add a town

Add a file to `game/data/towns/`. It needs an `id`, a `name`, a terrain `seed`, a set of `districts`, a `districtMap` and an `opening`. Each district has a name, a colour for the Zones view, and its rules: which uses it allows, how dense building may get, whether existing buildings may be replaced, and whether anything new may be built at all. The district map is a default district plus rectangles and circles painted over it. The opening gives the number of years, the town centre, the street grid, the trunk roads, the power plant sites and the power lines; the planner works out the rest. `mill.json` is the example to copy.

Adding `?debug=1` to the game's address makes it log a checksum of the map when the opening ends. `node tools/out/opening.cjs` prints the same number for the same town.

## Licence and credits

Plat & Ballot is free software under the GNU General Public License version 3, with the additional terms that micropolisJS carries. See `COPYING` for the licence and `game/LICENSE` for the copyright notice and additional terms. Our own code, town and card data, and any art we draw are released under the same licence.

This is a modified version of micropolisJS and is not the original program. Every micropolisJS file we have changed says so at the top.

micropolisJS is copyright Graeme McCutcheon and contributors, and is adapted from the original Micropolis source release. The tile art and sprites are those that ship with micropolisJS.

Micropolis is a registered trademark of [Micropolis Corporation (Micropolis GmbH)](https://www.micropolis.com) and is licensed here as a courtesy of the owner under the Micropolis Public Name License (`game/MicropolisPublicNameLicense.md`).

A [Code for Anchorage](https://codeforanchorage.org) project.
