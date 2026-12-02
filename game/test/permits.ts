/* CityCode. An addition to micropolisJS by Brendan Babb, November 2026.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import * as fs from "fs";
import * as path from "path";

import {
  checkGrowth, checkHouse, checkPermit, checkTool, housesAllowedOnBlock, isBuildingTile, isOnlyRedrawn, zoneOfCentreTile, ZonedMap,
} from "../src/permits";
import * as TileValues from "../src/tileValues";
import { CardData, TownData, TownZoning } from "../src/zoning";

function readJSON(...parts: string[]) {
  return JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", ...parts), "utf8"));
}

const millData: TownData = readJSON("towns", "mill.json");
const card: CardData = readJSON("cards", "end-one-house-per-lot.json");
const mill = new TownZoning(millData, { [card.id]: card });

// One lot in each of Mill Lakes' districts
const HOUSE_LOT = { x: 10, y: 10 };
const SHOP_STREET = { x: 10, y: 43 };
const DOWNTOWN = { x: 50, y: 43 };
const MILLS = { x: 70, y: 5 };
const LAKE_PARK = { x: 78, y: 63 };

// A tiny town for the rules that Mill Lakes does not use
function makeTown(rules: object): TownZoning {
  const district = {
    allows: ["residential", "road"],
    maxDensity: 3,
    name: "Test",
    newBuilding: true,
    replaceExisting: true,
    zonedFor: "tests",
    ...rules,
  };

  return new TownZoning({
    archetype: "Test", districtMap: { default: "T", shapes: [] }, districts: { T: district }, id: "test",
    name: "Testville", rule: "", seed: 1,
  });
}

// A map of open land with the given tiles placed on it
function makeMap(town: TownZoning, tiles: { [key: string]: number } = {}): ZonedMap {
  return {
    getTileValue: (x: number, y: number) => tiles[x + "," + y] === undefined ? TileValues.DIRT : tiles[x + "," + y],
    testBounds: (x: number, y: number) => x >= 0 && y >= 0 && x < town.width && y < town.height,
    zoning: town,
  };
}

describe("checkPermit in Mill Lakes", () => {

  it("should approve houses on a house lot", () => {
    const result = checkPermit(mill, HOUSE_LOT, { use: "residential", density: 1 });

    expect(result).toEqual({ ok: true, reason: null, rule: null, cardThatWouldChangeIt: null, category: null });
  });

  it("should refuse apartments on a house lot, name the rule, and name the card that would change it", () => {
    const result = checkPermit(mill, HOUSE_LOT, { use: "residential", density: 2 });

    expect(result.ok).toBe(false);
    expect(result.rule).toBe("maxDensity");
    expect(result.reason).toBe("This lot is zoned for houses only. You asked for apartments.");
    expect(result.cardThatWouldChangeIt).toEqual({
      id: "end-one-house-per-lot", inPlay: false, name: "End one-house-per-lot zoning",
    });
    expect(result.category).toBe("Zoned for houses only");
  });

  it("should refuse shops on a house lot, and name no card, because none would change that", () => {
    const result = checkPermit(mill, HOUSE_LOT, { use: "commercial", density: 1 });

    expect(result.ok).toBe(false);
    expect(result.rule).toBe("allows");
    expect(result.reason).toBe("This lot is zoned for houses only. You asked for shops.");
    expect(result.cardThatWouldChangeIt).toBeNull();
  });

  it("should use the request's own label in a refusal", () => {
    const result = checkPermit(mill, HOUSE_LOT, { use: "utility", label: "a coal power plant" });

    expect(result.reason).toBe("This lot is zoned for houses only. You asked for a coal power plant.");
  });

  it("should approve roads, wires, parks and civic buildings on a house lot", () => {
    for (const use of ["road", "wire", "park", "civic"]) {
      expect(checkPermit(mill, HOUSE_LOT, { use }).ok).toBe(true);
    }
  });

  it("should approve small shops on a shop street, but refuse offices", () => {
    expect(checkPermit(mill, SHOP_STREET, { use: "commercial", density: 1 }).ok).toBe(true);

    const result = checkPermit(mill, SHOP_STREET, { use: "commercial", density: 2 });
    expect(result.ok).toBe(false);
    expect(result.reason).toBe("This lot is zoned for houses and small shops. You asked for offices.");
  });

  it("should approve apartments and towers downtown, but refuse industry", () => {
    expect(checkPermit(mill, DOWNTOWN, { use: "residential", density: 2 }).ok).toBe(true);
    expect(checkPermit(mill, DOWNTOWN, { use: "residential", density: 3 }).ok).toBe(true);
    expect(checkPermit(mill, DOWNTOWN, { use: "commercial", density: 3 }).ok).toBe(true);

    const result = checkPermit(mill, DOWNTOWN, { use: "industrial", density: 1 });
    expect(result.ok).toBe(false);
    expect(result.reason).toBe("This lot is zoned for homes, shops and offices of any height. You asked for industry.");
  });

  it("should approve industry in the mill district, but refuse houses", () => {
    expect(checkPermit(mill, MILLS, { use: "industrial", density: 3 }).ok).toBe(true);
    expect(checkPermit(mill, MILLS, { use: "utility" }).ok).toBe(true);
    expect(checkPermit(mill, MILLS, { use: "residential", density: 1 }).ok).toBe(false);
  });

  it("should approve only parks, roads and wires in the lake parks", () => {
    expect(checkPermit(mill, LAKE_PARK, { use: "park" }).ok).toBe(true);
    expect(checkPermit(mill, LAKE_PARK, { use: "road" }).ok).toBe(true);

    const result = checkPermit(mill, LAKE_PARK, { use: "residential", density: 1 });
    expect(result.ok).toBe(false);
    expect(result.reason).toBe("This lot is zoned for parkland only. You asked for houses.");
  });

  it("should always allow a lot to be cleared", () => {
    for (const lot of [HOUSE_LOT, SHOP_STREET, DOWNTOWN, MILLS, LAKE_PARK]) {
      expect(checkPermit(mill, lot, { use: "bulldoze", replaces: true }).ok).toBe(true);
    }
  });

  it("should give every refusal a reason that is a sentence", () => {
    const uses = ["residential", "commercial", "industrial", "road", "rail", "wire", "park", "civic", "utility", "port"];

    for (const lot of [HOUSE_LOT, SHOP_STREET, DOWNTOWN, MILLS, LAKE_PARK]) {
      for (const use of uses) {
        for (const density of [1, 2, 3]) {
          const result = checkPermit(mill, lot, { use, density });
          if (!result.ok) {
            expect(result.reason).toMatch(/^This lot .+\.$/);
            expect(result.rule).not.toBeNull();
          }
        }
      }
    }
  });
});

describe("checkPermit's other rules", () => {

  it("should refuse to replace a building in a preservation district", () => {
    const town = makeTown({ replaceExisting: false });

    expect(checkPermit(town, { x: 1, y: 1 }, { use: "residential", density: 1 }).ok).toBe(true);

    const result = checkPermit(town, { x: 1, y: 1 }, { use: "residential", density: 2, replaces: true });
    expect(result.ok).toBe(false);
    expect(result.rule).toBe("replaceExisting");
    expect(result.category).toBe("Preservation: Test");
    expect(result.reason).toBe("This lot is in a preservation district. What stands here may not be replaced.");
  });

  it("should refuse to knock down a building in a preservation district, but allow clearing trees", () => {
    const town = makeTown({ replaceExisting: false });

    expect(checkPermit(town, { x: 1, y: 1 }, { use: "bulldoze", replaces: true }).ok).toBe(false);
    expect(checkPermit(town, { x: 1, y: 1 }, { use: "bulldoze", replaces: false }).ok).toBe(true);
  });

  it("should refuse all new building where none is allowed, in the district's own words", () => {
    const town = makeTown({ newBuilding: false, noBuildingReason: "This lot is outside the growth line." });

    const result = checkPermit(town, { x: 1, y: 1 }, { use: "road" });
    expect(result.ok).toBe(false);
    expect(result.rule).toBe("newBuilding");
    expect(result.category).toBe("No new building: Test");
    expect(result.reason).toBe("This lot is outside the growth line.");

    expect(checkPermit(town, { x: 1, y: 1 }, { use: "bulldoze" }).ok).toBe(true);
  });

  it("should approve anything off the edge of the district map", () => {
    expect(checkPermit(mill, { x: -1, y: 500 }, { use: "industrial", density: 3 }).ok).toBe(true);
  });
});

describe("lot size", () => {
  const lots: CardData = readJSON("cards", "smaller-minimum-lots.json");
  const house = { addsHouse: true, density: 1, label: "one more house on this block", use: "residential" };

  // A block of house lots centred on (10, 10), with houses on the first few of its lots
  function blockWith(town: TownZoning, houses: number): ZonedMap {
    const tiles: { [key: string]: number } = {};
    for (let place = 0; place < 9; place++) {
      const isHouse = place !== 4 && (place < 4 ? place : place - 1) < houses;
      tiles[(9 + place % 3) + "," + (9 + Math.floor(place / 3))] = isHouse ? TileValues.HOUSE : TileValues.RESBASE + place;
    }

    return makeMap(town, tiles);
  }

  function townWithLots(): TownZoning {
    const town = makeTown({ cards: { housesPerBlock: lots.id }, housesPerBlock: 4 });
    return new TownZoning(town.town, { [lots.id]: lots });
  }

  it("should refuse one more house on a block that has all its lot size allows, and name the card", () => {
    const town = townWithLots();
    const result = checkTool(blockWith(town, 4), house, [{ value: TileValues.HOUSE, x: 11, y: 11 }]);
    expect(result.ok).toBe(false);
    expect(result.rule).toBe("housesPerBlock");
    expect(result.reason).toBe("This block already has the 4 houses its lot size allows. You asked for one more house.");
    expect(result.category).toBe("Lot size: Test");
    expect(result.cardThatWouldChangeIt).toEqual({ id: lots.id, inPlay: false, name: lots.name });
  });

  it("should approve a house on a block with room, and any number where there is no lot size rule", () => {
    const town = townWithLots();
    expect(checkTool(blockWith(town, 3), house, [{ value: TileValues.HOUSE, x: 11, y: 11 }]).ok).toBe(true);

    const free = makeTown({});
    expect(checkTool(blockWith(free, 7), house, [{ value: TileValues.HOUSE, x: 11, y: 11 }]).ok).toBe(true);
  });

  it("should approve it once the card is in play", () => {
    const town = townWithLots();
    town.setOrdinances([lots.id], null);
    expect(checkTool(blockWith(town, 4), house, [{ value: TileValues.HOUSE, x: 11, y: 11 }]).ok).toBe(true);
  });

  it("should hold the town's own builders to the same rule, and count the block where they were refused", () => {
    const town = townWithLots();
    expect(housesAllowedOnBlock(blockWith(town, 0), 10, 10)).toBe(4);
    expect(checkHouse(blockWith(town, 3), 11, 11, 10, 10).ok).toBe(true);
    expect(town.refusedGrowthLots).toBe(0);
    expect(checkHouse(blockWith(town, 4), 11, 11, 10, 10).ok).toBe(false);
    expect(town.refusedGrowthLots).toBe(1);
    expect(town.refusedGrowthReasons()).toEqual({ "Lot size: Test": 1 });
  });

  it("should count a lot once, and take back what it saved, with or without reasons", () => {
    const town = townWithLots();
    town.noteRefusedGrowth(1, 1, "Zoned for houses only");
    town.noteRefusedGrowth(1, 1, "Lot size: Lots");
    expect(town.refusedGrowthLots).toBe(1);

    const loaded = townWithLots();
    loaded.setRefusedGrowth(town.getRefusedGrowth());
    loaded.setRefusedGrowth(["1,1", "2,2"]);
    expect(loaded.refusedGrowthLots).toBe(2);
    expect(loaded.refusedGrowthReasons()).toEqual({ "Zoned for houses only": 1 });
  });
});

describe("the town that wasn't built", () => {

  it("should keep a ghost of apartments refused on house lots, with the year, the rule and its sentence", () => {
    const town = new TownZoning(millData);
    town.setClock(() => 1957);
    const map = makeMap(town, { [HOUSE_LOT.x + "," + HOUSE_LOT.y]: TileValues.FREEZ });

    expect(checkGrowth(map, HOUSE_LOT.x, HOUSE_LOT.y, TileValues.RZB).ok).toBe(false);

    const ghost = town.ghostAt(HOUSE_LOT.x, HOUSE_LOT.y);
    expect(ghost).not.toBeNull();
    expect(ghost!.year).toBe(1957);
    expect(ghost!.tile).toBe(TileValues.RZB);
    expect(ghost!.use).toBe("residential");
    expect(ghost!.density).toBe(2);
    expect(ghost!.rule).toBe("maxDensity");
    expect(ghost!.reason).toContain("zoned for houses only");
    expect(town.growthCounts()).toEqual({ asked: 1, built: 0, heldBack: 1 });
  });

  it("should count growth that went ahead, and leave no ghost for it", () => {
    const town = new TownZoning(millData);
    const map = makeMap(town, { [DOWNTOWN.x + "," + DOWNTOWN.y]: TileValues.FREEZ });

    expect(checkGrowth(map, DOWNTOWN.x, DOWNTOWN.y, TileValues.RZB).ok).toBe(true);
    expect(town.ghostAt(DOWNTOWN.x, DOWNTOWN.y)).toBeNull();
    expect(town.growthCounts()).toEqual({ asked: 1, built: 1, heldBack: 0 });
  });

  it("should take a ghost away once what it wanted is built, but not for something smaller", () => {
    const town = new TownZoning(millData);
    town.noteGhost({ card: null, category: "", density: 2, reason: "", rule: "maxDensity", tile: TileValues.RZB,
                     use: "residential", x: 5, y: 5 });

    town.noteBuilt(5, 5, "residential", 1);
    expect(town.ghostAt(5, 5)).not.toBeNull();

    town.noteBuilt(5, 5, "residential", 2);
    expect(town.ghostAt(5, 5)).toBeNull();
  });

  it("should keep the denser of two refusals on one block in the same year", () => {
    const town = new TownZoning(millData);
    const base = { card: null, category: "", reason: "", rule: "", use: "residential", x: 5, y: 5 };
    town.noteGhost({ ...base, density: 2, tile: TileValues.RZB });
    town.noteGhost({ ...base, density: 1, tile: TileValues.HOUSE });
    expect(town.ghostAt(5, 5)!.tile).toBe(TileValues.RZB);
  });

  it("should keep a ghost of one more house on a block that has all its lot size allows", () => {
    const lots: CardData = { id: "lots", name: "Smaller lots" };
    const data = makeTown({ cards: { housesPerBlock: lots.id }, housesPerBlock: 1 }).town;
    const town = new TownZoning(data, { [lots.id]: lots });
    const tiles: { [key: string]: number } = {};
    for (let place = 0; place < 9; place++) {
      tiles[(9 + place % 3) + "," + (9 + Math.floor(place / 3))] = place === 0 ? TileValues.HOUSE : TileValues.RESBASE + place;
    }

    expect(checkHouse(makeMap(town, tiles), 11, 11, 10, 10).ok).toBe(false);
    const ghost = town.ghostAt(10, 10);
    expect(ghost!.tile).toBe(TileValues.HOUSE);
    expect(ghost!.card).toEqual({ id: lots.id, inPlay: false, name: lots.name });
  });

  it("should save and load its ghosts and counts", () => {
    const town = new TownZoning(millData);
    town.noteGhost({ card: null, category: "", density: 2, reason: "", rule: "", tile: TileValues.RZB,
                     use: "residential", x: 5, y: 5 });
    town.noteBuilt(7, 7, "commercial", 1);

    const loaded = new TownZoning(millData);
    loaded.setGhostLog(JSON.parse(JSON.stringify(town.getGhostLog())));
    expect(loaded.ghostAt(5, 5)).toEqual(town.ghostAt(5, 5));
    expect(loaded.growthCounts()).toEqual({ asked: 2, built: 1, heldBack: 1 });
  });
});

describe("the district map", () => {

  it("should paint later shapes over earlier ones", () => {
    // Downtown is painted over the end of a shop street
    expect(mill.districtKeyAt(39, 43)).toBe("S");
    expect(mill.districtKeyAt(40, 43)).toBe("D");
    expect(mill.districtKeyAt(0, 0)).toBe("H");
  });

  it("should let the planning board paint lots into another district, and then hold them to its rules", () => {
    const town = new TownZoning(millData);
    const map = makeMap(town, { [HOUSE_LOT.x + "," + HOUSE_LOT.y]: TileValues.FREEZ });
    expect(checkGrowth(map, HOUSE_LOT.x, HOUSE_LOT.y, TileValues.RZB).ok).toBe(false);

    const version = town.rulesVersion;
    expect(town.paintDistrict(HOUSE_LOT.x - 1, HOUSE_LOT.y - 1, HOUSE_LOT.x + 1, HOUSE_LOT.y + 1, "D")).toBe(9);
    expect(town.rulesVersion).toBeGreaterThan(version);
    expect(town.districtKeyAt(HOUSE_LOT.x, HOUSE_LOT.y)).toBe("D");
    expect(checkGrowth(map, HOUSE_LOT.x, HOUSE_LOT.y, TileValues.RZB).ok).toBe(true);

    // Painting a lot the colour it already is changes nothing
    const unchanged = town.rulesVersion;
    expect(town.paintDistrict(HOUSE_LOT.x, HOUSE_LOT.y, HOUSE_LOT.x, HOUSE_LOT.y, "D")).toBe(0);
    expect(town.rulesVersion).toBe(unchanged);
  });

  it("should save and load what the planning board painted", () => {
    const town = new TownZoning(millData);
    town.paintDistrict(0, 0, 2, 2, "D");

    const loaded = new TownZoning(millData);
    loaded.setPaintedDistricts(JSON.parse(JSON.stringify(town.getPaintedDistricts())));
    expect(loaded.districtKeyAt(1, 1)).toBe("D");
    expect(loaded.districtKeyAt(3, 3)).toBe("H");

    // A district the town no longer has is left out
    loaded.setPaintedDistricts({ "5,5": "nowhere" });
    expect(loaded.districtKeyAt(5, 5)).toBe("H");
  });

  it("should refuse to paint a district the town does not have", () => {
    expect(() => new TownZoning(millData).paintDistrict(0, 0, 1, 1, "nowhere")).toThrow();
  });

  it("should paint circles", () => {
    expect(mill.districtKeyAt(78, 63)).toBe("P");
    expect(mill.districtKeyAt(78, 71)).toBe("P");
    expect(mill.districtKeyAt(78, 72)).toBe("H");
  });

  it("should reject a shape that names an unknown district", () => {
    const data: TownData = { ...millData, districtMap: { default: "H", shapes: [{ district: "X", rect: [0, 0, 1, 1] }] } };

    expect(() => new TownZoning(data)).toThrow();
  });
});

describe("the planning board's own changes to a district's rules", () => {

  it("should change a district's density within the town file's limits, and no further", () => {
    const town = new TownZoning(millData, { [card.id]: card });
    const apartments = { use: "residential", density: 2 };
    expect(checkPermit(town, SHOP_STREET, apartments).ok).toBe(false);

    expect(town.editChoices("S", "maxDensity")).toEqual([1, 2]);
    expect(town.editDistrict("S", "maxDensity", 3)).toBe(false);
    expect(town.editDistrict("S", "maxDensity", 2)).toBe(true);
    expect(checkPermit(town, SHOP_STREET, apartments).ok).toBe(true);
    expect(town.districtRules("S").zonedFor).toBe("apartments, shops and offices");
    expect(town.districtRules("S").editedByBoard).toEqual(["maxDensity"]);

    // Setting the town's own rule again undoes the change
    expect(town.editDistrict("S", "maxDensity", 1)).toBe(true);
    expect(town.districtEdits()).toEqual([]);
    expect(checkPermit(town, SHOP_STREET, apartments).ok).toBe(false);
  });

  it("should leave alone a district the town file does not open to the board", () => {
    const town = new TownZoning(millData);
    expect(town.editChoices("H", "maxDensity")).toEqual([]);
    expect(town.editChoices("S", "replaceExisting")).toEqual([]);
    expect(town.editDistrict("H", "maxDensity", 2)).toBe(false);
    expect(town.editableDistricts()).toEqual(["S", "D"]);
  });

  it("should let a card raise the density on top of the board's change", () => {
    const town = new TownZoning(millData, { [card.id]: card });
    town.editDistrict("S", "maxDensity", 2);
    town.setOrdinances([card.id], null);
    expect(town.districtRules("S").maxDensity).toBe(3);
  });

  it("should turn preservation on and off where the town file allows it", () => {
    const town = makeTown({ edit: { replaceExisting: true } });
    const rebuild = { use: "residential", density: 1, replaces: true };
    expect(checkPermit(town, { x: 1, y: 1 }, rebuild).ok).toBe(true);
    expect(town.editDistrict("T", "replaceExisting", false)).toBe(true);
    expect(checkPermit(town, { x: 1, y: 1 }, rebuild).rule).toBe("replaceExisting");
    expect(town.editWouldAllow(1, 1, "replaceExisting", 1)).toBe(true);
  });

  it("should tell a ghost's story when a change to the district's rules would let the building go up", () => {
    const town = new TownZoning(millData);
    expect(town.editWouldAllow(SHOP_STREET.x, SHOP_STREET.y, "maxDensity", 2)).toBe(true);
    expect(town.editWouldAllow(SHOP_STREET.x, SHOP_STREET.y, "maxDensity", 3)).toBe(false);
    expect(town.editWouldAllow(HOUSE_LOT.x, HOUSE_LOT.y, "maxDensity", 2)).toBe(false);
  });

  it("should save and load the board's changes, leaving out any the town no longer allows", () => {
    const town = new TownZoning(millData);
    town.editDistrict("S", "maxDensity", 2);
    town.editDistrict("D", "maxDensity", 2);

    const loaded = new TownZoning(millData);
    loaded.setDistrictEdits({ ...JSON.parse(JSON.stringify(town.getDistrictEdits())), H: { maxDensity: 3 } });
    expect(loaded.districtRules("S").maxDensity).toBe(2);
    expect(loaded.districtRules("D").maxDensity).toBe(2);
    expect(loaded.districtRules("H").maxDensity).toBe(1);
  });
});

describe("translating the engine's tiles", () => {

  it("should recognise empty zones and their densest forms", () => {
    expect(zoneOfCentreTile(TileValues.FREEZ)).toEqual({ use: "residential", density: 0 });
    expect(zoneOfCentreTile(TileValues.RZB)).toEqual({ use: "residential", density: 2 });
    expect(zoneOfCentreTile(TileValues.RZB + 9 * 3)).toEqual({ use: "residential", density: 3 });
    expect(zoneOfCentreTile(TileValues.COMCLR)).toEqual({ use: "commercial", density: 0 });
    expect(zoneOfCentreTile(TileValues.CZB)).toEqual({ use: "commercial", density: 1 });
    expect(zoneOfCentreTile(TileValues.CZB + 9 * 4)).toEqual({ use: "commercial", density: 3 });
    expect(zoneOfCentreTile(TileValues.INDCLR)).toEqual({ use: "industrial", density: 0 });
    expect(zoneOfCentreTile(TileValues.IZB + 9 * 3)).toEqual({ use: "industrial", density: 3 });
    expect(zoneOfCentreTile(TileValues.STADIUM)).toBeNull();
  });

  it("should tell buildings from empty lots", () => {
    expect(isBuildingTile(TileValues.DIRT)).toBe(false);
    expect(isBuildingTile(TileValues.WOODS)).toBe(false);
    expect(isBuildingTile(TileValues.ROADS)).toBe(false);
    expect(isBuildingTile(TileValues.FREEZ)).toBe(false);
    expect(isBuildingTile(TileValues.COMCLR)).toBe(false);
    expect(isBuildingTile(TileValues.INDCLR)).toBe(false);
    expect(isBuildingTile(TileValues.HOUSE)).toBe(true);
    expect(isBuildingTile(TileValues.RZB)).toBe(true);
    expect(isBuildingTile(TileValues.CZB)).toBe(true);
    expect(isBuildingTile(TileValues.FIRESTATION)).toBe(true);
  });

  it("should treat a road joined up to its neighbour as redrawn, not built", () => {
    expect(isOnlyRedrawn(TileValues.ROADS, TileValues.INTERSECTION)).toBe(true);
    expect(isOnlyRedrawn(TileValues.DIRT, TileValues.ROADS)).toBe(false);
    expect(isOnlyRedrawn(TileValues.LHPOWER, TileValues.VROADPOWER)).toBe(false);
  });
});

describe("the player's tools", () => {

  // The nine tiles of a 3x3 zone centred on a lot
  function footprint(centre: { x: number, y: number }, centreTile: number) {
    const changes = [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        changes.push({ x: centre.x + dx, y: centre.y + dy, value: centreTile + dx + 3 * dy });
      }
    }

    return changes;
  }

  it("should refuse an apartment zone on house lots and approve it downtown", () => {
    const request = { use: "residential", density: 2 };

    expect(checkTool(makeMap(mill), request, footprint(HOUSE_LOT, TileValues.RZB)).ok).toBe(false);
    expect(checkTool(makeMap(mill), request, footprint(DOWNTOWN, TileValues.RZB)).ok).toBe(true);
  });

  it("should refuse a zone that is only partly inside a district that allows it", () => {
    // Downtown's left edge is at x = 40, so a zone centred on 40 has one column on a shop street
    const request = { use: "residential", density: 2 };

    expect(checkTool(makeMap(mill), request, footprint({ x: 40, y: 43 }, TileValues.RZB)).ok).toBe(false);
    expect(checkTool(makeMap(mill), request, footprint({ x: 41, y: 43 }, TileValues.RZB)).ok).toBe(true);
  });

  it("should not ask for a permit for a neighbouring road that is only redrawn", () => {
    // A road is laid in the mill district at (66, 5). Its neighbour at (65, 5), on a house lot, is an
    // existing road that is redrawn to join it.
    const town = makeTown({ allows: ["road"] });
    const data: TownData = { ...town.town, districtMap: { default: "T", shapes: [{ district: "N", rect: [0, 0, 65, 99] }] },
      districts: { ...town.town.districts, N: { ...town.town.districts.T, allows: [] } } };
    const zoning = new TownZoning(data);
    const map = makeMap(zoning, { "65,5": TileValues.ROADS });
    const changes = [{ x: 66, y: 5, value: TileValues.ROADS }, { x: 65, y: 5, value: TileValues.INTERSECTION }];

    expect(checkTool(map, { use: "road" }, changes).ok).toBe(true);
    expect(checkTool(map, { use: "road" }, [{ x: 64, y: 5, value: TileValues.ROADS }]).ok).toBe(false);
  });

  it("should need no permit for a tool that asks for none, or on a map with no zoning", () => {
    expect(checkTool(makeMap(mill), null, footprint(HOUSE_LOT, TileValues.RZB)).ok).toBe(true);

    const unzoned = { ...makeMap(mill), zoning: null };
    expect(checkTool(unzoned, { use: "industrial", density: 3 }, footprint(HOUSE_LOT, TileValues.IZB)).ok).toBe(true);
  });
});

describe("the town's own growth", () => {

  it("should not turn house lots into apartments", () => {
    const map = makeMap(mill, { [HOUSE_LOT.x + "," + HOUSE_LOT.y]: TileValues.FREEZ });

    const result = checkGrowth(map, HOUSE_LOT.x, HOUSE_LOT.y, TileValues.RZB);
    expect(result.ok).toBe(false);
    expect(result.rule).toBe("maxDensity");
  });

  it("should let downtown grow from houses to towers", () => {
    const map = makeMap(mill, { [DOWNTOWN.x + "," + DOWNTOWN.y]: TileValues.FREEZ });

    expect(checkGrowth(map, DOWNTOWN.x, DOWNTOWN.y, TileValues.RZB).ok).toBe(true);
    expect(checkGrowth(map, DOWNTOWN.x, DOWNTOWN.y, TileValues.RZB + 9 * 3).ok).toBe(true);
  });

  it("should keep shop street shops small", () => {
    const map = makeMap(mill, { [SHOP_STREET.x + "," + SHOP_STREET.y]: TileValues.COMCLR });

    expect(checkGrowth(map, SHOP_STREET.x, SHOP_STREET.y, TileValues.CZB).ok).toBe(true);
    expect(checkGrowth(map, SHOP_STREET.x, SHOP_STREET.y, TileValues.CZB + 9).ok).toBe(false);
  });

  it("should always let a zone shrink or empty", () => {
    // An apartment block on a house lot, as if left over from before a rule change
    const map = makeMap(mill, { [HOUSE_LOT.x + "," + HOUSE_LOT.y]: TileValues.RZB + 9 * 3 });

    expect(checkGrowth(map, HOUSE_LOT.x, HOUSE_LOT.y, TileValues.RZB).ok).toBe(true);
    expect(checkGrowth(map, HOUSE_LOT.x, HOUSE_LOT.y, TileValues.FREEZ).ok).toBe(true);
  });

  it("should build houses on house lots but not in the lake parks", () => {
    expect(checkHouse(makeMap(mill), HOUSE_LOT.x, HOUSE_LOT.y, HOUSE_LOT.x, HOUSE_LOT.y).ok).toBe(true);
    expect(checkHouse(makeMap(mill), LAKE_PARK.x, LAKE_PARK.y, LAKE_PARK.x, LAKE_PARK.y).ok).toBe(false);
  });
});
