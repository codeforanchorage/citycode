/* Plat & Ballot. An addition to micropolisJS by Brendan Babb, November 2026.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { TownPlanner } from './planner.js';
import { Random } from './random.ts';
import { makeSeededSource } from './seededRandom.ts';

/*
 *
 * The opening of a game: the town builds itself for a set number of years while the player watches. A
 * TownPlanner lays streets and zones lots, and the simulation fills them in. When the opening is over, the
 * planner carries on through the player's turn (see follow).
 *
 * The opening drives the simulation itself, one phase at a time, so that it can run much faster than the
 * game's top speed. The result does not depend on how fast it is run or how the phases are batched: the same
 * town with the same rules always builds the same way.
 *
 */

// Sixteen phases of the simulation make one unit of city time. Four units make a month, and 48 a year.
var PHASES_PER_TICK = 16;
var TICKS_PER_MONTH = 4;
var TICKS_PER_YEAR = 48;


// resumed is true for a saved game: the opening is over already, and the planner takes the town up as it is
function Opening(simulation, map, town, resumed) {
  this._simulation = simulation;
  this._zoning = map.zoning;
  this._plan = town.opening;
  this._totalPhases = resumed ? 0 : this._plan.years * TICKS_PER_YEAR * PHASES_PER_TICK;
  this._phasesRun = 0;
  this._ticksRun = 0;
  this._lastCityTime = simulation.getCityTime();
  this._refusedAtLastReport = 0;

  // What happened lately, in a sentence or two
  this.news = '';

  if (resumed) {
    this._planner = new TownPlanner(map, this._plan);
    this._planner.resume();
    return;
  }

  // Preservation protects what stands when the player arrives, so it waits until the opening is over
  this._zoning.setOpeningRunning(true);

  // From here on, everything is decided by the town's seed
  Random.setSource(makeSeededSource(town.seed + 1));

  this._planner = new TownPlanner(map, this._plan);
  this._planner.start();
  this._report();
}


var count = function(n, one, many) {
  return n + ' ' + (n === 1 ? one : many);
};


// Turns what the planner did lately into a sentence or two
Opening.prototype._report = function() {
  var news = this._planner.takeNews();
  var parts = [];

  if (news.residential > 0)
    parts.push(count(news.residential, 'house lot', 'house lots'));
  if (news.commercial > 0)
    parts.push(count(news.commercial, 'shop lot', 'shop lots'));
  if (news.industrial > 0)
    parts.push(count(news.industrial, 'mill lot', 'mill lots'));

  var sentences = news.events.slice();
  if (parts.length > 0)
    sentences.push('Platted: ' + parts.join(', ') + '.');
  else if (sentences.length === 0)
    sentences.push('A quiet year. No new lots.');

  var refused = this._zoning.refusedGrowthLots;
  if (refused > this._refusedAtLastReport)
    sentences.push('Builders have now been refused permits on ' + count(refused, 'lot', 'lots') + '.');
  this._refusedAtLastReport = refused;

  this.news = sentences.join(' ');
};


// Runs up to the given number of phases of the simulation. Returns true when the opening is over.
Opening.prototype.run = function(phases) {
  for (var i = 0; i < phases && this._phasesRun < this._totalPhases; i++) {
    this._simulation.stepPhase();
    this._phasesRun++;

    var cityTime = this._simulation.getCityTime();
    if (cityTime === this._lastCityTime)
      continue;

    this._lastCityTime = cityTime;
    this._afterTick();
  }

  if (this.isOver())
    this._zoning.setOpeningRunning(false);

  return this.isOver();
};


// After each unit of city time: the planner plats lots monthly and plants parks yearly
Opening.prototype._afterTick = function() {
  this._ticksRun++;

  if (this._ticksRun % TICKS_PER_MONTH === 0)
    this._planner.month(this._simulation.getDemand());

  if (this._ticksRun % TICKS_PER_YEAR === 0) {
    this._planner.year();
    this._report();
  }
};


// Once the opening is over the game runs the simulation at its own pace. Call this after each of the game's
// ticks: the town's builders go on platting lots, under whatever rules the player has set.
Opening.prototype.follow = function() {
  var cityTime = this._simulation.getCityTime();
  while (this._lastCityTime < cityTime) {
    this._lastCityTime++;
    this._afterTick();
  }

  // A saved game loaded over this one may have wound the clock back
  this._lastCityTime = cityTime;
};


// The 3x3 lot of the street grid that holds (x, y), or null: see TownPlanner.lotContaining
Opening.prototype.lotContaining = function(x, y) {
  return this._planner.lotContaining(x, y);
};


Opening.prototype.isOver = function() {
  return this._phasesRun >= this._totalPhases;
};


// Lets the town go on building itself for more years after the opening is over, with nobody at the tools.
// The comparison of towns uses this (see tools/compare.js). Preservation stays in force.
Opening.prototype.extend = function(years) {
  this._totalPhases += years * TICKS_PER_YEAR * PHASES_PER_TICK;
};


// How much of the opening has run, from 0 to 1
Opening.prototype.progress = function() {
  return this._phasesRun / this._totalPhases;
};


Opening.prototype.phasesLeft = function() {
  return this._totalPhases - this._phasesRun;
};


Opening.prototype.totalPhases = function() {
  return this._totalPhases;
};


// The lots the planner zoned, as {x, y, use}
Opening.prototype.lots = function() {
  return this._planner.lots;
};


// A number that changes if any tile of the map does. Two maps with the same checksum are, for all practical
// purposes, the same map.
var mapChecksum = function(map) {
  var checksum = 0;
  for (var y = 0; y < map.height; y++) {
    for (var x = 0; x < map.width; x++)
      checksum = (checksum * 31 + map.getTileValue(x, y)) % 2147483647;
  }

  return checksum;
};


export { Opening, mapChecksum };
