/* CityCode. An addition to micropolisJS by Brendan Babb, December 2026.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { zoneOfCentreTile } from "./permits";
import * as TileValues from "./tileValues";
import { GoalsData, TownData, TownZoning } from "./zoning";

/*
 *
 * A town's two goals and its deadline, from the "goals" part of its town file. The clock starts when the
 * opening ends and the player's turn begins: what the town is like then is what the goals are measured
 * against. At the deadline the game shows an end report: both goals, how close the town came to each, and
 * who gained and who paid.
 *
 * A goal names a measure and either a gain ("gain": 3000 means at least 3,000 more than at the start of the
 * turn) or a floor ("atLeast": 22). The measures are the fields of TownMeasures, and "standingIn:<district>":
 * how many of the buildings that stood in that district at the start of the turn still stand, with the same
 * use at the same density. Nothing here says whether a result is good: a goal is met or it is not.
 *
 * This file has no browser code, so that the command-line check (tools/goals.js) measures the town exactly as
 * the game does.
 *
 */

// Everything the goals and the end report can be measured by
export interface TownMeasures {
  [measure: string]: number;
  population: number;
  // Residential lots with single houses on them, and those with apartments or towers
  houseLots: number;
  denserLots: number;
  // Lots where the rules hold back what the builders wanted
  heldBack: number;
  // Dollars a year to keep up the roads and rails, and the town's taxes at the last collection, for every
  // 1,000 residents
  roadUpkeepPerThousand: number;
  taxPerThousand: number;
  funds: number;
}

// A building that stood when the turn began: its lot's centre, and what was built there
export interface LotAtStart {
  x: number;
  y: number;
  use: string;
  density: number;
}

export interface GoalStatus {
  name: string;
  measure: string;
  // The measure at the start of the turn and now
  start: number;
  end: number;
  // True for a goal of a gain. now and target are then the gain so far and the gain wanted; for a floor, they
  // are the measure now and the floor.
  gain: boolean;
  now: number;
  target: number;
  met: boolean;
  // Written before the numbers, e.g. "$"
  prefix: string;
}

// What the goals need of the game: the date, the population and the budget, and the map
export interface GoalsSimulation {
  getDate(): { year: number };
  evaluation: { cityPop: number };
  budget: { roadMaintenanceBudget: number, taxFund: number, totalFunds: number };
}

export interface GoalsMap {
  width: number;
  height: number;
  zoning?: TownZoning | null;
  getTileValue(x: number, y: number): number;
  getTile(x: number, y: number): { isZone(): boolean };
}

export interface SavedGoals {
  startYear: number;
  deadline: number;
  atStart: TownMeasures;
  lotsAtStart?: { [district: string]: LotAtStart[] };
  reported: boolean;
}

const STANDING = "standingIn:";

function isHouse(value: number): boolean {
  return value >= TileValues.LHTHR && value <= TileValues.HHTHR;
}

function hasHouses(map: GoalsMap, x: number, y: number): boolean {
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (isHouse(map.getTileValue(x + dx, y + dy))) {
        return true;
      }
    }
  }

  return false;
}

export function measureTown(simulation: GoalsSimulation, map: GoalsMap): TownMeasures {
  let houseLots = 0;
  let denserLots = 0;

  for (let y = 1; y < map.height - 1; y++) {
    for (let x = 1; x < map.width - 1; x++) {
      if (!map.getTile(x, y).isZone()) {
        continue;
      }

      const zone = zoneOfCentreTile(map.getTileValue(x, y));
      if (zone === null || zone.use !== "residential") {
        continue;
      }

      if (zone.density !== undefined && zone.density >= 2) {
        denserLots++;
      } else if (hasHouses(map, x, y)) {
        houseLots++;
      }
    }
  }

  const population = simulation.evaluation.cityPop;
  const roadUpkeep = simulation.budget.roadMaintenanceBudget;

  return {
    denserLots,
    funds: simulation.budget.totalFunds,
    heldBack: map.zoning ? map.zoning.growthCounts().heldBack : 0,
    houseLots,
    population,
    roadUpkeepPerThousand: population > 0 ? Math.round(roadUpkeep * 10000 / population) / 10 : 0,
    taxPerThousand: population > 0 ? Math.round(simulation.budget.taxFund * 10000 / population) / 10 : 0,
  };
}

// The buildings of a district as it stands: lots with something built on them, not empty zoned lots
export function buildingsIn(map: GoalsMap, district: string): LotAtStart[] {
  const found: LotAtStart[] = [];
  if (!map.zoning) {
    return found;
  }

  for (let y = 1; y < map.height - 1; y++) {
    for (let x = 1; x < map.width - 1; x++) {
      if (!map.getTile(x, y).isZone() || map.zoning.districtKeyAt(x, y) !== district) {
        continue;
      }

      const zone = zoneOfCentreTile(map.getTileValue(x, y));
      if (zone !== null && zone.density !== undefined && zone.density > 0) {
        found.push({ x, y, use: zone.use, density: zone.density });
      }
    }
  }

  return found;
}

