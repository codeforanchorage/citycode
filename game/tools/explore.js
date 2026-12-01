/* CityCode. An addition to micropolisJS by Brendan Babb, December 2026.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

// Plays a town from the end of its opening for some years, many ways, and prints a table of what each way
// did to everything a goal could be measured by. Used to find two goals that pull against each other.
//
//   npx webpack --config tools/webpack.headless.config.js && node tools/out/explore.cjs alder [years]

import { foundTown, isExtra, isExtraCard, readCards, readTown } from './data.js';
import { zoneOfCentreTile } from '../src/permits.ts';
import { measureTown } from '../src/townGoals.ts';

var id = process.argv[2] || 'alder';
var years = (process.argv[3] || 15) - 0;
var town = readTown(id);
var cards = readCards();
var cardIds = Object.keys(cards).sort().filter(function(card) { return isExtra(id) || !isExtraCard(card); });


var start = function() {
  var game = foundTown(town, cards);
  while (!game.opening.isOver())
    game.opening.run(1000);
  game.ordinances.tick();
  return game;
};


// The built zones of the map, by the centre tile: {x, y, value, use, density, district, inside}
var zones = function(game) {
  var map = game.map;
  var found = [];
  for (var y = 1; y < map.height - 1; y++) {
    for (var x = 1; x < map.width - 1; x++) {
      if (!map.getTile(x, y).isZone())
        continue;
      var value = map.getTileValue(x, y);
      var zone = zoneOfCentreTile(value);
      found.push({x: x, y: y, value: value, use: zone ? zone.use : 'other', density: zone ? zone.density : null,
                  district: map.zoning.districtKeyAt(x, y), inside: map.zoning.insideLine(x, y)});
    }
  }
  return found;
};


var landValueIn = function(game, key) {
  var map = game.map;
  var landValue = game.simulation.blockMaps.landValueMap;
  var total = 0;
  var n = 0;
  for (var y = 0; y < map.height; y++) {
    for (var x = 0; x < map.width; x++) {
      if (map.zoning.districtKeyAt(x, y) !== key)
        continue;
      total += landValue.worldGet(x, y);
      n++;
    }
  }
  return n === 0 ? 0 : Math.round(total / n);
};


var measure = function(game, before) {
  var m = measureTown(game.simulation, game.map);
  var census = game.simulation._census;
  var all = zones(game);
  var result = {
    pop: m.population,
    houses: m.houseLots,
    denser: m.denserLots,
    road1k: m.roadUpkeepPerThousand,
    lv: census.landValueAverage,
    tax1k: m.population > 0 ? Math.round(game.simulation.budget.taxFund * 10000 / m.population) / 10 : 0,
    jobs: census.comPop + census.indPop,
    poll: census.pollutionAverage,
    crime: census.crimeAverage,
    newOut: before ? all.filter(function(z) {
      return before.insideAtStart(z.x, z.y) === false && z.use !== 'other' && !before.had[z.x + ',' + z.y];
    }).length : 0,
    funds: game.simulation.budget.totalFunds
  };

  Object.keys(town.districts).forEach(function(key) {
    result['lv' + key] = landValueIn(game, key);
    result['n' + key] = all.filter(function(z) { return z.district === key && z.use !== 'other'; }).length;
  });

  // How many of the zones that stood at the start of the turn stand unchanged
  if (before) {
    // A building stands if its lot still holds the same use at the same density
    var now = {};
    all.forEach(function(z) { now[z.x + ',' + z.y] = z.use + z.density; });
    Object.keys(town.districts).forEach(function(key) {
      var then = before.filter(function(z) { return z.district === key && z.use !== 'other' && z.density > 0; });
      result['kept' + key] = then.filter(function(z) { return now[z.x + ',' + z.y] === z.use + z.density; }).length + '/' + then.length;
    });
  }

  return result;
};


var lotsNearestCentre = function(game, key) {
  var centre = town.opening.centre;
  return zones(game).filter(function(z) {
    return z.district === key && z.use !== 'other';
  }).sort(function(a, b) {
    return (Math.abs(a.x - centre[0]) + Math.abs(a.y - centre[1])) - (Math.abs(b.x - centre[0]) + Math.abs(b.y - centre[1]));
  });
};


var paint = function(game, from, to, n) {
  lotsNearestCentre(game, from).slice(0, n).forEach(function(lot) {
    game.map.zoning.paintDistrict(lot.x - 1, lot.y - 1, lot.x + 1, lot.y + 1, to);
  });
};


var toggle = function(game, card) {
  if (game.ordinances.isInPlay(card))
    game.ordinances.withdraw(card);
  else
    game.ordinances.play(card);
};


var rows = [];
var play = function(name, setUp) {
  var game = start();
  var before = zones(game);
  before.had = {};
  before.forEach(function(z) { before.had[z.x + ',' + z.y] = true; });
  var line = [];
  for (var y = 0; y < game.map.height; y++)
    for (var x = 0; x < game.map.width; x++)
      line[y * game.map.width + x] = game.map.zoning.insideLine(x, y);
  before.insideAtStart = function(x, y) { return line[y * game.map.width + x]; };
  if (rows.length === 0)
    rows.push(['start'].concat([measure(game, before)]));
  setUp(game);
  var endYear = game.simulation.getDate().year + years;
  while (game.simulation.getDate().year < endYear) {
    game.simulation.stepPhase();
    game.opening.follow();
    game.ordinances.tick();
  }
  rows.push([name, measure(game, before)]);
};

var tax = function(rate) { return function(game) { game.simulation.budget.setTax(rate); }; };
var both = function() {
  var steps = Array.prototype.slice.call(arguments);
  return function(game) { steps.forEach(function(step) { step(game); }); };
};
var card = function(id) { return function(game) { toggle(game, id); }; };
var painting = function(from, to, n) { return function(game) { paint(game, from, to, n); }; };

var plays = {'nothing': function() {}};
cardIds.forEach(function(id) { plays[cards[id].name.slice(0, 22)] = card(id); });
for (var i = 0; i < cardIds.length; i++)
  for (var j = i + 1; j < cardIds.length; j++)
    plays[cardIds[i].slice(0, 10) + '+' + cardIds[j].slice(0, 10)] = both(card(cardIds[i]), card(cardIds[j]));
[4, 10, 13, 16].forEach(function(rate) {
  plays['tax ' + rate] = tax(rate);
  cardIds.forEach(function(id) { plays['tax ' + rate + '+' + id.slice(0, 12)] = both(tax(rate), card(id)); });
});

// Painting: the built lots of each district, as each other district
var keys = Object.keys(town.districts);
keys.forEach(function(from) {
  keys.forEach(function(to) {
    if (from === to || town.districts[to].allows.indexOf('residential') === -1)
      return;
    [4, 8, 16].forEach(function(n) { plays['paint ' + n + ' ' + from + '>' + to] = painting(from, to, n); });
    cardIds.forEach(function(id) { plays['paint 8 ' + from + '>' + to + '+' + id.slice(0, 10)] = both(painting(from, to, 8), card(id)); });
  });
});

var filter = process.argv[4];
Object.keys(plays).forEach(function(name) {
  if (!filter || name.indexOf(filter) !== -1)
    play(name, plays[name]);
});

var columns = Object.keys(rows[1][1]);
console.log(town.name + ', ' + years + ' years from the start of the turn');
console.log('play'.padEnd(24) + columns.map(function(c) { return c.padStart(7); }).join(''));
rows.forEach(function(row) {
  console.log(row[0].padEnd(24) + columns.map(function(c) {
    return String(row[1][c] === undefined ? '' : row[1][c]).padStart(7);
  }).join(''));
});
