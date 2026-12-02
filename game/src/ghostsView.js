/* CityCode. An addition to micropolisJS by Brendan Babb, December 2026.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

/*
 *
 * The town that wasn't built. Wherever a rule stopped the town's own builders, the Ghosts view draws a faint
 * copy of the building they wanted: the game's own tile, with every other pixel taken out, as 1989 screens
 * drew things half there. Pointing at a ghost tells its story in one sentence.
 *
 * Like the Zones view, it paints on a canvas of its own laid over the game's canvas, and clicks pass through.
 *
 * Ghosts carry no verdict. They are drawn in the building's own colours, with no tint for good or bad.
 *
 */

import $ from 'jquery';

import * as TileValues from './tileValues.ts';
import { askedFor, zoneOfCentreTile } from './permits.ts';
import { GHOST_YEARS } from './zoning.ts';
import { Text } from './text.js';

// Ghosts change as the town grows. While only they have changed, repaint no more often than this
var REPAINT_MS = 300;

// How often, in ticks, to look for ghosts whose lot has been cleared or built on some other way
var CHECK_TICKS = 20;

// The dotted edge that sets a ghost apart from what stands
var EDGE = 'rgba(255, 255, 255, 0.85)';

// A ghost fades as the years pass since the builders last asked, down to this
var FADED = 0.35;


function GhostsView(gameCanvas, gameCanvasID, zoning, gameMap) {
  this._gameCanvas = gameCanvas;
  this._source = document.getElementById(gameCanvasID);
  this._zoning = zoning;
  this._gameMap = gameMap;
  this._visible = true;
  this._lastPainted = '';
  this._lastPaintTime = 0;
  this._lastCounts = '';
  this._lastCheckedYear = null;

  // Ghost tiles, by tile value, made from the tile set they were made from
  this._ghostTiles = {};
  this._ghostTileSet = null;

  this._canvas = document.createElement('canvas');
  this._canvas.id = 'ghostsCanvas';
  this._source.parentNode.insertBefore(this._canvas, this._source.nextSibling);

  this._story = $('<div id="ghostStory" class="hidden" role="status" aria-live="polite"></div>');
  this._story.insertAfter(this._canvas);

  this._source.addEventListener('mousemove', this._onMouseMove.bind(this));
  this._source.addEventListener('mouseleave', this._hideStory.bind(this));

  $('#ghostsToggle').click(this.toggle.bind(this));
  this._showToggle();
}


GhostsView.prototype.isVisible = function() {
  return this._visible;
};


GhostsView.prototype.toggle = function() {
  this._visible = !this._visible;
  this._lastPainted = '';
  this._showToggle();
  if (!this._visible)
    this._hideStory();
};


GhostsView.prototype._showToggle = function() {
  $('#ghostsToggle').text(this._visible ? 'Hide ghosts' : 'Show ghosts')
    .attr('aria-pressed', this._visible ? 'true' : 'false');
};


// Is the builders' wish still a live one? A ghost goes when its lot is cleared or built on some other way,
// or when the builders have not asked again for some years.
GhostsView.prototype._stillWanted = function(ghost, year) {
  if (year - ghost.year > GHOST_YEARS)
    return false;

  var map = this._gameMap;
  if (!map.testBounds(ghost.x, ghost.y))
    return false;

  var centre = map.getTileValue(ghost.x, ghost.y);

  // One more house: the block must still be a block of house lots with an empty lot on it
  if (ghost.tile === TileValues.HOUSE)
    return centre === TileValues.FREEZ && this._emptyHouseLots(ghost).length > 0;

  var current = zoneOfCentreTile(centre);
  if (current === null)
    return false;

  // A hospital is wanted on a block of homes
  if (ghost.use === 'civic')
    return current.use === 'residential';

  return current.use === ghost.use && current.density < ghost.density;
};


