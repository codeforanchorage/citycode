/* Plat & Ballot. An addition to micropolisJS by Brendan Babb, November 2026.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

// The permit office. checkPermit is the one function that decides whether something may be built on a lot.
// The player's tools (see baseTool.js) and the engine's own growth (see zoneUtils.js and residential.js) both
// ask here, so the town never builds what the player would be refused.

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
}

export interface PermitResult {
  ok: boolean;

  // One plain sentence naming the rule, or null if the permit was approved
  reason: string | null;

  // The district rule that refused it: allows, maxDensity, replaceExisting or newBuilding
  rule: string | null;

  // The ordinance card that would change that rule, if there is one
  cardThatWouldChangeIt: { id: string, name: string } | null;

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

function askedFor(request: PermitRequest): string {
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
  const cards = district.cards;
  const card = cards !== undefined && cards[rule] !== undefined ? town.card(cards[rule]) : null;

  let category = "Zoned for " + district.zonedFor;
  if (rule === "newBuilding") {
    category = "No new building: " + district.name;
  } else if (rule === "replaceExisting") {
    category = "Preservation: " + district.name;
  }

  return {
    cardThatWouldChangeIt: card === null ? null : { id: card.id, name: card.name },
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

  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const result = checkPermit(town, { x: x + dx, y: y + dy }, request);
      if (!result.ok) {
        town.noteRefusedGrowth(x, y);
        return result;
      }
    }
  }

  return APPROVED;
}

// The engine asks here before it builds a single house at (x, y)
export function checkHouse(map: ZonedMap, x: number, y: number): PermitResult {
  const town = map.zoning;
  if (town === undefined || town === null) {
    return APPROVED;
  }

  return checkPermit(town, { x, y }, { use: "residential", density: 1, replaces: false });
}
