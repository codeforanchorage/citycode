# CityCode

A browser city game where the player writes the town's zoning code and the town builds itself inside it. Each town has a problem to solve by a deadline, and the map shows both the town that got built and the buildings the rules turned away.

Name: **CityCode**, with a subtitle such as *A Zoning Toy* where the name needs explaining. Owner: Brendan Babb. Project directory: `C:\projects\city`.

The game was first built as **Plat & Ballot**, a version where the player placed buildings and was refused permits. It has been renamed CityCode everywhere, and the repository is now `codeforanchorage/citycode` (published at https://codeforanchorage.org/citycode/). `mock/` keeps the old name, as the prototype of that earlier design. A game saved under the old storage key still loads. Do not reintroduce the old name in new work.

## What we are making

A fork of **micropolisJS**, the JavaScript port of Micropolis (the GPL release of the original 1989 city simulator). It keeps that game's engine, tile art and feel: you shape the town, and the town answers back. In the original you never place houses; you paint zones and the simulation decides what grows. CityCode takes that one step further: you write the rules the zones follow.

We add four things:

1. **The player is the planning board.** The player never places a building. They paint districts, set each district's rules, play ordinance cards, and lay public works. Builders, driven by the engine's own growth, try to build on every lot, and the rules decide what goes up.
2. **A self-building opening.** When a town starts, the player's tools are locked and the town grows on its own for a set number of game years under its starting code.
3. **The town that wasn't built.** Every time the rules stop a lot from growing, the game records it and draws a faint "ghost" of the building that was turned away. Clicking a ghost tells its story in one sentence. A count shows how many homes and jobs were proposed, built and held back.
4. **Goals with two pressures.** Each town has a problem and a deadline, made of two goals that pull against each other. Both can be met, but only just.

The lesson: the map is shaped by rules, and the same rule plays out differently in different towns.

## Base and licence (read before writing code)

- The base is `graememcc/micropolisJS`. Confirm its files and build steps yourself; do not assume file names from memory.
- It is GPLv3 with additional terms. `LICENSE-NOTES.md` summarises what `COPYING`, `game/LICENSE` and the Micropolis Public Name License require. At minimum: our fork stays GPL and open, modified versions must be marked as modified, and no trademark rights are granted.
- **Never use the name SimCity**, in code, text, titles, alt text or file names. "Micropolis" may appear only in the credits, About page, licence pages and source headers, with the trademark line; never in our title, domain, repository name or URL. Our game is called CityCode.
- **Art:** use the tile set and sprites that ship in the micropolisJS repo under its licence. Do not import art, sounds or data from the commercial games, from OpenSC2K, or from screenshots. New art we need (district tints, ghost buildings, card art) is drawn by us in the same pixel style, or made from the shipped tiles (for example, a dithered copy of a tile for a ghost).

## Play loop

1. **Pick a town and read its brief.** Five fictional starts (below). The brief states the town's two goals and the deadline in game years.
2. **Watch it build.** Tools locked. The town lays streets and zones and fills in for N game years at high speed under its starting code. Show the year counter and a short line about what is happening. Ghosts start to collect from the first year, so the player's turn opens on a map that already shows what the old code held back.
3. **Your turn: set the rules.** Tools unlock. The player's tools are:
   - **Paint districts.** The zone tools become district tools: the player paints which district a lot belongs to, as zones were painted in 1989.
   - **Edit a district's rules** within the limits the data allows (zone types, density, preservation, whether building is allowed).
   - **Play or withdraw ordinance cards**, which change rules across many districts at once.
   - **Public works**: roads, rail, power, parks and services, as in the original. The town provides these, so the board can lay them. The player never places a home, shop or factory.
4. **Run years.** Builders try to grow lots. Where the rules allow it and demand is there, the building goes up. Where the rules refuse, a ghost appears with its story, for example: *"A builder asked to put 6 apartments here in year 7. This district allows one house per lot. Card that would change this: End one-house-per-lot."*
5. **Reach the deadline.** The end report shows both goals, how close the town came to each, and who gained and who paid along the way. Then the player can try again, or take the same cards to another town.
6. **Compare.** A "same card, different town" view shows how each card changes outcomes across the towns.

## Zoning layer and the permit check

- Keep zoning as **data, not code**: `data/towns/<id>.json` holds the district map, each district's rules, the town's goals and deadline; `data/cards/<id>.json` holds each ordinance and the rule changes it makes.
- A district rule set covers at least: which zone types are allowed, the maximum density, whether existing buildings may be replaced (preservation), and whether new building is allowed at all (outside a growth line, military reserve).
- One function decides everything: `checkPermit(town, lot, request) -> { ok, reason, rule, cardThatWouldChangeIt }`. Its caller is the engine's growth step, at the single place where a zone tries to grow or be replaced. Do not scatter rule checks through the engine.
- **Refusals are recorded, not discarded.** Each refusal is logged with the lot, the year, the building that was wanted, the rule and the card that would change it. The ghost layer, the proposed/built/held-back count and the end report all read from this log.
- A **Zones** view tints the map by district so players can see which rules apply where.

## The ghost layer

- A ghost is drawn only where the engine actually tried to grow and a rule stopped it, never everywhere a rule could apply. If demand was not there, there is no ghost.
- Ghosts are drawn as a dithered or outlined copy of the building that was wanted, clearly different from real buildings at the game's zoom.
- Show only the most recent refusal per lot; older ones fade.
- When a rule changes and the lot later grows, its ghost is replaced by the real building.
- A **Ghosts** toggle turns the layer on and off. Off, the map looks like the 1989 game.
- The count reads *Proposed · Built · Held back by rules*, in plain numbers with no colour coding.
- Ghosts carry no verdict. Some are homes people would want; some are a factory next to houses or a tower in the old port.

## Goals

- Every town has **two goals that pull against each other**, and a deadline in game years. Every card helps one goal and costs the other.
- **Possible but tight.** Both goals can be met in every town, but only with a narrow set of choices. No single card meets both alone. Tune the numbers by play-testing and keep a test that proves each town can be won.
- The end report shows both numbers side by side, plus who gained and who paid. It never ranks the player's choices or calls a result good or bad. Meeting the goals is a game result, not a judgement on the policy.

## Towns

| id | Name | Archetype | Loosely based on | Zoning character | Goals (first draft) |
|---|---|---|---|---|---|
| alder | Alder Bend | The Boundary | Portland | Growth line already drawn; denser building allowed inside it | Room for 2,500 more people in 15 years, *and* keep at least 14 of Main Street's 17 buildings as they are |
| redbud | Redbud Flats | The Sprawl | Oklahoma City | Almost nothing refused at the edge; thin tax base | At least $38 of taxes a year for every 1,000 residents, *and* room for 2,500 more people, in 15 years |
| gullwick | Gullwick | The Old Port | Boston | Built out; preservation core where nothing may be replaced | Room for 4,500 more people in 15 years, *and* keep at least 13 of the 25 buildings on the row-house streets as they are |
| mill | Mill Lakes | The Grid | Minneapolis | One house per lot outside downtown | Room for 5,000 more people in 15 years, *and* keep at least 22 of its 28 lots of single houses |
| pelican | Pelican Junction | The Sandbox | Houston | Any lot, any density; the control case with few refusals | None: the sandbox, with no deadline (see below) |

## Ordinance cards (first set)

- **Draw the line:** no new building outside a growth line; one step more density inside. The player can redraw the line by hand.
- **A penny for projects:** a temporary sales tax that collects for 8 years, pays cash for projects at a site the player picks, then faces a renewal vote that can fail.
- Next: end one-house-per-lot zoning (Mill Lakes); loosen preservation (Gullwick); smaller minimum lots (Pelican Junction).

Every card shows **who gains, who pays, and when**, plus a short "Where this card comes from" note naming the real city.

## Design rules (do not break these)

1. **Every town is fictional.** No real city names, maps, parcels or addresses in the game. Real cities appear only in card source notes.
2. **No verdicts.** Never label a card, goal result or ghost good or bad, and never colour outcomes green for good and red for bad. Show who gains and who pays.
3. **It is a toy and says so on screen.** Keep "A toy, not a forecast" visible. Game numbers such as funds and population are fine because the towns are made up; never present any output as a prediction about a real place.
4. **Rules only.** The player sets rules and lays public works. They never place a private building.
5. **Refusals explain themselves.** Every ghost names the rule that stopped it in one plain sentence, and the card that would change it if one exists. No bare "cannot build here".
6. **Extra towns stay out of the repository.** A town or card kept in a folder named `extra` is ignored by git and is built in only where the folder exists. Keep the build flag that leaves extras out and the key (N) that hides them with no trace in the UI.
7. **No live local proposals.** Cards are generic, never a measure currently before a real council or assembly.
8. **Peer-replicable.** Another city should be able to add its own town, goals or card by adding a data file.

## Hosting: GitHub Pages or DreamHost

The finished game must be a **static site** that works on either host with no changes.

- Client-side only. No server code, no database, no API keys, no build step needed on the host.
- The build writes everything to one folder (`dist/` or `docs/`). Opening `index.html` from that folder through any static web server must work.
- **Relative paths everywhere** (`./assets/...`), so it runs from a subfolder such as `username.github.io/city/` or `example.com/games/city/`. No root-absolute URLs. Set the bundler's base path to `./`.
- All assets are bundled locally. No runtime calls to other sites, no CDN dependencies that could break.
- Saved games and settings use `localStorage`, wrapped in try/catch.
- File names are lowercase with no spaces (both hosts are case-sensitive).
- GitHub Pages: provide a workflow that builds and publishes the output folder, and include a `.nojekyll` file.
- DreamHost: provide a one-line `npm run build` plus a short README section on uploading the output folder over SFTP or rsync. Do not rely on the web panel's file manager for many files.
- Keep the total download small enough for shared hosting; report the built size.

## The mock (`mock/`)

A one-page prototype built before this project, for the earlier permit-denial design. It does **not** use Micropolis and its art is separate. Use it for wording, the permit-check logic, the card format and the town definitions. Do not copy its growth model into the fork; Micropolis has its own.

- `mock/index.html`: towns, two cards, hand-drawn growth line, project site, the self-building 20-year run, permit attempts with denial messages, a Zones overlay, and the same-card-different-town table.
- `mock/sim.js`: its small deterministic growth model, including `zoneAt()` (what a lot allows) and `runCity()`.
- `mock/test.js`: prints each town's outcome per card. Run `node mock/test.js`.

## Where things stand

Built under the earlier design and kept: the fork and static build, the district data and `checkPermit`, the self-building opening, the Zones view, the ordinance cards, all five towns, the comparison view, GitHub Pages and DreamHost publishing, and the How to play page.

Done under this design: steps 1 to 4, 6 and 7 below. Growth refusals are logged as ghosts (`zoning.ts`, `ghostsView.js`). The player paints districts (`districtTool.js`) in place of the tools that zoned homes, shops and industry, and the player's permit counter is gone. The town planner keeps platting lots after the opening (`Opening.follow`), reading each lot's district afresh. The board may also change a district's own rules, within limits in the town file (`edit`, `rulesWindow.js`): see step 3. Four towns have goals (`goals` in each town file, `townGoals.ts`): a line on the town picker, the Goals panel, and the end report at the deadline (`endReportWindow.js`), with "Try this town again" and "Take these cards to another town" (the cards go into play when the turn begins there, wherever they change something). Lots are counted for the goals once a year, at the turn of the year, like people and taxes. `node tools/out/goals.cjs all` (part of `npm run check`) proves each town's goals are possible but tight: doing nothing and every single card fail, the town file's `proof` steps succeed, and leaving out any one step fails. The comparison view shows each town's goals at its deadline. `tools/explore.js` prints what many ways of playing do to every measure, for finding and tuning goals. The README, About page and How to play page describe this design, with screenshots taken again.

Road traffic was broken in micropolisJS: `tryDrive` in `traffic.js` made each Position from another Position, so no trip reached a road and no road ever had traffic. It was fixed in December 2026. At the 1989 strength, traffic pollution shrank every town by a third or more, so busy roads now pollute a fifth of what they did (`blockMapUtils.js`): the towns keep about their old size and cars still show on 13 to 46% of road tiles. Brendan chose this: towns that grow differently from game to game, with traffic's impact softened. The engine is chancy, with or without traffic: the same plan, with the random numbers a little out of step, can end 1,500 people either way. So `goals.cjs` plays each way four times, the first as the game plays it and the others with the random numbers seeded afresh as the turn begins, and judges the average. Every town's goals were tuned again on those averages; the numbers in the town table and step 6 are those.

## Suggested order

1. **Record growth refusals** in Mill Lakes: route the engine's growth step through `checkPermit` and log each refusal.
2. **Draw the ghost layer** from that log, with the Ghosts toggle and the proposed/built/held-back count.
3. **Rules-only tools:** turn the zone tools into district painting, keep public works, and remove the player's private building tools and the permit counter. (Done.) Editing a district's rules directly was held back, because free editing would do what the cards do, with no one gaining or paying, and make the goals easy. Brendan chose to build it with limits (December 2026): each district's `edit` in the town file says how far the board may move its density (`maxDensity: [low, high]`) and whether it may turn preservation on or off (`replaceExisting: true`). Every change shows who gains, who pays and when, as a card does. The limits were chosen by measuring every edit alone and with the other moves (four replays each): raising Alder Bend's house lots to apartments met both goals alone (+5,600 people, 14.3 of 17 Main Street buildings), and towers in Redbud Flats' old neighbourhoods met its growth goal, so neither is allowed; an edit that would copy a card exactly (Gullwick's old-port preservation) is left to the card. Allowed now: Mill Lakes shop streets 1–2 and downtown 2–3; Alder Bend Main Street 1–2 and its preservation, downtown 2–3; Redbud Flats open range 2–3, old neighbourhoods 1–2, downtown 2–3; Gullwick row-house streets 1–2 and their preservation, mainland shore 1–2; Pelican Junction anything 1–3 and preservation. `goals.cjs` checks that no single allowed edit meets both goals.
4. **Goals for Mill Lakes:** brief, deadline and end report; tune until both goals are possible but tight. (Done.) Road upkeep per resident was tried as the second goal and dropped: density adds people without adding streets, so every card lowered road upkeep and grew the town, and one card met both goals. Keeping lots of single houses pulls against growth instead. Measured over 15 years: doing nothing loses about 2,900 people; either zoning card alone adds 11,000 to 12,000 but leaves 11 to 17 lots of houses; painting about 5 to 12 house lots near downtown as Downtown meets both. (Measured before traffic worked. Since then, on average: doing nothing adds about 800 people and keeps all 28 lots; either zoning card adds about 9,000 and leaves 11; painting 8 house lots as Downtown adds 8,230 and keeps 23; painting 10 keeps only 18.) Road upkeep per 1,000 residents is still shown in the end report.
5. **Check with Brendan** before going further. (Done: Brendan chose houses against growth for Mill Lakes.)
6. Goals and tuning for the other four towns; update the comparison view to show goal results. (Done.) Most first-draft goals did not hold up in the engine, and Brendan chose these instead:
   - **Alder Bend:** the pressure is inside the line: growth against Main Street. Before traffic worked, painting about 8 house lots as Downtown met both. Now painting 12 house lots as Downtown meets both on average (+3,330 people, 14.5 of 17 Main Street buildings); 8 lots adds too few people.
   - **Redbud Flats:** the draft held. The lever is the tax rate in the Budget window: raising it lifts taxes per resident and slows growth; a density card brings growth back. The proof sets the tax to 8% and plays Draw the line (on average $38.20 for every 1,000 residents, +2,965 people).
   - **Gullwick:** the town was not shrinking and Loosen preservation left the old port standing, so the pressure is on the row-house streets. Before traffic worked, Loosen preservation and painting about 8 row-house lots as the old port met both. With traffic, Loosen preservation and painting 12 row-house lots as the old port meet both on average (+5,035 people, 13.5 of 25 row-house buildings).
   - **Pelican Junction:** no card or painting changes much there, and floods are random disasters, so it is the sandbox: no goals, no deadline, said on the town picker (`sandbox` in its town file). A floodway district to paint was the other option, if it ever needs goals.
7. **Rename to CityCode** everywhere: page title, headings, README, About page, How to play, credits, `LICENSE-NOTES.md`, workflow comments, and screenshots in `docs/`. (Done, apart from the repository.) Renaming the GitHub repository and the published web address is Brendan's call; ask first.

## Conventions

- Follow the code style and module layout already in micropolisJS.
- Keep our additions in clearly named files and mark modified upstream files, as the licence requires.
- Seeded randomness only in anything we add, so a town replays the same way.
- Text is short and plain, written from the resident's side.
