/* Plat & Ballot. An addition to micropolisJS by Brendan Babb, November 2026.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

// The permit office. checkPermit is the one function that decides whether something may be built on a lot.
// The player's tools (see baseTool.js) and the engine's own growth (see zoneUtils.js and residential.js) both
// ask here, so the town never builds what the player would be refused. When the engine's growth is refused,
// the refusal is kept as a ghost of the building that was wanted (see zoning.ts and ghostsView.js).

import * as TileValues from "./tileValues";
import { DistrictRules, TownZoning } from "./zoning";

export interface Lot {
  x: number;
  y: number;
}

export interface PermitRequest {
  // One of residential, commercial, industrial, road, rail, wire, park, civic, utility, port, bulldoze
  use: string;

  // For homes, shops and industry: 1 (houses, small shops), 2 (apartments, offices) or 3 (towers)
  density?: number;

  // Is there a building on the lot that this would knock down or build over?
  replaces?: boolean;

  // What to call the request in a refusal, e.g. "a police station". Optional: there are defaults
  label?: string;

  // For one more single house: how many houses its block has already. Lot size rules count them
  housesOnBlock?: number;

  // Set by a tool that adds one house to a block. checkTool then counts the houses on the block for it
  addsHouse?: boolean;
}

export interface PermitResult {
  ok: boolean;

  // One plain sentence naming the rule, or null if the permit was approved
  reason: string | null;

  // The district rule that refused it: allows, maxDensity, replaceExisting, newBuilding or housesPerBlock
  rule: string | null;

  // The ordinance card that would change that rule, if there is one. inPlay is true if it is a card in play
  // that made the rule, so that taking it back would change it; false if playing it would.
  cardThatWouldChangeIt: { id: string, name: string, inPlay: boolean } | null;

  // A few words for the kind of refusal, used to count refusals by reason: "Zoned for houses only"
  category: string | null;
}

const APPROVED: PermitResult = { ok: true, reason: null, rule: null, cardThatWouldChangeIt: null, category: null };

// What the player asked for, in the words of a refusal: "You asked for ..."
const ASKED_FOR_DENSITY: { [use: string]: string[] } = {
  commercial: ["shops", "shops", "offices", "office towers"],
  industrial: ["industry", "industry", "heavier industry", "heavy industry"],
  residential: ["houses", "houses", "apartments", "apartment towers"],
};

const ASKED_FOR: { [use: string]: string } = {
  civic: "a civic building",
  park: "a park",
  port: "a port",
  rail: "a rail line",
  road: "a road",
  utility: "a power plant",
  wire: "a power line",
};

export function askedFor(request: PermitRequest): string {
  if (request.label !== undefined) {
    return request.label;
  }

  const byDensity = ASKED_FOR_DENSITY[request.use];
  if (byDensity !== undefined) {
    const density = Math.max(0, Math.min(request.density === undefined ? 1 : request.density, byDensity.length - 1));
    return byDensity[density];
  }

  return ASKED_FOR[request.use] !== undefined ? ASKED_FOR[request.use] : request.use;
}

function denied(town: TownZoning, rule: string, reason: string, district: DistrictRules): PermitResult {
  // If a card in play made this rule, taking it back would change it. Otherwise the district may name a card
  // that would, unless that card has been played already.
  let card: PermitResult["cardThatWouldChangeIt"] = null;
  const imposedBy = district.imposedBy !== undefined ? town.card(district.imposedBy[rule]) : null;
  const named = district.cards !== undefined ? town.card(district.cards[rule]) : null;

  if (imposedBy !== null && rule !== "maxDensity" && rule !== "allows") {
    card = { id: imposedBy.id, name: imposedBy.name, inPlay: true };
  } else if (named !== null && !town.isInPlay(named.id)) {
    card = { id: named.id, name: named.name, inPlay: false };
  }

  let category = "Zoned for " + district.zonedFor;
  if (rule === "newBuilding") {
    category = district.noBuildingCategory !== undefined ? district.noBuildingCategory :
      "No new building: " + district.name;
  } else if (rule === "replaceExisting") {
    category = "Preservation: " + district.name;
  } else if (rule === "housesPerBlock") {
    category = "Lot size: " + district.name;
  }

  return {
    cardThatWouldChangeIt: card,
    category,
    ok: false,
    reason,
    rule,
  };
}

// May this be built on this lot? Every refusal names the rule in one plain sentence.
export function checkPermit(town: TownZoning, lot: Lot, request: PermitRequest): PermitResult {
  const district = town.districtAt(lot.x, lot.y);
  if (district === null) {
    return APPROVED;
  }

  const zoned = "This lot is zoned for " + district.zonedFor + ". You asked for " + askedFor(request) + ".";
  const preserved = district.noReplacingReason !== undefined ? district.noReplacingReason :
    "This lot is in a preservation district. What stands here may not be replaced.";

  // Clearing a lot builds nothing, so only preservation can stop it
  if (request.use === "bulldoze") {
    if (request.replaces === true && !district.replaceExisting) {
      return denied(town, "replaceExisting", preserved, district);
    }

    return APPROVED;
  }

  if (!district.newBuilding) {
    const reason = district.noBuildingReason !== undefined ? district.noBuildingReason :
      "Nothing new may be built on this lot.";
    return denied(town, "newBuilding", reason, district);
  }

  if (request.replaces === true && !district.replaceExisting) {
    return denied(town, "replaceExisting", preserved, district);
  }

  if (district.allows.indexOf(request.use) === -1) {
    return denied(town, "allows", zoned, district);
  }

  if (request.density !== undefined && request.density > district.maxDensity) {
    return denied(town, "maxDensity", zoned, district);
  }

  // Lot size: one more house, on a block that already has as many as its lots allow
  if (request.housesOnBlock !== undefined && district.housesPerBlock !== undefined &&
      request.housesOnBlock >= district.housesPerBlock) {
    const allowed = district.housesPerBlock === 1 ? "the one house" : "the " + district.housesPerBlock + " houses";
    const reason = district.fullBlockReason !== undefined ? district.fullBlockReason :
      "This block already has " + allowed + " its lot size allows. You asked for one more house.";
    return denied(town, "housesPerBlock", reason, district);
  }

  return APPROVED;
}


// The rest of this file translates between the engine's tiles and permit requests. It decides nothing.

// The parts of a game map that we need
export interface ZonedMap {
  zoning?: TownZoning | null;
  getTileValue(x: number, y: number): number;
  testBounds(x: number, y: number): boolean;
}

// A tile that a tool is about to write to the map
export interface TileChange {
  x: number;
  y: number;
  value: number;
}

const COMMERCIAL_DENSITY = [1, 2, 2, 3, 3];
const INDUSTRIAL_DENSITY = [1, 2, 2, 3];

// Given the centre tile of a 3x3 zone, what is it, as a permit request? Null if it is not a zone that grows.
export function zoneOfCentreTile(tile: number): PermitRequest | null {
  if (tile === TileValues.FREEZ) {
    return { use: "residential", density: 0 };
  }

  if (tile >= TileValues.RZB && tile < TileValues.HOSPITALBASE) {
    // Four sizes of apartment block. The first two are apartments, the last two are towers.
    const size = Math.floor((tile - TileValues.RZB) / 9) % 4;
    return { use: "residential", density: size < 2 ? 2 : 3 };
  }

  if (tile === TileValues.HOSPITAL) {
    return { use: "civic", label: "a hospital" };
  }

  if (tile === TileValues.COMCLR) {
    return { use: "commercial", density: 0 };
  }

  if (tile >= TileValues.CZB && tile < TileValues.INDBASE) {
    return { use: "commercial", density: COMMERCIAL_DENSITY[Math.floor((tile - TileValues.CZB) / 9) % 5] };
  }

  if (tile === TileValues.INDCLR) {
    return { use: "industrial", density: 0 };
  }

  if (tile >= TileValues.IZB && tile < TileValues.PORTBASE) {
    return { use: "industrial", density: INDUSTRIAL_DENSITY[Math.floor((tile - TileValues.IZB) / 9) % 4] };
  }

  return null;
}

// Is this tile part of a building? Empty zoned lots do not count.
export function isBuildingTile(tile: number): boolean {
  if (tile >= TileValues.CHURCH1BASE && tile <= TileValues.CHURCH7LAST) {
    return true;
  }

  if (tile < TileValues.RESBASE || tile > TileValues.LASTZONE) {
    return false;
  }

  const emptyResidential = tile >= TileValues.RESBASE && tile < TileValues.HOUSE;
  const emptyCommercial = tile >= TileValues.COMBASE && tile < TileValues.COMBASE + 9;
  const emptyIndustrial = tile >= TileValues.INDBASE && tile <= TileValues.LASTIND;
  return !(emptyResidential || emptyCommercial || emptyIndustrial);
}

function network(tile: number): string | null {
  if (tile >= TileValues.ROADBASE && tile <= TileValues.LASTROAD) {
    return "road";
  }

  if (tile >= TileValues.POWERBASE && tile <= TileValues.LASTPOWER) {
    return "wire";
  }

  if (tile >= TileValues.RAILBASE && tile <= TileValues.LASTRAIL) {
    return "rail";
  }

  return null;
}

// When a road, rail line or wire is laid, its neighbours are redrawn to join up with it. Those neighbours
// are not being built, so they need no permit.
export function isOnlyRedrawn(oldTile: number, newTile: number): boolean {
  if (oldTile === newTile) {
    return true;
  }

  const oldNetwork = network(oldTile);
  return oldNetwork !== null && oldNetwork === network(newTile);
}

// The player's tools ask here before they change the map. changes lists every tile the tool would write.
export function checkTool(map: ZonedMap, request: PermitRequest | null | undefined,
                          changes: TileChange[]): PermitResult {
  const town = map.zoning;
  if (town === undefined || town === null || request === undefined || request === null) {
    return APPROVED;
  }

  for (const change of changes) {
    const current = map.getTileValue(change.x, change.y);
    if (isOnlyRedrawn(current, change.value)) {
      continue;
    }

    const result = checkPermit(town, change, {
      density: request.density,
      housesOnBlock: request.addsHouse === true ? housesOnBlockOfLot(map, change.x, change.y) : undefined,
      label: request.label,
      replaces: isBuildingTile(current),
      use: request.use,
    });

    if (!result.ok) {
      return result;
    }
  }

  return APPROVED;
}

// How many single houses stand on the block of house lots centred on (x, y)
export function housesOnBlock(map: ZonedMap, x: number, y: number): number {
  let count = 0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (!map.testBounds(x + dx, y + dy)) {
        continue;
      }

      const tile = map.getTileValue(x + dx, y + dy);
      if (tile >= TileValues.LHTHR && tile <= TileValues.HHTHR) {
        count++;
      }
    }
  }

  return count;
}

// The same, given one empty lot on the block. The nine tiles of an empty block are numbered row by row, so an
// empty lot's tile says where on its block it is. Undefined if (x, y) is not an empty house lot.
function housesOnBlockOfLot(map: ZonedMap, x: number, y: number): number | undefined {
  const place = map.getTileValue(x, y) - TileValues.RESBASE;
  if (place < 0 || place > 8) {
    return undefined;
  }

  return housesOnBlock(map, x - (place % 3 - 1), y - (Math.floor(place / 3) - 1));
}

// How many single houses the zoning lets the block centred on (x, y) hold. The engine has room for 8.
export function housesAllowedOnBlock(map: ZonedMap, x: number, y: number): number {
  const district = map.zoning ? map.zoning.districtAt(x, y) : null;
  return district === null || district.housesPerBlock === undefined ? 8 : Math.min(8, district.housesPerBlock);
}

function hasHouses(map: ZonedMap, x: number, y: number): boolean {
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (!map.testBounds(x + dx, y + dy)) {
        continue;
      }

      const tile = map.getTileValue(x + dx, y + dy);
      if (tile >= TileValues.LHTHR && tile <= TileValues.HHTHR) {
        return true;
      }
    }
  }

  return false;
}

// The engine asks here before it puts a new 3x3 zone on the map, centred on (x, y). A zone that is shrinking
// or emptying needs no permit.
export function checkGrowth(map: ZonedMap, x: number, y: number, centreTile: number): PermitResult {
  const town = map.zoning;
  if (town === undefined || town === null) {
    return APPROVED;
  }

  const wanted = zoneOfCentreTile(centreTile);
  if (wanted === null || wanted.density === 0) {
    return APPROVED;
  }

  const currentTile = map.getTileValue(x, y);
  const current = zoneOfCentreTile(currentTile);
  let currentDensity = current === null || current.density === undefined ? 0 : current.density;
  if (currentTile === TileValues.FREEZ && hasHouses(map, x, y)) {
    currentDensity = 1;
  }

  if (current !== null && current.use === wanted.use && wanted.density !== undefined &&
      wanted.density <= currentDensity) {
    return APPROVED;
  }

  const request: PermitRequest = {
    density: wanted.density,
    label: wanted.label,
    replaces: currentDensity > 0 || (current === null && isBuildingTile(currentTile)),
    use: wanted.use,
  };

  const density = wanted.density === undefined ? 0 : wanted.density;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const result = checkPermit(town, { x: x + dx, y: y + dy }, request);
      if (!result.ok) {
        town.noteRefusedGrowth(x, y, result.category);
        noteGhost(town, x, y, centreTile, wanted.use, density, result);
        return result;
      }
    }
  }

  town.noteBuilt(x, y, wanted.use, density);
  return APPROVED;
}

function noteGhost(town: TownZoning, x: number, y: number, tile: number, use: string, density: number,
                   result: PermitResult): void {
  town.noteGhost({
    card: result.cardThatWouldChangeIt,
    category: result.category || "",
    density,
    reason: result.reason || "",
    rule: result.rule || "",
    tile,
    use,
    x,
    y,
  });
}

// The engine asks here before it builds a single house at (x, y), on the block centred on (blockX, blockY)
export function checkHouse(map: ZonedMap, x: number, y: number, blockX: number, blockY: number): PermitResult {
  const town = map.zoning;
  if (town === undefined || town === null) {
    return APPROVED;
  }

  const result = checkPermit(town, { x, y }, {
    density: 1,
    housesOnBlock: housesOnBlock(map, blockX, blockY),
    replaces: false,
    use: "residential",
  });

  if (result.ok) {
    town.noteBuilt(blockX, blockY, "residential", 1);
  } else if (result.rule === "housesPerBlock") {
    town.noteRefusedGrowth(blockX, blockY, result.category);
    noteGhost(town, blockX, blockY, TileValues.HOUSE, "residential", 1, result);
  }

  return result;
}
