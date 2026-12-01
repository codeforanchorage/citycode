/* Plat & Ballot. An addition to micropolisJS by Brendan Babb, November 2026.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import $ from "jquery";

/*
 *
 * The permit panel keeps the running count of the player's permits: how many were approved, how many were
 * denied, and the denials by reason. It also shows how many lots the town's own builders were refused on,
 * and holds the switch and the key for the Zones view.
 *
 * Dragging a road across the map uses the road tool once for every tile. That is one request, not fifty, so
 * the panel counts each outcome once for each press of the mouse.
 *
 */

function PermitPanel(zonesView, zoning, ordinances) {
  this._zonesView = zonesView;
  this._zoning = zoning;
  this._ordinances = ordinances;

  this.approved = 0;
  this.denied = 0;

  // How many permits were denied for each reason, by the few words that name it
  this.reasons = {};

  this._countedThisPress = {};
  this._growthRefused = -1;

  $('#zonesToggle').click(this.toggleZones.bind(this));

  this._fillKey();
  this._show();
  this.setGrowthRefused(zoning.refusedGrowthLots);
}


// Call when the player presses the mouse on the map: what follows is a new request
PermitPanel.prototype.newPress = function() {
  this._countedThisPress = {};
};


// Call with the result of each permit the player's tools asked for
PermitPanel.prototype.record = function(permit) {
  var outcome = permit.ok ? 'approved' : permit.category;
  if (this._countedThisPress[outcome])
    return;
  this._countedThisPress[outcome] = true;

  if (permit.ok) {
    this.approved++;
  } else {
    this.denied++;
    this.reasons[permit.category] = (this.reasons[permit.category] || 0) + 1;
  }

  this._show();
};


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


PermitPanel.prototype._show = function() {
  $('#permitsApproved').text(this.approved);
  $('#permitsDenied').text(this.denied);

  var list = $('#permitReasons').empty();
  var reasons = this.reasons;

  // Most frequent first, and in alphabetical order among equals
  Object.keys(reasons).sort(function(a, b) {
    return (reasons[b] - reasons[a]) || (a < b ? -1 : 1);
  }).forEach(function(reason) {
    $('<li>').text(reasons[reason] + ' × ' + reason).appendTo(list);
  });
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
  var visible = !this._zonesView.isVisible();
  this._zonesView.setVisible(visible);
  $('#zonesToggle').text(visible ? 'Hide zones' : 'Show zones').attr('aria-pressed', visible ? 'true' : 'false');
  $('#zonesKey').toggleClass('hidden', !visible);
};


PermitPanel.prototype.save = function(saveData) {
  saveData.permits = {approved: this.approved, denied: this.denied, reasons: this.reasons};
  saveData.refusedGrowth = this._zoning.getRefusedGrowth();
};


PermitPanel.prototype.load = function(saveData) {
  if (saveData.permits) {
    this.approved = saveData.permits.approved;
    this.denied = saveData.permits.denied;
    this.reasons = saveData.permits.reasons;
  }

  if (saveData.refusedGrowth)
    this._zoning.setRefusedGrowth(saveData.refusedGrowth);

  this._show();
  this.setGrowthRefused(this._zoning.refusedGrowthLots);
};


export { PermitPanel };
