/* Plat & Ballot. An addition to micropolisJS by Brendan Babb, November 2026.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import * as fs from "fs";
import * as path from "path";

import { lineFromShapes } from "../src/growthLine";
import { checkPermit } from "../src/permits";
import { CardData, TownData, TownZoning } from "../src/zoning";

const DATA = path.join(__dirname, "..", "data");

// The folders named "extra" hold towns and cards that are not in the repository, and may not be there
function readFolder(...parts: string[]): any[] {
  const folder = path.join(DATA, ...parts);
  if (!fs.existsSync(folder)) {
    return [];
  }
  return fs.readdirSync(folder).filter((file) => /\.json$/.test(file)).map(
    (file) => JSON.parse(fs.readFileSync(path.join(folder, file), "utf8")));
}

const cards: { [id: string]: CardData } = {};
const extraCards: CardData[] = readFolder("cards", "extra");
for (const card of readFolder("cards").concat(extraCards)) {
  cards[card.id] = card;
}

const mainTowns: TownData[] = readFolder("towns");
const extraTowns: TownData[] = readFolder("towns", "extra");
const towns: { [id: string]: any } = {};
for (const town of mainTowns.concat(extraTowns)) {
  towns[town.id] = town;
}

const WIDTH = 120;
const HEIGHT = 100;

function zoning(id: string): TownZoning {
  return new TownZoning(towns[id], cards, WIDTH, HEIGHT);
}

function onMap(point: number[]): boolean {
  return point[0] >= 0 && point[1] >= 0 && point[0] < WIDTH && point[1] < HEIGHT;
}

describe("the towns", () => {
  it("should be the five in the brief", () => {
    expect(mainTowns.map((town) => town.id).sort()).toEqual(["alder", "gullwick", "mill", "pelican", "redbud"]);
  });

  it("should each have a place in the list, and words for the town picker", () => {
    const orders = Object.keys(towns).map((id) => towns[id].order).sort();
    expect(orders).toEqual([1, 2, 3, 4, 5, 6].slice(0, orders.length));
    expect(orders.length).toBe(mainTowns.length + extraTowns.length);

    for (const id of Object.keys(towns)) {
      for (const field of ["name", "archetype", "constraint", "rule"]) {
        expect([id, field, typeof towns[id][field]]).toEqual([id, field, "string"]);
      }
    }
  });

  it("should each have a district map that names only districts the town defines", () => {
    for (const id of Object.keys(towns)) {
      expect(() => zoning(id)).not.toThrow();
    }
  });

  it("should name only cards that exist", () => {
    for (const id of Object.keys(towns)) {
      const town = towns[id];
      for (const cardId of town.startingCards || []) {
        expect([id, cardId, cards[cardId] !== undefined]).toEqual([id, cardId, true]);
      }

      for (const key of Object.keys(town.districts)) {
        const named = town.districts[key].cards || {};
        for (const rule of Object.keys(named)) {
          expect([id, key, named[rule], cards[named[rule]] !== undefined]).toEqual([id, key, named[rule], true]);
        }
      }
    }
  });

  it("should each have a plan for their opening that stays on the map", () => {
    for (const id of Object.keys(towns)) {
      const plan = towns[id].opening;
      const points: number[][] = [plan.centre].concat(plan.powerPlants, plan.reserved || []);
      if (plan.projectSite) {
        points.push(plan.projectSite);
      }
      for (const line of plan.trunkRoads.concat(plan.powerLines)) {
        points.push(...line);
      }

      for (const point of points) {
        expect([id, point, onMap(point)]).toEqual([id, point, true]);
      }
    }
  });

  it("should put each power plant where the zoning allows one", () => {
    for (const id of Object.keys(towns)) {
      const town = zoning(id);
      for (const site of towns[id].opening.powerPlants) {
        // A plant covers four tiles by four, from one tile up and left of its site
        for (const corner of [[-1, -1], [2, -1], [-1, 2], [2, 2]]) {
          const lot = { x: site[0] + corner[0], y: site[1] + corner[1] };
          expect([id, site, checkPermit(town, lot, { use: "utility" }).ok]).toEqual([id, site, true]);
        }
      }
    }
  });

  it("should name no real place", () => {
    // Real cities appear only in the cards' source notes
    const real = /Portland|Oklahoma|Boston|Minneapolis|Houston|Oregon|Massachusetts|Minnesota|Texas/i;
    for (const id of Object.keys(towns)) {
      expect([id, real.test(JSON.stringify(towns[id]))]).toEqual([id, false]);
    }

    for (const id of Object.keys(cards)) {
      const card: any = { ...cards[id], source: "" };
      expect([id, real.test(JSON.stringify(card))]).toEqual([id, false]);
    }
  });
});

describe("Alder Bend", () => {
  it("should be founded with a growth line, and a line to go with it", () => {
    expect(towns.alder.startingCards).toEqual(["draw-the-line"]);

    const line = lineFromShapes(WIDTH, HEIGHT, towns.alder.growthLine);
    const centre = towns.alder.opening.centre;
    expect(line.length).toBe(WIDTH * HEIGHT);
    expect(line[centre[1] * WIDTH + centre[0]]).toBe(true);
    expect(line[90 * WIDTH + 110]).toBe(false);
  });

  it("should take in its own power plants, trunk roads and power lines", () => {
    const line = lineFromShapes(WIDTH, HEIGHT, towns.alder.growthLine);
    const plan = towns.alder.opening;

    for (const site of plan.powerPlants) {
      expect([site, line[site[1] * WIDTH + site[0]]]).toEqual([site, true]);
    }

    for (const points of plan.powerLines) {
      for (const point of points) {
        expect([point, line[point[1] * WIDTH + point[0]]]).toEqual([point, true]);
      }
    }
  });

  it("should allow apartments on house lots inside the line and nothing new outside it", () => {
    const town = zoning("alder");
    town.setOrdinances(["draw-the-line"], lineFromShapes(WIDTH, HEIGHT, towns.alder.growthLine));

    expect(checkPermit(town, { x: 75, y: 40 }, { use: "residential", density: 2 }).ok).toBe(true);

    const outside = checkPermit(town, { x: 110, y: 90 }, { use: "residential", density: 1 });
    expect(outside.ok).toBe(false);
    expect(outside.category).toBe("Outside the growth line");
  });
});

describe("Gullwick", () => {
  const OLD_PORT = { x: 62, y: 50 };

  it("should refuse to replace what stands in the old port, and name the card that would change it", () => {
    const result = checkPermit(zoning("gullwick"), OLD_PORT, { use: "residential", density: 3, replaces: true });

    expect(result.ok).toBe(false);
    expect(result.rule).toBe("replaceExisting");
    expect(result.reason).toBe(
      "This lot is in the old port preservation district. What stands here may not be replaced.");
    expect(result.category).toBe("Preservation: The old port");
    expect(result.cardThatWouldChangeIt).toEqual(
      { id: "loosen-preservation", inPlay: false, name: "Loosen preservation" });
  });

  it("should refuse to clear a building in the old port, but allow building on an empty lot", () => {
    const town = zoning("gullwick");

    expect(checkPermit(town, OLD_PORT, { use: "bulldoze", replaces: true }).ok).toBe(false);
    expect(checkPermit(town, OLD_PORT, { use: "residential", density: 3, replaces: false }).ok).toBe(true);
  });

  it("should allow replacing once preservation is loosened", () => {
    const town = zoning("gullwick");
    town.setOrdinances(["loosen-preservation"], null);

    expect(checkPermit(town, OLD_PORT, { use: "residential", density: 3, replaces: true }).ok).toBe(true);
  });

  it("should not preserve anything while the town is still building itself", () => {
    const town = zoning("gullwick");

    town.setOpeningRunning(true);
    expect(checkPermit(town, OLD_PORT, { use: "residential", density: 3, replaces: true }).ok).toBe(true);

    town.setOpeningRunning(false);
    expect(checkPermit(town, OLD_PORT, { use: "residential", density: 3, replaces: true }).ok).toBe(false);
  });
});

describe("Pelican Junction", () => {
  it("should allow any lot to be built to any density", () => {
    const town = zoning("pelican");

    for (const use of ["residential", "commercial", "industrial"]) {
      expect(checkPermit(town, { x: 20, y: 20 }, { use, density: 3 }).ok).toBe(true);
      expect(checkPermit(town, { x: 100, y: 80 }, { use, density: 3 }).ok).toBe(true);
    }

    expect(checkPermit(town, { x: 62, y: 50 }, { use: "utility" }).ok).toBe(true);
  });
});

describe("Redbud Flats", () => {
  it("should refuse almost nothing at the edge", () => {
    const town = zoning("redbud");
    const EDGE = { x: 100, y: 20 };

    for (const use of ["residential", "commercial", "industrial"]) {
      expect(checkPermit(town, EDGE, { use, density: 3 }).ok).toBe(true);
    }
  });

  it("should still hold its old neighbourhoods to houses", () => {
    const town = zoning("redbud");
    const OLD = { x: 62, y: 38 };

    expect(checkPermit(town, OLD, { use: "residential", density: 1 }).ok).toBe(true);
    expect(checkPermit(town, OLD, { use: "residential", density: 2 }).ok).toBe(false);
  });
});

describe("the comparison of towns", () => {
  it("should have been worked out for every town and every card", () => {
    for (const id of Object.keys(towns)) {
      const file = path.join(DATA, "compare", extraTowns.some((town) => town.id === id) ? "extra" : "", id + ".json");
      const comparison = JSON.parse(fs.readFileSync(file, "utf8"));

      expect(comparison.id).toBe(id);
      expect(comparison.none.population).toBeGreaterThan(0);
      // An extra card is left out of the other towns' files, unless it changes something there
      const isExtraTown = extraTowns.some((town) => town.id === id);
      const expected = Object.keys(cards).filter(
        (cardId) => isExtraTown || comparison.cards[cardId] !== undefined || !extraCards.some((card) => card.id === cardId));
      expect(Object.keys(comparison.cards).sort()).toEqual(expected.sort());
    }
  });
});
