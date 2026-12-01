/* micropolisJS. Adapted by Graeme McCutcheon from Micropolis.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details. Alternatively,
 * consult http://micropolisjs.graememcc.co.uk/LICENSE and
 * http://micropolisjs.graememcc.co.uk/COPYING
 *
 * The name/term "MICROPOLIS" is a registered trademark of Micropolis (https://www.micropolis.com) GmbH
 * (Micropolis Corporation, the "licensor") and is licensed here to the authors/publishers of the "Micropolis"
 * city simulation game and its source code (the project or "licensee(s)") as a courtesy of the owner.
 *
 * Modified for Plat & Ballot (Brendan Babb, November 2026): every tool asks for a permit before it changes the map.
 * A building that the zoning forbids is refused its permit even where the ground is not clear, so that a click on
 * a lot that is built on already still gets the permit office's answer.
 *
 */

import { MiscUtils } from './miscUtils.js';
import { checkTool } from './permits.ts';
import { TileUtils } from './tileUtils.js';
import { DIRT, HBRIDGE, LASTTINYEXP, TINYEXP, WATER_HIGH, WATER_LOW } from "./tileValues.ts";
import { WorldEffects } from './worldEffects.js';

var init = function(cost, map, shouldAutoBulldoze, isDraggable) {
  isDraggable = isDraggable || false;
  Object.defineProperty(this, 'toolCost', MiscUtils.makeConstantDescriptor(cost));
  this.result = null;
  this.permit = null;
  this.permitRequest = null;
  this.blockedSite = null;
  this.isDraggable = isDraggable;
  this._shouldAutoBulldoze = shouldAutoBulldoze;
  this._map = map;
  this._worldEffects = new WorldEffects(map);
  this._applicationCost = 0;
};


var clear = function() {
  this._applicationCost = 0;
  this._worldEffects.clear();
};


var addCost = function(cost) {
  this._applicationCost += cost;
};


var doAutoBulldoze = function(x, y) {
  var tile = this._worldEffects.getTile(x, y);
  if (tile.isBulldozable()) {
    tile = TileUtils.normalizeRoad(tile.getValue());
    if ((tile >= TINYEXP && tile <= LASTTINYEXP) ||
        (tile < HBRIDGE && tile !== DIRT)) {
      this.addCost(1);
      this._worldEffects.setTile(x, y, DIRT);
    }
  }
};


var apply = function(budget) {
  this._worldEffects.apply();
  budget.spend(this._applicationCost);
  this.clear();
};


var modifyIfEnoughFunding = function(budget) {
  this.permit = null;

  // The ground is not clear, so nothing can be built yet. Ask the permit office all the same: if the zoning
  // forbids the building, that is the answer the player gets, and clearing the lot would not have helped.
  // Open water is left out, as a district's rules mean nothing there until someone fills it in.
  if (this.result === this.TOOLRESULT_NEEDS_BULLDOZE && this.permitRequest !== null && this.blockedSite) {
    var map = this._map;
    var land = this.blockedSite.filter(function(tile) {
      var value = map.getTileValue(tile.x, tile.y);
      return value < WATER_LOW || value > WATER_HIGH;
    });

    var permit = checkTool(map, this.permitRequest, land);
    if (!permit.ok) {
      this.permit = permit;
      this.result = this.TOOLRESULT_PERMIT_DENIED;
    }
  }
  this.blockedSite = null;

  if (this.result !== this.TOOLRESULT_OK) {
    this.clear();
    return false;
  }

  // This is the one place where the player's tools change the map, so it is where they ask for a permit.
  // Tools with no permitRequest (the query tool) change nothing and need none.
  if (this.permitRequest !== null) {
    this.permit = checkTool(this._map, this.permitRequest, this._worldEffects.getChanges());
    if (!this.permit.ok) {
      this.result = this.TOOLRESULT_PERMIT_DENIED;
      this.clear();
      return false;
    }
  }

  if (budget.totalFunds < this._applicationCost) {
    this.result = this.TOOLRESULT_NO_MONEY;
    this.clear();
    return false;
  }

  apply.call(this, budget);
  this.clear();
  return true;
};


var TOOLRESULT_OK = 0;
var TOOLRESULT_FAILED = 1;
var TOOLRESULT_NO_MONEY = 2;
var TOOLRESULT_NEEDS_BULLDOZE = 3;
var TOOLRESULT_PERMIT_DENIED = 4;

var BaseToolConstructor = {
  addCost: addCost,
  autoBulldoze: true,
  bulldozerCost: 1,
  clear: clear,
  doAutoBulldoze: doAutoBulldoze,
  init: init,
  modifyIfEnoughFunding: modifyIfEnoughFunding,
  TOOLRESULT_OK: TOOLRESULT_OK,
  TOOLRESULT_FAILED: TOOLRESULT_FAILED,
  TOOLRESULT_NO_MONEY: TOOLRESULT_NO_MONEY,
  TOOLRESULT_NEEDS_BULLDOZE: TOOLRESULT_NEEDS_BULLDOZE,
  TOOLRESULT_PERMIT_DENIED: TOOLRESULT_PERMIT_DENIED
};


var save = function(saveData) {
  saveData.autoBulldoze = BaseToolConstructor.autoBulldoze;
};


var load = function(saveData) {
  BaseTool.autoBulldoze = saveData.autoBulldoze;
};


var makeTool = function(toolConstructor) {
  toolConstructor.prototype = Object.create(BaseToolConstructor);
  return toolConstructor;
};


var BaseTool = {
  makeTool: makeTool,
  setAutoBulldoze: function(value) {
    BaseToolConstructor.autoBulldoze = value;
  },
  getAutoBulldoze: function() {
    return BaseToolConstructor.autoBulldoze;
  },
  save: save,
  load: load
};

export { BaseTool };
