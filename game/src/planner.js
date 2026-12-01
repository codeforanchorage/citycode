/* Plat & Ballot. An addition to micropolisJS by Brendan Babb, November 2026.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { BuildingTool } from './buildingTool.js';
import { ParkTool } from './parkTool.js';
import { PermitRequests } from './permitRequests.js';
import { RoadTool } from './roadTool.js';
import * as TileValues from './tileValues.ts';
import { WireTool } from './wireTool.js';

/*
 *
 * The town planner builds a town before the player arrives. It follows the "opening" section of the town's
 * data file (see data/towns/mill.json):
 *
 *   - it lays the trunk roads, the first power plant and the power lines that the file lists;
 *   - it divides the land into a grid of blocks, each holding four 3x3 lots with a road around them;
 *   - month by month, when the town wants more homes, shops or industry and the lots already platted for
 *     them have filled, it plats the next lot: the free one nearest the town centre that the zoning allows
 *     and that the power network reaches.
 *
 * Two optional entries change how the land is taken up. "reserved" lists blocks that hold no lots: land the
 * town keeps clear, such as a fairground. "scatter" makes a town spread out: the planner then counts some
 * blocks as nearer than they are, so that building leaps over open land. 0 is none; 1 is a great deal.
 *
 * The planner only lays streets and zones lots. What gets built on a lot, and how tall, is up to the engine.
 * Everything the planner does goes through the same tools as the player, so it needs the same permits.
 *
 * The planner goes on platting lots after the opening, through the player's turn: the player sets the rules
 * and never zones a lot. It looks at each lot's district afresh every time, so a lot the player paints into
 * another district is platted for what that district allows.
 *
 */

// The planner is not short of money: what the town spent on its past is not the player's concern
var plannerBudget = {totalFunds: Infinity, spend: function() {}};

// Of the tools, these are the ones that zone a lot. They match the names of the uses in the town files
var ZONE_USES = ['residential', 'commercial', 'industrial'];

// A coal power plant can supply about this many tiles of zones and wires. (The engine rates one at 700, but
// its count of what is drawn runs well ahead of the number of tiles.)
var TILES_PER_POWER_PLANT = 400;

var DIRECTIONS = [{dx: 0, dy: -1}, {dx: 1, dy: 0}, {dx: 0, dy: 1}, {dx: -1, dy: 0}];


function TownPlanner(map, plan) {
  this._map = map;
  this._zoning = map.zoning;
  this._plan = plan;
  this._spacing = plan.grid.spacing;

  this._tools = {
    coal: new BuildingTool(3000, TileValues.POWERPLANT, map, 4, false),
    commercial: new BuildingTool(100, TileValues.COMCLR, map, 3, false),
    fire: new BuildingTool(500, TileValues.FIRESTATION, map, 3, false),
    industrial: new BuildingTool(100, TileValues.INDCLR, map, 3, false),
    park: new ParkTool(map),
    police: new BuildingTool(500, TileValues.POLICESTATION, map, 3, false),
    residential: new BuildingTool(100, TileValues.FREEZ, map, 3, false),
    road: new RoadTool(map),
    wire: new WireTool(map)
  };

  Object.keys(this._tools).forEach(function(name) {
    this._tools[name].permitRequest = PermitRequests[name];
  }, this);

  // Lots the planner has zoned, as {x, y, use}
  this.lots = [];

  // What the planner did since it was last asked: see takeNews
  this._news = {residential: 0, commercial: 0, industrial: 0, events: []};

  this._powerPlantsBuilt = 0;
  this._nextCivic = 'fire';
  this._parksAnnounced = false;
  this._lotsAtLastCivic = 0;
  this._slots = this._findSlots();
  this._rulesVersion = this._zoning.rulesVersion;
  this._parkTiles = this._findParkTiles();
}


