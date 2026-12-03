# CityCode

*A zoning toy.* A browser city game where you write the town's zoning code and the town builds itself inside it. Each town has a problem to solve by a deadline, and the map shows both the town that got built and the buildings your rules turned away.

**A toy, not a forecast.** Every town is made up. Nothing here predicts anything about a real place.

CityCode is a modified version of [micropolisJS](https://github.com/graememcc/micropolisJS) by Graeme McCutcheon, a JavaScript port of the open-source city simulator Micropolis. It keeps that game's engine, public works and tile art. In 1989 you painted zones and the simulation decided what grew; here you go one step further and write the rules the zones follow.

![Mill Lakes in 1920, at the start of the player's turn: a street grid of houses, shops and towers between two lakes, with faint ghost buildings where the zoning turned builders away, the story of one ghost, the district tools and the town's goals.](docs/screenshot.jpg)

## How it plays

1. **Pick a town.** Five made-up towns, each with its own land, its own zoning and, in four of them, two goals for the next 15 years that pull against each other. Pelican Junction has no goals: it is the sandbox.
2. **Watch it build.** The town builds itself for 20 game years, in about a minute, under its old zoning code while your tools are locked. A town planner lays streets and plats lots as demand appears, and the engine fills them in.
3. **Your turn: set the rules.** You are the planning board. You never place a home, shop or factory. You paint districts, change a district's own rules within limits the town sets, play and withdraw ordinance cards, and lay public works (roads, rail, power, parks, police, fire), as the 1989 game let you.
4. **Run the years.** The town's builders try to build on every lot. Where the rules allow it and the town wants it, the building goes up. Where the rules refuse, a faint ghost of the building appears, with its story in one sentence: *"In 1920 builders asked to put up apartments here. This lot is zoned for houses only. The card that would change this: End one-house-per-lot zoning."*
5. **Reach the deadline.** The end report sets both goals side by side and lists who gained and who paid. It never says whether the choices were good ones. Then try the town again, take the same cards to another town (they go into play there when the turn begins), or keep playing.
6. **Compare.** A "Same card, different town" table shows how each card plays out in every town, goals included.

The How to play page (`game/howto.html`, linked from the game) walks through it with pictures. `CLAUDE.md` is the full brief.

## What is in it

- **Five towns**, each a file in `game/data/towns/`, with its own terrain, districts, opening and goals. The same town with the same rules always builds the same way, tile for tile.
- **One permit check.** Every lot belongs to a district with rules: which uses it allows, how dense, whether what stands may be replaced, and whether anything new may be built at all. Every time the engine's growth tries to build, it goes through one function, `checkPermit`, which names the rule that stops it and the card that would change it.
- **The town that wasn't built.** Each refusal is recorded. The Ghosts view draws a faint copy of the building that was wanted, only where builders actually asked; older ghosts fade, and a ghost goes when the lot is built on. A count reads how many lots the builders asked for, how many they built on and how many the rules hold back now. **Hide ghosts** shows the map as the 1989 game drew it.
- **District painting.** The zone tools are now one tool for each of the town's districts. A click moves a whole lot of the street grid into a district. The town's planner keeps platting lots after the opening, reading each lot's district afresh.
- **District rules.** The planning board may change one district's own rules: how dense it may build, and in some districts whether what stands may be replaced. Each town file sets how far (`edit` in each district), short of what the cards do across the town: in Mill Lakes and Alder Bend the house lots stay one house per lot unless a card says otherwise. Each change says who gains, who pays and when, as a card does, and a ghost's story says when a change to its district's rules would let it be built.
- **The Zones view** tints the map by district, with a key that says what each allows.
- **Five ordinance cards**, which the player can play and take back. Each says who gains, who pays and when, and where the card comes from. A card in play changes the rules for the town's builders:
  - **Draw the line.** No new building outside a growth line, and one step more density inside it. Two tools redraw the line by hand.
  - **A penny for projects.** A temporary tax that collects into its own fund for 8 years, then pays cash for a stadium and a park at a site the player picks. The projects need permits like anything else, so the zoning can refuse them. Then voters renew the tax or end it.
  - **End one-house-per-lot zoning.** House lots may hold apartments, and so may the shop streets among them.
  - **Loosen preservation.** In a preservation district, what stands may be replaced. Only Gullwick has such a district.
  - **Smaller minimum lots.** A block may hold 8 houses where the lot size held it to 4. Only Pelican Junction has such a rule.
- **Goals with two pressures**, a deadline 15 years after the player's turn begins, a Goals panel that shows how each stands, and the end report. `npm run check` proves for each town that the goals are possible but tight: doing nothing fails, every card played alone fails, every change to a district's rules made alone fails, and a set of moves written in the town file succeeds, but not if any one of them is left out. The engine is chancy, so each way of playing is played four times with the random numbers seeded afresh and judged on the average: the same moves can end a little over or under a goal in any one game.
- **Same card, different town.** For one card at a time, each town left to build itself for 40 years as it stands, beside the same 40 years with that card played: plain numbers, nothing marked as better or worse, and each town's goals at its deadline.
- **A static site:** one folder of files that runs from any web host, in any subfolder, and fetches nothing from anywhere else. See "Put it on the web" below.
- **Road traffic works.** In micropolisJS no trip ever reached a road, so no road was ever busy. That is fixed (`game/src/traffic.js`): busy roads show cars again. Busy roads pollute a fifth of what they did in 1989 (`game/src/blockMapUtils.js`), so that traffic does not empty the towns.
- Upstream's appeals for donations, its social media link and the window that asked for a donation after half an hour of play are taken out. Its authors are still credited on every page. The engine's news banner is one colour for all news.
- The game needs a screen about 600 pixels wide and tall, as upstream does, so it does not run on a phone; a phone gets a plain notice saying so.

### The towns

| Town | Archetype | Its zoning | Its goals in 15 years |
|---|---|---|---|
| Alder Bend | The Boundary | Founded with a growth line already drawn: nothing new outside it, one step denser inside | Room for 2,500 more people, and keep at least 14 of Main Street's 17 buildings as they are |
| Redbud Flats | The Sprawl | Houses, shops and workshops almost anywhere at the edge, to any height. The town leaps over open land as it grows | At least $38 of taxes a year for every 1,000 residents, and room for 2,500 more people. The tax rate is in the Budget window |
| Gullwick | The Old Port | An island, nearly built out. In the old port nothing that stands may be replaced, from the start of the player's turn | Room for 4,500 more people, and keep at least 13 of the 25 buildings on the row-house streets as they are |
| Mill Lakes | The Grid | One house per lot outside downtown | Room for 5,000 more people, and keep at least 22 of its 28 lots of single houses |
| Pelican Junction | The Sandbox | One district: any lot, any use, any height | None: the town to try things in, with no deadline |

![The town picker: five towns listed beside a small map of the one chosen, with its goals.](docs/towns.jpg)

![The end report for Mill Lakes at its deadline: the two goals with the numbers at the start and at the deadline, then who gained and who paid.](docs/report.jpg)

A town or card you are still working on can be kept out of the repository. Put its file in a folder named `extra` (`game/data/towns/extra/`, `game/data/cards/extra/`), run `npm run compare`, which writes to `game/data/compare/extra/`, and build: git ignores all three folders, and the game takes them in only where they exist, so the published game does not have them. Pressing N on the town picker hides the extra towns and their cards, or shows them again. `npm run build:no-extras` builds without them even where the folders exist, and fails if an extra town is named anywhere in the built site.

![The comparison window: one row for each town, showing population, lots, roads, funds and refusals with the card played, the difference from the same years without it, and each town's goals at its deadline.](docs/compare.jpg)

The comparison is worked out ahead of time by `npm run compare` and kept in `game/data/compare/`. It can be, because a town with the same rules always builds the same way. Run it again after changing a town, a card or the engine; `npm run check` fails if the files are out of date.

![The ordinance cards window: the cards side by side, one of them in play, each with who gains, who pays and when.](docs/cards.jpg)

![The District rules window for Mill Lakes: the shop streets changed to allow apartments, shops and offices, and downtown as the town set it, each with who gains, who pays and when.](docs/rules.jpg)

### How the penny works in this toy

The numbers are in `game/data/cards/a-penny-for-projects.json`, and they are made up.

- While the tax is in play it weighs on the town like 5 more points on its tax rate: people deciding whether to move in feel it like any other tax. It brings in 9 points' worth of money, since a sales tax reaches visitors' pockets too. What it raises goes into the tax's own fund, not the town's.
- After 8 years the fund pays for a stadium on the clear land nearest the site, if it can afford one and the zoning allows it, and for a park beside it. Until the player picks a site, it is a block that each town sets aside while it builds. In some towns that block is zoned for a stadium and in others it is not, so the same card is built in one town and refused in the next. If a stadium already stands on the site, the next round of money goes to parks.
- Each year after that, keeping up the projects costs the town's general fund 3% of what they cost to build.
- The renewal vote starts from 44 in 100 voting yes. Up to 16 more vote yes according to how much of the money became projects. Each point of the town's ordinary tax rate above 7 costs 2, and each point below it adds 2. The mood of the day moves it by up to 4 either way, drawn from the town's seed. More than 50 renews the tax for another 8 years. Otherwise it ends, and what is left in its fund goes to the general fund.

![The Zones view: the map tinted by district, with the key in the panel on the right.](docs/zones.jpg)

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
| `npm run build` | Writes the finished static site to `game/dist/`, then checks it and reports its size |
| `npm run build:no-extras` | The same, without any extra towns or cards kept in the `extra` folders on this computer. `CITYCODE_EXTRAS=0 npm run build` does the same in a shell that allows it |
| `npm run preview` | Serves `game/dist/` from a subfolder, at http://localhost:8081/games/city/, the way a web host would |
| `npm test` | Runs the unit tests: the permit rules, the cards, the town files, the ghosts and the goals. Two tests in `test/bounds.ts` are skipped: they come from micropolisJS and fail there |
| `npm run icon` | Redraws the site's icon from the grid of letters in `tools/icon.js` |
| `npm run check` | Runs the real engine with no browser: checks that growth obeys the zoning, that every town's opening grows a town and builds the same one twice, that each ordinance card does what it says, that every town's goals are possible but tight, and that the comparison files are up to date |
| `npm run compare` | Works out the "same card, different town" comparison and writes it to `data/compare/` |
| `node tools/out/cards.cjs mill` | After `npm run check`: plays each card in Mill Lakes and prints what happened |
| `node tools/out/opening.cjs mill map` | After `npm run check`: runs Mill Lakes' opening and prints the finished town as text. Any town's id works; `all` checks every town |
| `node tools/out/terrain.cjs mill` | After `npm run check`: prints a town's terrain and districts as text |
| `node tools/out/goals.cjs mill` | After `npm run check`: plays a town to its deadline doing nothing, with each card alone, with each change to a district's rules alone, and with the moves in its town file, four times each, and says whether its goals are possible but tight on average. `all` checks every town |
| `node tools/out/explore.cjs mill` | After `npm run check`: prints what many ways of playing a town (cards, pairs of cards, tax rates, painting) do to every measure a goal could use, for finding and tuning goals. An optional number of years and a filter follow the town |

## What is where

| Path | What is in it |
|---|---|
| `game/` | The game: micropolisJS plus our changes |
| `game/howto.html` | The How to play page, linked from the game's header. Its screenshots are in `game/images/howto/`, taken from a build without extras |
| `game/data/towns/` | One file per town: its terrain, its districts and their rules, the district map, the plan for its opening, and its goals |
| `game/data/compare/` | What `npm run compare` worked out, one file per town |
| `game/data/cards/` | One file per ordinance card: its words, and the rule changes it makes |
| `game/src/permits.ts` | `checkPermit`, the one function that decides what may be built |
| `game/src/ghostsView.js` | The Ghosts view: draws the buildings the rules held back, tells a ghost's story, and keeps the count |
| `game/src/districtTool.js` | The district tools the player paints with |
| `game/src/townGoals.ts` | Measures a town against its goals, keeps the clock, and saves both with the game |
| `game/src/endReportWindow.js` | The end report at the deadline |
| `game/src/zoning.ts` | Turns a town file into a district map, works out the rules in force once the cards in play have changed them, and records each refusal as a ghost |
| `game/src/ordinances.js` | Which cards are in play and what each has done: the growth line, the tax's fund, its projects and its vote |
| `game/src/growthLine.ts` | Draws the first growth line, redraws it by hand, and packs it for a saved game |
| `game/src/ballot.ts` | The renewal vote on a temporary tax |
| `game/src/projects.js` | Builds a tax's projects, with the same tools and permits as the player |
| `game/src/cardsWindow.js` | The ordinance cards window |
| `game/src/rulesWindow.js` | The district rules window: the board's own changes to a district's rules, within the town's limits |
| `game/src/ordinanceTools.js` | The tools that redraw the growth line and pick the project site |
| `game/src/towns.js` | Loads the town, card and comparison files; lists the towns, with or without any extra ones |
| `game/src/compareWindow.js` | The "Same card, different town" window |
| `game/src/planner.js` | The town planner: lays streets and plats lots during the opening and after it, through the same permit check |
| `game/src/opening.js` | Runs the opening: steps the simulation and the planner together, at any speed, with the same result |
| `game/src/permitRequests.js` | What each public works tool asks the permit office for |
| `game/src/zonesView.js` | The Zones view: a tinted layer over the map. It also draws the growth line and the project site |
| `game/src/permitPanel.js` | The refusals counted by reason, and the switch and key for the Zones view |
| `game/src/seededRandom.ts` | Seeded random numbers, so a town's terrain is the same every time |
| `game/test/permits.ts` | Tests for the permit rules |
| `game/test/ordinances.ts` | Tests for the cards: their rule changes, the growth line and the renewal vote |
| `game/test/towns.ts` | Tests for the town files, and for the rules that set each town apart |
| `game/test/goals.ts` | Tests for measuring a town against its goals |
| `game/tools/` | Command-line checks that run the engine without a browser. `site.js` checks the built site and `preview.js` serves it from a subfolder |
| `.github/workflows/pages.yml` | Builds the game and publishes it to GitHub Pages |
| `mock/` | The one-page prototype that came before this project. It does not use Micropolis |
| `UPSTREAM.md` | Which micropolisJS commit `game/` started from, and which of its files we have changed |
| `LICENSE-NOTES.md` | A plain-language summary of what the licences require |

## Put it on the web

`npm run build` writes the whole game to `game/dist/`: 89 files, about 1.7 MB (about 250 KB of that is what a browser downloads for the script once the host compresses it). There is no server code and nothing to install on the host. Every address in it is relative, so it runs from the top of a site or from any subfolder, and it fetches nothing from other sites. Saved games stay in the player's own browser.

The build checks all of that itself and fails if a file name has a capital letter or a space, if anything would be fetched from another site, or if an address would only work at the top of a host. To see it as a host would serve it, run `npm run preview` and open http://localhost:8081/games/city/.

### GitHub Pages

`.github/workflows/pages.yml` runs the unit tests and the engine checks, then builds and publishes the game each time `main` is pushed. A failed test stops the site from being published. To switch it on, once: in the repository on GitHub, open Settings, then Pages, and under "Build and deployment" set Source to "GitHub Actions". The game then appears at `https://<owner>.github.io/<repository>/`.

A link to the game shows a picture of it when shared. Sites that show such previews need the picture's full address, so the build writes those tags only when it is told where the site lives: the workflow passes the address Pages reports, and a repository variable `CITYCODE_SITE_URL` overrides it. On another host, build with `CITYCODE_SITE_URL=https://example.org/city/ npm run build`. Without it the page still carries its title and description. The game itself never uses the address.

### DreamHost, or any shared host

Build, then copy the contents of `game/dist/` into the folder the game should live in. Use rsync or SFTP, not the web panel's file manager, which is slow and unreliable with this many files.

```
cd game
npm ci
npm run build
rsync -avz --delete dist/ user@server.dreamhost.com:example.com/games/city/
```

Replace `user`, `server` and the path with your own: the path is the site's folder under your home directory, plus whatever subfolder you want. The slash after `dist/` matters, as it copies what is in the folder and not the folder itself. `--delete` removes files on the host that are no longer in the build, so point it only at a folder that holds nothing but the game. rsync needs a shell user, which DreamHost's panel can set up under "Manage Users".

Windows has no rsync of its own. From PowerShell, SFTP does the same job:

```
sftp user@server.dreamhost.com
cd example.com/games/city
put -r dist/*
```

Run that from `game/`, and make the folder on the host first if it is not there (`mkdir`). SFTP does not remove old files; that matters little here, as the file names do not change from one build to the next. WinSCP and FileZilla work too.

## Add a town

Add a file to `game/data/towns/`, then run `npm run compare`. `explore.cjs` helps find goals that pull against each other. `mill.json` is the plainest example to copy, and `alder.json` also draws a growth line. A town file has:

- `id`, `name`, `archetype`, `constraint` and `rule`: the town's words for the picker. `order` is its place in the list.
- `firstTry` (optional): one sentence said when the player's turn comes, suggesting a first thing to try.
- `seed`: the number its land and water are generated from. `node tools/out/terrain.cjs <id> <seed>` prints the land for any seed.
- `terrain` (optional): shapes painted over the generated land, each a `rect` or a `circle` with a `paint` of `water`, `land` or `woods`. Later shapes cover earlier ones.
- `districts`: each has a name, a colour for the Zones view, and its rules: which uses it `allows`, the `maxDensity`, whether existing buildings may be replaced (`replaceExisting`), and whether anything new may be built at all (`newBuilding`). `housesPerBlock` (optional) is a lot size rule: how many single houses one block may hold, where the engine has room for 8. `cards` names the ordinance card that would change a rule. `edit` (optional) is how far the planning board may change the district's own rules: `maxDensity` as the lowest and highest it may set, e.g. `[1, 2]`, and `replaceExisting: true` if it may turn preservation on or off. Keep it short of the cards, and check that no single change meets both goals.
- `districtMap`: a default district plus rectangles and circles painted over it.
- `opening`: the number of years, the town centre, the street grid, the trunk roads, the power plant sites and the power lines; the planner works out the rest. A power line must start beside the first power plant, on the row of tiles the plant's own wires run along. `reserved` lists blocks the town keeps clear, `projectSite` is where a tax's projects go until the player picks, and `scatter` makes the town leap over open land as it grows.
- `startingCards` and `growthLine` (optional): cards in play when the town is founded, and the line that goes with them.
- `roadUpkeep` (optional): what a road costs to keep up, against the usual cost.
- `goals` (optional): the `years` to the deadline, a one-line `summary` for the town picker, a `brief` for the end report, and a `list` of two goals. Each goal has a `name`, the `measure` it reads (`population`, `houseLots`, `denserLots`, `heldBack`, `taxPerThousand`, `roadUpkeepPerThousand`, `funds`, or `standingIn:<district key>` for the buildings in a district that still stand as they were), and either a `gain` to make or an `atLeast` to keep; `prefix` puts a `$` before the number. `proof` is a list of moves that meets both goals, each one of `{"tax": rate}`, `{"card": id}`, `{"paint": district, "from": district, "lots": n}` or `{"edit": district, "maxDensity": n}` (or `"replaceExisting"`); `node tools/out/goals.cjs <id>` checks it.
- `sandbox` (optional): for a town with no goals, a sentence for the town picker saying so.

`node tools/out/opening.cjs <id> map` runs the opening and prints the town, which is the quickest way to see whether a plan works.

Adding `?debug=1` to the game's address makes it log a checksum of the map when the opening ends. `node tools/out/opening.cjs` prints the same number for the same town.

## Add a card

Add a file to `game/data/cards/`. It needs an `id`, a `name`, a `kind`, and a sentence or two each for `what`, `gains`, `pays`, `when` and `source`. `source` is the "Where this card comes from" note, and is the only place a real city is named. What the card does depends on which of these sections it has:

- `changes`: a list of rule changes. Each says `where` it applies and what it does there. `where` is `named-districts` (every district whose town file names this card under `cards`), `inside-line` or `outside-line`. It can `set` any district rule outright, and it can `raiseDensity` by a number of steps. `skipPreservation` leaves preservation districts as they are.
- `line`: the card draws a growth line. `coversShareOfTown` and `margin` shape the first line.
- `tax`: the card is a temporary tax, with its `years`, the `points` on the tax rate that it weighs on the town and the points' worth of money it `raises`, the `upkeepShare` of its projects, the most `parkTiles` it plants, and the numbers for its `vote`.

A town chooses which of its districts a card changes by naming the card in the district's `cards` entry, so the same card can play out differently in different towns. The cards in the folder are the examples to copy. After adding one, run `npm run compare`.

## Licence and credits

CityCode is free software under the GNU General Public License version 3, with the additional terms that micropolisJS carries. See `COPYING` for the licence and `game/LICENSE` for the copyright notice and additional terms. Our own code, town and card data, and any art we draw are released under the same licence.

This is a modified version of micropolisJS and is not the original program. Every micropolisJS file we have changed says so at the top.

micropolisJS is copyright Graeme McCutcheon and contributors, and is adapted from the original Micropolis source release. The tile art and sprites are those that ship with micropolisJS.

Micropolis is a registered trademark of [Micropolis Corporation (Micropolis GmbH)](https://www.micropolis.com) and is licensed here as a courtesy of the owner under the Micropolis Public Name License (`game/MicropolisPublicNameLicense.md`).

A [Code for Anchorage](https://codeforanchorage.org) project.
