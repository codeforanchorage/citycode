/* CityCode. An addition to micropolisJS by Brendan Babb, November 2026.
 * CityCode (Brendan Babb, December 2026): how each town's goals stood at its deadline.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import $ from "jquery";

import { ModalWindow } from './modalWindow.js';

/*
 *
 * The "same card, different town" window. For one card at a time, it sets each town beside itself: the town
 * left to build itself as it stands, and the same town with that one card played.
 *
 * A town that was founded with the card is run with the card taken back instead. Its row is turned round, so
 * that every row reads the same way: the town with the card, and the difference from the town without it.
 *
 * The numbers are worked out ahead of time by tools/compare.js and kept in data/compare. They are the same
 * every time, because a town with the same rules always builds the same way. They describe made-up towns in
 * a toy, and say nothing about any real place.
 *
 * Nothing is marked as better or worse. A difference is shown as a plain number, up or down.
 *
 */

var COMPARE_WINDOW_CLOSED = 'Compare window closed';

var compareFormID = '#compareForm';
var compareCardsID = '#compareCards';
var compareNoteID = '#compareNote';
var compareTableID = '#compareTable';
var compareRecordID = '#compareRecord';
var compareOKID = '#compareOK';

// What is measured, in the order of the table's columns
var MEASURES = [
  {key: 'population', heading: 'Population'},
  {key: 'lots', heading: 'Lots platted'},
  {key: 'denser', heading: 'Lots with apartments or towers'},
  {key: 'roads', heading: 'Road tiles to keep up'},
  {key: 'funds', heading: 'Town funds', money: true},
  {key: 'refused', heading: 'Lots where builders were refused'}
];


var CompareWindow = ModalWindow(function() {
  this._towns = [];
  this._comparisons = {};
  this._cards = [];
  this._townId = null;
  this._cardId = null;

  $(compareFormID).on('submit', submit.bind(this));
}, compareOKID);


var submit = function(e) {
  e.preventDefault();
  this.close();
};


CompareWindow.prototype.close = function() {
  this._toggleDisplay();
  this._emitEvent(COMPARE_WINDOW_CLOSED);
};


// towns: the towns to list, in order. comparisons: what tools/compare.js worked out, by town id. cards: the
// cards, in order. townId: the town being played.
CompareWindow.prototype.open = function(towns, comparisons, cards, townId) {
  this._towns = towns.filter(function(town) { return comparisons[town.id] !== undefined; });
  this._comparisons = comparisons;
  this._cards = cards;
  this._townId = townId;

  if (this._cardId === null && cards.length > 0)
    this._cardId = cards[0].id;

  this._fill();
  this._toggleDisplay();
  $(this._windowID).scrollTop(0);
};


var withCommas = function(n) {
  return String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
};


var amount = function(n, money) {
  return (n < 0 ? '-' : '') + (money ? '$' : '') + withCommas(n);
};


// A difference, as a plain number: "+1,200", "-300" or "no change"
var difference = function(n, money) {
  if (n === 0)
    return 'no change';

  return (n > 0 ? '+' : '-') + (money ? '$' : '') + withCommas(n);
};


// A town's goals at its deadline, a line each: "More people: +12,440. Met." Nothing is coloured.
var goalsCell = function(town, goals) {
  var cell = $('<td class="compareGoals">');

  if (!town.goals) {
    cell.text('No goals: ' + town.name + ' is the town to try things in.');
    return cell;
  }

  if (!goals) {
    cell.text('Not worked out.');
    return cell;
  }

  town.goals.list.forEach(function(goal, i) {
    var p = goal.prefix || '';
    var now = goals[i].now;
    var shown = goal.gain !== undefined ? (now < 0 ? '-' : '+') + p + withCommas(now) : p + String(now);
    if (goals[i].of !== undefined)
      shown += ' of ' + withCommas(goals[i].of);
    $('<span class="compareGoal">').text(goal.name + ': ' + shown + '. ' + (goals[i].met ? 'Met.' : 'Not met.'))
      .appendTo(cell);
  });

  return cell;
};


