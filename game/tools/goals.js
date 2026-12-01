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
//
// To look for goals in the first place, see tools/explore.js.
//
// For each town it runs the opening, then plays to the deadline several ways, as the game does after the
// opening: the builders following on, the cards doing their yearly work. It checks that:
//   - doing nothing does not meet both goals;
//   - no single card meets both goals;
//   - the steps named in the town file ("proof") meet both, and leaving out any one of them does not.
// Exits with status 1 if any check fails.

import { foundTown, isExtra, isExtraCard, readCards, readTown, townIds } from './data.js';
import { zoneOfCentreTile } from '../src/permits.ts';
import { TownGoals } from '../src/townGoals.ts';

var only = process.argv.slice(2);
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


// The built lots of the given district, nearest the middle of the town first
var lotsNearestCentre = function(game, town, districtKey) {
  var map = game.map;
  var centre = town.opening.centre;
  var found = [];

  for (var y = 0; y < map.height; y++) {
    for (var x = 0; x < map.width; x++) {
      if (!map.getTile(x, y).isZone())
        continue;
      if (zoneOfCentreTile(map.getTileValue(x, y)) !== null && map.zoning.districtKeyAt(x, y) === districtKey)
        found.push({x: x, y: y, distance: Math.abs(x - centre[0]) + Math.abs(y - centre[1])});
    }
  }

  found.sort(function(a, b) { return a.distance - b.distance; });
  return found;
};


// Takes one step of a proof (see ProofStep in zoning.ts) at the start of the turn
var takeStep = function(game, town, step) {
  if (step.tax !== undefined)
    game.simulation.budget.setTax(step.tax);

  if (step.card !== undefined) {
    if (game.ordinances.isInPlay(step.card))
      game.ordinances.withdraw(step.card);
    else
      game.ordinances.play(step.card);
  }

  if (step.paint !== undefined) {
    lotsNearestCentre(game, town, step.from).slice(0, step.lots).forEach(function(lot) {
      game.map.zoning.paintDistrict(lot.x - 1, lot.y - 1, lot.x + 1, lot.y + 1, step.paint);
    });
  }
};


var describe = function(town, step) {
  if (step.tax !== undefined)
    return 'set the tax to ' + step.tax + '%';
  if (step.card !== undefined)
    return ((town.startingCards || []).indexOf(step.card) !== -1 ? 'take back "' : 'play "') + cards[step.card].name + '"';
  return 'paint the ' + step.lots + ' lots of ' + town.districts[step.from].name + ' nearest the middle as ' +
         town.districts[step.paint].name;
};


// Plays from the start of the turn to the deadline, taking the given steps first. Returns whether all the
// goals were met.
var play = function(town, name, steps) {
  var game = start(town);
  steps.forEach(function(step) { takeStep(game, town, step); });

  while (!game.goals.isDue()) {
    game.simulation.stepPhase();
    game.opening.follow();
    game.ordinances.tick();
  }

  var now = game.goals.measure();
  var status = game.goals.status(now);
  console.log('    ' + name.padEnd(34) + status.map(function(goal) {
    return goal.name + ' ' + (goal.gain && goal.now >= 0 ? '+' : '') + goal.now + ' (' + (goal.gain ? '+' : '') +
           goal.target + ')' + (goal.met ? ' met' : '');
  }).join(', '));
  return game.goals.allMet(now);
};


var checkTown = function(town) {
  var proof = town.goals.proof || [];
  console.log('\n' + town.name + ': ' + town.goals.list.map(function(goal) { return goal.name; }).join(' and ') +
              ' in ' + town.goals.years + ' years');

  check('Doing nothing does not meet all the goals', !play(town, 'nothing', []));

  // A card kept in the extra folder goes with the extra towns only
  Object.keys(cards).sort().filter(function(id) { return isExtra(town.id) || !isExtraCard(id); }).forEach(function(id) {
    check('The card "' + cards[id].name + '" alone does not meet all the goals',
          !play(town, cards[id].name, [{card: id}]));
  });

  var name = proof.map(function(step) { return describe(town, step); }).join(', then ');
  check('A way that meets all the goals: ' + name, proof.length > 0 && play(town, 'the proof', proof));

  // Tight: every step of the proof is needed
  if (proof.length > 1) {
    proof.forEach(function(step, i) {
      check('Leaving out "' + describe(town, step) + '" does not meet all the goals',
            !play(town, 'without step ' + (i + 1), proof.filter(function(other, j) { return j !== i; })));
    });
  }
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
