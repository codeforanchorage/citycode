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
 * The same canvas shows what the ordinance cards have put on the map: the growth line, and the site picked
 * for a tax's projects. Those are drawn whenever their card is in play, whether or not the tints are showing.
 *
 * Colours tell the districts apart and nothing more. None of them means good or bad.
 *
 */

import * as TileValues from './tileValues.ts';

// Used for districts whose town file gives no colour
var SPARE_COLOURS = ['#ffe95c', '#e8601c', '#b0306e', '#7a5cc7', '#2f9c95', '#4f86c6', '#8a8a8a'];

var TINT = 0.5;
var BORDER = 'rgba(0, 0, 0, 0.7)';

// The growth line and the project site are drawn in black and yellow, like a surveyor's tape
var MARK_DARK = '#000000';
var MARK_LIGHT = '#ffff55';

// Land outside the growth line is dimmed a little in the Zones view
var OUTSIDE_LINE = 'rgba(0, 0, 0, 0.3)';


function ZonesView(gameCanvas, gameCanvasID, zoning, tileWidth, ordinances, gameMap) {
  this._gameCanvas = gameCanvas;
  this._source = document.getElementById(gameCanvasID);
  this._zoning = zoning;
  this._ordinances = ordinances;
  this._gameMap = gameMap;
  this._tileWidth = tileWidth;
  this._visible = false;
  this._lastPainted = '';

  this._canvas = document.createElement('canvas');
  this._canvas.id = 'zonesCanvas';
  this._canvas.style.display = 'none';
  this._source.parentNode.insertBefore(this._canvas, this._source.nextSibling);
}


// The colour of each district, by key
var districtColours = function(zoning) {
  var colours = {};
  var districts = zoning.town.districts;

  zoning.districtKeys().forEach(function(key, i) {
    colours[key] = districts[key].colour || SPARE_COLOURS[i % SPARE_COLOURS.length];
  });

  return colours;
};


ZonesView.prototype.colours = function() {
  return districtColours(this._zoning);
};


// The district to tint a lot with, or null to leave it as it is. Open water is left untinted, so that it
// still reads as water: a district's rules mean nothing there until someone fills it in.
ZonesView.prototype._tintKeyAt = function(x, y) {
  var key = this._zoning.districtKeyAt(x, y);
  if (key === null)
    return null;

  var tile = this._gameMap.getTileValue(x, y);
  return tile >= TileValues.WATER_LOW && tile <= TileValues.WATER_HIGH ? null : key;
};


ZonesView.prototype.isVisible = function() {
  return this._visible;
};


ZonesView.prototype.setVisible = function(visible) {
  this._visible = visible;
  this._lastPainted = '';
};


// Call when the district map changes, so that the view is painted afresh
ZonesView.prototype.refresh = function() {
  this._lastPainted = '';
};


// Call on every frame. Paints only when the view has moved or changed size, or the rules have changed.
ZonesView.prototype.paint = function() {
  var hasLine = this._ordinances.lineCard() !== null;
  var site = this._ordinances.site();
  var showing = this._visible || hasLine || site !== null;

  var origin = this._gameCanvas.getTileOrigin();
  var width = this._source.width;
  var height = this._source.height;
  var painted = [showing, this._visible, origin.x, origin.y, width, height, this._ordinances.version,
                 this._zoning.rulesVersion].join(',');

  if (painted === this._lastPainted)
    return;
  this._lastPainted = painted;

  this._canvas.style.display = showing ? 'block' : 'none';
  if (!showing)
    return;

  this._canvas.width = width;
  this._canvas.height = height;

  var ctx = this._canvas.getContext('2d');
  ctx.clearRect(0, 0, width, height);

  var columns = Math.ceil(width / this._tileWidth);
  var rows = Math.ceil(height / this._tileWidth);

  if (this._visible)
    this._paintDistricts(ctx, origin, columns, rows, hasLine);

  if (hasLine)
    this._paintLine(ctx, origin, columns, rows);

  if (site !== null)
    this._paintSite(ctx, origin, site);
};