// The empty lots on a block of house lots, where a ghost house can be drawn
GhostsView.prototype._emptyHouseLots = function(ghost) {
  var lots = [];
  for (var dy = -1; dy <= 1; dy++) {
    for (var dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0)
        continue;

      var tile = this._gameMap.getTileValue(ghost.x + dx, ghost.y + dy);
      if (tile >= TileValues.RESBASE && tile <= TileValues.RESBASE + 8)
        lots.push({x: ghost.x + dx, y: ghost.y + dy});
    }
  }

  return lots;
};


// Call on every tick. Every few ticks, takes away ghosts that are no longer wanted; then shows the count.
GhostsView.prototype.update = function() {
  var zoning = this._zoning;
  var year = zoning.year();

  this._ticksSinceCheck = (this._ticksSinceCheck || 0) + 1;
  if (this._ticksSinceCheck >= CHECK_TICKS || year !== this._lastCheckedYear) {
    this._ticksSinceCheck = 0;
    this._lastCheckedYear = year;
    zoning.ghostList().forEach(function(ghost) {
      if (!this._stillWanted(ghost, year))
        zoning.dropGhost(ghost.x, ghost.y);
    }, this);
  }

  var counts = zoning.growthCounts();
  var shown = [counts.asked, counts.built, counts.heldBack].join(',');
  if (shown === this._lastCounts)
    return;
  this._lastCounts = shown;

  $('#ghostCount').text(counts.asked === 0 ? 'The town\'s builders have not asked for anything yet.' :
    'Builders asked to build on ' + lots(counts.asked) + '. Built on ' + lots(counts.built) +
    '. Held back by the rules now: ' + lots(counts.heldBack) + '.');
};


function lots(n) {
  return n + (n === 1 ? ' lot' : ' lots');
}


// Call on every frame
GhostsView.prototype.paint = function() {
  var origin = this._gameCanvas.getTileOrigin();
  var width = this._source.width;
  var height = this._source.height;
  var tileSet = this._gameCanvas._tileSet;
  var place = [this._visible, origin.x, origin.y, width, height].join(',');
  var painted = place + ',' + this._zoning.ghostVersion + ',' + this._zoning.year();

  if (painted === this._lastPainted)
    return;

  // If only the ghosts have changed, and they were painted a moment ago, they can wait
  var now = Date.now();
  var lastPlace = this._lastPainted.split(',').slice(0, 5).join(',');
  if (place === lastPlace && tileSet === this._ghostTileSet && now - this._lastPaintTime < REPAINT_MS)
    return;

  this._lastPainted = painted;
  this._lastPaintTime = now;

  this._canvas.style.display = this._visible ? 'block' : 'none';
  if (!this._visible)
    return;

  if (tileSet !== this._ghostTileSet) {
    this._ghostTiles = {};
    this._ghostTileSet = tileSet;
  }

  this._canvas.width = width;
  this._canvas.height = height;

  var ctx = this._canvas.getContext('2d');
  ctx.clearRect(0, 0, width, height);

  var w = tileSet.tileWidth;
  var columns = Math.ceil(width / w);
  var rows = Math.ceil(height / w);
  var year = this._zoning.year();

  this._zoning.ghostList().forEach(function(ghost) {
    var left = ghost.x - 1 - origin.x;
    var top = ghost.y - 1 - origin.y;
    if (left + 3 < 0 || top + 3 < 0 || left > columns || top > rows)
      return;

    var age = Math.max(0, year - ghost.year);
    ctx.globalAlpha = age <= 1 ? 1 : Math.max(FADED, 1 - (age - 1) * (1 - FADED) / (GHOST_YEARS - 1));

    if (ghost.tile === TileValues.HOUSE)
      this._paintHouses(ctx, ghost, origin, w);
    else
      this._paintZone(ctx, ghost, left, top, w);
  }, this);

  ctx.globalAlpha = 1;
};


// The 3x3 building that was wanted
GhostsView.prototype._paintZone = function(ctx, ghost, left, top, w) {
  for (var dy = -1; dy <= 1; dy++) {
    for (var dx = -1; dx <= 1; dx++) {
      var tile = this._ghostTile(ghost.tile + dx + 3 * dy);
      if (tile !== null)
        ctx.drawImage(tile, (left + dx + 1) * w, (top + dy + 1) * w);
    }
  }

  edge(ctx, left * w, top * w, 3 * w, 3 * w);
};


