/* Plat & Ballot. An addition to micropolisJS by Brendan Babb, November 2026.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { MapGenerator } from './mapGenerator.js';
import { Random } from './random.ts';
import { makeSeededSource } from './seededRandom.ts';
import { TownZoning } from './zoning.ts';

// Every file in data/towns and data/cards is bundled with the game. To add a town or a card, add a file.
var townFiles = import.meta.webpackContext('../data/towns', {recursive: false, regExp: /\.json$/});
var cardFiles = import.meta.webpackContext('../data/cards', {recursive: false, regExp: /\.json$/});

var loadAll = function(files) {
  var all = {};
  files.keys().forEach(function(key) {
    var data = files(key);
    all[data.id] = data;
  });
  return all;
};

var towns = loadAll(townFiles);
var cards = loadAll(cardFiles);

var DEFAULT_TOWN = 'mill';


var getTown = function(id) {
  return towns.hasOwnProperty(id) ? towns[id] : towns[DEFAULT_TOWN];
};


// Builds the town's terrain. The same town always gets the same land and water.
var generateMap = function(id) {
  Random.setSource(makeSeededSource(getTown(id).seed));
  return MapGenerator();
};


// Returns the town's zoning, sized to fit the given map
var getZoning = function(id, map) {
  return new TownZoning(getTown(id), cards, map.width, map.height);
};


var Towns = {
  DEFAULT_TOWN: DEFAULT_TOWN,
  generateMap: generateMap,
  getTown: getTown,
  getZoning: getZoning
};


export { Towns };
