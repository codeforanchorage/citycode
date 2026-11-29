/* Plat & Ballot. An addition to micropolisJS by Brendan Babb, November 2026.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import $ from "jquery";

import { Text } from './text.js';

/*
 *
 * The tools that go with the ordinance cards: two that redraw the growth line by hand, and one that picks
 * where a tax's projects will go. They sit in the tool palette with the engine's tools and are used the same
 * way, but they build nothing: they cost nothing and need no permit. Each is of use only while its card is
 * in play.
 *
 * After a tool is used, its message says what happened, for the status line.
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


// Takes land inside the growth line, or leaves it out
function LineTool(ordinances, inside) {
  this._ordinances = ordinances;
  this._inside = inside;
  this.isDraggable = true;
  this.permit = null;
  this.result = null;
  this.message = null;
}

LineTool.prototype = Object.create(results);


LineTool.prototype.doTool = function(x, y) {
  var moved = this._ordinances.redrawLine(x, y, this._inside);
  this.result = this.TOOLRESULT_OK;

  if (this._ordinances.lineCard() === null)
    this.message = null;
  else if (this._inside)
    this.message = moved ? Text.toolMessages.lineTakenIn : Text.toolMessages.lineUnchangedIn;
  else
    this.message = moved ? Text.toolMessages.lineLeftOut : Text.toolMessages.lineUnchangedOut;
};


LineTool.prototype.modifyIfEnoughFunding = function() {
  return true;
};


// Picks the site of the projects that a temporary tax pays for
function SiteTool(ordinances) {
  this._ordinances = ordinances;
  this.isDraggable = false;
  this.permit = null;
  this.result = null;
  this.message = null;
}

SiteTool.prototype = Object.create(results);


SiteTool.prototype.doTool = function(x, y) {
  this.result = this.TOOLRESULT_OK;
  this.message = this._ordinances.site() === null ? null : this._ordinances.setSite(x, y);
};


SiteTool.prototype.modifyIfEnoughFunding = function() {
  return true;
};


// Adds the tools to the game's set of tools, under the names their buttons carry
var addOrdinanceTools = function(gameTools, ordinances) {
  gameTools.linein = new LineTool(ordinances, true);
  gameTools.lineout = new LineTool(ordinances, false);
  gameTools.site = new SiteTool(ordinances);
};


// Enables each tool's button only while its card is in play. Returns true if the tool that was in hand has
// just been disabled, so that the caller can put it down.
var showOrdinanceTools = function(ordinances, locked) {
  var hasLine = ordinances.lineCard() !== null;
  var hasSite = ordinances.site() !== null;

  $('#lineInButton, #lineOutButton').prop('disabled', locked || !hasLine);
  $('#siteButton').prop('disabled', locked || !hasSite);

  return $('.ordinanceTool.selected:disabled').length > 0;
};


export { addOrdinanceTools, showOrdinanceTools };