// How many of the given buildings still stand: the same use at the same density on the same lot
export function stillStanding(map: GoalsMap, lots: LotAtStart[]): number {
  return lots.filter((lot) => {
    if (!map.getTile(lot.x, lot.y).isZone()) {
      return false;
    }
    const zone = zoneOfCentreTile(map.getTileValue(lot.x, lot.y));
    return zone !== null && zone.use === lot.use && zone.density === lot.density;
  }).length;
}

export class TownGoals {
  // Set when the player's turn begins
  public startYear: number | null = null;
  public deadline: number | null = null;
  public atStart: TownMeasures | null = null;
  public lotsAtStart: { [district: string]: LotAtStart[] } = {};

  // True once the end report has been shown, so that it is shown once only
  public reported = false;

  private plan: GoalsData | null;

  constructor(town: TownData, private simulation: GoalsSimulation, private map: GoalsMap) {
    this.plan = town.goals || null;
  }

  // Does this town have goals?
  public exist(): boolean {
    return this.plan !== null && this.plan.list.length > 0;
  }

  // Starts the clock, as the player's turn begins
  public start(): void {
    if (this.plan === null || !this.exist()) {
      return;
    }

    this.startYear = this.simulation.getDate().year;
    this.deadline = this.startYear + this.plan.years;
    this.takeStock();
    this.atStart = this.measure();
    this.reported = false;
  }

  // Notes the buildings that stand in each district a goal keeps watch on
  private takeStock(): void {
    this.lotsAtStart = {};
    for (const goal of this.plan ? this.plan.list : []) {
      if (goal.measure.indexOf(STANDING) === 0) {
        const district = goal.measure.slice(STANDING.length);
        this.lotsAtStart[district] = buildingsIn(this.map, district);
      }
    }
  }

  public hasStarted(): boolean {
    return this.startYear !== null;
  }

  public measure(): TownMeasures {
    const measures = measureTown(this.simulation, this.map);
    for (const district of Object.keys(this.lotsAtStart)) {
      measures[STANDING + district] = stillStanding(this.map, this.lotsAtStart[district]);
    }
    return measures;
  }

  public yearsLeft(): number {
    return this.deadline === null ? 0 : Math.max(0, this.deadline - this.simulation.getDate().year);
  }

  // Has the deadline come?
  public isDue(): boolean {
    return this.deadline !== null && this.simulation.getDate().year >= this.deadline;
  }

  // Each goal as it stands
  public status(now?: TownMeasures): GoalStatus[] {
    const atStart = this.atStart;
    if (this.plan === null || atStart === null) {
      return [];
    }

    const measures = now || this.measure();

    return this.plan.list.map((goal) => {
      const start = atStart[goal.measure];
      const end = measures[goal.measure];
      if (start === undefined || end === undefined) {
        throw new Error("Unknown measure for a goal: " + goal.measure);
      }

      if (goal.gain !== undefined) {
        return { name: goal.name, measure: goal.measure, start, end, gain: true, now: end - start,
                 target: goal.gain, met: end - start >= goal.gain, prefix: goal.prefix || "" };
      }

      const floor = goal.atLeast || 0;
      return { name: goal.name, measure: goal.measure, start, end, gain: false, now: end, target: floor,
               met: end >= floor, prefix: goal.prefix || "" };
    });
  }

  // Have all the goals been met?
  public allMet(now?: TownMeasures): boolean {
    const status = this.status(now);
    return status.length > 0 && status.every((goal) => goal.met);
  }

  public brief(): string {
    return this.plan === null ? "" : this.plan.brief;
  }

  public save(saveData: { goals?: SavedGoals }): void {
    if (this.startYear === null || this.deadline === null || this.atStart === null) {
      return;
    }

    saveData.goals = { startYear: this.startYear, deadline: this.deadline, atStart: this.atStart,
                       lotsAtStart: this.lotsAtStart, reported: this.reported };
  }

  // A game saved before goals were kept starts its clock now
  public load(saveData: { goals?: SavedGoals }): void {
    if (!this.exist()) {
      return;
    }

    if (!saveData.goals) {
      this.start();
      return;
    }

    this.startYear = saveData.goals.startYear;
    this.deadline = saveData.goals.deadline;
    this.atStart = saveData.goals.atStart;
    this.reported = !!saveData.goals.reported;

    // A game saved before the goals kept watch on buildings: they are counted from now
    this.lotsAtStart = saveData.goals.lotsAtStart || {};
    const missing = this.plan === null ? [] : this.plan.list.filter((goal) => goal.measure.indexOf(STANDING) === 0 &&
      this.lotsAtStart[goal.measure.slice(STANDING.length)] === undefined);
    if (missing.length > 0) {
      this.takeStock();
      const now = this.measure();
      for (const goal of missing) {
        this.atStart[goal.measure] = now[goal.measure];
      }
    }
  }
}