// Uses a tool at (x, y), as a player would. Returns true if the tool did its work.
TownPlanner.prototype._use = function(name, x, y) {
  if (!this._map.testBounds(x, y))
    return false;

  var tool = this._tools[name];
  tool.doTool(x, y);
  tool.modifyIfEnoughFunding(plannerBudget);
  return tool.result === tool.TOOLRESULT_OK;
};


var isWater = function(value) {
  return value >= TileValues.WATER_LOW && value <= TileValues.WATER_HIGH;
};


var isRoad = function(value) {
  return value >= TileValues.ROADBASE && value <= TileValues.LASTROAD;
};


TownPlanner.prototype._isConductive = function(x, y) {
  return this._map.testBounds(x, y) && this._map.getTile(x, y).isConductive();
};


// Every place a lot could go: the centres of the four 3x3 lots in each block of the street grid, nearest the
// town centre first.
TownPlanner.prototype._findSlots = function() {
  var spacing = this._spacing;
  var centre = this._plan.centre;
  var slots = [];

  var firstLine = function(origin) {
    return (origin % spacing) - spacing;
  };

  // Blocks set aside for power plants, built or not, hold no lots. Nor do the blocks the town keeps clear.
  var setAside = this._plan.powerPlants.concat(this._plan.reserved || []);
  var isPlantBlock = function(lineX, lineY) {
    return setAside.some(function(site) {
      return site[0] > lineX && site[0] < lineX + spacing && site[1] > lineY && site[1] < lineY + spacing;
    });
  };

  // A number from 0 to 1 for each block, the same every time, with no pattern to it
  var scatter = this._plan.scatter || 0;
  var blockNoise = function(lineX, lineY) {
    var n = Math.sin(lineX * 12.9898 + lineY * 78.233) * 43758.5453;
    return n - Math.floor(n);
  };

  for (var lineY = firstLine(this._plan.grid.originY); lineY < this._map.height; lineY += spacing) {
    for (var lineX = firstLine(this._plan.grid.originX); lineX < this._map.width; lineX += spacing) {
      if (isPlantBlock(lineX, lineY))
        continue;

      for (var i = 0; i < 4; i++) {
        var x = lineX + 2 + 3 * (i % 2);
        var y = lineY + 2 + 3 * Math.floor(i / 2);

        if (!this._map.testBounds(x - 1, y - 1) || !this._map.testBounds(x + 1, y + 1))
          continue;

        slots.push({
          x: x,
          y: y,
          blockX: lineX,
          blockY: lineY,
          distance: ((x - centre[0]) * (x - centre[0]) + (y - centre[1]) * (y - centre[1])) *
                    (1 - scatter * blockNoise(lineX, lineY)),
          used: false,
          failed: {}
        });
      }
    }
  }

  slots.sort(function(a, b) {
    return (a.distance - b.distance) || (a.y - b.y) || (a.x - b.x);
  });

  return slots;
};


// The clear land in districts that allow parks and no homes, shops or industry, nearest the centre first
TownPlanner.prototype._findParkTiles = function() {
  var centre = this._plan.centre;
  var tiles = [];

  for (var y = 0; y < this._map.height; y++) {
    for (var x = 0; x < this._map.width; x++) {
      var allows = this._zoning.districtAt(x, y).allows;
      var zoned = ZONE_USES.some(function(use) { return allows.indexOf(use) !== -1; });
      if (!zoned && allows.indexOf('park') !== -1)
        tiles.push({x: x, y: y, distance: (x - centre[0]) * (x - centre[0]) + (y - centre[1]) * (y - centre[1])});
    }
  }

  tiles.sort(function(a, b) {
    return (a.distance - b.distance) || (a.y - b.y) || (a.x - b.x);
  });

  return tiles;
};


// Uses a tool on every tile along a line of points, each joined to the next by a straight run
TownPlanner.prototype._layLine = function(name, points) {
  for (var i = 0; i < points.length - 1; i++) {
    var x = points[i][0];
    var y = points[i][1];
    var stepX = Math.sign(points[i + 1][0] - x);
    var stepY = Math.sign(points[i + 1][1] - y);

    while (x !== points[i + 1][0] || y !== points[i + 1][1]) {
      this._layLineTile(name, x, y);
      x += stepX;
      y += stepY;
    }
  }

  var last = points[points.length - 1];
  this._layLineTile(name, last[0], last[1]);
};


