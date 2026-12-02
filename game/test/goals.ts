/* CityCode. An addition to micropolisJS by Brendan Babb, December 2026.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import * as fs from "fs";
import * as path from "path";

import * as TileValues from "../src/tileValues";
import { GoalsMap, GoalsSimulation, measureTown, SavedGoals, TownGoals } from "../src/townGoals";
import { TownData } from "../src/zoning";

const millData: TownData = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", "towns", "mill.json"), "utf8"));

// A small map: zone centres are listed, every other tile is dirt
function makeMap(): GoalsMap & { set(x: number, y: number, value: number, zone?: boolean): void } {
  const tiles: { [key: string]: number } = {};
  const zones: { [key: string]: boolean } = {};
  return {
    getTile: (x: number, y: number) => ({ isZone: () => !!zones[x + "," + y] }),
    getTileValue: (x: number, y: number) => tiles[x + "," + y] || TileValues.DIRT,
    height: 20,
    set(x: number, y: number, value: number, zone?: boolean) {
      tiles[x + "," + y] = value;
      zones[x + "," + y] = !!zone;
    },
    width: 20,
    zoning: null,
  };
}

function makeSimulation(year: number, population: number): GoalsSimulation & { year: number } {
  const simulation = {
    budget: { roadMaintenanceBudget: 400, taxFund: 100, totalFunds: 1000 },
    evaluation: { cityPop: population },
    getDate: () => ({ year: simulation.year }),
    year,
  };
  return simulation;
}

// A lot of single houses: an empty residential zone with a house beside its centre
function addHouseLot(map: ReturnType<typeof makeMap>, x: number, y: number) {
  map.set(x, y, TileValues.FREEZ, true);
  map.set(x + 1, y, TileValues.LHTHR);
}

describe("A town's goals", () => {
  test("Mill Lakes has two goals and a deadline", () => {
    expect(millData.goals).toBeDefined();
    expect(millData.goals!.list.length).toBe(2);
    expect(millData.goals!.years).toBeGreaterThan(0);
  });

  test("Lots of houses and lots of apartments are counted apart; an empty lot is neither", () => {
    const map = makeMap();
    addHouseLot(map, 3, 3);
    addHouseLot(map, 8, 3);
    map.set(3, 8, TileValues.RZB, true);
    map.set(8, 8, TileValues.FREEZ, true);

    const measured = measureTown(makeSimulation(1970, 2000), map);
    expect(measured.houseLots).toBe(2);
    expect(measured.denserLots).toBe(1);
    expect(measured.roadUpkeepPerThousand).toBe(200);
  });

  test("Nothing is measured until the player's turn begins", () => {
    const goals = new TownGoals(millData, makeSimulation(1970, 24000), makeMap());
    expect(goals.exist()).toBe(true);
    expect(goals.hasStarted()).toBe(false);
    expect(goals.status()).toEqual([]);
    expect(goals.isDue()).toBe(false);
  });

  test("A gain is counted from the start of the turn, and a floor from nothing", () => {
    const map = makeMap();
    for (let i = 0; i < 6; i++) {
      addHouseLot(map, 2 + 3 * i, 2);
    }
    const simulation = makeSimulation(1970, 24000);
    const town = { ...millData, goals: { ...millData.goals!, list: [
      { name: "More people", measure: "population", gain: 3000 },
      { name: "Lots of single houses", measure: "houseLots", atLeast: 5 },
    ] } };
    const goals = new TownGoals(town, simulation, map);
    goals.start();

    expect(goals.deadline).toBe(1970 + millData.goals!.years);
    expect(goals.allMet()).toBe(false);

    simulation.evaluation.cityPop = 27500;
    simulation.year = 1980;
    const status = goals.status();
    expect(status[0]).toMatchObject({ gain: true, now: 3500, target: 3000, met: true, start: 24000, end: 27500 });
    expect(status[1]).toMatchObject({ gain: false, now: 6, target: 5, met: true });
    expect(goals.allMet()).toBe(true);
    expect(goals.yearsLeft()).toBe(5);
    expect(goals.isDue()).toBe(false);

    // Two lots of houses built over. The lots are counted once a year, so this shows at the turn of the year.
    map.set(3, 2, TileValues.DIRT);
    map.set(6, 2, TileValues.DIRT);
    expect(goals.status()[1]).toMatchObject({ now: 6, met: true });
    simulation.year = 1981;
    expect(goals.status()[1]).toMatchObject({ now: 4, met: false });
    expect(goals.allMet()).toBe(false);

    simulation.year = 1985;
    expect(goals.isDue()).toBe(true);
    expect(goals.yearsLeft()).toBe(0);
  });

  test("The clock and the starting town are saved with a game, and come back", () => {
    const simulation = makeSimulation(1970, 24000);
    const goals = new TownGoals(millData, simulation, makeMap());
    goals.start();
    goals.reported = true;

    const saved: { goals?: SavedGoals } = {};
    goals.save(saved);
    const copy = JSON.parse(JSON.stringify(saved));

    simulation.year = 1978;
    const loaded = new TownGoals(millData, simulation, makeMap());
    loaded.load(copy);
    expect(loaded.startYear).toBe(1970);
    expect(loaded.deadline).toBe(goals.deadline);
    expect(loaded.atStart!.population).toBe(24000);
    expect(loaded.reported).toBe(true);
  });

  test("A game saved before goals were kept leaves the clock stopped until the game starts it", () => {
    const goals = new TownGoals(millData, makeSimulation(1974, 20000), makeMap());
    goals.load({});
    expect(goals.hasStarted()).toBe(false);
    expect(goals.isDue()).toBe(false);
    goals.start();
    expect(goals.startYear).toBe(1974);
    expect(goals.atStart!.population).toBe(20000);
  });

  test("A town without goals has none, and saves none", () => {
    const { goals: _, ...plain } = millData;
    const goals = new TownGoals(plain, makeSimulation(1970, 100), makeMap());
    goals.start();
    expect(goals.exist()).toBe(false);
    expect(goals.hasStarted()).toBe(false);
    const saved: { goals?: SavedGoals } = {};
    goals.save(saved);
    expect(saved.goals).toBeUndefined();
  });

  test("Buildings that still stand are counted against those that stood at the start, and saved", () => {
    const map = makeMap();
    // Every lot is in district S
    (map as any).zoning = { districtKeyAt: () => "S", growthCounts: () => ({ asked: 0, built: 0, heldBack: 0 }) };
    map.set(3, 3, TileValues.RZB, true);
    map.set(8, 3, TileValues.RZB, true);
    map.set(13, 3, TileValues.RZB, true);
    map.set(3, 8, TileValues.FREEZ, true);
    const town = { ...millData, goals: { ...millData.goals!, list: [
      { name: "Main Street as it is", measure: "standingIn:S", atLeast: 2 },
    ] } };
    const simulation = makeSimulation(1970, 1000);
    const goals = new TownGoals(town, simulation, map);
    goals.start();

    // The empty lot is not a building
    expect(goals.status()[0]).toMatchObject({ start: 3, now: 3, met: true });

    // One replaced by a taller building, one knocked down: counted at the turn of the year
    map.set(8, 3, TileValues.RZB + 27, true);
    map.set(13, 3, TileValues.DIRT, false);
    expect(goals.status()[0]).toMatchObject({ start: 3, now: 3 });
    simulation.year = 1971;
    expect(goals.status()[0]).toMatchObject({ start: 3, now: 1, met: false });

    const saved: { goals?: SavedGoals } = {};
    goals.save(saved);
    const loaded = new TownGoals(town, simulation, map);
    loaded.load(JSON.parse(JSON.stringify(saved)));
    expect(loaded.status()[0]).toMatchObject({ start: 3, now: 1 });

    // A game saved before buildings were watched counts them from when it is loaded
    delete saved.goals!.lotsAtStart;
    const older = new TownGoals(town, simulation, map);
    older.load(JSON.parse(JSON.stringify(saved)));
    expect(older.status()[0]).toMatchObject({ start: 2, now: 2 });
  });

  test("Taxes are counted for every 1,000 residents", () => {
    const simulation = makeSimulation(1970, 2000);
    simulation.budget.taxFund = 90;
    expect(measureTown(simulation, makeMap()).taxPerThousand).toBe(45);
  });

  test("A goal that names an unknown measure is an error", () => {
    const town = { ...millData, goals: { ...millData.goals!, list: [{ name: "x", measure: "nonsense", gain: 1 }] } };
    const goals = new TownGoals(town, makeSimulation(1970, 100), makeMap());
    goals.start();
    expect(() => goals.status()).toThrow(/nonsense/);
  });
});
