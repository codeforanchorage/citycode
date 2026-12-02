/* CityCode. An addition to micropolisJS by Brendan Babb, November 2026.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

// Works out the "same card, different town" comparison, with the real engine and no browser.
//
//   npx webpack --config tools/webpack.headless.config.js
//   node tools/out/compare.cjs            works it out and writes data/compare/<town>.json
//   node tools/out/compare.cjs verify     works it out and checks that the files on disk say the same
//   node tools/out/compare.cjs mill       one town only
//
// For each town, it lets the town build itself for its opening, then lets it go on building itself for as
// many years again with nobody at the tools (noting, for a town with goals, how they stood at its deadline): once as the town stands, and once more for each card, with only
// that card played at the start of the second stretch. A town that was founded with a card in play is run
// with that card taken back instead. What it writes is what the game's comparison window shows.
//
// The same town with the same rules always builds the same way, so the files only change when a town, a
// card or the engine does. Run this again after changing any of them. "npm run check" runs the verify step.

import { foundTown, isExtra, isExtraCard, readCards, readTown, townIds } from './data.js';
import { zoneOfCentreTile } from '../src/permits.ts';
import * as TileValues from '../src/tileValues.ts';
import { TownGoals } from '../src/townGoals.ts';

var fs = require('fs');
var path = require('path');

var args = process.argv.slice(2);
var verify = args.indexOf('verify') !== -1;
var only = args.filter(function(arg) { return arg !== 'verify'; });

var cards = readCards();
var cardIds = Object.keys(cards).sort(function(a, b) {
  return ((cards[a].order || 0) - (cards[b].order || 0)) || (a < b ? -1 : 1);
});


// Would this card change anything in this town? A card of rule changes for named districts does nothing in a
// town where no district names it.
var appliesTo = function(card, town) {
  if (card.line || card.tax)
    return true;

  var named = Object.keys(town.districts).some(function(key) {
    var named = town.districts[key].cards || {};
    return Object.keys(named).some(function(rule) { return named[rule] === card.id; });
  });

  return (card.changes || []).some(function(change) {
    return change.where !== 'named-districts' || named;
  });
};


var measure = function(run) {
  var map = run.map;
  var result = {
    population: run.simulation.evaluation.cityPop,
    lots: run.opening.lots().length,
    denser: 0,
    roads: 0,
    funds: run.simulation.budget.totalFunds,
    refused: map.zoning.refusedGrowthLots
  };

  for (var y = 0; y < map.height; y++) {
    for (var x = 0; x < map.width; x++) {
      var value = map.getTileValue(x, y);
      if (value >= TileValues.ROADBASE && value <= TileValues.LASTROAD)
        result.roads++;

      if (!map.getTile(x, y).isZone())
        continue;

      var zone = zoneOfCentreTile(value);
      if (zone !== null && zone.use === 'residential' && zone.density >= 2)
        result.denser++;
    }
  }

  return result;
};


// Runs a town through its opening and as many years again. cardId is the one card to play, or to take back,
// at the start of the second stretch; null leaves the town as it stands.
var runTown = function(town, cardId) {
  var run = foundTown(town, cards);
  var record = [];
  var goals = null;
  var atDeadline = null;

  var step = function() {
    while (!run.opening.isOver()) {
      // Up to the deadline one phase at a time, so that the goals are read when the game would read them
      run.opening.run(goals !== null && atDeadline === null ? 1 : 16);

      // How the town's goals stood at the deadline (CityCode)
      if (goals !== null && atDeadline === null && goals.isDue()) {
        atDeadline = goals.status().map(function(goal) {
          // A goal that counts what still stands also notes how many stood at the start
          var at = {now: goal.now, met: goal.met};
          if (goal.measure.indexOf('standingIn:') === 0)
            at.of = goal.start;
          return at;
        });
      }

      run.ordinances.tick().forEach(function(news) {
        // The town record names the card, which the comparison window shows anyway
        record.push(run.simulation.getDate().year + '. ' + news.replace(cards[cardId].name + ': ', ''));
      });
    }
  };

  step();

  // The player's turn would begin here, and with it the clock on the town's goals
  if (town.goals) {
    goals = new TownGoals(town, run.simulation, run.map);
    goals.start();
  }

  if (cardId !== null) {
    if (run.ordinances.isInPlay(cardId))
      run.ordinances.withdraw(cardId);
    else
      run.ordinances.play(cardId);
  }

  run.opening.extend(town.opening.years);
  step();

  var result = measure(run);
  if (atDeadline !== null)
    result.goals = atDeadline;
  if (record.length > 0)
    result.record = record;
  return result;
};


var compareTown = function(id) {
  var town = readTown(id);
  var comparison = {
    id: town.id,
    name: town.name,
    years: town.opening.years,
    none: runTown(town, null),
    cards: {}
  };

  cardIds.forEach(function(cardId) {
    // An extra card is left out of the files of the towns in the repository, so that a build without the
    // extras has no trace of it. The comparison window reads a missing card as no change.
    if (isExtraCard(cardId) && !isExtra(id) && !appliesTo(cards[cardId], town))
      return;

    if (!appliesTo(cards[cardId], town)) {
      comparison.cards[cardId] = {changesNothing: true};
      return;
    }

    var result = runTown(town, cardId);
    if ((town.startingCards || []).indexOf(cardId) !== -1)
      result.takenBack = true;
    comparison.cards[cardId] = result;
  });

  return comparison;
};


var fileFor = function(id) {
  return path.join('data', 'compare', isExtra(id) ? 'extra' : '', id + '.json');
};


var stale = [];

(only.length > 0 ? only : townIds()).forEach(function(id) {
  var comparison = compareTown(id);
  var text = JSON.stringify(comparison, null, 2) + '\n';
  var file = fileFor(id);

  console.log(comparison.name + ', ' + comparison.years + ' years and ' + comparison.years + ' more');
  console.log('  as it stands: population ' + comparison.none.population + ', ' + comparison.none.lots + ' lots, funds $' +
              comparison.none.funds + ', builders refused on ' + comparison.none.refused + ' lots');

  cardIds.forEach(function(cardId) {
    var result = comparison.cards[cardId];
    if (result === undefined)
      return;

    if (result.changesNothing) {
      console.log('  ' + cards[cardId].name + ': changes nothing here');
      return;
    }

    console.log('  ' + cards[cardId].name + (result.takenBack ? ' (taken back)' : '') + ': population ' + result.population +
                ', ' + result.lots + ' lots, ' + result.denser + ' with apartments or towers (' + comparison.none.denser +
                '), funds $' + result.funds + ', refused on ' + result.refused);
    (result.record || []).forEach(function(line) { console.log('      ' + line); });
  });

  if (verify) {
    var onDisk = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n') : null;
    if (onDisk !== text)
      stale.push(file);
  } else {
    fs.writeFileSync(file, text);
  }
});

if (verify) {
  console.log(stale.length > 0 ?
    '\nFAILED: out of date: ' + stale.join(', ') + '. Run "npm run compare" to work them out again.' :
    '\nOK: the comparison files on disk are up to date.');
  process.exit(stale.length > 0 ? 1 : 0);
}

console.log('\nWritten to data/compare/.');
