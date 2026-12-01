/* Plat & Ballot. An addition to micropolisJS by Brendan Babb, November 2026.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import $ from "jquery";

import { ModalWindow } from './modalWindow.js';

/*
 *
 * The ordinance cards window. It lists every card with what it does, who gains, who pays and when, and where
 * the card comes from, and lets the player play a card or take it back. Below the cards is the town record:
 * what the cards have done so far.
 *
 * A card in play is marked with a heavier border and the words "In play". No card is coloured as good or bad.
 *
 */

var CARDS_WINDOW_CLOSED = 'Cards window closed';

var cardsFormID = '#cardsForm';
var cardsListID = '#cardsList';
var cardsRecordID = '#cardsRecord';
var cardsUpkeepID = '#cardsUpkeep';
var cardsOKID = '#cardsOK';

var MOST_RECORD_LINES = 6;


var CardsWindow = ModalWindow(function() {
  this._ordinances = null;
  this._lastMessage = null;

  $(cardsFormID).on('submit', submit.bind(this));
}, cardsOKID);


var submit = function(e) {
  e.preventDefault();
  this.close();
};


CardsWindow.prototype.close = function() {
  this._toggleDisplay();
  this._emitEvent(CARDS_WINDOW_CLOSED, this._lastMessage);
};


CardsWindow.prototype.open = function(ordinances) {
  this._ordinances = ordinances;
  this._lastMessage = null;
  this._fill();
  this._toggleDisplay();

  // Start at the top, whatever was given the focus
  $(this._windowID).scrollTop(0);
};


CardsWindow.prototype._toggleCard = function(id) {
  var ordinances = this._ordinances;
  var message = ordinances.isInPlay(id) ? ordinances.withdraw(id) : ordinances.play(id);

  if (message !== null)
    this._lastMessage = message;

  this._fill();
  $('#cardButton-' + id).focus();
};


var addLine = function(list, term, text) {
  $('<dt>').text(term).appendTo(list);
  $('<dd>').text(text).appendTo(list);
};


CardsWindow.prototype._fill = function() {
  var ordinances = this._ordinances;
  var list = $(cardsListID).empty();
  var lineInPlay = ordinances.lineCard();

  ordinances.cards().forEach(function(card) {
    var inPlay = ordinances.isInPlay(card.id);
    var section = $('<section class="ordinanceCard">').toggleClass('inPlay', inPlay);

    var heading = $('<h3>').text(card.name);
    if (card.kind)
      $('<span class="cardKind">').text(card.kind).appendTo(heading);
    if (inPlay)
      $('<span class="cardInPlay">').text('In play').appendTo(heading);
    heading.appendTo(section);

    $('<p>').text(card.what).appendTo(section);

    var facts = $('<dl>');
    addLine(facts, 'Who gains', card.gains);
    addLine(facts, 'Who pays', card.pays);
    addLine(facts, 'When', card.when);
    facts.appendTo(section);

    if (card.source) {
      var source = $('<details>');
      $('<summary>').text('Where this card comes from').appendTo(source);
      $('<p>').text(card.source).appendTo(source);
      source.appendTo(section);
    }

    $('<p class="cardStatus">').text(ordinances.status(card.id)).appendTo(section);

    // Only one growth line at a time. And a card that would change nothing here cannot be played: its
    // status says why
    var blocked = !inPlay && ((card.line && lineInPlay !== null) || ordinances.changesNothingHere(card.id));

    $('<button type="button" class="cardButton">')
      .attr('id', 'cardButton-' + card.id)
      .text(inPlay ? 'Take this card back' : 'Play this card')
      .prop('disabled', !!blocked)
      .click(this._toggleCard.bind(this, card.id))
      .appendTo(section);

    section.appendTo(list);
  }, this);

  // The town record, latest first
  var record = $(cardsRecordID).empty();
  var events = ordinances.events.slice(-MOST_RECORD_LINES).reverse();

  if (events.length === 0)
    $('<li>').text('Nothing yet. No card has been played.').appendTo(record);

  events.forEach(function(event) {
    $('<li>').text(event.year + '. ' + event.text).appendTo(record);
  });

  $(cardsUpkeepID).text(ordinances.upkeep > 0 ?
    'Keeping up the projects built so far costs the general fund $' + ordinances.upkeep + ' a year.' : '');
};


export { CardsWindow, CARDS_WINDOW_CLOSED };
