/* CityCode. An addition to micropolisJS by Brendan Babb, December 2026.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

// Proves that a town's goals are possible but tight, with the real engine and no browser.
//
//   npx webpack --config tools/webpack.headless.config.js
//   node tools/out/goals.cjs mill            checks Mill Lakes
//   node tools/out/goals.cjs all             checks every town that has goals
//   node tools/out/goals.cjs mill explore    also prints more ways of playing, for tuning
//
// For each town it runs the opening, then plays to the deadline several ways, as the game does after the
// opening: the builders following on, the cards doing their yearly work. It checks that:
//   - doing nothing does not meet both goals;
//   - no single card meets both goals;
//   - the play named in the town file ("proof") meets both.
// Exits with status 1 if any check fails.

import { foundTown, isExtra, isExtraCard, readCards, readTown, townIds } from './data.js';
import { zoneOfCentreTile } from '../src/permits.ts';
import { TownGoals } from '../src/townGoals.ts';

var args = process.argv.slice(2);
var explore = args.indexOf('explore') !== -1;
var only = args.filter(function(arg) { return arg !== 'explore'; });
var cards = readCards();
var failures = [];

var check = function(what, passed) {
  console.log('  ' + (passed ? 'ok    ' : 'FAILED') + ' ' + what);
  if (!passed)
    failures.push(what);
};


// The town at the start of the player's turn, with its goals' clock started
var start = function(town) {
  var game = foundTown(town, cards);
  while (!game.opening.isOver())
    game.opening.run(1000);
  game.ordinances.tick();

  game.goals = new TownGoals(town, game.simulation, game.map);
  game.goals.start();
  return game;
};


// The residential lots of the given district, nearest the middle of the town first
var lotsNearestCentre = function(game, town, districtKey) {
  var map = game.map;
  var centre = town.opening.centre;
  var found = [];

  for (var y = 0; y < map.height; y++) {
    for (var x = 0; x < map.width; x++) {
      if (!map.getTile(x, y).isZone())
        continue;
      var zone = zoneOfCentreTile(map.getTileValue(x, y));
      if (zone !== null && zone.use === 'residential' && map.zoning.districtKeyAt(x, y) === districtKey)
        found.push({x: x, y: y, distance: Math.abs(x - centre[0]) + Math.abs(y - centre[1])});
    }
  }

  found.sort(function(a, b) { return a.distance - b.distance; });
  return found;
};


var paint = function(game, town, from, to, howMany) {
  lotsNearestCentre(game, town, from).slice(0, howMany).forEach(function(lot) {
    game.map.zoning.paintDistrict(lot.x - 1, lot.y - 1, lot.x + 1, lot.y + 1, to);
  });
};


// Plays from the start of the turn to the deadline. Returns whether both goals were met.
var play = function(town, name, setUp) {
  var game = start(town);
  setUp(game);

  while (!game.goals.isDue()) {
    game.simulation.stepPhase();
    game.opening.follow();
    game.ordinances.tick();
  }

  var now = game.goals.measure();
  var status = game.goals.status(now);
  console.log('    ' + name.padEnd(32) + status.map(function(goal) {
    return goal.name + ' ' + (goal.gain && goal.now >= 0 ? '+' : '') + goal.now + ' (' + (goal.gain ? '+' : '') +
           goal.target + ')' + (goal.met ? ' met' : '');
  }).join(', ') + '. Road upkeep $' + game.goals.atStart.roadUpkeepPerThousand + ' -> $' + now.roadUpkeepPerThousand +
              ' per 1,000');
  return game.goals.allMet(now);
};


var checkTown = function(town) {
  var proof = town.goals.proof;
  console.log('\n' + town.name + ': ' + town.goals.list.map(function(goal) { return goal.name; }).join(' and ') +
              ' in ' + town.goals.years + ' years');

  check('Doing nothing does not meet both goals', !play(town, 'nothing', function() {}));

  // A card kept in the extra folder goes with the extra towns only
  Object.keys(cards).sort().filter(function(id) { return isExtra(town.id) || !isExtraCard(id); }).forEach(function(id) {
    check('The card "' + cards[id].name + '" alone does not meet both goals',
          !play(town, cards[id].name, function(game) {
            if (game.ordinances.isInPlay(id))
              game.ordinances.withdraw(id);
            else
              game.ordinances.play(id);
          }));
  });

  var paintProof = function(n) {
    return function(game) { paint(game, town, proof.from || 'H', proof.paint, n); };
  };

  var n = proof.houseLotsNearestCentre;
  check('Painting the ' + n + ' house lots nearest the middle as ' + town.districts[proof.paint].name +
        ' meets both goals', play(town, 'paint ' + n + ' lots ' + proof.paint, paintProof(n)));

  if (!explore)
    return;

  console.log('  More ways of playing:');
  [2, 3, 4, 6, 7, 8, 12, 16].forEach(function(more) {
    play(town, 'paint ' + more + ' lots ' + proof.paint, paintProof(more));
  });
  play(town, 'both zoning cards', function(game) {
    game.ordinances.play('draw-the-line');
    game.ordinances.play('end-one-house-per-lot');
  });
};


var ids = only.length === 0 || only[0] === 'all' ? townIds() : only;
ids.forEach(function(id) {
  var town = readTown(id);
  if (town.goals)
    checkTown(town);
  else if (only.length > 0 && only[0] !== 'all')
    console.log(town.name + ' has no goals yet');
});

console.log(failures.length > 0 ? '\nFAILED: ' + failures.length + ' check(s)' : '\nOK: every goal is possible but tight.');
process.exit(failures.length > 0 ? 1 : 0);