// One more house: a ghost house on each empty lot of the block
GhostsView.prototype._paintHouses = function(ctx, ghost, origin, w) {
  var tile = this._ghostTile(TileValues.HOUSE);
  if (tile === null)
    return;

  this._emptyHouseLots(ghost).forEach(function(lot) {
    var x = (lot.x - origin.x) * w;
    var y = (lot.y - origin.y) * w;
    ctx.drawImage(tile, x, y);
    edge(ctx, x, y, w, w);
  });
};


function edge(ctx, x, y, width, height) {
  ctx.strokeStyle = EDGE;
  ctx.lineWidth = 1;
  ctx.setLineDash([2, 2]);
  ctx.strokeRect(x + 0.5, y + 0.5, width - 1, height - 1);
  ctx.setLineDash([]);
}


// A copy of the game's tile with every other pixel taken out, in a checkerboard
GhostsView.prototype._ghostTile = function(tileValue) {
  if (this._ghostTiles.hasOwnProperty(tileValue))
    return this._ghostTiles[tileValue];

  var source = this._ghostTileSet[tileValue];
  if (!source) {
    this._ghostTiles[tileValue] = null;
    return null;
  }

  var w = this._ghostTileSet.tileWidth;
  var canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = w;

  var ctx = canvas.getContext('2d');
  ctx.drawImage(source, 0, 0);

  var image = ctx.getImageData(0, 0, w, w);
  for (var y = 0; y < w; y++) {
    for (var x = 0; x < w; x++) {
      if ((x + y) % 2 === 1)
        image.data[(y * w + x) * 4 + 3] = 0;
    }
  }

  ctx.putImageData(image, 0, 0);
  this._ghostTiles[tileValue] = canvas;
  return canvas;
};


// The ghost that covers this tile, or null
GhostsView.prototype.ghostCovering = function(x, y) {
  for (var dy = -1; dy <= 1; dy++) {
    for (var dx = -1; dx <= 1; dx++) {
      var ghost = this._zoning.ghostAt(x + dx, y + dy);
      if (ghost !== null)
        return ghost;
    }
  }

  return null;
};


// A ghost's story, in the words of a resident: when the builders asked, what for, and the rule that stopped them
GhostsView.prototype.story = function(ghost) {
  var wanted = ghost.tile === TileValues.HOUSE ? 'one more house' :
    askedFor({use: ghost.use, density: ghost.density});

  // The rule's own sentence was written for someone asking in person; the story has said what was asked
  var reason = ghost.reason.replace(/\s*You asked for [^.]*\./, '');

  var card = '';
  if (ghost.card !== null)
    card = ghost.card.inPlay ? ' Taking back the card ' + ghost.card.name + ' would change this.' :
      ' The card that would change this: ' + ghost.card.name + '.';

  // The board may be able to change this district's own rules instead (see rulesWindow.js)
  if (this._zoning.editWouldAllow(ghost.x, ghost.y, ghost.rule, ghost.density))
    card += Text.districtRules.ghost(ghost.card !== null);

  return 'In ' + ghost.year + ' builders asked to put up ' + wanted + ' here. ' + reason + card;
};


GhostsView.prototype._onMouseMove = function(e) {
  if (!this._visible || !this._gameCanvas.ready) {
    this._hideStory();
    return;
  }

  var tile = this._gameCanvas.canvasCoordinateToTileCoordinate(e.offsetX, e.offsetY);
  var ghost = tile === null ? null : this.ghostCovering(tile.x, tile.y);
  if (ghost === null) {
    this._hideStory();
    return;
  }

  this._story.text(this.story(ghost)).removeClass('hidden').css({
    left: (e.offsetX + 14) + 'px',
    top: (e.offsetY + 14) + 'px'
  });
};


GhostsView.prototype._hideStory = function() {
  this._story.addClass('hidden');
};


export { GhostsView };
