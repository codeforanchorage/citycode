/* Plat & Ballot. An addition to micropolisJS by Brendan Babb, November 2026.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

// The "One house" tool builds a single house on an empty lot of a block that has been zoned for houses. The
// town's own builders do the same thing as a block fills up. It is here so that the player can ask for one
// more house and meet the lot size rule themselves: a block may hold only as many houses as its lots allow.

import { BaseTool } from './baseTool.js';
import { BLBNCNBIT } from './tileFlags.ts';
import { FREEZ, HOUSE, RESBASE } from './tileValues.ts';

var COST = 25;

var makeTool = BaseTool.makeTool;
var HouseTool = makeTool(function(map) {
  this.init(COST, map, false);
});


HouseTool.prototype.doTool = function(x, y, blockMaps) {
  var tile = this._worldEffects.getTileValue(x, y);

  // Only an empty house lot will do. The middle of a block is kept as its yard.
  if (tile < RESBASE || tile > RESBASE + 8 || tile === FREEZ) {
    this.result = this.TOOLRESULT_FAILED;
    return;
  }

  // One of the three plainest houses. Which one depends on the lot, so that a town replays the same way.
  this._worldEffects.setTile(x, y, HOUSE + (x + y) % 3, BLBNCNBIT);
  this.addCost(COST);
  this.result = this.TOOLRESULT_OK;
};


export { HouseTool };