CompareWindow.prototype._pickCard = function(id) {
  this._cardId = id;
  this._fill();
  $('#compareCard-' + id).focus();
};


CompareWindow.prototype._fill = function() {
  var cardId = this._cardId;
  var card = null;

  // One button for each card
  var buttons = $(compareCardsID).empty();
  this._cards.forEach(function(c) {
    var picked = c.id === cardId;
    if (picked)
      card = c;

    $('<button type="button" class="compareCard">')
      .attr('id', 'compareCard-' + c.id)
      .attr('aria-pressed', picked ? 'true' : 'false')
      .toggleClass('picked', picked)
      .text(c.name)
      .click(this._pickCard.bind(this, c.id))
      .appendTo(buttons);
  }, this);

  var table = $(compareTableID).empty();
  var record = $(compareRecordID).empty();
  if (card === null || this._towns.length === 0) {
    $(compareNoteID).text('There is nothing to compare yet.');
    return;
  }

  var years = this._comparisons[this._towns[0].id].years;
  $(compareNoteID).text('Each row lets the town build itself for ' + years + ' years, plays only "' + card.name +
    '", and lets the town build for ' + years + ' more with nobody at the tools. The small number is the difference ' +
    'from the same ' + (2 * years) + ' years without the card. The goals are as they stood at each town\'s deadline, ' +
    'with this card and nothing else. A toy, not a forecast.');

  var head = $('<tr>');
  $('<th scope="col">').text('Town').appendTo(head);
  MEASURES.forEach(function(measure) {
    $('<th scope="col">').text(measure.heading).appendTo(head);
  });
  $('<th scope="col">').text('Goals at the deadline').appendTo(head);
  $('<thead>').append(head).appendTo(table);

  var body = $('<tbody>').appendTo(table);

  this._towns.forEach(function(town) {
    var comparison = this._comparisons[town.id];
    var result = comparison.cards[cardId];
    var row = $('<tr>').toggleClass('yourTown', town.id === this._townId);

    var name = $('<th scope="row">').text(town.name);
    $('<span class="compareArchetype">').text(town.archetype + (town.id === this._townId ? '. Your town' : '')).appendTo(name);
    name.appendTo(row);

    if (result === undefined || result.changesNothing) {
      $('<td class="compareNothing">').attr('colspan', MEASURES.length)
        .text('This card changes nothing here: no district in ' + town.name + ' has the rule it changes.')
        .appendTo(row);
      goalsCell(town, comparison.none.goals).appendTo(row);
      row.appendTo(body);
      return;
    }

    var withCard = result.takenBack ? comparison.none : result;
    var without = result.takenBack ? result : comparison.none;

    MEASURES.forEach(function(measure) {
      var cell = $('<td>');
      $('<span class="compareValue">').text(amount(withCard[measure.key], measure.money)).appendTo(cell);
      $('<span class="compareDifference">')
        .text(difference(withCard[measure.key] - without[measure.key], measure.money)).appendTo(cell);
      cell.appendTo(row);
    });
    goalsCell(town, withCard.goals).appendTo(row);
    row.appendTo(body);

    // What the town record says, for the cards that keep one, and a note where the town began with the card
    var notes = (result.record || []).slice();
    if (result.takenBack)
      notes.unshift(town.name + ' was founded with this card in play. Its row shows the card left in play, against ' +
                    'taking it back after ' + years + ' years.');

    if (notes.length > 0) {
      var item = $('<li>');
      $('<strong>').text(town.name + '. ').appendTo(item);
      $('<span>').text(notes.join(' ')).appendTo(item);
      item.appendTo(record);
    }
  }, this);
};


export { CompareWindow, COMPARE_WINDOW_CLOSED };
