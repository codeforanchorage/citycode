/* Plat & Ballot. An addition to micropolisJS by Brendan Babb, November 2026.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

// A town's zoning is data: see data/towns/<id>.json. This module turns that data into something that can
// answer "which district is this lot in, and what are its rules?". It decides nothing itself: all decisions
// are made by checkPermit in permits.ts.

// The rules of one district
export interface DistrictRules {
  // The district's name, e.g. "House lots"
  name: string;

  // Completes the sentence "This lot is zoned for ...", e.g. "houses only"
  zonedFor: string;

  // Which uses may be built: any of residential, commercial, industrial, road, rail, wire, park, civic,
  // utility, port
  allows: string[];

  // How dense homes, shops and industry may become: 1 (houses, small shops), 2 (apartments, offices) or 3 (towers)
  maxDensity: number;

  // Preservation: if false, nothing that stands here may be knocked down or built over
  replaceExisting: boolean;

  // If false, nothing new may be built here at all (outside a growth line, a military reserve)
  newBuilding: boolean;

  // The colour that tints this district in the Zones view, as a CSS colour. Colours tell districts apart and
  // nothing more: none of them means good or bad
  colour?: string;

  // Optional plain sentences used when the last two rules refuse a permit
  noBuildingReason?: string;
  noReplacingReason?: string;

  // Optional: for each rule (allows, maxDensity, replaceExisting, newBuilding), the id of the ordinance card
  // that would change it
  cards?: { [rule: string]: string };
}

// Districts are painted on to the map in order: later shapes cover earlier ones.
export interface DistrictShape {
  district: string;

  // [left, top, right, bottom], in tiles, inclusive
  rect?: number[];

  // [centreX, centreY, radius], in tiles
  circle?: number[];
}

export interface TownData {
  id: string;
  name: string;
  archetype: string;
  rule: string;
  seed: number;
  districts: { [key: string]: DistrictRules };
  districtMap: {
    default: string;
    shapes: DistrictShape[];
  };
}

export interface CardData {
  id: string;
  name: string;
}

const DEFAULT_WIDTH = 120;
const DEFAULT_HEIGHT = 100;

export class TownZoning {
  public readonly town: TownData;
  public readonly width: number;
  public readonly height: number;
  private readonly cards: { [id: string]: CardData };
  // How many lots the engine has wanted to build up, and been refused
  public refusedGrowthLots = 0;

  private readonly refusedGrowth: { [lot: string]: boolean } = {};
  private readonly keys: string[];
  private readonly grid: number[];

  constructor(town: TownData, cards: { [id: string]: CardData } = {}, width: number = DEFAULT_WIDTH,
              height: number = DEFAULT_HEIGHT) {
    this.town = town;
    this.cards = cards;
    this.width = width;
    this.height = height;
    this.keys = Object.keys(town.districts);
    this.grid = [];

    const defaultIndex = this.indexOfDistrict(town.districtMap.default);
    for (let i = 0; i < width * height; i++) {
      this.grid.push(defaultIndex);
    }

    for (const shape of town.districtMap.shapes) {
      this.paint(shape);
    }
  }

  // The district keys, in the order the town file lists them
  public districtKeys(): string[] {
    return this.keys.slice();
  }

  // The lots where the town's own growth has been refused, for saving with a game
  public getRefusedGrowth(): string[] {
    return Object.keys(this.refusedGrowth);
  }

  public setRefusedGrowth(lots: string[]): void {
    for (const lot of lots) {
      if (!this.refusedGrowth[lot]) {
        this.refusedGrowth[lot] = true;
        this.refusedGrowthLots++;
      }
    }
  }

  public districtKeyAt(x: number, y: number): string | null {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) {
      return null;
    }

    return this.keys[this.grid[y * this.width + x]];
  }

  public districtAt(x: number, y: number): DistrictRules | null {
    const key = this.districtKeyAt(x, y);
    return key === null ? null : this.town.districts[key];
  }

  public card(id: string): CardData | null {
    return this.cards.hasOwnProperty(id) ? this.cards[id] : null;
  }

  // Records that the town's own growth was refused a permit on the lot centred on (x, y)
  public noteRefusedGrowth(x: number, y: number): void {
    const lot = x + "," + y;
    if (!this.refusedGrowth[lot]) {
      this.refusedGrowth[lot] = true;
      this.refusedGrowthLots++;
    }
  }

  private indexOfDistrict(key: string): number {
    const index = this.keys.indexOf(key);
    if (index === -1) {
      throw new Error("Town " + this.town.id + ": the district map names a district that is not defined: " + key);
    }

    return index;
  }

  private paint(shape: DistrictShape): void {
    const index = this.indexOfDistrict(shape.district);
    let left = 0;
    let top = 0;
    let right = -1;
    let bottom = -1;
    let inShape: (x: number, y: number) => boolean = () => true;

    if (shape.rect !== undefined && shape.rect.length === 4) {
      [left, top, right, bottom] = shape.rect;
    } else if (shape.circle !== undefined && shape.circle.length === 3) {
      const [centreX, centreY, radius] = shape.circle;
      left = Math.floor(centreX - radius);
      top = Math.floor(centreY - radius);
      right = Math.ceil(centreX + radius);
      bottom = Math.ceil(centreY + radius);
      inShape = (x, y) => (x - centreX) * (x - centreX) + (y - centreY) * (y - centreY) <= radius * radius;
    } else {
      throw new Error("Town " + this.town.id + ": a district shape needs a rect of 4 numbers or a circle of 3");
    }

    for (let y = Math.max(top, 0); y <= Math.min(bottom, this.height - 1); y++) {
      for (let x = Math.max(left, 0); x <= Math.min(right, this.width - 1); x++) {
        if (inShape(x, y)) {
          this.grid[y * this.width + x] = index;
        }
      }
    }
  }
}
