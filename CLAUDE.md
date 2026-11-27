# Plat & Ballot

A browser city game where the town builds itself for a while, then the player picks up the tools and finds out what the zoning code will not let them build.

Working name: **Plat & Ballot**. Owner: Brendan Babb. Project directory: `C:\projects\city`.

## What we are making

A fork of **micropolisJS**, the JavaScript port of Micropolis (the GPL release of the original 1989 city simulator). It keeps that game's engine, tools and tile art, so it looks and plays like the 1989 game. We add three things:

1. **A self-building opening.** When a town starts, the player's tools are locked and the town grows on its own for a set number of game years, following that town's zoning code.
2. **A zoning layer.** Every lot belongs to a district with rules. When the player's turn comes and they try to place something, the request goes through a permit check. If the district forbids it, the build is refused and the game says exactly which rule stopped it.
3. **Ordinance cards.** The player can change the rules (for example, end one-house-per-lot zoning, or draw a growth line) and then try again. The lesson: the map is shaped by rules, and the same rule plays out differently in different towns.

The denial is the point of the game. A player who never gets refused has not seen what we built.

## Base and licence (read before writing code)

- Start from `graememcc/micropolisJS`. Confirm the repository, its build steps and its current state yourself; do not assume file names from memory.
- It is GPLv3 with additional terms. Read `COPYING` and the Micropolis Public Name License in the repo before anything else, and summarise for Brendan what they require. At minimum: our fork stays GPL and open, modified versions must be marked as modified, and no trademark rights are granted.
- **Never use the name SimCity**, in code, text, titles, alt text or file names. Use of the name Micropolis is governed by its own name licence; follow it or leave the name out of our title. Our game is called Plat & Ballot.
- **Art:** use the tile set and sprites that ship in the micropolisJS repo under its licence. That is what gives the 1989 look. Do not import art, sounds or data from the commercial games, from OpenSC2K, or from screenshots. New tiles we need (zone overlays, permit stamps, card art) are drawn by us in the same pixel style.

## Play loop

1. **Pick a town.** Five fictional starts (below).
2. **Watch it build.** Tools locked. The town lays streets and zones and fills in for N game years at high speed. Show the year counter and a short line about what is happening. Options for how to build this, in order of preference:
   - a scripted town planner that places roads and zones according to the town's district map, then lets the engine's own growth run; or
   - a pre-grown saved city per town that the engine then runs forward.
   Start with whichever is quicker to get on screen and tell Brendan which you chose.
3. **Your turn.** Tools unlock. Every placement (zone, building, road, bulldoze) calls one permit check before the engine applies it.
4. **Denied or approved.** A refusal shows the rule in plain words in the status line, for example: `PERMIT DENIED. This lot is zoned for houses only. You asked for apartments.` It also names the ordinance card that would change it, if one exists. Keep a running permit counter: approved, denied, and denials by reason.
5. **Change the rules.** The player plays or withdraws an ordinance card. The district map updates, and the player can run more years and try again.
6. **Compare.** A "same card, different town" view shows how each card changes outcomes across the towns.

## Zoning layer (the new engine piece)

- Keep zoning as **data, not code**: `data/towns/<id>.json` holds the district map and each district's rules; `data/cards/<id>.json` holds each ordinance and the rule changes it makes.
- A district rule set covers at least: which zone types are allowed, the maximum density, whether existing buildings may be replaced (preservation), and whether new building is allowed at all (outside a growth line, military reserve).
- One function decides everything: `checkPermit(town, lot, request) -> { ok, reason, rule, cardThatWouldChangeIt }`. Find the single place where the engine's tools apply to the map and call it there. Do not scatter rule checks through the tool code.
- The engine's own automatic growth must obey the same check, so the town never builds what the player would be refused.
- A **Zones** view tints the map by district so players can see why a lot was refused.

## Towns

| id | Name | Archetype | Loosely based on | Zoning character |
|---|---|---|---|---|
| alder | Alder Bend | The Boundary | Portland | Growth line already drawn; denser building allowed inside it |
| redbud | Redbud Flats | The Sprawl | Oklahoma City | Almost nothing refused at the edge; thin tax base |
| gullwick | Gullwick | The Old Port | Boston | Built out; preservation core where nothing may be replaced |
| mill | Mill Lakes | The Grid | Minneapolis | One house per lot outside downtown |
| pelican | Pelican Junction | The Sandbox | Houston | Any lot, any density; the control case with few refusals |

## Ordinance cards (first set)

- **Draw the line:** no new building outside a growth line; one step more density inside. The player can redraw the line by hand.
- **A penny for projects:** a temporary sales tax that collects for 8 years, pays cash for projects at a site the player picks, then faces a renewal vote that can fail.
- Next: end one-house-per-lot zoning (Mill Lakes); loosen preservation (Gullwick); smaller minimum lots (Pelican Junction).

Every card shows **who gains, who pays, and when**, plus a short "Where this card comes from" note naming the real city.

## Design rules (do not break these)

1. **Every town is fictional.** No real city names, maps, parcels or addresses in the game. Real cities appear only in card source notes.
2. **No verdicts.** Never label a card or outcome good or bad, and never colour outcomes green for good and red for bad. Show who gains and who pays.
3. **It is a toy and says so on screen.** Keep "A toy, not a forecast" visible. Game numbers such as funds and population are fine because the towns are made up; never present any output as a prediction about a real place.
4. **Refusals explain themselves.** Every denial names the rule in one plain sentence. No bare "cannot build here".
5. **Extra towns stay out of the repository.** A town or card kept in a folder named `extra` is ignored by git and is built in only where the folder exists. Keep the build flag that leaves extras out and the key (N) that hides them with no trace in the UI.
6. **No live local proposals.** Cards are generic, never a measure currently before a real council or assembly.
7. **Peer-replicable.** Another city should be able to add its own town or card by adding a data file.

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

A one-page prototype built before this project. It does **not** use Micropolis and its art is separate, but it demonstrates the mechanics to carry over:

- `mock/index.html`: towns, two cards, hand-drawn growth line, project site, the self-building 20-year run, the "your turn" permit attempts with denial messages and a permit counter, a Zones overlay, and the same-card-different-town table.
- `mock/sim.js`: its small deterministic growth model, including `zoneAt()` (what a lot allows) and `runCity()`.
- `mock/test.js`: prints each town's outcome per card. Run `node mock/test.js`.

Use the mock for wording, the permit-check logic, the card format and the town definitions. Do not copy its growth model into the fork; Micropolis has its own.

## Suggested order

1. Clone and build micropolisJS unchanged; confirm it runs locally and from a subfolder path. Report the licence requirements.
2. Add the district map and `checkPermit`, with one town (Mill Lakes) and denial messages in the status line.
3. Lock the tools and add the self-building opening for that town.
4. Add the Zones view and the permit counter.
5. Add ordinance cards that change the district data; start with the two from the mock.
6. Add the other towns, then the comparison view.
7. Static build, GitHub Pages workflow, DreamHost upload notes.

Check with Brendan after step 2 before going further.

## Conventions

- Follow the code style and module layout already in micropolisJS.
- Keep our additions in clearly named files and mark modified upstream files, as the licence requires.
- Seeded randomness only in anything we add, so a town replays the same way.
- Text is short and plain, written from the resident's side.
