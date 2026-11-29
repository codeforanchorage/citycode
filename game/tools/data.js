/* Plat & Ballot. An addition to micropolisJS by Brendan Babb, November 2026.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

// What the command-line checks in this folder share: reading the town and card files from disk, and starting
// a town the way the game does. Run the checks from the game/ folder.

import { MapGenerator } from '../src/mapGenerator.js';
import { Opening } from '../src/opening.js';
import { Ordinances } from '../src/ordinances.js';
import { Random } from '../src/random.ts';
import { makeSeededSource } from '../src/seededRandom.ts';
import { Simulation } from '../src/simulation.js';
import { TownZoning } from '../src/zoning.ts';

var fs = require('fs');
var path = require('path');

var TOWNS = path.join('data', 'towns');
var EXTRA = path.join('data', 'towns', 'extra');


var readJSON = function(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
};


// The extra folders may not be there at all
var jsonFilesIn = function(folder) {
  if (!fs.existsSync(folder)) return [];
  return fs.readdirSync(folder).filter(function(file) {
    return /\.json$/.test(file);
  }).sort();
};


// Is this one of the optional towns kept in data/towns/extra?
var isExtra = function(id) {
  return fs.existsSync(path.join(EXTRA, id + '.json'));
};


var readTown = function(id) {
  return readJSON(path.join(isExtra(id) ? EXTRA : TOWNS, id + '.json'));
};


// The id of every town, in the order the game shows them
var townIds = function() {
  var towns = jsonFilesIn(TOWNS).map(function(file) { return readJSON(path.join(TOWNS, file)); })
    .concat(jsonFilesIn(EXTRA).map(function(file) { return readJSON(path.join(EXTRA, file)); }));

  towns.sort(function(a, b) {
    return ((a.order || 0) - (b.order || 0)) || (a.id < b.id ? -1 : 1);
  });

  return towns.map(function(town) { return town.id; });
};


// Every ordinance card, by id
var readCards = function() {
  var cards = {};
  // The cards kept in data/cards/extra go with the extra towns
  [path.join('data', 'cards'), path.join('data', 'cards', 'extra')].forEach(function(folder) {
    jsonFilesIn(folder).forEach(function(file) {
      var card = readJSON(path.join(folder, file));
      cards[card.id] = card;
    });
  });
  return cards;
};


// Founds a town as a new game does: its terrain, its zoning, the cards it starts with, and its opening ready
// to run. Returns {map, simulation, ordinances, opening}.
var foundTown = function(town, cards) {
  Random.setSource(makeSeededSource(town.seed));
  var map = MapGenerator(undefined, undefined, town.terrain);
  map.zoning = new TownZoning(town, cards, map.width, map.height);

  var simulation = new Simulation(map, Simulation.LEVEL_EASY, Simulation.SPEED_MED);
  simulation.disasterManager.disastersEnabled = false;
  simulation.budget.roadUpkeep = town.roadUpkeep || 1;

  var ordinances = new Ordinances(map, simulation, town, cards);
  ordinances.found();

  var opening = new Opening(simulation, map, town);
  return {map: map, simulation: simulation, ordinances: ordinances, opening: opening};
};


// Is this one of the cards kept in data/cards/extra?
var isExtraCard = function(id) {
  return fs.existsSync(path.join('data', 'cards', 'extra', id + '.json'));
};


export { foundTown, isExtra, isExtraCard, readCards, readTown, townIds };
