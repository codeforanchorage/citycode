/* Plat & Ballot. An addition to micropolisJS by Brendan Babb, November 2026.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

// Runs a town's self-building opening with the real engine and no browser, and reports what was built.
//
//   npx webpack --config tools/webpack.headless.config.js && node tools/out/opening.cjs mill [map]
//
// It runs the opening twice, in batches of different sizes, and checks that both runs build exactly the same
// town. It also checks that nothing stands where the zoning forbids it. Exits with status 1 if either fails.
// Add "map" to print the finished town as text.

import { MapGenerator } from '../src/mapGenerator.js';
import { mapChecksum, Opening } from '../src/opening.js';
import { checkPermit, zoneOfCentreTile } from '../src/permits.ts';
import { Random } from '../src/random.ts';
import { makeSeededSource } from '../src/seededRandom.ts';
import { Simulation } from '../src/simulation.js';
import * as TileValues from '../src/tileValues.ts';
import { TownZoning } from '../src/zoning.ts';

var fs = require('fs');
var path = require('path');

var id = process.argv[2] || 'mill';
var town = JSON.parse(fs.readFileSync(path.join('data', 'towns', id + '.json'), 'utf8'));
var cards = {};
fs.readdirSync(path.join('data', 'cards')).forEach(function(file) {
  var card = JSON.parse(fs.readFileSync(path.join('data', 'cards', file), 'utf8'));
  cards[card.id] = card;
});


// One character for each kind of tile
var symbol = function(value) {
  if (value >= TileValues.WATER_LOW && value <= TileValues.WATER_HIGH) return '~';
  if (value >= TileValues.ROADBASE && value <= TileValues.LASTROAD) return '+';
  if (value >= TileValues.POWERBASE && value <= TileValues.LASTPOWER) return ':';
  if (value >= TileValues.RESBASE && value < TileValues.HOUSE) return '.';
  if (value >= TileValues.HOUSE && value <= TileValues.HHTHR) return 'h';
  if (value > TileValues.HHTHR && value < TileValues.HOSPITALBASE)
    return Math.floor((value - TileValues.RZB + 4) / 9) % 4 < 2 ? 'A' : 'T';
  if (value >= TileValues.HOSPITALBASE && value < TileValues.COMBASE) return 'H';
  if (value >= TileValues.COMBASE && value < TileValues.COMBASE + 9) return ',';
  if (value >= TileValues.COMBASE + 9 && value < TileValues.INDBASE) return 'C';
  if (value >= TileValues.INDBASE && value <= TileValues.LASTIND) return '_';
  if (value > TileValues.LASTIND && value < TileValues.PORTBASE) return 'I';
  if (value >= TileValues.COALBASE && value <= TileValues.LASTPOWERPLANT) return 'P';
  if (value >= TileValues.FIRESTBASE && value <= TileValues.LASTZONE) return 'F';
  if (value >= TileValues.WOODS_LOW && value <= TileValues.WOODS_HIGH) return '^';
  if ((value >= TileValues.WOODS2 && value <= TileValues.WOODS5) || value === TileValues.FOUNTAIN) return '*';
  return ' ';
};


var hasHouses = function(map, x, y) {
  for (var dy = -1; dy <= 1; dy++) {
    for (var dx = -1; dx <= 1; dx++) {
      if (symbol(map.getTileValue(x + dx, y + dy)) === 'h')
        return true;
    }
  }

  return false;
};


var run = function(batch, quiet) {
  Random.setSource(makeSeededSource(town.seed));
  var map = MapGenerator();
  map.zoning = new TownZoning(town, cards, map.width, map.height);

  var simulation = new Simulation(map, Simulation.LEVEL_EASY, Simulation.SPEED_MED);
  var opening = new Opening(simulation, map, town);
  var lastNews = null;

  if (!quiet)
    console.log(simulation.getDate().year + ': ' + opening.news);

  while (!opening.isOver()) {
    opening.run(batch);
    if (!quiet && opening.news !== lastNews) {
      lastNews = opening.news;
      console.log(simulation.getDate().year + ': ' + opening.news + ' [population ' +
                  simulation.evaluation.cityPop + ', funds ' + simulation.budget.totalFunds + ']');
    }
  }

  // Survey the finished town
  var counts = {};
  var violations = [];
  var unpowered = [];
  var lines = [];

  for (var y = 0; y < map.height; y++) {
    var line = '';
    for (var x = 0; x < map.width; x++) {
      var tile = map.getTile(x, y);
      var value = tile.getValue();
      line += symbol(value);

      if (!tile.isZone())
        continue;

      var zone = zoneOfCentreTile(value);
      if (zone === null || zone.density === undefined)
        continue;

      if (value === TileValues.FREEZ)
        zone.density = hasHouses(map, x, y) ? 1 : 0;

      if (!tile.isPowered())
        unpowered.push(x + ',' + y);

      var key = map.zoning.districtAt(x, y).name + ': ' + zone.use + ' density ' + zone.density;
      counts[key] = (counts[key] || 0) + 1;

      if (zone.density > 0 && !checkPermit(map.zoning, {x: x, y: y}, zone).ok)
        violations.push(key + ' at ' + x + ',' + y);
    }
    lines.push(line);
  }

  return {
    counts: counts,
    funds: simulation.budget.totalFunds,
    hash: mapChecksum(map),
    lines: lines,
    lots: opening.lots().length,
    population: simulation.evaluation.cityPop,
    refused: map.zoning.refusedGrowthLots,
    unpowered: unpowered,
    violations: violations,
    year: simulation.getDate().year
  };
};


var first = run(7, false);

if (process.argv[3] === 'map')
  console.log('\n' + first.lines.join('\n'));

console.log('\n' + town.name + ' in ' + first.year + ': population ' + first.population + ', funds ' + first.funds +
            ', ' + first.lots + ' lots platted');
Object.keys(first.counts).sort().forEach(function(key) {
  console.log('  ' + first.counts[key] + ' x ' + key);
});
console.log('  Zones without power: ' + first.unpowered.length + ' ' + first.unpowered.join(' '));
console.log('  Lots where the engine was refused taller buildings: ' + first.refused);
console.log('  Zones the zoning forbids: ' + first.violations.length);

var second = run(1000, true);
var same = first.hash === second.hash;
console.log('Map checksum: ' + first.hash);
console.log('\nSecond run, in different batches: ' + (same ? 'the same town, tile for tile.' : 'A DIFFERENT TOWN.'));

var failed = !same || first.violations.length > 0;
console.log(failed ? 'FAILED' : 'OK');
process.exit(failed ? 1 : 0);
