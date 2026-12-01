/* Plat & Ballot. An addition to micropolisJS by Brendan Babb, November 2026.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import * as fs from "fs";
import * as path from "path";

import { renewalVote } from "../src/ballot";
import { autoLine, decodeLine, encodeLine, paintLine } from "../src/growthLine";
import { checkPermit } from "../src/permits";
import { CardData, TownData, TownZoning } from "../src/zoning";

function readJSON(...parts: string[]) {
  return JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", ...parts), "utf8"));
}

const millData: TownData = readJSON("towns", "mill.json");
const cards: { [id: string]: CardData } = {};
for (const file of fs.readdirSync(path.join(__dirname, "..", "data", "cards")).filter((name) => /\.json$/.test(name))) {
  const card: CardData = readJSON("cards", file);
  cards[card.id] = card;
}

const HOUSES = "end-one-house-per-lot";
const LINE = "draw-the-line";
const PENNY = "a-penny-for-projects";

// One lot in each of Mill Lakes' districts
const HOUSE_LOT = { x: 10, y: 10 };
const SHOP_STREET = { x: 10, y: 43 };
const DOWNTOWN = { x: 50, y: 43 };
const MILLS = { x: 70, y: 5 };
const LAKE_PARK = { x: 78, y: 63 };

const APARTMENTS = { use: "residential", density: 2 };
const TOWERS = { use: "residential", density: 3 };

function mill(): TownZoning {
  return new TownZoning(millData, cards);
}

// A line with everything west of x = 60 inside it
function westernLine(town: TownZoning): boolean[] {
  const line: boolean[] = [];
  for (let y = 0; y < town.height; y++) {
    for (let x = 0; x < town.width; x++) {
      line.push(x < 60);
    }
  }

  return line;
}

describe("every ordinance card", () => {
  it("should say what it does, who gains, who pays, when, and where it comes from", () => {
    for (const id of Object.keys(cards)) {
      for (const field of ["name", "kind", "what", "gains", "pays", "when", "source"]) {
        expect([id, field, typeof (cards[id] as any)[field]]).toEqual([id, field, "string"]);
      }
    }
  });

  it("should do something: change rules, draw a line or raise a tax", () => {
    for (const id of Object.keys(cards)) {
      const card = cards[id];
      expect([id, card.changes !== undefined || card.line !== undefined || card.tax !== undefined]).toEqual([id, true]);
    }
  });

  it("should include the first set of cards", () => {
    expect(Object.keys(cards).sort()).toEqual([PENNY, LINE, HOUSES, "loosen-preservation", "smaller-minimum-lots"].sort());
  });
});

describe("End one-house-per-lot zoning", () => {
  it("should allow apartments on house lots while it is in play, and not before or after", () => {
    const town = mill();
    expect(checkPermit(town, HOUSE_LOT, APARTMENTS).ok).toBe(false);

    town.setOrdinances([HOUSES], null);
    expect(town.isInPlay(HOUSES)).toBe(true);
    expect(checkPermit(town, HOUSE_LOT, APARTMENTS).ok).toBe(true);

    town.setOrdinances([], null);
    expect(checkPermit(town, HOUSE_LOT, APARTMENTS).ok).toBe(false);
  });

  it("should still refuse towers, in new words, and name no card, since the card is already in play", () => {
    const town = mill();
    town.setOrdinances([HOUSES], null);

    const result = checkPermit(town, HOUSE_LOT, TOWERS);
    expect(result.ok).toBe(false);
    expect(result.reason).toBe("This lot is zoned for houses and apartments. You asked for apartment towers.");
    expect(result.category).toBe("Zoned for houses and apartments");
    expect(result.cardThatWouldChangeIt).toBeNull();
  });

  it("should change only the districts that name it", () => {
    const town = mill();
    town.setOrdinances([HOUSES], null);

    expect(town.districtRules("H").maxDensity).toBe(2);
    expect(town.districtRules("D").maxDensity).toBe(3);
    expect(town.districtRules("I").zonedFor).toBe("mills and industry");
    expect(town.districtRules("P").maxDensity).toBe(0);
    expect(checkPermit(town, HOUSE_LOT, { use: "commercial", density: 1 }).ok).toBe(false);
  });

  it("should leave the town's own data as it was", () => {
    const town = mill();
    town.setOrdinances([HOUSES], null);

    expect(millData.districts.H.maxDensity).toBe(1);
    expect(millData.districts.H.zonedFor).toBe("houses only");
  });

  it("should ignore a card that does not exist", () => {
    const town = mill();
    town.setOrdinances(["no-such-card"], null);

    expect(town.cardsInPlay()).toEqual([]);
    expect(checkPermit(town, HOUSE_LOT, APARTMENTS).ok).toBe(false);
  });
});

describe("Draw the line", () => {
  it("should refuse all new building outside the line, and say that the card in play is why", () => {
    const town = mill();
    town.setOrdinances([LINE], westernLine(town));

    const result = checkPermit(town, { x: 100, y: 30 }, { use: "residential", density: 1 });
    expect(result.ok).toBe(false);
    expect(result.rule).toBe("newBuilding");
    expect(result.reason).toBe("This lot is outside the growth line. Nothing new gets built out here.");
    expect(result.category).toBe("Outside the growth line");
    expect(result.cardThatWouldChangeIt).toEqual({ id: LINE, inPlay: true, name: "Draw the line" });

    expect(checkPermit(town, { x: 100, y: 30 }, { use: "road" }).ok).toBe(false);
    expect(checkPermit(town, MILLS, { use: "industrial", density: 1 }).ok).toBe(false);
  });

  it("should still let a lot outside the line be cleared", () => {
    const town = mill();
    town.setOrdinances([LINE], westernLine(town));

    expect(checkPermit(town, { x: 100, y: 30 }, { use: "bulldoze", replaces: true }).ok).toBe(true);
  });

  it("should allow one step more density inside the line", () => {
    const town = mill();
    town.setOrdinances([LINE], westernLine(town));

    expect(town.insideLine(HOUSE_LOT.x, HOUSE_LOT.y)).toBe(true);
    expect(checkPermit(town, HOUSE_LOT, APARTMENTS).ok).toBe(true);
    expect(checkPermit(town, SHOP_STREET, { use: "commercial", density: 2 }).ok).toBe(true);
    expect(checkPermit(town, DOWNTOWN, TOWERS).ok).toBe(true);
  });

  it("should still refuse two steps more, and name the card that would allow it", () => {
    const town = mill();
    town.setOrdinances([LINE], westernLine(town));

    const result = checkPermit(town, HOUSE_LOT, TOWERS);
    expect(result.ok).toBe(false);
    expect(result.reason).toBe("This lot is zoned for houses and apartments. You asked for apartment towers.");
    expect(result.cardThatWouldChangeIt).toEqual({ id: HOUSES, inPlay: false, name: "End one-house-per-lot zoning" });
  });

  it("should add to the other card: towers on a house lot with both in play", () => {
    const town = mill();
    town.setOrdinances([HOUSES, LINE], westernLine(town));

    expect(checkPermit(town, HOUSE_LOT, TOWERS).ok).toBe(true);
  });

  it("should not let homes into the parks, inside the line or not", () => {
    const town = mill();
    const everywhere = westernLine(town).map(() => true);
    town.setOrdinances([LINE], everywhere);

    expect(checkPermit(town, LAKE_PARK, { use: "residential", density: 1 }).ok).toBe(false);
    expect(checkPermit(town, LAKE_PARK, { use: "park" }).ok).toBe(true);
  });

  it("should leave a preservation district as it is", () => {
    const preserved = {
      allows: ["residential"], maxDensity: 1, name: "Old town", newBuilding: true, replaceExisting: false,
      zonedFor: "houses only",
    };
    const town = new TownZoning({
      archetype: "Test", districtMap: { default: "O", shapes: [] }, districts: { O: preserved }, id: "test",
      name: "Testville", rule: "", seed: 1,
    }, cards);
    town.setOrdinances([LINE], westernLine(town));

    expect(checkPermit(town, HOUSE_LOT, APARTMENTS).ok).toBe(false);
  });

  it("should do nothing without a line, or with a line of the wrong size", () => {
    const town = mill();
    town.setOrdinances([LINE], null);
    expect(town.insideLine(100, 30)).toBeNull();
    expect(checkPermit(town, { x: 100, y: 30 }, { use: "residential", density: 1 }).ok).toBe(true);

    town.setOrdinances([LINE], [true, false]);
    expect(checkPermit(town, { x: 100, y: 30 }, { use: "residential", density: 1 }).ok).toBe(true);
  });

  it("should let apartments on to the shop streets too, with offices beside the shops", () => {
    const town = mill();
    expect(checkPermit(town, SHOP_STREET, APARTMENTS).cardThatWouldChangeIt).toEqual(
      { id: HOUSES, inPlay: false, name: "End one-house-per-lot zoning" });

    town.setOrdinances([HOUSES], null);
    expect(town.districtRules("S").zonedFor).toBe("apartments, shops and offices");
    expect(checkPermit(town, SHOP_STREET, APARTMENTS).ok).toBe(true);
    expect(checkPermit(town, SHOP_STREET, TOWERS).ok).toBe(false);
  });

  it("should show the districts' own rules in the key, with the line left aside", () => {
    const town = mill();
    expect(town.districtRulesInsideLine("H")).toBeNull();

    town.setOrdinances([LINE], westernLine(town));

    expect(town.districtRules("H").zonedFor).toBe("houses only");
    expect(town.districtRules("H").newBuilding).toBe(true);
    expect((town.districtRulesInsideLine("H") as any).zonedFor).toBe("houses and apartments");
  });
});

describe("drawing a growth line", () => {
  const centre = { x: 10, y: 10 };

  it("should take in most of the town, with room to spare, and leave the farthest outpost out", () => {
    const built = [];
    for (let x = 6; x <= 14; x++) {
      built.push({ x, y: 10 });
    }
    built.push({ x: 19, y: 10 });

    const line = autoLine(20, 20, centre, built, 0.8, 2);
    expect(line.length).toBe(400);
    expect(line[10 * 20 + 10]).toBe(true);
    expect(line[10 * 20 + 16]).toBe(true);
    expect(line[10 * 20 + 17]).toBe(false);
    expect(line[10 * 20 + 19]).toBe(false);
  });

  it("should draw a small line about the centre of a town with nothing built", () => {
    const line = autoLine(20, 20, centre, [], 0.8, 2);
    expect(line[10 * 20 + 12]).toBe(true);
    expect(line[10 * 20 + 13]).toBe(false);
  });

  it("should be redrawn by hand, a square of lots at a time", () => {
    const line = autoLine(20, 20, centre, [], 0.8, 2);

    expect(paintLine(line, 20, 20, 17, 10, 1, true)).toBe(true);
    expect(line[10 * 20 + 16]).toBe(true);
    expect(line[11 * 20 + 18]).toBe(true);
    expect(line[10 * 20 + 19]).toBe(false);

    expect(paintLine(line, 20, 20, 17, 10, 1, true)).toBe(false);
    expect(paintLine(line, 20, 20, 10, 10, 1, false)).toBe(true);
    expect(line[10 * 20 + 10]).toBe(false);
  });

  it("should not paint off the edge of the map", () => {
    const line = autoLine(20, 20, centre, [], 0.8, 2);

    expect(paintLine(line, 20, 20, 0, 0, 1, true)).toBe(true);
    expect(paintLine(line, 20, 20, 19, 19, 1, true)).toBe(true);
    expect(line.length).toBe(400);
  });

  it("should come back from a saved game as it was", () => {
    const line = autoLine(20, 20, centre, [], 0.8, 4);
    paintLine(line, 20, 20, 0, 0, 1, true);

    expect(decodeLine(encodeLine(line), 400)).toEqual(line);
    expect(decodeLine(encodeLine([true, true, false]), 3)).toEqual([true, true, false]);
    expect(encodeLine([false, false, true, false])).toBe("2,1,1");
  });

  it("should refuse a saved line that does not fit the map", () => {
    expect(decodeLine("2,1,1", 5)).toBeNull();
    expect(decodeLine("2,x,1", 3)).toBeNull();
    expect(decodeLine("2,-1,3", 4)).toBeNull();
    expect(decodeLine("", 4)).toBeNull();
    expect(decodeLine(null, 4)).toBeNull();
  });
});

describe("the renewal vote on a temporary tax", () => {
  const rules = cards[PENNY].tax!.vote;

  it("should renew a tax whose money all became projects, whatever the mood", () => {
    expect(renewalVote(rules, 1, 7, 0).renewed).toBe(true);
    expect(renewalVote(rules, 1, 7, 0.999).renewed).toBe(true);
  });

  it("should end a tax that built nothing, whatever the mood", () => {
    expect(renewalVote(rules, 0, 7, 0).renewed).toBe(false);
    expect(renewalVote(rules, 0, 7, 0.999).renewed).toBe(false);
  });

  it("should count every voter once", () => {
    const vote = renewalVote(rules, 0.5, 7, 0.5);
    expect(vote.yes + vote.no).toBe(100);
  });

  it("should go harder on a new tax where the ordinary tax is already high", () => {
    expect(renewalVote(rules, 1, 12, 0.5).yes).toBeLessThan(renewalVote(rules, 1, 7, 0.5).yes);
    expect(renewalVote(rules, 1, 4, 0.5).yes).toBeGreaterThan(renewalVote(rules, 1, 7, 0.5).yes);
  });

  it("should not renew on a tie", () => {
    expect(renewalVote({ base: 50, forProjects: 0, perTaxPoint: 0, swing: 0 }, 0, 7, 0.5)).toEqual(
      { yes: 50, no: 50, renewed: false });
  });
});
