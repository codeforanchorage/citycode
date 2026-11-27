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

function PermitPanel(zonesView, zoning) {
  this._zonesView = zonesView;
  this._zoning = zoning;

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
    'The town\'s own builders were refused taller buildings on ' + lots + (lots === 1 ? ' lot.' : ' lots.');
  $('#permitsGrowth').text(text);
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


// Lists each district beside its colour, with what it is zoned for
PermitPanel.prototype._fillKey = function() {
  var key = $('#zonesKey').empty();
  var colours = this._zonesView.colours();
  var districts = this._zoning.town.districts;

  this._zoning.districtKeys().forEach(function(districtKey) {
    var district = districts[districtKey];
    var item = $('<li>');
    $('<span class="zoneSwatch">').css('background-color', colours[districtKey]).appendTo(item);
    $('<span>').text(district.name + ': ' + district.zonedFor).appendTo(item);
    item.appendTo(key);
  });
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
