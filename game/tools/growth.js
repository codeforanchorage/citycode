/* Plat & Ballot. An addition to micropolisJS by Brendan Babb, November 2026.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

// Checks, with the real engine and no browser, that the town's own growth obeys the zoning.
//
// It lays out a small part of Mill Lakes on flat land with the player's tools, runs the simulation for some
// years, and counts what was built in each district. It then does the same with zoning switched off, to show
// that it is the zoning that holds the house lots at houses.
//
//   npx webpack --config tools/webpack.headless.config.js && node tools/out/growth.cjs [years]
//
// Exits with status 1 if anything stands where the zoning forbids it.

import { Budget } from '../src/budget.js';
import { BuildingTool } from '../src/buildingTool.js';
import { GameMap } from '../src/gameMap.js';
import { checkPermit, zoneOfCentreTile } from '../src/permits.ts';
import { Random } from '../src/random.ts';
import { RoadTool } from '../src/roadTool.js';
import { makeSeededSource } from '../src/seededRandom.ts';
import { Simulation } from '../src/simulation.js';
import * as TileValues from '../src/tileValues.ts';
import { WireTool } from '../src/wireTool.js';
import { TownZoning } from '../src/zoning.ts';

var fs = require('fs');
var path = require('path');

var years = (process.argv[2] || 30) - 0;
var town = JSON.parse(fs.readFileSync(path.join('data', 'towns', 'mill.json'), 'utf8'));
var card = JSON.parse(fs.readFileSync(path.join('data', 'cards', 'end-one-house-per-lot.json'), 'utf8'));
var cards = {};
cards[card.id] = card;


var makeTools = function(map) {
  var tools = {
    apartments: new BuildingTool(200, TileValues.RZB, map, 3, false),
    coal: new BuildingTool(3000, TileValues.POWERPLANT, map, 4, false),
    commercial: new BuildingTool(100, TileValues.COMCLR, map, 3, false),
    industrial: new BuildingTool(100, TileValues.INDCLR, map, 3, false),
    residential: new BuildingTool(100, TileValues.FREEZ, map, 3, false),
    road: new RoadTool(map),
    wire: new WireTool(map)
  };

  // The same requests as gameTools.js
  tools.apartments.permitRequest = {use: 'residential', density: 2};
  tools.coal.permitRequest = {use: 'utility', label: 'a coal power plant'};
  tools.commercial.permitRequest = {use: 'commercial', density: 1};
  tools.industrial.permitRequest = {use: 'industrial', density: 1};
  tools.residential.permitRequest = {use: 'residential', density: 1};
  tools.road.permitRequest = {use: 'road'};
  tools.wire.permitRequest = {use: 'wire'};
  return tools;
};


// Lays out the test town. Returns the permits that were refused along the way.
var build = function(map, budget) {
  var tools = makeTools(map);
  var refusals = [];

  var use = function(name, x, y) {
    var tool = tools[name];
    tool.doTool(x, y);
    tool.modifyIfEnoughFunding(budget);
    if (tool.result === tool.TOOLRESULT_PERMIT_DENIED)
      refusals.push(name + ' at ' + x + ',' + y + ': ' + tool.permit.reason);
    else if (tool.result !== tool.TOOLRESULT_OK)
      throw new Error(name + ' at ' + x + ',' + y + ' failed with result ' + tool.result);
  };

  var x, y;

  // The mill district: a power plant, and mills along a road
  use('coal', 70, 6);
  use('wire', 73, 6);
  for (x = 62; x <= 83; x++) use('road', x, 9);
  for (x = 75; x <= 81; x += 3) {
    use('industrial', x, 7);
    use('industrial', x, 11);
  }
  use('wire', 74, 9);

  // A road and a power line from the mills down to downtown
  for (y = 10; y <= 43; y++) use('road', 62, y);
  for (x = 61; x <= 68; x++) use('wire', x, 6);
  for (y = 7; y <= 41; y++) use('wire', 61, y);
  use('wire', 60, 41);
  for (y = 41; y <= 45; y++) use('wire', 59, y);

  // Main street, through downtown and out along the shop street
  for (x = 2; x <= 61; x++) use('road', x, 43);

  // Downtown: houses and apartments north of main street, shops south of it
  for (x = 42; x <= 57; x += 3) {
    use(x % 2 === 0 ? 'residential' : 'apartments', x, 41);
    use('commercial', x, 45);
  }

  // The shop street: houses to the north, shops to the south
  for (x = 38; x >= 23; x -= 3) {
    use('residential', x, 41);
    use('commercial', x, 45);
  }

  // Power from downtown to the shop street
  use('wire', 40, 41);
  use('wire', 40, 45);

  // House lots, on a side street running north from the shop street
  for (y = 20; y <= 42; y++) use('road', 21, y);
  use('wire', 21, 41);
  use('residential', 19, 41);
  for (y = 38; y >= 23; y -= 3) {
    use('residential', 19, y);
    use('residential', 23, y);
  }

  // Things the zoning should refuse
  use('apartments', 19, 20);
  use('commercial', 23, 20);
  use('industrial', 45, 48);
  use('residential', 78, 63);

  return refusals;
};


var countHouses = function(map, x, y) {
  var houses = 0;
  for (var dy = -1; dy <= 1; dy++) {
    for (var dx = -1; dx <= 1; dx++) {
      var value = map.getTileValue(x + dx, y + dy);
      if (value >= TileValues.LHTHR && value <= TileValues.HHTHR)
        houses++;
    }
  }
  return houses;
};


// Counts the zones in each district by use and density, and lists any that the zoning forbids
var survey = function(map, zoning) {
  var counts = {};
  var violations = [];

  for (var y = 0; y < map.height; y++) {
    for (var x = 0; x < map.width; x++) {
      var tile = map.getTile(x, y);
      if (!tile.isZone())
        continue;

      var zone = zoneOfCentreTile(tile.getValue());
      if (zone === null || zone.density === undefined)
        continue;

      // An empty residential zone fills with single houses before it becomes anything denser
      if (tile.getValue() === TileValues.FREEZ)
        zone.density = countHouses(map, x, y) > 0 ? 1 : 0;

      var key = zoning.districtAt(x, y).name + ': ' + zone.use + ' density ' + zone.density +
                (tile.isPowered() ? '' : ' (no power)');
      counts[key] = (counts[key] || 0) + 1;

      if (zone.density > 0 && !checkPermit(zoning, {x: x, y: y}, zone).ok)
        violations.push(key + ' at ' + x + ',' + y);
    }
  }

  return {counts: counts, violations: violations};
};


var run = function(zoned) {
  Random.setSource(makeSeededSource(town.seed));

  var map = new GameMap(120, 100);
  var zoning = new TownZoning(town, cards, map.width, map.height);
  map.zoning = zoning;

  var budget = new Budget();
  budget.setFunds(1000000);
  var refusals = build(map, budget);

  if (!zoned)
    map.zoning = null;

  var simulation = new Simulation(map, Simulation.LEVEL_EASY, Simulation.SPEED_FAST);
  simulation.disasterManager.disastersEnabled = false;

  // simulation.js reads a global called "budget" when it takes a census. In a browser that happens to be
  // the page element with that id. Here there is no page, so supply the real budget.
  globalThis.budget = simulation.budget;

  // 16 phases make one unit of city time, and 48 units make a year
  for (var i = 0; i < years * 48 * 16; i++)
    simulation._simulate(simulation._constructSimData());

  var result = survey(map, zoning);
  result.refusals = refusals;
  result.population = simulation.evaluation.cityPop;
  return result;
};


var print = function(title, result) {
  console.log('\n' + title + ' (population ' + result.population + ')');
  Object.keys(result.counts).sort().forEach(function(key) {
    console.log('  ' + result.counts[key] + ' x ' + key);
  });
};


var zoned = run(true);
console.log('Mill Lakes test town, ' + years + ' years');
console.log('\nRefused while laying out the town:');
zoned.refusals.forEach(function(refusal) { console.log('  ' + refusal); });
print('With zoning', zoned);
console.log('  Zones the zoning forbids: ' + zoned.violations.length);
zoned.violations.forEach(function(violation) { console.log('    ' + violation); });

var unzoned = run(false);
print('Same town and same years, zoning switched off after layout', unzoned);
console.log('  Zones the zoning would have forbidden: ' + unzoned.violations.length);

var failed = zoned.violations.length > 0 || zoned.refusals.length !== 4;
console.log(failed ? '\nFAILED' : '\nOK: nothing stands where the zoning forbids it.');
process.exit(failed ? 1 : 0);
