/* CityCode. An addition to micropolisJS by Brendan Babb, December 2026.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import $ from "jquery";

import { districtColours } from './zonesView.js';

/*
 *
 * The planning board's tools: one for each of the town's districts. In 1989 the player painted homes, shops
 * and industry on to the map. Here the player paints districts, and the town's own builders decide what goes
 * up within each district's rules.
 *
 * A click paints one whole lot of the street grid, so that a lot is never split between two districts. Off
 * the lots (on a street, or in open country) it paints the nine tiles around the click.
 *
 * Painting costs nothing and needs no permit: the board is the one that sets the rules.
 *
 */

// The engine's tools report how they got on with these numbers (see baseTool.js). These tools always succeed.
var results = {
  TOOLRESULT_OK: 0,
  TOOLRESULT_FAILED: 1,
  TOOLRESULT_NO_MONEY: 2,
  TOOLRESULT_NEEDS_BULLDOZE: 3,
  TOOLRESULT_PERMIT_DENIED: 4
};


// lotContaining(x, y) gives the centre of the lot of the street grid that holds (x, y), or null
function DistrictTool(zoning, key, lotContaining) {
  this._zoning = zoning;
  this._key = key;
  this._lotContaining = lotContaining;
  this.isDraggable = true;
  this.paintsDistricts = true;
  this.permit = null;
  this.permitRequest = null;
  this.result = null;
  this.message = null;
}

DistrictTool.prototype = Object.create(results);


DistrictTool.prototype.doTool = function(x, y) {
  var centre = this._lotContaining(x, y) || {x: x, y: y};
  var changed = this._zoning.paintDistrict(centre.x - 1, centre.y - 1, centre.x + 1, centre.y + 1, this._key);
  var district = this._zoning.districtRules(this._key);

  this.result = this.TOOLRESULT_OK;
  this.message = changed > 0 ?
    'DISTRICT PAINTED. This lot is now ' + district.name + ': ' + district.zonedFor + '. The builders follow its rules from now on.' +
      ' The zones show while you paint: pick another tool, or Hide zones under Rules, to see the town again.' :
    'This lot is ' + district.name + ' already.';
};


DistrictTool.prototype.modifyIfEnoughFunding = function() {
  return true;
};


// Black writing on light colours, white on dark ones
function writingOn(colour) {
  var probe = document.createElement('canvas').getContext('2d');
  probe.fillStyle = colour;
  var hex = probe.fillStyle;
  if (hex.charAt(0) !== '#' || hex.length !== 7)
    return 'black';

  var r = parseInt(hex.substr(1, 2), 16);
  var g = parseInt(hex.substr(3, 2), 16);
  var b = parseInt(hex.substr(5, 2), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b > 140 ? 'black' : 'white';
}


// Puts a button for each district in the tool palette. Call before the palette's buttons are wired up.
var addDistrictButtons = function(zoning) {
  var colours = districtColours(zoning);
  var container = $('#districtButtons').empty();

  zoning.districtKeys().forEach(function(key) {
    var district = zoning.districtRules(key);
    $('<button class="toolButton districtButton unselected" data-size="3">')
      .attr('data-tool', 'district-' + key)
      .attr('data-colour', colours[key])
      .attr('title', 'Paint lots into ' + district.name + ': ' + district.zonedFor + '.')
      .css({'background-color': colours[key], color: writingOn(colours[key])})
      .text(district.name)
      .appendTo(container);
  });
};


// Adds a tool for each district to the game's set of tools, under the names their buttons carry
var addDistrictTools = function(gameTools, zoning, lotContaining) {
  zoning.districtKeys().forEach(function(key) {
    gameTools['district-' + key] = new DistrictTool(zoning, key, lotContaining);
  });
};


export { addDistrictButtons, addDistrictTools, DistrictTool };
