/* CityCode. An addition to micropolisJS by Brendan Babb, November 2026.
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
var compareFiles = import.meta.webpackContext('../data/compare', {recursive: false, regExp: /\.json$/});

var loadAll = function(files, into) {
  var all = into || {};
  files.keys().forEach(function(key) {
    var data = files(key);
    all[data.id] = data;
  });
  return all;
};

var towns = loadAll(townFiles);
var cards = loadAll(cardFiles);
var comparisons = loadAll(compareFiles);

// Extra towns and cards are optional. Their files are kept in folders named `extra`, which are not in the
// repository. A build made where those folders are missing, or with CITYCODE_EXTRAS=0, leaves them out of the game
// altogether (see webpack.config.js). In a build that has them, the N key hides them.
var extraIds = [];
var extraCards = {};
if (process.env.CITYCODE_EXTRAS !== '0') {
  var extraTowns = loadAll(import.meta.webpackContext('../data/towns/extra', {recursive: false, regExp: /\.json$/}));
  extraIds = Object.keys(extraTowns);
  extraIds.forEach(function(id) { towns[id] = extraTowns[id]; });
  loadAll(import.meta.webpackContext('../data/compare/extra', {recursive: false, regExp: /\.json$/}), comparisons);
  extraCards = loadAll(import.meta.webpackContext('../data/cards/extra', {recursive: false, regExp: /\.json$/}));
}

var EXTRAS_HIDDEN_KEY = 'cityCodeExtrasHidden';
// The key used before the game was called CityCode, still read so that the choice is kept
var OLD_EXTRAS_HIDDEN_KEY = 'platAndBallotExtrasHidden';
var DEFAULT_TOWN = 'mill';


var getTown = function(id) {
  return towns.hasOwnProperty(id) ? towns[id] : towns[DEFAULT_TOWN];
};


// Are there extra towns in this build of the game at all?
var hasExtras = function() {
  return extraIds.length > 0;
};


// Has the player hidden the extra towns with the N key? Remembered in this browser.
var areExtrasHidden = function() {
  try {
    var hidden = window.localStorage.getItem(EXTRAS_HIDDEN_KEY);
    if (hidden === null)
      hidden = window.localStorage.getItem(OLD_EXTRAS_HIDDEN_KEY);
    return hidden === '1';
  } catch (e) {
    return false;
  }
};


var setExtrasHidden = function(hidden) {
  try {
    window.localStorage.setItem(EXTRAS_HIDDEN_KEY, hidden ? '1' : '0');
  } catch (e) {
    // The choice lasts until the page is closed, which is as much as we can do
  }
};


// The towns a player may pick, in the order they are shown. The extra towns are left out while they are hidden.
var list = function() {
  var hidden = areExtrasHidden();

  return Object.keys(towns).map(function(id) {
    return towns[id];
  }).filter(function(town) {
    return !(hidden && extraIds.indexOf(town.id) !== -1);
  }).sort(function(a, b) {
    return ((a.order || 0) - (b.order || 0)) || (a.id < b.id ? -1 : 1);
  });
};


// Builds the town's terrain. The same town always gets the same land and water.
var generateMap = function(id) {
  var town = getTown(id);
  Random.setSource(makeSeededSource(town.seed));
  return MapGenerator(undefined, undefined, town.terrain);
};


// Returns the town's zoning, sized to fit the given map
var getZoning = function(id, map) {
  // The zoning is given the same cards as the cards window, so that a refusal can name any card on offer
  return new TownZoning(getTown(id), getCards(), map.width, map.height);
};


// Every ordinance card, by id
var getCards = function() {
  var all = {};
  Object.keys(cards).forEach(function(id) { all[id] = cards[id]; });

  // The extra cards are hidden along with the extra towns
  if (!areExtrasHidden())
    Object.keys(extraCards).forEach(function(id) { all[id] = extraCards[id]; });

  return all;
};


// What each card did in a town left to build itself, by town id (see tools/compare.js)
var getComparisons = function() {
  return comparisons;
};


var Towns = {
  DEFAULT_TOWN: DEFAULT_TOWN,
  generateMap: generateMap,
  getCards: getCards,
  getComparisons: getComparisons,
  getTown: getTown,
  getZoning: getZoning,
  hasExtras: hasExtras,
  areExtrasHidden: areExtrasHidden,
  list: list,
  setExtrasHidden: setExtrasHidden
};


export { Towns };
