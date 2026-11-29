/* Plat & Ballot. An addition to micropolisJS by Brendan Babb, November 2026.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { BuildingTool } from './buildingTool.js';
import { ParkTool } from './parkTool.js';
import { PermitRequests } from './permitRequests.js';
import { checkTool } from './permits.ts';
import * as TileValues from './tileValues.ts';
import { WireTool } from './wireTool.js';

/*
 *
 * The projects that a temporary tax pays for: a stadium at the site the player picked, and a park around it.
 *
 * The town builds them with the same tools as the player, so they need the same permits. A stadium that the
 * zoning refuses is not built, and the refusal says which rule stopped it. The money comes out of the tax's
 * own fund, not the town's.
 *
 */

var STADIUM_COST = 5000;

// How far from the site, in tiles, the town will look for clear land
var STADIUM_SEARCH = 5;
var PARK_SEARCH = 12;

var DIRECTIONS = [{dx: 0, dy: -1}, {dx: 1, dy: 0}, {dx: 0, dy: 1}, {dx: -1, dy: 0}];


function Projects(map) {
  this._map = map;

  this._tools = {
    park: new ParkTool(map),
    stadium: new BuildingTool(STADIUM_COST, TileValues.STADIUM, map, 4, false),
    wire: new WireTool(map)
  };

  Object.keys(this._tools).forEach(function(name) {
    this._tools[name].permitRequest = PermitRequests[name];
  }, this);
}


// The tiles within reach of a site, nearest first
var tilesNear = function(site, reach) {
  var tiles = [];

  for (var dy = -reach; dy <= reach; dy++) {
    for (var dx = -reach; dx <= reach; dx++) {
      if (dx * dx + dy * dy <= reach * reach)
        tiles.push({x: site.x + dx, y: site.y + dy, distance: dx * dx + dy * dy});
    }
  }

  tiles.sort(function(a, b) {
    return (a.distance - b.distance) || (a.y - b.y) || (a.x - b.x);
  });

  return tiles;
};


// Where would a stadium go? The clear land nearest the site. Returns the tile to use the tool on, with the
// permit it would get there today, or null if there is no clear land near the site. Builds nothing.
Projects.prototype.stadiumOutlook = function(site) {
  var tool = this._tools.stadium;
  var tiles = tilesNear(site, STADIUM_SEARCH);

  for (var i = 0; i < tiles.length; i++) {
    if (!this._map.testBounds(tiles[i].x, tiles[i].y))
      continue;

    tool.doTool(tiles[i].x, tiles[i].y);
    if (tool.result === tool.TOOLRESULT_OK) {
      var permit = checkTool(this._map, tool.permitRequest, tool._worldEffects.getChanges());
      tool.clear();
      return {x: tiles[i].x, y: tiles[i].y, permit: permit};
    }

    tool.clear();
  }

  return null;
};


// Does a stadium already stand at or near the site?
Projects.prototype.stadiumStands = function(site) {
  var tiles = tilesNear(site, STADIUM_SEARCH);

  for (var i = 0; i < tiles.length; i++) {
    if (!this._map.testBounds(tiles[i].x, tiles[i].y))
      continue;

    var value = this._map.getTileValue(tiles[i].x, tiles[i].y);
    if (value === TileValues.STADIUM || value === TileValues.FULLSTADIUM)
      return true;
  }

  return false;
};


// Uses a tool at (x, y), paid for from the fund. Returns true if the tool did its work.
Projects.prototype._use = function(name, x, y, fund) {
  if (!this._map.testBounds(x, y))
    return false;

  var tool = this._tools[name];
  tool.doTool(x, y);
  tool.modifyIfEnoughFunding(fund);
  return tool.result === tool.TOOLRESULT_OK;
};


Projects.prototype._isConductive = function(x, y) {
  return this._map.testBounds(x, y) && this._map.getTile(x, y).isConductive();
};


// Brings power to a building that has just gone up, if power is no further away than the far side of the
// street: a wire over the roadway on each side where there is power across it
Projects.prototype._connectPower = function(left, top, size, fund) {
  for (var d = 0; d < DIRECTIONS.length; d++) {
    var dx = DIRECTIONS[d].dx;
    var dy = DIRECTIONS[d].dy;

    for (var i = 0; i < size; i++) {
      // The tile just outside this side of the building
      var x = left + (dx === 0 ? i : (dx > 0 ? size : -1));
      var y = top + (dy === 0 ? i : (dy > 0 ? size : -1));

      if (this._isConductive(x, y))
        break;

      if (this._isConductive(x + dx, y + dy) && this._use('wire', x, y, fund))
        break;
    }
  }
};


// Builds the projects at the site with the money in the fund. parkTiles is the most tiles of park to plant.
//
// Returns what happened:
//   spent: how much of the fund was spent
//   stadium: 'built', 'refused' (no permit), 'no land' (no clear land near the site), 'no money', or
//     'standing' (one stands on the site already, so the money goes to parks)
//   stadiumAt: where it was built, or would have been
//   refusal: the permit that refused the stadium, if one did
//   parkTiles: how many tiles of park were planted
//   parkRefusal: the first permit that refused a park tile, if any did
Projects.prototype.build = function(site, money, parkTiles) {
  var fund = {
    totalFunds: money,
    spend: function(amount) { this.totalFunds -= amount; }
  };

  var result = {spent: 0, stadium: 'no money', stadiumAt: null, refusal: null, parkTiles: 0, parkRefusal: null};
  var centre = site;

  if (this.stadiumStands(site)) {
    result.stadium = 'standing';
  } else if (money >= STADIUM_COST) {
    var outlook = this.stadiumOutlook(site);

    if (outlook === null) {
      result.stadium = 'no land';
    } else if (!outlook.permit.ok) {
      result.stadium = 'refused';
      result.stadiumAt = {x: outlook.x, y: outlook.y};
      result.refusal = outlook.permit;
    } else if (this._use('stadium', outlook.x, outlook.y, fund)) {
      result.stadium = 'built';
      result.stadiumAt = {x: outlook.x, y: outlook.y};
      centre = result.stadiumAt;

      // The stadium tool is centred one tile in from the top left corner of its 4x4 footprint
      this._connectPower(outlook.x - 1, outlook.y - 1, 4, fund);
    }
  }

  // A park on the clear land nearest the stadium, or nearest the site if there is no stadium
  var tiles = tilesNear(centre, PARK_SEARCH);
  var parkTool = this._tools.park;

  for (var i = 0; i < tiles.length && result.parkTiles < parkTiles; i++) {
    if (this._use('park', tiles[i].x, tiles[i].y, fund))
      result.parkTiles++;
    else if (parkTool.result === parkTool.TOOLRESULT_PERMIT_DENIED && result.parkRefusal === null)
      result.parkRefusal = parkTool.permit;
  }

  result.spent = money - fund.totalFunds;
  return result;
};


Projects.STADIUM_COST = STADIUM_COST;


export { Projects };
