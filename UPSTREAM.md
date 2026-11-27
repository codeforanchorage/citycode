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

Each of these files carries a "Modified for Plat & Ballot" line at the top saying what changed.

| File | Change |
|---|---|
| `src/baseTool.js` | Every tool asks for a permit before it changes the map |
| `src/worldEffects.js` | Can list the tiles a tool is about to write |
| `src/gameTools.js` | The Apartments tool; each tool's permit request |
| `src/zoneUtils.js` | The engine asks for a permit before a zone grows |
| `src/residential.js` | The engine asks for a permit before it builds a house |
| `src/game.js` | A game belongs to a town; permit results are shown |
| `src/splashScreen.js` | The game starts in a town, on that town's map |
| `src/random.ts` | The random source can be seeded |
| `src/text.js` | Permit messages |
| `src/storage.js` | Saved games use our own storage key |
| `index.html`, `css/style.css` | Our title, the toy notice, the Apartments button, the permit status line; the share button and the name form are removed |
| `about.html`, `name_license.html` | Page description; a note that this is a modified version |
| `jest.config.js` | Renamed to `jest.config.cjs`, unchanged inside, so that `npm test` runs |

Files we added are listed in `README.md`.

## Upstream problems we have left alone

- Two tests in `test/bounds.ts` fail. They do not touch anything we changed.
- `src/simulation.js` reads an undefined variable `budget` when it takes a census. In a browser this resolves to the page element with that id, so the game runs, but the money history is not recorded.
- `npm run lint` needs tslint, which is not in `package.json`.

To compare with upstream later:

```
git clone https://github.com/graememcc/micropolisJS.git upstream-check
cd upstream-check
git checkout f13a1624d111d235e804bd80f48ba7c9f66a8e0f
```

See `LICENSE-NOTES.md` for what the licences require of us.