TownPlanner.prototype._layLineTile = function(name, x, y) {
  if (name === 'road' && this._map.testBounds(x, y) && isRoad(this._map.getTileValue(x, y)))
    return;

  this._use(name, x, y);
};


// Lays the street around a block. Streets stop at the water's edge: only trunk roads are bridged.
TownPlanner.prototype._layBlockStreets = function(blockX, blockY) {
  var spacing = this._spacing;

  for (var i = 0; i <= spacing; i++) {
    var tiles = [[blockX + i, blockY], [blockX + i, blockY + spacing], [blockX, blockY + i], [blockX + spacing, blockY + i]];

    for (var j = 0; j < tiles.length; j++) {
      var x = tiles[j][0];
      var y = tiles[j][1];
      if (!this._map.testBounds(x, y))
        continue;

      var value = this._map.getTileValue(x, y);
      if (!isWater(value) && !isRoad(value))
        this._use('road', x, y);
    }
  }
};


// Looks outward from each side of a building for something that carries power: either right beside it, or on
// the far side of the street. Calls found(side, streetX, streetY) for each side that has power across a street.
// Returns true if any side has power within reach.
TownPlanner.prototype._findPower = function(left, top, size, found) {
  var reached = false;

  for (var d = 0; d < DIRECTIONS.length; d++) {
    var dx = DIRECTIONS[d].dx;
    var dy = DIRECTIONS[d].dy;

    // Start from the middle of the side, where the street is sure to be straight
    for (var n = 0; n < size; n++) {
      var i = (n + 1) % size;

      // The tile just outside this side of the building, and the one beyond it
      var x = left + (dx === 0 ? i : (dx > 0 ? size : -1));
      var y = top + (dy === 0 ? i : (dy > 0 ? size : -1));

      if (this._isConductive(x, y)) {
        reached = true;
        break;
      }

      if (this._isConductive(x + dx, y + dy) && this._map.testBounds(x, y) &&
          !isWater(this._map.getTileValue(x, y))) {
        reached = true;
        if (found)
          found(d, x, y);
        break;
      }
    }
  }

  return reached;
};


// Carries power across the street to a building that has just gone up, with a wire over the roadway
TownPlanner.prototype._connectPower = function(left, top, size) {
  var crossings = [];
  this._findPower(left, top, size, function(side, x, y) {
    crossings.push([x, y]);
  });

  for (var i = 0; i < crossings.length; i++)
    this._use('wire', crossings[i][0], crossings[i][1]);
};


// Puts a 3x3 building or zone on a free lot. Returns the lot used, or null if there is nowhere for it.
TownPlanner.prototype._placeOnLot = function(toolName, use) {
  this._noticeRuleChanges();

  for (var i = 0; i < this._slots.length; i++) {
    var slot = this._slots[i];

    if (slot.used || slot.failed[toolName] || !this._allows(slot, use))
      continue;

    // Build only where the power network reaches, so the town grows outward in one piece
    if (!this._findPower(slot.x - 1, slot.y - 1, 3))
      continue;

    if (!this._use(toolName, slot.x, slot.y)) {
      // Water, or a refused permit (a lot that straddles two districts): try the next lot
      slot.failed[toolName] = true;
      continue;
    }

    slot.used = true;
    this._layBlockStreets(slot.blockX, slot.blockY);
    this._connectPower(slot.x - 1, slot.y - 1, 3);
    return slot;
  }

  return null;
};


// Does the district the lot is in now allow this use? The player may have painted it into another district,
// or a card may have changed its rules, since the planner last looked.
TownPlanner.prototype._allows = function(slot, use) {
  var district = this._zoning.districtAt(slot.x, slot.y);
  return district !== null && district.allows.indexOf(use) !== -1;
};


