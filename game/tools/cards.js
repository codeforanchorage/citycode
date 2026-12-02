/* CityCode. An addition to micropolisJS by Brendan Babb, November 2026.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

// Plays each ordinance card with the real engine and no browser, and checks what it does.
//
//   npx webpack --config tools/webpack.headless.config.js && node tools/out/cards.cjs mill [years]
//
// For each scenario it runs the town's opening, plays cards, tries the player's tools, runs more years, and
// checks that:
//   - a refusal names the right rule and the right card;
//   - nothing the engine builds afterwards breaks the rules then in force;
//   - nothing new goes up outside a growth line;
//   - a temporary tax collects, builds or is refused, and comes to a vote;
//   - a saved game brings the cards back as they were;
//   - the same scenario run twice gives the same town and the same town record.
// Exits with status 1 if any check fails.

import { foundTown, readCards, readTown } from './data.js';
import { BuildingTool } from '../src/buildingTool.js';
import { mapChecksum, Opening } from '../src/opening.js';
import { Ordinances } from '../src/ordinances.js';
import { PermitRequests } from '../src/permitRequests.js';
import { checkPermit, zoneOfCentreTile } from '../src/permits.ts';
import * as TileValues from '../src/tileValues.ts';
import { TownZoning } from '../src/zoning.ts';

var id = process.argv[2] || 'mill';
var years = (process.argv[3] || 10) - 0;
var town = readTown(id);
var cards = readCards();

var LINE = 'draw-the-line';
var PENNY = 'a-penny-for-projects';
var HOUSES = 'end-one-house-per-lot';

var failures = [];

var check = function(what, passed) {
  console.log('  ' + (passed ? 'ok    ' : 'FAILED') + ' ' + what);
  if (!passed)
    failures.push(what);
};


// Builds the town, ready for the player's turn
var start = function() {
  var founded = foundTown(town, cards);
  var map = founded.map;
  var simulation = founded.simulation;

  while (!founded.opening.isOver())
    founded.opening.run(1000);

  // The years of the opening are behind us: nothing in them is owed to a card played from now on
  founded.ordinances.tick();

  var tools = {
    apartments: new BuildingTool(200, TileValues.RZB, map, 3, false),
    residential: new BuildingTool(100, TileValues.FREEZ, map, 3, false)
  };
  Object.keys(tools).forEach(function(name) {
    tools[name].permitRequest = PermitRequests[name];
  });

  return {map: map, simulation: simulation, tools: tools, news: [], ordinances: founded.ordinances,
          opening: founded.opening};
};


var run = function(game, howLong) {
  for (var i = 0; i < howLong * 48 * 16; i++) {
    game.simulation.stepPhase();
    game.ordinances.tick().forEach(function(news) {
      game.news.push(game.simulation.getDate().year + ': ' + news);
    });
  }
};


// Uses one of the player's tools. Returns the tool, to be asked how it went.
var use = function(game, name, x, y) {
  var tool = game.tools[name];
  tool.doTool(x, y);
  tool.modifyIfEnoughFunding(game.simulation.budget);
  return tool;
};


var isClear = function(map, x, y) {
  for (var dy = -1; dy <= 1; dy++) {
    for (var dx = -1; dx <= 1; dx++) {
      if (!map.testBounds(x + dx, y + dy) || map.getTileValue(x + dx, y + dy) !== TileValues.DIRT)
        return false;
    }
  }

  return true;
};


// Finds clear land for a 3x3 lot that lies wholly in one district and, if there is a growth line, wholly on
// the given side of it
var findLot = function(game, districtKey, insideLine) {
  var zoning = game.map.zoning;

  for (var y = 2; y < game.map.height - 2; y++) {
    for (var x = 2; x < game.map.width - 2; x++) {
      if (!isClear(game.map, x, y))
        continue;

      var fits = true;
      for (var dy = -1; dy <= 1 && fits; dy++) {
        for (var dx = -1; dx <= 1 && fits; dx++) {
          fits = zoning.districtKeyAt(x + dx, y + dy) === districtKey &&
                 (insideLine === undefined || zoning.insideLine(x + dx, y + dy) === insideLine);
        }
      }

      if (fits)
        return {x: x, y: y};
    }
  }

  return null;
};


var hasHouses = function(map, x, y) {
  for (var dy = -1; dy <= 1; dy++) {
    for (var dx = -1; dx <= 1; dx++) {
      var value = map.getTileValue(x + dx, y + dy);
      if (value >= TileValues.LHTHR && value <= TileValues.HHTHR)
        return true;
    }
  }

  return false;
};


// Every zone on the map, as {x, y, use, density, district, inside}
var survey = function(game) {
  var zones = [];

  for (var y = 0; y < game.map.height; y++) {
    for (var x = 0; x < game.map.width; x++) {
      var tile = game.map.getTile(x, y);
      if (!tile.isZone())
        continue;

      var zone = zoneOfCentreTile(tile.getValue());
      if (zone === null || zone.density === undefined)
        continue;

      if (tile.getValue() === TileValues.FREEZ)
        zone.density = hasHouses(game.map, x, y) ? 1 : 0;

      zones.push({x: x, y: y, use: zone.use, density: zone.density, district: game.map.zoning.districtKeyAt(x, y),
                  inside: game.map.zoning.insideLine(x, y)});
    }
  }

  return zones;
};


// The zones that the rules now in force would refuse
var violations = function(game) {
  return survey(game).filter(function(zone) {
    return zone.density > 0 && !checkPermit(game.map.zoning, zone, {use: zone.use, density: zone.density}).ok;
  });
};


var countZones = function(game, test) {
  return survey(game).filter(test).length;
};


var summary = function(game) {
  return game.simulation.getDate().year + ': population ' + game.simulation.evaluation.cityPop + ', funds $' +
         game.simulation.budget.totalFunds;
};


var isApartments = function(zone) {
  return zone.district === 'H' && zone.use === 'residential' && zone.density >= 2;
};


// ---- No cards: what the town does if left alone, to compare the others with

var noCards = function() {
  console.log('\nNo cards, ' + years + ' years');
  var game = start();
  console.log('  ' + summary(game));
  run(game, years);
  console.log('  ' + summary(game));
  console.log('  Apartment lots in the house district: ' + countZones(game, isApartments));
  check('Nothing stands where the zoning forbids it', violations(game).length === 0);
  return game;
};


// ---- End one-house-per-lot zoning

var endOneHouse = function() {
  console.log('\n' + cards[HOUSES].name + ', ' + years + ' years');
  var game = start();
  var lot = findLot(game, 'H');

  var before = checkPermit(game.map.zoning, lot, PermitRequests.apartments);
  console.log('  Before: ' + before.reason);
  check('Apartments on a house lot are refused, and the refusal names the card',
        !before.ok && before.cardThatWouldChangeIt !== null && before.cardThatWouldChangeIt.id === HOUSES &&
        !before.cardThatWouldChangeIt.inPlay);

  console.log('  ' + game.ordinances.play(HOUSES));
  var tool = use(game, 'apartments', lot.x, lot.y);
  check('With the card in play, the same request is approved', tool.result === tool.TOOLRESULT_OK);

  var towers = checkPermit(game.map.zoning, lot, {use: 'residential', density: 3});
  console.log('  Towers: ' + towers.reason);
  check('Towers are still refused, and no card is named, since the card is already in play',
        !towers.ok && towers.cardThatWouldChangeIt === null);

  run(game, years);
  console.log('  ' + summary(game));
  console.log('  Apartment lots in the house district: ' + countZones(game, isApartments));
  check('Nothing stands where the rules now in force forbid it', violations(game).length === 0);

  console.log('  ' + game.ordinances.withdraw(HOUSES));
  var after = checkPermit(game.map.zoning, lot, PermitRequests.apartments);
  check('With the card taken back, apartments are refused again', !after.ok);
  return game;
};


// ---- Draw the line

var drawTheLine = function() {
  console.log('\n' + cards[LINE].name + ', ' + years + ' years');
  var game = start();
  console.log('  ' + game.ordinances.play(LINE));

  var all = survey(game);
  var outsideBefore = all.filter(function(zone) { return zone.inside === false; });
  console.log('  Lots inside the line: ' + (all.length - outsideBefore.length) + '. Outside it: ' + outsideBefore.length);
  check('The line takes in most of the town and leaves some of it out',
        outsideBefore.length > 0 && outsideBefore.length < all.length / 2);

  var outside = findLot(game, 'H', false);
  var tool = use(game, 'residential', outside.x, outside.y);
  console.log('  Houses outside the line: ' + tool.permit.reason);
  check('Houses outside the line are refused, and the refusal names the card as in play',
        tool.result === tool.TOOLRESULT_PERMIT_DENIED && tool.permit.category === 'Outside the growth line' &&
        tool.permit.cardThatWouldChangeIt !== null && tool.permit.cardThatWouldChangeIt.id === LINE &&
        tool.permit.cardThatWouldChangeIt.inPlay);

  var inside = findLot(game, 'H', true);
  tool = use(game, 'apartments', inside.x, inside.y);
  check('Apartments on a house lot inside the line are approved: one step denser', tool.result === tool.TOOLRESULT_OK);

  var densityBefore = {};
  outsideBefore.forEach(function(zone) { densityBefore[zone.x + ',' + zone.y] = zone.density; });

  run(game, years);
  console.log('  ' + summary(game));

  var grew = survey(game).filter(function(zone) {
    var was = densityBefore[zone.x + ',' + zone.y];
    return zone.inside === false && (was === undefined || zone.density > was);
  });
  check('Nothing new went up outside the line in ' + years + ' years', grew.length === 0);
  check('Nothing stands where the rules now in force forbid it, apart from what stood before the line',
        violations(game).filter(function(zone) { return zone.inside !== false; }).length === 0);

  // Redraw the line by hand to take the refused lot in
  for (var dy = -1; dy <= 1; dy++) {
    for (var dx = -1; dx <= 1; dx++)
      game.ordinances.redrawLine(outside.x + dx, outside.y + dy, true);
  }
  tool = use(game, 'residential', outside.x, outside.y);
  check('With the line redrawn by hand to take the lot in, houses there are approved',
        tool.result === tool.TOOLRESULT_OK);

  // A saved game brings the line back as it was
  var saved = {};
  game.ordinances.save(saved);
  saved = JSON.parse(JSON.stringify(saved));
  var sides = [];
  var x, y;
  for (y = 0; y < game.map.height; y++) {
    for (x = 0; x < game.map.width; x++)
      sides.push(game.map.zoning.insideLine(x, y));
  }

  game.map.zoning = new TownZoning(town, cards, game.map.width, game.map.height);
  var loaded = new Ordinances(game.map, game.simulation, town, cards);
  loaded.load(saved);

  var same = loaded.isInPlay(LINE) && loaded.status(LINE) === game.ordinances.status(LINE);
  for (y = 0; y < game.map.height; y++) {
    for (x = 0; x < game.map.width; x++)
      same = same && game.map.zoning.insideLine(x, y) === sides[y * game.map.width + x];
  }
  check('A saved game brings the card and its hand-drawn line back as they were', same);
  console.log('  Saved line: ' + saved.ordinances.line.length + ' characters');
  return game;
};


// ---- The planning board (CityCode)

// The player paints some house lots as Downtown, then lets the town run on at the game's own pace. The
// builders should go on platting lots, and build up what the new district allows.
var planningBoard = function() {
  var years = 8;
  console.log('\nThe planning board paints house lots as Downtown, then the town runs on ' + years + ' years');
  var game = start();
  var builders = game.opening;
  var lotsBefore = builders.lots().length;

  // The house lots nearest the middle of the town, where the builders want to build denser
  var centre = town.opening.centre;
  var away = function(zone) { return Math.abs(zone.x - centre[0]) + Math.abs(zone.y - centre[1]); };
  var painted = survey(game).filter(function(zone) {
    return zone.use === 'residential' && zone.district === 'H';
  }).sort(function(a, b) { return away(a) - away(b); }).slice(0, 16);
  painted.forEach(function(zone) {
    game.map.zoning.paintDistrict(zone.x - 1, zone.y - 1, zone.x + 1, zone.y + 1, 'D');
  });
  console.log('  Painted ' + painted.length + ' house lots as Downtown');

  // As the game runs it after the opening: a phase at a time, with the builders following on
  var endYear = game.simulation.getDate().year + years;
  while (game.simulation.getDate().year < endYear) {
    game.simulation.stepPhase();
    builders.follow();
  }

  var denser = painted.filter(function(zone) {
    var now = zoneOfCentreTile(game.map.getTileValue(zone.x, zone.y));
    return now !== null && now.use === 'residential' && now.density >= 2;
  }).length;

  console.log('  ' + summary(game) + '. Lots: ' + lotsBefore + ' before, ' + builders.lots().length + ' after. ' +
              denser + ' of the painted lots have apartments or towers');
  check('The builders carry on platting lots after the opening', builders.lots().length > lotsBefore);
  check('Some of the painted lots have been built up as Downtown allows', denser > 0);
  check('Nothing stands where the rules now in force forbid it', violations(game).length === 0);

  // A saved game has no planner of its own: a new one takes up the lots as they stand
  var resumed = new Opening(game.simulation, game.map, town, true);
  console.log('  A resumed planner finds ' + resumed.lots().length + ' lots');
  check('A saved game\'s builders take up the lots as they stand',
        Math.abs(resumed.lots().length - builders.lots().length) <= builders.lots().length / 10);
};


// ---- A penny for projects

// expect is what should become of the stadium: 'built', 'refused' or 'no land'. site is where the player puts
// the projects, or null to leave them on the block the town set aside.
var penny = function(title, site, expect) {
  var tax = cards[PENNY].tax;
  var howLong = tax.years * 2 + 2;

  console.log('\n' + cards[PENNY].name + ', ' + title + ', ' + howLong + ' years');
  var game = start();
  var fundsBefore = game.simulation.budget.totalFunds;
  console.log('  ' + game.ordinances.play(PENNY));
  if (site !== null)
    console.log('  ' + game.ordinances.setSite(site.x, site.y));
  console.log('  ' + game.ordinances.status(PENNY));

  run(game, tax.years - 1);
  console.log('  ' + game.ordinances.status(PENNY));
  check('After ' + (tax.years - 1) + ' years the tax is still collecting and nothing has been built',
        game.ordinances.isInPlay(PENNY) && game.news.length === 0);

  run(game, howLong - (tax.years - 1));
  game.news.forEach(function(news) { console.log('  ' + news); });
  console.log('  ' + summary(game) + ', against $' + fundsBefore + ' when the card was played');
  console.log('  Upkeep of the projects: $' + game.ordinances.upkeep + ' a year');

  var stadiums = 0;
  for (var y = 0; y < game.map.height; y++) {
    for (var x = 0; x < game.map.width; x++) {
      var value = game.map.getTileValue(x, y);
      if (value === TileValues.STADIUM || value === TileValues.FULLSTADIUM)
        stadiums++;
    }
  }

  check('The projects came due in year ' + tax.years + ' and went to a vote', game.news.length > 0 &&
        /Voters (renew|decline)/.test(game.news[0]));
  if (expect === 'built')
    check('A stadium was built', stadiums === 1 && /The stadium opens/.test(game.news[0]));
  else if (expect === 'refused')
    check('No stadium was built: the zoning refused it', stadiums === 0 && /refused its permit/.test(game.news[0]));
  else
    check('No stadium was built: there was no clear land', stadiums === 0 && /no clear land/.test(game.news[0]));
  check('Nothing stands where the zoning forbids it', violations(game).length === 0);
  return game;
};


var record = function(game) {
  return mapChecksum(game.map) + ' ' + game.simulation.budget.totalFunds + ' ' + JSON.stringify(game.ordinances.events);
};


console.log(town.name + ': the ordinance cards');

noCards();
endOneHouse();
var first = drawTheLine();
var second = drawTheLine();
console.log('\nThe same scenario, run twice');
check(cards[LINE].name + ': the same town and the same town record both times', record(first) === record(second));

// Mill Lakes sets a block aside downtown, where a stadium is allowed
first = penny('on the block the town set aside', null, 'built');
second = penny('on the block the town set aside', null, 'built');
console.log('\nThe same scenario, run twice');
check(cards[PENNY].name + ': the same town and the same town record both times', record(first) === record(second));

// A site among the house lots, where a stadium is not allowed
penny('at a site among the house lots', findLot(start(), 'H'), 'refused');

// A site in the middle of a built-up district, with no clear land near it
var builtUp = (function() {
  var game = start();
  for (var y = 0; y < game.map.height; y++) {
    for (var x = 0; x < game.map.width; x++) {
      if (game.map.zoning.districtKeyAt(x, y) === 'D' && game.ordinances._projects.stadiumOutlook({x: x, y: y}) === null)
        return {x: x, y: y};
    }
  }
  return null;
})();

if (builtUp !== null)
  penny('at a built-up site downtown', builtUp, 'no land');

planningBoard();

console.log(failures.length > 0 ? '\nFAILED: ' + failures.length + ' of the checks' : '\nOK');
process.exit(failures.length > 0 ? 1 : 0);
