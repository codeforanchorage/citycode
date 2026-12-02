/* CityCode. An addition to micropolisJS by Brendan Babb, November 2026.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

// A town's zoning is data: see data/towns/<id>.json. This module turns that data into something that can
// answer "which district is this lot in, and what are its rules?". It decides nothing itself: all decisions
// are made by checkPermit in permits.ts.
//
// Ordinance cards are data too: see data/cards/<id>.json. A card in play changes the rules of some districts,
// or of the lots on one side of a growth line. setOrdinances works out the rules that are then in force.
//
// The player is the planning board: they may paint lots into another of the town's districts (paintDistrict).
// The district map is then the town file's map with the player's painting over it.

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

  // Optional: lot size. How many single houses may stand on one block of house lots. A block has room for 8,
  // so leave this out, or give 8, for no limit. It limits houses only: apartments are a matter of maxDensity
  housesPerBlock?: number;

  // The colour that tints this district in the Zones view, as a CSS colour. Colours tell districts apart and
  // nothing more: none of them means good or bad
  colour?: string;

  // Optional plain sentences used when the last two rules refuse a permit
  noBuildingReason?: string;
  noReplacingReason?: string;

  // Optional: a plain sentence used when a block already has the houses its lot size allows
  fullBlockReason?: string;

  // Optional: a few words to count refusals of new building under, e.g. "Outside the growth line"
  noBuildingCategory?: string;

  // Optional: for each rule (allows, maxDensity, replaceExisting, newBuilding, housesPerBlock), the id of the ordinance card
  // that would change it
  cards?: { [rule: string]: string };

  // Filled in by setOrdinances, never written in a town file: for each rule that a card in play has set, the
  // id of that card
  imposedBy?: { [rule: string]: string };

  // Optional: what the planning board may change in this district's own rules, and how far (see
  // DistrictEditLimits). A district without it cannot be edited
  edit?: DistrictEditLimits;

  // Filled in by setOrdinances, never written in a town file: the rules the planning board has changed here
  editedByBoard?: string[];
}

// How far the planning board may change one district's rules, written in the town file. The limits are the
// town's: they keep the board's hand on the rules short of what the cards do across the whole town.
export interface DistrictEditLimits {
  // The lowest and highest density the board may set, e.g. [1, 2]
  maxDensity?: number[];

  // If true, the board may turn preservation on or off here
  replaceExisting?: boolean;
}

// One district's rules as the planning board has set them, where they differ from the town file
export interface DistrictEdit {
  maxDensity?: number;
  replaceExisting?: boolean;
}

// The rules the planning board may edit
export const EDITABLE_RULES = ["maxDensity", "replaceExisting"];

// Districts are painted on to the map in order: later shapes cover earlier ones.
export interface DistrictShape {
  // Which district the shape paints. (Shapes are used for terrain and growth lines too, which have none.)
  district?: string;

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

  // Optional: what to suggest the player builds first, said when their turn comes
  firstTry?: string;
  seed: number;

  // Optional: the town's own terrain, painted over what the map generator makes (see mapGenerator.js)
  terrain?: Array<DistrictShape & { paint: string }>;

  // Optional: the town's two goals and its deadline (see townGoals.ts)
  goals?: GoalsData;
  // Optional, for a town with no goals: what to say on the town picker instead
  sandbox?: string;

  // Optional: cards that are in play when the town is founded, and the growth line that goes with them
  startingCards?: string[];
  growthLine?: DistrictShape[];
  districts: { [key: string]: DistrictRules };
  districtMap: {
    default: string;
    shapes: DistrictShape[];
  };
}

// One of a town's goals. It names a measure (see townGoals.ts) and either a gain over the start of the player's
// turn or a floor.
export interface GoalData {
  name: string;
  measure: string;
  gain?: number;
  atLeast?: number;
  // Written before the number, e.g. "$"
  prefix?: string;
}

export interface ProofStep {
  tax?: number;
  // Edits a district's rules: {"edit": "H", "maxDensity": 2}
  edit?: string;
  maxDensity?: number;
  replaceExisting?: boolean;
  card?: string;
  paint?: string;
  from?: string;
  lots?: number;
}

export interface GoalsData {
  // Game years from the start of the player's turn to the deadline
  years: number;
  // The goals in one line, for the town picker
  summary: string;
  // The goals in a few sentences, with the reason for them, for the Goals panel and the end report
  brief: string;
  list: GoalData[];
  // A way to meet both goals, for the check in tools/goals.js: steps taken at the start of the turn. A step
  // sets the tax rate ({"tax": 10}), plays or takes back a card ({"card": "draw-the-line"}), or paints the
  // built lots of one district nearest the middle of the town as another ({"paint": "D", "from": "H",
  // "lots": 6}).
  proof?: ProofStep[];
}

// One rule change that a card makes
export interface CardChange {
  // Which lots it changes:
  //   "named-districts": every district whose "cards" entry names this card
  //   "inside-line", "outside-line": the lots on that side of the card's growth line
  where: string;

  // Rules to replace outright, e.g. { "newBuilding": false }
  set?: Partial<DistrictRules>;

  // Steps of density to add, up to towers (3). Districts that allow no homes, shops or industry stay as they are
  raiseDensity?: number;

  // If true, districts where nothing may be replaced are left as they are
  skipPreservation?: boolean;
}

export interface CardData {
  id: string;
  name: string;

  // Where the card comes in the list of cards. Optional
  order?: number;

  // What sort of ordinance it is, in two or three words: "Growth boundary"
  kind?: string;

  // What the card does, who gains, who pays and when, each in a sentence or two
  what?: string;
  gains?: string;
  pays?: string;
  when?: string;

  // "Where this card comes from": the real city, named here and nowhere else in the game
  source?: string;

  // The rule changes the card makes while it is in play
  changes?: CardChange[];

  // Present if the card draws a growth line: how the first line is drawn (see growthLine.ts)
  line?: { coversShareOfTown: number, margin: number };

  // Present if the card is a temporary tax that pays for projects (see ordinances.js)
  tax?: {
    years: number,

    // How heavily the tax weighs on demand, and how much money it brings in, both in points of the tax rate
    points: number,
    raises: number,
    upkeepShare: number,
    parkTiles: number,
    vote: { base: number, forProjects: number, perTaxPoint: number, swing: number },
  };
}

// The town that wasn't built: one lot where the town's own builders wanted to put something up and a rule
// stopped them. The game draws each as a ghost of the building that was wanted (see ghostsView.js).
export interface Ghost {
  // The centre of the 3x3 zone
  x: number;
  y: number;

  // The centre tile of the building that was wanted, or the first house tile for one more house on a block
  tile: number;

  // What was wanted, as in a permit request
  use: string;
  density: number;

  // The game year of the most recent refusal
  year: number;

  // The refusal, as checkPermit gave it
  reason: string;
  rule: string;
  category: string;
  card: { id: string, name: string, inPlay: boolean } | null;
}

// A ghost the builders have not asked for again in this many years is taken off the map
export const GHOST_YEARS = 10;

const MAX_DENSITY = 3;

// What a district is zoned for, in the words of a refusal, once a card or the planning board has changed how
// dense it may be. Districts of industry alone keep the words their town file gave them.
const ZONED_FOR: { [uses: string]: string[] } = {
  "commercial": ["", "small shops", "shops and offices", "shops and offices of any height"],
  "residential": ["", "houses only", "houses and apartments", "homes of any height"],
  "residential,commercial": ["", "houses and small shops", "apartments, shops and offices",
                             "homes, shops and offices of any height"],
  "residential,commercial,industrial": ["", "houses, small shops and workshops",
                                        "apartments, offices and workshops",
                                        "homes, shops and workshops of any height"],
};

function zonedForAtDensity(rules: DistrictRules): string {
  const uses = ["residential", "commercial", "industrial"].filter((use) => rules.allows.indexOf(use) !== -1);
  const words = ZONED_FOR[uses.join(",")];
  return words !== undefined && words[rules.maxDensity] ? words[rules.maxDensity] : rules.zonedFor;
}

// What a district would be zoned for at the given density, in the words of a refusal
export function zonedForAt(rules: DistrictRules, density: number): string {
  return zonedForAtDensity({ ...rules, maxDensity: density });
}

// Returns the rules as they stand once a card's change has been made to them
function applyChange(rules: DistrictRules, change: CardChange, cardId: string): DistrictRules {
  if (change.skipPreservation === true && !rules.replaceExisting) {
    return rules;
  }

  const changed: DistrictRules = { ...rules, imposedBy: { ...rules.imposedBy } };
  const imposedBy = changed.imposedBy as { [rule: string]: string };

  if (change.raiseDensity !== undefined && rules.maxDensity >= 1 && rules.maxDensity < MAX_DENSITY) {
    changed.maxDensity = Math.min(MAX_DENSITY, rules.maxDensity + change.raiseDensity);
    changed.zonedFor = zonedForAtDensity(changed);
    imposedBy.maxDensity = cardId;
  }

  if (change.set !== undefined) {
    const set = change.set as { [rule: string]: unknown };
    const rulesByName = changed as unknown as { [rule: string]: unknown };
    for (const rule of Object.keys(set)) {
      rulesByName[rule] = set[rule];
      imposedBy[rule] = cardId;
    }
  }

  return changed;
}

// The town file's rules for a district, with the planning board's edits made to them
function withEdits(rules: DistrictRules, edit: DistrictEdit | undefined): DistrictRules {
  if (edit === undefined || Object.keys(edit).length === 0) {
    return rules;
  }

  const changed: DistrictRules = { ...rules, editedByBoard: Object.keys(edit) };
  if (edit.maxDensity !== undefined) {
    changed.maxDensity = edit.maxDensity;
    changed.zonedFor = zonedForAtDensity(changed);
  }
  if (edit.replaceExisting !== undefined) {
    changed.replaceExisting = edit.replaceExisting;
  }

  return changed;
}

function namesCard(rules: DistrictRules, cardId: string): boolean {
  const cards = rules.cards;
  return cards !== undefined && Object.keys(cards).some((rule) => cards[rule] === cardId);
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

  // For each such lot, the few words that name the rule which refused it. Empty if nobody recorded them
  private readonly refusedGrowth: { [lot: string]: string } = {};

  // The ghosts, by lot. Only the most recent refusal on each lot is kept
  private ghosts: { [lot: string]: Ghost } = {};

  // The lots the town's own builders have asked to build up, and those where they did
  private askedLots: { [lot: string]: boolean } = {};
  private builtLots: { [lot: string]: boolean } = {};

  // Goes up whenever a ghost is added, changed or taken away, so that the ghosts are drawn afresh
  public ghostVersion = 0;

  // Tells the game year. Set by the game; a town with no clock stays in year 0
  private clock: () => number = () => 0;

  // The lots the player has painted into another district, by lot, with the key of the district
  private painted: { [lot: string]: string } = {};

  // The districts whose rules the player has edited, by district key, with the rules as they set them
  private edits: { [key: string]: DistrictEdit } = {};

  // Goes up whenever the rules in force anywhere may have changed: a card played or taken back, or a
  // district painted
  public rulesVersion = 0;
  private readonly keys: string[];
  private readonly grid: number[];

  // The ordinance cards in play, and the growth line if one of them draws one: true for each lot inside it
  private inPlay: string[] = [];
  private line: boolean[] | null = null;

  // True while the town is building itself, before the player's turn: see setOpeningRunning
  private openingRunning = false;

  // The rules in force in each district, by district key: for the district as a whole, and for its lots
  // inside and outside the growth line
  private plain: { [key: string]: DistrictRules } = {};
  private inside: { [key: string]: DistrictRules } = {};
  private outside: { [key: string]: DistrictRules } = {};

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

    this.setOrdinances([], null);
  }

  // Puts ordinance cards in play, replacing any that were. line is the growth line, for a card that draws
  // one: an entry for every lot, row by row, true if the lot is inside. Cards are applied in the order given.
  public setOrdinances(cardIds: string[], line: boolean[] | null): void {
    this.rulesVersion++;
    this.inPlay = cardIds.filter((id) => this.card(id) !== null);
    this.line = line !== null && line.length === this.width * this.height ? line : null;
    this.plain = {};
    this.inside = {};
    this.outside = {};

    for (const key of this.keys) {
      let plain = withEdits(this.town.districts[key], this.edits[key]);
      if (this.openingRunning && !plain.replaceExisting) {
        plain = { ...plain, replaceExisting: true };
      }

      for (const change of this.changes("named-districts")) {
        if (namesCard(this.town.districts[key], change.cardId)) {
          plain = applyChange(plain, change.change, change.cardId);
        }
      }

      let inside = plain;
      let outside = plain;
      if (this.line !== null) {
        for (const change of this.changes("inside-line")) {
          inside = applyChange(inside, change.change, change.cardId);
        }

        for (const change of this.changes("outside-line")) {
          outside = applyChange(outside, change.change, change.cardId);
        }
      }

      this.plain[key] = plain;
      this.inside[key] = inside;
      this.outside[key] = outside;
    }
  }

  // Preservation protects what stands when the player arrives. While the town is still building itself there
  // is nothing yet to preserve, so until the opening is over the preservation rule is not in force.
  public setOpeningRunning(running: boolean): void {
    if (running !== this.openingRunning) {
      this.openingRunning = running;
      this.setOrdinances(this.inPlay, this.line);
    }
  }

  // The ids of the cards in play
  public cardsInPlay(): string[] {
    return this.inPlay.slice();
  }

  public isInPlay(cardId: string): boolean {
    return this.inPlay.indexOf(cardId) !== -1;
  }

  // Is this lot inside the growth line? Null if there is no line, or no such lot.
  public insideLine(x: number, y: number): boolean | null {
    if (this.line === null || x < 0 || y < 0 || x >= this.width || y >= this.height) {
      return null;
    }

    return this.line[y * this.width + x];
  }

  // The rules in force across a district, leaving aside the growth line. For the key of the Zones view.
  public districtRules(key: string): DistrictRules {
    return this.plain[key];
  }

  // The rules in force on a district's lots inside the growth line, or null if no line is drawn. For the
  // key of the Zones view, which says where the line makes a district denser.
  public districtRulesInsideLine(key: string): DistrictRules | null {
    return this.line === null ? null : this.inside[key];
  }

  // The district keys, in the order the town file lists them
  public districtKeys(): string[] {
    return this.keys.slice();
  }

  // The lots where the town's own growth has been refused, for saving with a game
  public getRefusedGrowth(): { [lot: string]: string } {
    return { ...this.refusedGrowth };
  }

  // Takes what getRefusedGrowth gave. An older saved game kept a plain list of lots, with no reasons
  public setRefusedGrowth(lots: string[] | { [lot: string]: string }): void {
    const reasons: { [lot: string]: string } = {};
    if (Array.isArray(lots)) {
      lots.forEach((lot) => reasons[lot] = "");
    } else {
      Object.keys(lots).forEach((lot) => reasons[lot] = typeof lots[lot] === "string" ? lots[lot] : "");
    }

    for (const lot of Object.keys(reasons)) {
      if (!this.refusedGrowth.hasOwnProperty(lot)) {
        this.refusedGrowth[lot] = reasons[lot];
        this.refusedGrowthLots++;
      }
    }
  }

  // How many lots the town's own growth was refused on for each reason, by the few words that name it
  public refusedGrowthReasons(): { [reason: string]: number } {
    const counts: { [reason: string]: number } = {};
    for (const lot of Object.keys(this.refusedGrowth)) {
      const reason = this.refusedGrowth[lot];
      if (reason !== "") {
        counts[reason] = (counts[reason] || 0) + 1;
      }
    }

    return counts;
  }

  public districtKeyAt(x: number, y: number): string | null {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) {
      return null;
    }

    return this.keys[this.grid[y * this.width + x]];
  }

  // The rules in force on this lot, with every card in play taken into account
  public districtAt(x: number, y: number): DistrictRules | null {
    const key = this.districtKeyAt(x, y);
    if (key === null) {
      return null;
    }

    if (this.line === null) {
      return this.plain[key];
    }

    return this.line[y * this.width + x] ? this.inside[key] : this.outside[key];
  }

  public card(id: string | undefined): CardData | null {
    return id !== undefined && this.cards.hasOwnProperty(id) ? this.cards[id] : null;
  }

  // Records that the town's own growth was refused a permit on the lot centred on (x, y), and why. A lot
  // is counted once, under the first rule that refused it
  public noteRefusedGrowth(x: number, y: number, reason: string | null = null): void {
    const lot = x + "," + y;
    if (!this.refusedGrowth.hasOwnProperty(lot)) {
      this.refusedGrowth[lot] = reason === null ? "" : reason;
      this.refusedGrowthLots++;
    }
  }

  // The planning board puts the lots from (left, top) to (right, bottom), inclusive, into a district.
  // Returns how many lots changed district.
  public paintDistrict(left: number, top: number, right: number, bottom: number, key: string): number {
    const index = this.indexOfDistrict(key);
    let changed = 0;

    for (let y = Math.max(top, 0); y <= Math.min(bottom, this.height - 1); y++) {
      for (let x = Math.max(left, 0); x <= Math.min(right, this.width - 1); x++) {
        if (this.grid[y * this.width + x] !== index) {
          this.grid[y * this.width + x] = index;
          this.painted[x + "," + y] = key;
          changed++;
        }
      }
    }

    if (changed > 0) {
      this.rulesVersion++;
    }

    return changed;
  }

  // Which values of a rule the planning board may give a district: the town file's own value and those within
  // the district's limits. Empty if the board may not edit this rule here.
  public editChoices(key: string, rule: string): Array<number | boolean> {
    const district = this.town.districts[key];
    const limits = district !== undefined ? district.edit : undefined;
    if (limits === undefined) {
      return [];
    }

    if (rule === "maxDensity" && limits.maxDensity !== undefined && limits.maxDensity.length === 2) {
      const low = Math.max(0, Math.min(limits.maxDensity[0], district.maxDensity));
      const high = Math.min(MAX_DENSITY, Math.max(limits.maxDensity[1], district.maxDensity));
      const choices = [];
      for (let density = low; density <= high; density++) {
        choices.push(density);
      }
      return choices.length > 1 ? choices : [];
    }

    if (rule === "replaceExisting" && limits.replaceExisting === true) {
      return [true, false];
    }

    return [];
  }

  // The districts whose rules in force would allow this use at this density, by key, in the order the town file
  // lists them. With a growth line, only the lots inside it count. For a refusal of public works, to say
  // where the thing asked for may go.
  public districtsAllowing(use: string, density: number | undefined): string[] {
    return this.keys.filter((key) => {
      const rules = this.line !== null ? this.inside[key] : this.plain[key];
      return rules.newBuilding && rules.allows.indexOf(use) !== -1 &&
        (density === undefined || density <= rules.maxDensity);
    });
  }

  // The districts the planning board may edit, in the order the town file lists them
  public editableDistricts(): string[] {
    return this.keys.filter((key) => EDITABLE_RULES.some((rule) => this.editChoices(key, rule).length > 0));
  }

  // The district's rules as the town file gives them, before the board or any card changed them
  public townRules(key: string): DistrictRules {
    return this.town.districts[key];
  }

  // The planning board sets one of a district's rules. A value outside the district's limits is refused.
  // Setting the town file's own value undoes the edit. Returns whether the rule was set.
  public editDistrict(key: string, rule: string, value: number | boolean): boolean {
    if (this.editChoices(key, rule).indexOf(value) === -1) {
      return false;
    }

    const edit: { [rule: string]: number | boolean } = { ...this.edits[key] };
    if ((this.town.districts[key] as unknown as { [rule: string]: unknown })[rule] === value) {
      delete edit[rule];
    } else {
      edit[rule] = value;
    }

    if (Object.keys(edit).length > 0) {
      this.edits[key] = edit as DistrictEdit;
    } else {
      delete this.edits[key];
    }

    this.setOrdinances(this.inPlay, this.line);
    return true;
  }

  // Could the planning board, by editing the rules of the district this lot is in, let through what the given
  // rule refused? For a ghost's story. density is what the builders wanted.
  public editWouldAllow(x: number, y: number, rule: string, density: number): boolean {
    const key = this.districtKeyAt(x, y);
    const district = key === null ? null : this.districtAt(x, y);
    if (key === null || district === null) {
      return false;
    }

    const choices = this.editChoices(key, rule);
    if (rule === "maxDensity") {
      return choices.some((choice) => (choice as number) >= density && (choice as number) > district.maxDensity);
    }

    return rule === "replaceExisting" && !district.replaceExisting && choices.indexOf(true) !== -1;
  }

  // The rules the player has changed, district by district, in the order the town file lists them
  public districtEdits(): Array<{ key: string, edit: DistrictEdit }> {
    return this.keys.filter((key) => this.edits.hasOwnProperty(key))
      .map((key) => ({ key, edit: { ...this.edits[key] } }));
  }

  // The player's edits, for saving with a game
  public getDistrictEdits(): { [key: string]: DistrictEdit } {
    return JSON.parse(JSON.stringify(this.edits));
  }

  // Takes what getDistrictEdits gave. An edit this version of the town does not allow is left out
  public setDistrictEdits(edits: { [key: string]: DistrictEdit }): void {
    for (const key of Object.keys(edits || {})) {
      const edit = edits[key] as { [rule: string]: number | boolean };
      for (const rule of EDITABLE_RULES) {
        if (edit.hasOwnProperty(rule)) {
          this.editDistrict(key, rule, edit[rule]);
        }
      }
    }
  }

  // The lots the player has painted, for saving with a game
  public getPaintedDistricts(): { [lot: string]: string } {
    return { ...this.painted };
  }

  // Takes what getPaintedDistricts gave. A district this version of the town does not have is left out
  public setPaintedDistricts(painted: { [lot: string]: string }): void {
    for (const lot of Object.keys(painted)) {
      const [x, y] = lot.split(",").map(Number);
      if (this.keys.indexOf(painted[lot]) !== -1) {
        this.paintDistrict(x, y, x, y, painted[lot]);
      }
    }
  }

  public setClock(clock: () => number): void {
    this.clock = clock;
  }

  public year(): number {
    return this.clock();
  }

  // Records that a rule stopped the town's own builders from putting something up on the zone centred on
  // (ghost.x, ghost.y). A refusal of something denser stands over one of something less dense from the
  // same year or the year before, so that a block refused both one more house and apartments shows the
  // apartments.
  public noteGhost(ghost: Omit<Ghost, "year">): void {
    const lot = ghost.x + "," + ghost.y;
    const year = this.clock();
    const old = this.ghosts.hasOwnProperty(lot) ? this.ghosts[lot] : null;
    this.askedLots[lot] = true;

    if (old !== null && old.use === ghost.use && old.density > ghost.density && year - old.year <= 1) {
      return;
    }

    if (old !== null && old.tile === ghost.tile && old.year === year && old.reason === ghost.reason) {
      return;
    }

    this.ghosts[lot] = { ...ghost, year };
    this.ghostVersion++;
  }

  // Records that the town's own builders put up something of this use and density on the zone centred on
  // (x, y). A ghost of something no denser, or of another use, has been overtaken and goes.
  public noteBuilt(x: number, y: number, use: string, density: number): void {
    const lot = x + "," + y;
    this.askedLots[lot] = true;
    this.builtLots[lot] = true;

    const ghost = this.ghosts.hasOwnProperty(lot) ? this.ghosts[lot] : null;
    if (ghost !== null && (ghost.use !== use || ghost.density <= density)) {
      this.dropGhost(x, y);
    }
  }

  public dropGhost(x: number, y: number): void {
    const lot = x + "," + y;
    if (this.ghosts.hasOwnProperty(lot)) {
      delete this.ghosts[lot];
      this.ghostVersion++;
    }
  }

  // The ghost on the zone centred on (x, y), or null
  public ghostAt(x: number, y: number): Ghost | null {
    const lot = x + "," + y;
    return this.ghosts.hasOwnProperty(lot) ? this.ghosts[lot] : null;
  }

  public ghostList(): Ghost[] {
    return Object.keys(this.ghosts).map((lot) => this.ghosts[lot]);
  }

  // How many lots the builders asked to build up, how many they built on, and how many are held back by
  // the rules now: those with a ghost
  public growthCounts(): { asked: number, built: number, heldBack: number } {
    return {
      asked: Object.keys(this.askedLots).length,
      built: Object.keys(this.builtLots).length,
      heldBack: Object.keys(this.ghosts).length,
    };
  }

  // The ghosts and the lots asked for and built on, for saving with a game
  public getGhostLog(): { ghosts: Ghost[], asked: string[], built: string[] } {
    return { asked: Object.keys(this.askedLots), built: Object.keys(this.builtLots), ghosts: this.ghostList() };
  }

  public setGhostLog(log: { ghosts?: Ghost[], asked?: string[], built?: string[] }): void {
    this.ghosts = {};
    this.askedLots = {};
    this.builtLots = {};
    (log.ghosts || []).forEach((ghost) => this.ghosts[ghost.x + "," + ghost.y] = ghost);
    (log.asked || []).forEach((lot) => this.askedLots[lot] = true);
    (log.built || []).forEach((lot) => this.builtLots[lot] = true);
    this.ghostVersion++;
  }

  // The changes that the cards in play make to one kind of place, in the order the cards were played
  private changes(where: string): Array<{ cardId: string, change: CardChange }> {
    const found: Array<{ cardId: string, change: CardChange }> = [];
    for (const cardId of this.inPlay) {
      for (const change of this.cards[cardId].changes || []) {
        if (change.where === where) {
          found.push({ cardId, change });
        }
      }
    }

    return found;
  }

  private indexOfDistrict(key: string): number {
    const index = this.keys.indexOf(key);
    if (index === -1) {
      throw new Error("Town " + this.town.id + ": the district map names a district that is not defined: " + key);
    }

    return index;
  }

  private paint(shape: DistrictShape): void {
    const index = this.indexOfDistrict(shape.district || "");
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