// A lot that was refused before may be allowed now that the rules have changed, so try every lot again
TownPlanner.prototype._noticeRuleChanges = function() {
  if (this._rulesVersion === this._zoning.rulesVersion)
    return;

  this._rulesVersion = this._zoning.rulesVersion;
  this._slots.forEach(function(slot) {
    slot.failed = {};
  });
};


// The 3x3 lot of the street grid that holds (x, y), as {x, y} for its centre, or null if (x, y) is on a street
// or in a block that holds no lots
TownPlanner.prototype.lotContaining = function(x, y) {
  for (var i = 0; i < this._slots.length; i++) {
    var slot = this._slots[i];
    if (Math.abs(slot.x - x) <= 1 && Math.abs(slot.y - y) <= 1)
      return {x: slot.x, y: slot.y};
  }

  return null;
};


// Takes up the town as a saved game left it: the lots that are built on or zoned already, the power plants
// already standing, and the parks already planted. Call instead of start.
TownPlanner.prototype.resume = function() {
  var map = this._map;

  this._slots.forEach(function(slot) {
    var centre = map.getTileValue(slot.x, slot.y);
    if (centre === TileValues.DIRT || (centre >= TileValues.TREEBASE && centre <= TileValues.WOODS_HIGH))
      return;

    slot.used = true;
    if (centre === TileValues.COMCLR || (centre >= TileValues.COMBASE && centre < TileValues.INDBASE))
      this.lots.push({x: slot.x, y: slot.y, use: 'commercial'});
    else if (centre >= TileValues.INDBASE && centre < TileValues.PORTBASE)
      this.lots.push({x: slot.x, y: slot.y, use: 'industrial'});
    else if (centre >= TileValues.RESBASE && centre < TileValues.COMBASE)
      this.lots.push({x: slot.x, y: slot.y, use: 'residential'});
  }, this);

  this._powerPlantsBuilt = this._plan.powerPlants.filter(function(site) {
    var value = map.getTileValue(site[0], site[1]);
    return value >= TileValues.COALBASE && value <= TileValues.LASTPOWERPLANT;
  }).length;

  this._lotsAtLastCivic = this.lots.length;
  this._parkTiles = this._parkTiles.filter(function(tile) {
    var value = map.getTileValue(tile.x, tile.y);
    return value === TileValues.DIRT || (value >= TileValues.TREEBASE && value <= TileValues.WOODS_HIGH);
  });
  this._parksAnnounced = true;
};


TownPlanner.prototype._buildPowerPlant = function() {
  var sites = this._plan.powerPlants;
  if (this._powerPlantsBuilt >= sites.length)
    return false;

  var site = sites[this._powerPlantsBuilt];
  this._powerPlantsBuilt++;

  if (!this._use('coal', site[0], site[1]))
    return false;

  // A power plant is 4x4, and the tool is centred one tile in from its top left corner
  var spacing = this._spacing;
  var blockX = Math.floor((site[0] - this._plan.grid.originX) / spacing) * spacing + this._plan.grid.originX;
  var blockY = Math.floor((site[1] - this._plan.grid.originY) / spacing) * spacing + this._plan.grid.originY;
  this._layBlockStreets(blockX, blockY);

  // A plant does not fill its block, so run wires from it to each edge of the block. Lots across the street
  // can then be reached.
  var left = site[0] - 1;
  var top = site[1] - 1;
  var i;
  for (i = left - 1; i > blockX; i--) this._use('wire', i, top + 1);
  for (i = left + 4; i < blockX + spacing; i++) this._use('wire', i, top + 1);
  for (i = top - 1; i > blockY; i--) this._use('wire', left + 1, i);
  for (i = top + 4; i < blockY + spacing; i++) this._use('wire', left + 1, i);

  this._connectPower(blockX + 1, blockY + 1, spacing - 1);
  return true;
};


// How many tiles of zones, wires and plants the power plants must supply
TownPlanner.prototype._countPoweredTiles = function() {
  var count = 0;
  for (var y = 0; y < this._map.height; y++) {
    for (var x = 0; x < this._map.width; x++) {
      if (this._map.getTile(x, y).isConductive())
        count++;
    }
  }

  return count;
};


