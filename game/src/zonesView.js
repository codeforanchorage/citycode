/* Plat & Ballot. An addition to micropolisJS by Brendan Babb, November 2026.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

/*
 *
 * The Zones view tints the map by district, so that a player can see which rules apply where and why a lot
 * was refused. It paints on a canvas of its own, laid over the game's canvas, so that the game's painting is
 * left as it was. Clicks pass straight through it to the map.
 *
 * Colours tell the districts apart and nothing more. None of them means good or bad.
 *
 */

// Used for districts whose town file gives no colour
var SPARE_COLOURS = ['#ffe95c', '#e8601c', '#b0306e', '#7a5cc7', '#2f9c95', '#4f86c6', '#8a8a8a'];

var TINT = 0.5;
var BORDER = 'rgba(0, 0, 0, 0.7)';


function ZonesView(gameCanvas, gameCanvasID, zoning, tileWidth) {
  this._gameCanvas = gameCanvas;
  this._source = document.getElementById(gameCanvasID);
  this._zoning = zoning;
  this._tileWidth = tileWidth;
  this._visible = false;
  this._lastPainted = '';

  this._canvas = document.createElement('canvas');
  this._canvas.id = 'zonesCanvas';
  this._canvas.style.display = 'none';
  this._source.parentNode.insertBefore(this._canvas, this._source.nextSibling);
}


// The colour of each district, by key
ZonesView.prototype.colours = function() {
  var colours = {};
  var districts = this._zoning.town.districts;

  this._zoning.districtKeys().forEach(function(key, i) {
    colours[key] = districts[key].colour || SPARE_COLOURS[i % SPARE_COLOURS.length];
  });

  return colours;
};


ZonesView.prototype.isVisible = function() {
  return this._visible;
};


ZonesView.prototype.setVisible = function(visible) {
  this._visible = visible;
  this._canvas.style.display = visible ? 'block' : 'none';
  this._lastPainted = '';
};


// Call when the district map changes, so that the view is painted afresh
ZonesView.prototype.refresh = function() {
  this._lastPainted = '';
};


// Call on every frame. Paints only when the view has moved or changed size.
ZonesView.prototype.paint = function() {
  if (!this._visible)
    return;

  var origin = this._gameCanvas.getTileOrigin();
  var width = this._source.width;
  var height = this._source.height;
  var painted = [origin.x, origin.y, width, height].join(',');

  if (painted === this._lastPainted)
    return;
  this._lastPainted = painted;

  this._canvas.width = width;
  this._canvas.height = height;

  var ctx = this._canvas.getContext('2d');
  var w = this._tileWidth;
  var colours = this.colours();
  var zoning = this._zoning;
  var columns = Math.ceil(width / w);
  var rows = Math.ceil(height / w);
  var x, y, key;

  ctx.clearRect(0, 0, width, height);

  // Tint each lot with the colour of its district
  ctx.globalAlpha = TINT;
  for (y = 0; y < rows; y++) {
    for (x = 0; x < columns; x++) {
      key = zoning.districtKeyAt(origin.x + x, origin.y + y);
      if (key === null)
        continue;

      ctx.fillStyle = colours[key];
      ctx.fillRect(x * w, y * w, w, w);
    }
  }

  // Draw a line wherever one district meets another, so the edges are plain whatever the colours
  ctx.globalAlpha = 1;
  ctx.fillStyle = BORDER;
  for (y = 0; y < rows; y++) {
    for (x = 0; x < columns; x++) {
      key = zoning.districtKeyAt(origin.x + x, origin.y + y);
      if (key === null)
        continue;

      var right = zoning.districtKeyAt(origin.x + x + 1, origin.y + y);
      var below = zoning.districtKeyAt(origin.x + x, origin.y + y + 1);

      if (right !== null && right !== key)
        ctx.fillRect((x + 1) * w - 1, y * w, 2, w);
      if (below !== null && below !== key)
        ctx.fillRect(x * w, (y + 1) * w - 1, w, 2);
    }
  }
};


export { ZonesView };
