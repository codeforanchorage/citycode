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
 * Modified for Plat & Ballot (Brendan Babb, November 2026): a click on any part of a building knocks the
 * building down, where before only some of its tiles would do.
 *
 */

import { ConnectingTool } from './connectingTool.js';
import { EventEmitter } from './eventEmitter.js';
import { SOUND_EXPLOSIONLOW, SOUND_EXPLOSIONHIGH } from './messages.ts';
import { Random } from './random.ts';
import { ANIMBIT, BULLBIT } from "./tileFlags.ts";
import { TileUtils } from './tileUtils.js';
import * as TileValues from "./tileValues.ts";
import { ZoneUtils } from './zoneUtils.js';

var BulldozerTool = EventEmitter(ConnectingTool(function(map) {
  this.init(10, map, true);
}));


BulldozerTool.prototype.putRubble = function(x, y, size) {
  for (var xx = x; xx < x + size; xx++) {
    for (var yy = y; yy < y + size; yy++)  {
      if (this._map.testBounds(xx, yy)) {
        var tile = this._worldEffects.getTileValue(xx, yy);
        if (tile != TileValues.RADTILE && tile != TileValues.DIRT)
          this._worldEffects.setTile(xx, yy, TileValues.TINYEXP + Random.getRandom(2), ANIMBIT | BULLBIT);
      }
    }
  }
};


BulldozerTool.prototype.layDoze = function(x, y) {
  var tile = this._worldEffects.getTile(x, y);

  if (!tile.isBulldozable())
    return this.TOOLRESULT_FAILED;

  tile = tile.getValue();
  tile = TileUtils.normalizeRoad(tile);

  switch (tile) {
    case TileValues.HBRIDGE:
    case TileValues.VBRIDGE:
    case TileValues.BRWV:
    case TileValues.BRWH:
    case TileValues.HBRDG0:
    case TileValues.HBRDG1:
    case TileValues.HBRDG2:
    case TileValues.HBRDG3:
    case TileValues.VBRDG0:
    case TileValues.VBRDG1:
    case TileValues.VBRDG2:
    case TileValues.VBRDG3:
    case TileValues.HPOWER:
    case TileValues.VPOWER:
    case TileValues.HRAIL:
    case TileValues.VRAIL:
      this._worldEffects.setTile(x, y, TileValues.RIVER);
      break;

    default:
      this._worldEffects.setTile(x, y, TileValues.DIRT);
      break;
  }

  this.addCost(1);

  return this.TOOLRESULT_OK;
};


// Finds the building that the tile at (x, y) is part of, if it is part of one and cannot be cleared by itself.
// Returns the same shape of answer as ZoneUtils.checkBigZone: the building's size, and where its centre tile is
// from here. A building of size n covers the n by n tiles that start one up and one left of its centre tile.
BulldozerTool.prototype.findBuilding = function(x, y) {
  if (this._worldEffects.getTile(x, y).isBulldozable())
    return {zoneSize: 0, deltaX: 0, deltaY: 0};

  for (var centreY = y - 4; centreY <= y + 1; centreY++) {
    for (var centreX = x - 4; centreX <= x + 1; centreX++) {
      if (!this._map.testBounds(centreX, centreY))
        continue;

      var centre = this._worldEffects.getTile(centreX, centreY);
      if (!centre.isZone())
        continue;

      var size = ZoneUtils.checkZoneSize(centre.getValue()) || ZoneUtils.checkBigZone(centre.getValue()).zoneSize;
      if (x >= centreX - 1 && x <= centreX - 2 + size && y >= centreY - 1 && y <= centreY - 2 + size)
        return {zoneSize: size, deltaX: centreX - x, deltaY: centreY - y};
    }
  }

  return {zoneSize: 0, deltaX: 0, deltaY: 0};
};


BulldozerTool.prototype.doTool = function(x, y, blockMaps) {
  if (!this._map.testBounds(x, y))
    this.result = this.TOOLRESULT_FAILED;

  var tile = this._worldEffects.getTile(x, y);
  var tileValue = tile.getValue();

  var zoneSize = 0;
  var deltaX;
  var deltaY;

  if (tile.isZone()) {
    zoneSize = ZoneUtils.checkZoneSize(tileValue);
    deltaX = 0;
    deltaY = 0;
  } else {
    var result = ZoneUtils.checkBigZone(tileValue);
    if (result.zoneSize === 0)
      result = this.findBuilding(x, y);
    zoneSize = result.zoneSize;
    deltaX = result.deltaX;
    deltaY = result.deltaY;
  }

  if (zoneSize > 0) {
    this.addCost(this.bulldozerCost);

    var dozeX = x;
    var dozeY = y;
    var centerX = x + deltaX;
    var centerY = y + deltaY;

    switch (zoneSize) {
      case 3:
        this._emitEvent(SOUND_EXPLOSIONHIGH);
        this.putRubble(centerX - 1, centerY - 1, 3);
        break;

      case 4:
        this._emitEvent(SOUND_EXPLOSIONLOW);
        this.putRubble(centerX - 1, centerY - 1, 4);
        break;

      case 6:
        this._emitEvent(SOUND_EXPLOSIONHIGH);
        this._emitEvent(SOUND_EXPLOSIONLOW);
        this.putRubble(centerX - 1, centerY - 1, 6);
        break;
    }

    this.result = this.TOOLRESULT_OK;
  } else {
    var toolResult;
    if (tileValue === TileValues.RIVER || tileValue === TileValues.REDGE || tileValue === TileValues.CHANNEL) {
      toolResult = this.layDoze(x, y);

      if (tileValue !== this._worldEffects.getTileValue(x, y))
        this.addCost(5);
    } else {
      toolResult =  this.layDoze(x, y);
      this.checkZoneConnections(x, y);
    }

    this.result = toolResult;
  }
};


export { BulldozerTool };