// Has anything been built on this lot yet?
TownPlanner.prototype._isVacant = function(lot) {
  var value = this._map.getTileValue(lot.x, lot.y);

  if (lot.use === 'commercial')
    return value === TileValues.COMCLR;

  if (lot.use === 'industrial')
    return value === TileValues.INDCLR;

  if (value !== TileValues.FREEZ)
    return false;

  for (var dy = -1; dy <= 1; dy++) {
    for (var dx = -1; dx <= 1; dx++) {
      var neighbour = this._map.getTileValue(lot.x + dx, lot.y + dy);
      if (neighbour >= TileValues.LHTHR && neighbour <= TileValues.HHTHR)
        return false;
    }
  }

  return true;
};


TownPlanner.prototype._countVacant = function(use) {
  var vacant = 0;
  for (var i = 0; i < this.lots.length; i++) {
    if (this.lots[i].use === use && this._isVacant(this.lots[i]))
      vacant++;
  }

  return vacant;
};


TownPlanner.prototype._platLot = function(use) {
  var slot = this._placeOnLot(use, use);
  if (slot === null)
    return false;

  this.lots.push({x: slot.x, y: slot.y, use: use});
  this._news[use]++;
  return true;
};


// Lays out the town's bones. Call once, before the simulation starts.
TownPlanner.prototype.start = function() {
  var plan = this._plan;
  var i;

  for (i = 0; i < plan.trunkRoads.length; i++)
    this._layLine('road', plan.trunkRoads[i]);

  this._buildPowerPlant();

  for (i = 0; i < plan.powerLines.length; i++)
    this._layLine('wire', plan.powerLines[i]);

  // The first few lots of each kind, to get the town going
  for (i = 0; i < plan.firstLots; i++) {
    this._platLot('residential');
    this._platLot('commercial');
    this._platLot('industrial');
  }

  this._news.events.push('Streets are surveyed and the first power plant fires up.');
};


// Call once for each month of city time that passes. demand says how much the town wants more of each use.
TownPlanner.prototype.month = function(demand) {
  var plan = this._plan;

  // Plat a new lot for whatever the town wants more of, once the lots already platted for it have filled
  for (var i = 0; i < ZONE_USES.length; i++) {
    var use = ZONE_USES[i];
    if (demand[use] > 0 && this._countVacant(use) < plan.vacantLots)
      this._platLot(use);
  }

  // A fire station or a police station now and then, as the town grows
  if (this.lots.length - this._lotsAtLastCivic >= plan.lotsPerStation) {
    this._lotsAtLastCivic = this.lots.length;
    if (this._placeOnLot(this._nextCivic, 'civic') !== null)
      this._news.events.push(this._nextCivic === 'fire' ? 'A fire station opens.' : 'A police station opens.');
    this._nextCivic = this._nextCivic === 'fire' ? 'police' : 'fire';
  }

  // Another power plant when the ones the town has are stretched
  if (this._countPoweredTiles() > TILES_PER_POWER_PLANT * this._powerPlantsBuilt && this._buildPowerPlant())
    this._news.events.push('Another power plant fires up.');
};


// Call once for each year of city time that passes
TownPlanner.prototype.year = function() {
  var planted = 0;
  while (planted < this._plan.parkTilesPerYear && this._parkTiles.length > 0) {
    var tile = this._parkTiles.shift();
    if (this._use('park', tile.x, tile.y))
      planted++;
  }

  if (planted > 0 && !this._parksAnnounced) {
    this._parksAnnounced = true;
    this._news.events.push('The first trees are planted in the parks.');
  }
};


// Returns what the planner has done since this was last called, and starts counting afresh
TownPlanner.prototype.takeNews = function() {
  var news = this._news;
  this._news = {residential: 0, commercial: 0, industrial: 0, events: []};
  return news;
};


export { TownPlanner };
