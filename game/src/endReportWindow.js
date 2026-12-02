/* CityCode. An addition to micropolisJS by Brendan Babb, December 2026.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import $ from "jquery";

import { ModalWindow } from './modalWindow.js';
import { Text } from './text.js';

/*
 *
 * The end report, shown when a town reaches its deadline: both goals side by side, how close the town came to
 * each, and who gained and who paid along the way. It never ranks the player's choices or calls a result good
 * or bad. The player can try the town again, take the cards they played to another town, or keep playing.
 *
 */

var END_REPORT_CLOSED = 'End report closed';
var TRY_AGAIN = 'try again';
var KEEP_PLAYING = 'keep playing';
var CARRY_CARDS = 'carry cards';

var number = function(n) {
  return Math.abs(n).toLocaleString('en-US');
};

var signed = function(n) {
  return (n < 0 ? '−' : '+') + number(n);
};

var plural = function(n, one, many) {
  return number(n) + ' ' + (Math.abs(n) === 1 ? one : many);
};


var EndReportWindow = ModalWindow(function() {
  this._choice = KEEP_PLAYING;

  $('#endReportForm').on('submit', function(e) {
    e.preventDefault();
    this._choice = KEEP_PLAYING;
    this.close();
  }.bind(this));

  $('#endReportAgain').on('click', function(e) {
    e.preventDefault();
    this._choice = TRY_AGAIN;
    this.close();
  }.bind(this));

  $('#endReportCarry').on('click', function(e) {
    e.preventDefault();
    this._choice = CARRY_CARDS;
    this.close();
  }.bind(this));
}, '#endReportOK');


EndReportWindow.prototype.close = function() {
  this._toggleDisplay();
  this._emitEvent(END_REPORT_CLOSED, this._choice);
};


// Who gained and who paid, from the town at the start of the player's turn and the town now. Each line names
// people and a number; none says whether it was worth it. status is the goals as they stand; districts are
// the town's districts, by key, for the names of the streets a goal keeps watch on.
var gainsAndCosts = function(townName, startYear, start, end, status, districts) {
  var gained = [];
  var paid = [];

  var people = end.population - start.population;
  if (people > 0)
    gained.push('People who found a home: ' + plural(people, 'more person lives', 'more people live') + ' in ' +
                townName + ' than in ' + startYear + '.');
  else if (people < 0)
    paid.push('People who could not find a home here: ' + plural(people, 'fewer person lives', 'fewer people live') +
              ' in ' + townName + ' than in ' + startYear + '.');

  var denser = end.denserLots - start.denserLots;
  if (denser > 0)
    gained.push('Owners and builders: apartments or towers went up on ' + plural(denser, 'more lot', 'more lots') + '.');

  var houses = start.houseLots - end.houseLots;
  if (houses > 0)
    paid.push('Neighbours who chose a street of houses: ' + plural(houses, 'lot of single houses was', 'lots of single houses were') +
              ' built over or left empty.');
  else if (houses < 0)
    gained.push('Neighbours who chose a street of houses: there are ' + plural(-houses, 'more lot', 'more lots') +
                ' of single houses.');

  // The buildings a goal keeps watch on that no longer stand as they did
  status.forEach(function(goal) {
    if (goal.measure.indexOf('standingIn:') !== 0)
      return;
    var district = districts[goal.measure.slice('standingIn:'.length)];
    var gone = goal.start - goal.end;
    if (gone > 0 && district)
      paid.push('Neighbours of ' + district.name + ': ' + number(gone) + ' of ' + number(goal.start) + ' buildings there ' +
                (gone === 1 ? 'was' : 'were') + ' replaced or knocked down.');
  });

  if (end.heldBack > 0)
    paid.push('People who would have lived or worked in what the builders wanted: the rules hold building back on ' +
              plural(end.heldBack, 'lot', 'lots') + '.');

  var before = start.roadUpkeepPerThousand;
  var after = end.roadUpkeepPerThousand;
  var roads = 'Taxpayers: the roads cost $' + after + ' a year for every 1,000 residents, ' +
              (after < before ? 'down' : 'up') + ' from $' + before + '.';
  if (after < before)
    gained.push(roads);
  else if (after > before)
    paid.push(roads);

  var taxBefore = start.taxPerThousand;
  var taxAfter = end.taxPerThousand;
  if (taxBefore !== undefined && taxAfter > 0 && taxAfter !== taxBefore) {
    var taxes = 'Taxpayers: the town takes $' + taxAfter + ' in taxes a year for every 1,000 residents, ' +
                (taxAfter < taxBefore ? 'down' : 'up') + ' from $' + taxBefore + '.';
    if (taxAfter < taxBefore)
      gained.push(taxes);
    else
      paid.push(taxes);
  }

  return {gained: gained, paid: paid};
};


var fillList = function(id, lines) {
  var list = $(id).empty();
  if (lines.length === 0)
    lines = ['No one, by these numbers.'];
  lines.forEach(function(line) { $('<li>').text(line).appendTo(list); });
};


// goals is the town's TownGoals; districts are the town's districts, by key; cards are the names of the cards
// the player has in play, which they may take to another town
EndReportWindow.prototype.open = function(townName, goals, districts, cards, edits) {
  this._choice = KEEP_PLAYING;

  var end = goals.measure();
  var status = goals.status(end);
  var metCount = status.filter(function(goal) { return goal.met; }).length;

  $('#endReportHeader').text(townName + ', ' + goals.deadline + ': the deadline');
  $('#endReportSummary').text(goals.brief() + ' ' + (metCount === status.length ? 'Both goals were met.' :
    metCount === 0 ? 'Neither goal was met.' : 'One goal of two was met.'));

  var table = $('#endReportGoals').empty();
  var head = $('<tr>').appendTo(table);
  ['Goal', 'Wanted', goals.startYear + '', goals.deadline + '', ''].forEach(function(text) {
    $('<th>').text(text).appendTo(head);
  });

  status.forEach(function(goal) {
    var row = $('<tr>').appendTo(table);
    $('<td>').text(goal.name).appendTo(row);
    var p = goal.prefix;
    $('<td>').text(goal.gain ? signed(goal.target) : 'at least ' + p + number(goal.target)).appendTo(row);
    $('<td>').text(p + number(goal.start)).appendTo(row);
    $('<td>').text(p + number(goal.end) + (goal.gain ? ' (' + signed(goal.now) + ')' : '')).appendTo(row);
    $('<td>').text(goal.met ? 'Met' : 'Not met').appendTo(row);
  });

  var lines = gainsAndCosts(townName, goals.startYear, goals.atStart, end, status, districts || {});
  fillList('#endReportGained', lines.gained);
  fillList('#endReportPaid', lines.paid);

  cards = cards || [];
  $('#endReportCards').text(cards.length === 0 ? '' : 'Your cards in play: ' + cards.join(', ') + '.')
    .toggleClass('hidden', cards.length === 0);
  edits = edits || [];
  $('#endReportEdits').text(edits.length === 0 ? '' : Text.districtRules.report(edits))
    .toggleClass('hidden', edits.length === 0);
  $('#endReportCarry').toggleClass('hidden', cards.length === 0)
    .text(cards.length === 1 ? 'Take this card to another town' : 'Take these cards to another town');

  this._toggleDisplay();
  $(this._windowID).scrollTop(0);
};


export { EndReportWindow, END_REPORT_CLOSED, TRY_AGAIN, KEEP_PLAYING, CARRY_CARDS };
