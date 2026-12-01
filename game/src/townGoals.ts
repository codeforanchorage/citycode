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
 * A goal names a measure (one of the fields of TownMeasures) and either a gain ("gain": 3000 means at least
 * 3,000 more than at the start of the turn) or a floor ("atLeast": 22). Nothing here says whether a result is
 * good: a goal is met or it is not.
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
  // Dollars a year to keep up the roads and rails, for every 1,000 residents
  roadUpkeepPerThousand: number;
  funds: number;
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
}

// What the goals need of the game: the date, the population and the budget, and the map
export interface GoalsSimulation {
  getDate(): { year: number };
  evaluation: { cityPop: number };
  budget: { roadMaintenanceBudget: number, totalFunds: number };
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
  reported: boolean;
}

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
  };
}

export class TownGoals {
  // Set when the player's turn begins
  public startYear: number | null = null;
  public deadline: number | null = null;
  public atStart: TownMeasures | null = null;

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
    this.atStart = this.measure();
    this.reported = false;
  }

  public hasStarted(): boolean {
    return this.startYear !== null;
  }

  public measure(): TownMeasures {
    return measureTown(this.simulation, this.map);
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
                 target: goal.gain, met: end - start >= goal.gain };
      }

      const floor = goal.atLeast || 0;
      return { name: goal.name, measure: goal.measure, start, end, gain: false, now: end, target: floor,
               met: end >= floor };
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
                       reported: this.reported };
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
  }
}
