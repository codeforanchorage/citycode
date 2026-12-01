/* Plat & Ballot. An addition to micropolisJS by Brendan Babb, November 2026.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import $ from "jquery";

/*
 *
 * The rules panel shows how many lots the town's own builders were refused on, by reason, and holds the
 * switch and the key for the Zones view.
 *
 * Modified for CityCode (Brendan Babb, December 2026): the player sets rules and no longer asks for permits
 * to build homes, shops or industry, so the running count of the player's own permits is gone.
 *
 */

function PermitPanel(zonesView, zoning, ordinances) {
  this._zonesView = zonesView;
  this._zoning = zoning;
  this._ordinances = ordinances;
  this._growthRefused = -1;

  $('#zonesToggle').click(this.toggleZones.bind(this));

  this._fillKey();
  this.setGrowthRefused(zoning.refusedGrowthLots);
}


// Call with the number of lots on which the town's own growth has been refused
PermitPanel.prototype.setGrowthRefused = function(lots) {
  if (lots === this._growthRefused)
    return;
  this._growthRefused = lots;

  var text = lots === 0 ? 'The town\'s own builders have not been refused yet.' :
    'The town\'s own builders were refused permits on ' + lots + (lots === 1 ? ' lot' : ' lots') + ':';
  $('#permitsGrowth').text(text);

  // By reason, as the player's own denials are, so that the number says which rule did the refusing
  var list = $('#permitsGrowthReasons').empty();
  var reasons = this._zoning.refusedGrowthReasons();
  var named = 0;
  Object.keys(reasons).sort(function(a, b) {
    return (reasons[b] - reasons[a]) || (a < b ? -1 : 1);
  }).forEach(function(reason) {
    named += reasons[reason];
    $('<li>').text(reasons[reason] + ' × ' + reason).appendTo(list);
  });

  // A game saved by an older version of the game kept the lots and not the reasons
  if (lots > named && named > 0)
    $('<li>').text((lots - named) + ' × Reason not recorded').appendTo(list);
  else if (lots > 0 && named === 0)
    $('#permitsGrowth').text(text.slice(0, -1) + '.');
};


// Lists each district beside its colour, with what it is zoned for under the rules now in force
PermitPanel.prototype._fillKey = function() {
  var key = $('#zonesKey').empty();
  var colours = this._zonesView.colours();
  var zoning = this._zoning;

  zoning.districtKeys().forEach(function(districtKey) {
    var district = zoning.districtRules(districtKey);
    var item = $('<li>');
    $('<span class="zoneSwatch">').css('background-color', colours[districtKey]).appendTo(item);
    // A preservation rule is no part of what a lot is zoned for, so the key adds it
    var preserved = district.replaceExisting ? '' : '. What stands may not be replaced';
    // Nor is a lot size rule. A block has room for 8 houses, so only a smaller number is a rule
    var lots = district.housesPerBlock < 8 ? '. No more than ' + district.housesPerBlock +
      (district.housesPerBlock === 1 ? ' house' : ' houses') + ' on a block' : '';
    // Inside a growth line a district may be zoned for more than it is outside
    var inside = zoning.districtRulesInsideLine(districtKey);
    var denser = inside !== null && inside.zonedFor !== district.zonedFor ?
      '. Inside the growth line: ' + inside.zonedFor : '';
    $('<span>').text(district.name + ': ' + district.zonedFor + denser + preserved + lots).appendTo(item);
    item.appendTo(key);
  });

  if (this._ordinances.lineCard() !== null) {
    var line = $('<li>');
    $('<span class="zoneSwatch lineSwatch">').appendTo(line);
    $('<span>').text('Growth line: nothing new is built outside it.').appendTo(line);
    line.appendTo(key);
  }
};


// Call when the rules in force have changed
PermitPanel.prototype.refresh = function() {
  this._fillKey();
};


PermitPanel.prototype.toggleZones = function() {
  this.showZones(!this._zonesView.isVisible());
};


PermitPanel.prototype.showZones = function(visible) {
  if (visible === this._zonesView.isVisible())
    return;

  this._zonesView.setVisible(visible);
  $('#zonesToggle').text(visible ? 'Hide zones' : 'Show zones').attr('aria-pressed', visible ? 'true' : 'false');
  $('#zonesKey').toggleClass('hidden', !visible);
};


PermitPanel.prototype.save = function(saveData) {
  saveData.refusedGrowth = this._zoning.getRefusedGrowth();
};


// A game saved by an older version also kept a count of the player's own permits. It is no longer shown.
PermitPanel.prototype.load = function(saveData) {
  if (saveData.refusedGrowth)
    this._zoning.setRefusedGrowth(saveData.refusedGrowth);

  this.setGrowthRefused(this._zoning.refusedGrowthLots);
};


export { PermitPanel };
