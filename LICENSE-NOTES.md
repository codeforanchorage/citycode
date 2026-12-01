# Licence notes

A plain-language reading of the three documents that ship with micropolisJS: `game/COPYING` (the GPL version 3), `game/LICENSE` (the copyright notice and additional terms), and `game/MicropolisPublicNameLicense.md`. This is a working summary, not legal advice.

## What we must do

1. **Keep the whole game under GPLv3.** Our fork, including the zoning code we add to it, is released under the same licence. We cannot add restrictions of our own.
2. **Publish the source.** Anyone who can play the built game must be able to get the full source that built it, including build scripts. A public GitHub repository does this. The game page must link to it, because the built file is minified.
3. **Keep the notices.** `LICENSE`, `COPYING` and the name licence stay in the repository and are copied into the built site. The header comment at the top of each upstream source file stays.
4. **Mark what we changed.** Every upstream file we edit gets a line saying it was modified, by whom and when. The game must not be presented as the original program.
5. **Show the legal notice in the game.** The About page (or equivalent) keeps the copyright, the no-warranty statement and the links to the licence texts.
6. **Credit the name where we use it.** Wherever our credits say the game is built on micropolisJS or Micropolis, include: "Micropolis is a registered trademark of Micropolis Corporation (Micropolis GmbH) and is licensed here as a courtesy of the owner under the Micropolis Public Name License", linked to https://www.micropolis.com.

## What we must not do

1. **Never use the name SimCity** or any other Electronic Arts trademark, and never suggest a connection with Electronic Arts.
2. **Do not put "Micropolis" in our title, domain, subdomain, repository name, account name or URL path**, in any variation. Do not show it more prominently than our own name, and do not use it in promotion.
3. **Do not use the name commercially.** The name licence covers non-commercial use only and can be withdrawn. The GPL itself does not forbid charging, but we have no plans to.
4. **Do not offer a warranty on Electronic Arts' behalf.** If we ever promised players anything by contract, we would have to cover Electronic Arts for it. We promise nothing; the game is provided as is.
5. **Do not import art or data from anywhere else** unless its licence is compatible with the GPL. The tiles and sprites in `game/images` and `game/sprites` are covered by the upstream licence. The Chunk font is under the SIL Open Font License, which is compatible.

## What this means for the name

The game is called **CityCode** (first built under the name Plat & Ballot). That is the only name in the title, the page heading, the browser tab and the web address. "micropolisJS" and "Micropolis" appear only in the credits, the About page, the licence pages and the source file headers, with the trademark line above.

The upstream page title and headings said "micropolisJS". Ours say CityCode, which also satisfies the rule that a modified version must not be identified as the original. The repository is `codeforanchorage/citycode`.

## What this means for publishing

**GitHub Pages**

- The repository must be public, and its name must not contain "micropolis". Something like `citycode` or `city` is fine.
- The built site carries `LICENSE`, `COPYING` and the name licence page. The upstream build already copies the first two and builds `name_license.html`.
- The game page links to the repository as the source.

**DreamHost**

- Same built folder, same licence files in it.
- The web address must not contain "micropolis".
- Because the source is not on the same server, the game page must link to the public repository. The link must stay live for as long as the game is hosted.

**Our own additions**

- Code we write inside `game/` is GPLv3 automatically.
- Town and card data files and the tiles we draw are loaded by the game and shipped with it. The simplest safe choice is to release them under GPLv3 as well, and say so in the README.
- `mock/` is separate work and is not affected.
