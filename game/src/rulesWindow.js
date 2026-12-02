/* CityCode. An addition to micropolisJS by Brendan Babb, December 2026.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import $ from "jquery";

import { ModalWindow } from './modalWindow.js';
import { Text } from './text.js';
import { zonedForAt } from './zoning.ts';

/*
 *
 * The district rules window. The planning board may change some of a district's own rules: how dense it may
 * build, and whether what stands may be replaced. How far is set in the town file ("edit" in each district),
 * and kept short of what the cards do across the town. Like a card, every change says who gains, who pays and
 * when.
 *
 * The rule in force is marked with a heavier border, as a card in play is. No choice is coloured as good or bad.
 *
 */

var RULES_WINDOW_CLOSED = 'Rules window closed';

var rulesFormID = '#rulesForm';
var rulesListID = '#rulesList';
var rulesFixedID = '#rulesFixed';
var rulesOKID = '#rulesOK';


var RulesWindow = ModalWindow(function() {
  this._zoning = null;
  this._lastMessage = null;

  $(rulesFormID).on('submit', submit.bind(this));
}, rulesOKID);


var submit = function(e) {
  e.preventDefault();
  this.close();
};


RulesWindow.prototype.close = function() {
  this._toggleDisplay();
  this._emitEvent(RULES_WINDOW_CLOSED, this._lastMessage);
};


RulesWindow.prototype.open = function(zoning) {
  this._zoning = zoning;
  this._lastMessage = null;
  this._fill();
  this._toggleDisplay();
  $(this._windowID).scrollTop(0);
};


// One district's rules as the board has set them, or null if they are the town's own. For the status line
// and the end report.
var editedLine = function(zoning, key) {
  var edit = zoning.districtEdits().filter(function(e) { return e.key === key; })[0];
  if (!edit)
    return null;

  var town = zoning.townRules(key);
  var words = edit.edit.maxDensity !== undefined ? zonedForAt(town, edit.edit.maxDensity) : null;
  var preserved = edit.edit.replaceExisting !== undefined ? !edit.edit.replaceExisting : null;
  return Text.districtRules.edited(town.name, words, preserved);
};


RulesWindow.prototype._choose = function(key, rule, value, buttonID) {
  var zoning = this._zoning;
  if (!zoning.editDistrict(key, rule, value))
    return;

  var line = editedLine(zoning, key);
  this._lastMessage = line !== null ? Text.districtRules.changed(line) :
    Text.districtRules.restored(zoning.townRules(key).name);

  this._fill();
  $('#' + buttonID).focus();
};


var addFacts = function(section, heading, change, district) {
  $('<p class="rulesChangeHeading">').text(heading).appendTo(section);
  var facts = $('<dl>');
  [['Who gains', change.gains(district)], ['Who pays', change.pays(district)], ['When', change.when]]
    .forEach(function(line) {
      $('<dt>').text(line[0]).appendTo(facts);
      $('<dd>').text(line[1]).appendTo(facts);
    });
  facts.appendTo(section);
};


// One rule's choices, as a row of buttons, followed by who gains and who pays: for the change in force if
// there is one, and otherwise for the change the board could make
RulesWindow.prototype._addRule = function(section, key, rule) {
  var zoning = this._zoning;
  var town = zoning.townRules(key);
  var choices = zoning.editChoices(key, rule);
  var edit = zoning.districtEdits().filter(function(e) { return e.key === key; })[0];
  var current = edit && edit.edit[rule] !== undefined ? edit.edit[rule] : town[rule];
  var D = Text.districtRules;

  $('<h4>').text(rule === 'maxDensity' ? D.densityHeading : D.preservationHeading).appendTo(section);
  var row = $('<div class="rulesChoices" role="group">').appendTo(section);

  choices.forEach(function(value) {
    var label = rule !== 'maxDensity' ? (value ? D.mayReplace : D.preserved) :
      value === town.maxDensity ? town.zonedFor : zonedForAt(town, value);
    if (value === town[rule])
      label += ' (' + D.townsRule + ')';

    var buttonID = 'rulesChoice-' + key + '-' + rule + '-' + value;
    $('<button type="button" class="rulesChoice">')
      .attr('id', buttonID)
      .attr('aria-pressed', value === current ? 'true' : 'false')
      .toggleClass('inForce', value === current)
      .text(label)
      .click(this._choose.bind(this, key, rule, value, buttonID))
      .appendTo(row);
  }, this);

  // Which way the change goes: from the town's rule to the board's, or to the nearest other choice
  var from = town[rule];
  var to = current;
  var heading = D.yourChange;
  if (current === from) {
    heading = D.ifChanged;
    var others = choices.filter(function(value) { return value !== from; });
    to = rule === 'maxDensity' ? others.reduce(function(best, value) {
      return Math.abs(value - from) < Math.abs(best - from) ? value : best;
    }) : others[0];
  }

  var change;
  if (rule === 'maxDensity')
    change = to > from ? D.raise : D.lower;
  else
    change = to ? D.unpreserve : D.preserve;

  addFacts(section, heading, change, town.name);
};


RulesWindow.prototype._fill = function() {
  var zoning = this._zoning;
  var list = $(rulesListID).empty();
  var editable = zoning.editableDistricts();

  editable.forEach(function(key) {
    var rules = zoning.districtRules(key);
    var town = zoning.townRules(key);
    var edited = zoning.districtEdits().some(function(e) { return e.key === key; });
    var section = $('<section class="ordinanceCard districtRulesCard">').toggleClass('inPlay', edited);

    var heading = $('<h3>');
    $('<span class="rulesSwatch" aria-hidden="true">').css('background-color', town.colour || 'white').appendTo(heading);
    $('<span>').text(town.name).appendTo(heading);
    if (edited)
      $('<span class="cardInPlay">').text('Changed').appendTo(heading);
    heading.appendTo(section);

    $('<p>').text(Text.districtRules.zonedFor(rules.zonedFor)).appendTo(section);

    ['maxDensity', 'replaceExisting'].forEach(function(rule) {
      if (zoning.editChoices(key, rule).length > 0)
        this._addRule(section, key, rule);
    }, this);

    section.appendTo(list);
  }, this);

  var fixed = zoning.districtKeys().filter(function(key) { return editable.indexOf(key) === -1; });
  var byCard = fixed.filter(function(key) {
    var cards = zoning.townRules(key).cards;
    return cards !== undefined && Object.keys(cards).length > 0;
  });
  var name = function(key) { return zoning.townRules(key).name; };
  $(rulesFixedID).text(fixed.length > 0 ? Text.districtRules.fixed(fixed.map(name), byCard.map(name)) : '');
};


// Every district whose rules the board has changed, one line each, for the end report
var editedLines = function(zoning) {
  return zoning.districtEdits().map(function(e) { return editedLine(zoning, e.key); });
};


export { RulesWindow, RULES_WINDOW_CLOSED, editedLines };