ZonesView.prototype._paintDistricts = function(ctx, origin, columns, rows, hasLine) {
  var w = this._tileWidth;
  var colours = this.colours();
  var zoning = this._zoning;
  var x, y, key;

  // Tint each lot with the colour of its district
  ctx.globalAlpha = TINT;
  for (y = 0; y < rows; y++) {
    for (x = 0; x < columns; x++) {
      key = this._tintKeyAt(origin.x + x, origin.y + y);
      if (key === null)
        continue;

      ctx.fillStyle = colours[key];
      ctx.fillRect(x * w, y * w, w, w);
    }
  }

  ctx.globalAlpha = 1;

  // Dim the land outside the growth line, where nothing new may be built
  if (hasLine) {
    ctx.fillStyle = OUTSIDE_LINE;
    for (y = 0; y < rows; y++) {
      for (x = 0; x < columns; x++) {
        if (this._tintKeyAt(origin.x + x, origin.y + y) !== null && zoning.insideLine(origin.x + x, origin.y + y) === false)
          ctx.fillRect(x * w, y * w, w, w);
      }
    }
  }

  // Draw a line wherever one district meets another, so the edges are plain whatever the colours
  ctx.fillStyle = BORDER;
  for (y = 0; y < rows; y++) {
    for (x = 0; x < columns; x++) {
      key = this._tintKeyAt(origin.x + x, origin.y + y);
      if (key === null)
        continue;

      var right = this._tintKeyAt(origin.x + x + 1, origin.y + y);
      var below = this._tintKeyAt(origin.x + x, origin.y + y + 1);

      if (right !== null && right !== key)
        ctx.fillRect((x + 1) * w - 1, y * w, 2, w);
      if (below !== null && below !== key)
        ctx.fillRect(x * w, (y + 1) * w - 1, w, 2);
    }
  }
};


// Draws the growth line: a dashed band wherever a lot inside the line meets a lot outside it
ZonesView.prototype._paintLine = function(ctx, origin, columns, rows) {
  var w = this._tileWidth;
  var zoning = this._zoning;
  var dash = Math.floor(w / 4);

  // Start one tile early, so that a line running along the top or left edge of the screen is drawn
  for (var y = -1; y < rows; y++) {
    for (var x = -1; x < columns; x++) {
      var here = zoning.insideLine(origin.x + x, origin.y + y);
      if (here === null)
        continue;

      var right = zoning.insideLine(origin.x + x + 1, origin.y + y);
      var below = zoning.insideLine(origin.x + x, origin.y + y + 1);

      if (right !== null && right !== here) {
        ctx.fillStyle = MARK_DARK;
        ctx.fillRect((x + 1) * w - 2, y * w, 4, w);
        ctx.fillStyle = MARK_LIGHT;
        ctx.fillRect((x + 1) * w - 1, y * w + dash, 2, w - 2 * dash);
      }

      if (below !== null && below !== here) {
        ctx.fillStyle = MARK_DARK;
        ctx.fillRect(x * w, (y + 1) * w - 2, w, 4);
        ctx.fillStyle = MARK_LIGHT;
        ctx.fillRect(x * w + dash, (y + 1) * w - 1, w - 2 * dash, 2);
      }
    }
  }
};


// Marks the project site: a pegged-out square the size of a stadium, with a pennant on a pole
ZonesView.prototype._paintSite = function(ctx, origin, site) {
  var w = this._tileWidth;

  // A stadium covers four tiles by four, from one tile up and left of the site
  var left = (site.x - 1 - origin.x) * w;
  var top = (site.y - 1 - origin.y) * w;
  var size = 4 * w;

  ctx.strokeStyle = MARK_DARK;
  ctx.lineWidth = 4;
  ctx.setLineDash([]);
  ctx.strokeRect(left, top, size, size);

  ctx.strokeStyle = MARK_LIGHT;
  ctx.lineWidth = 2;
  ctx.setLineDash([w / 2, w / 2]);
  ctx.strokeRect(left, top, size, size);
  ctx.setLineDash([]);

  // The pole stands in the middle of the square
  var poleX = left + size / 2;
  var poleBase = top + size / 2 + w;
  var poleTop = poleBase - 2 * w;

  ctx.fillStyle = MARK_DARK;
  ctx.fillRect(poleX - 2, poleTop, 4, poleBase - poleTop);

  ctx.beginPath();
  ctx.moveTo(poleX + 2, poleTop);
  ctx.lineTo(poleX + 2 + w, poleTop + w / 2);
  ctx.lineTo(poleX + 2, poleTop + w);
  ctx.closePath();
  ctx.fillStyle = MARK_LIGHT;
  ctx.fill();
  ctx.strokeStyle = MARK_DARK;
  ctx.lineWidth = 2;
  ctx.stroke();
};


export { districtColours, ZonesView };
