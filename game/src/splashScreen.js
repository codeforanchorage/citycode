/* micropolisJS. Adapted by Graeme McCutcheon from Micropolis.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details. Alternatively,
 * consult http://micropolisjs.graememcc.co.uk/LICENSE and
 * http://micropolisjs.graememcc.co.uk/COPYING
 *
 * The name/term "MICROPOLIS" is a registered trademark of Micropolis (https://www.micropolis.com) GmbH
 * (Micropolis Corporation, the "licensor") and is licensed here to the authors/publishers of the "Micropolis"
 * city simulation game and its source code (the project or "licensee(s)") as a courtesy of the owner.
 *
 * Modified for CityCode (Brendan Babb, November 2026): the game starts in a town the player picks from a list, on that town's own map, rather than on a random map; the N key hides any extra towns.
 * Modified for CityCode (Brendan Babb, December 2026): the town's goals are shown with it; "Try this town again" comes back here with the town picked;
 * cards taken from the end report to another town are named here and handed to the new game.
 *
 */

import $ from "jquery";

import { Game } from './game.js';
import { Simulation } from './simulation.js';
import { SplashCanvas } from './splashCanvas.js';
import { Storage } from './storage.js';
import { Text } from './text.js';
import { Towns } from './towns.js';

/*
 *
 * The SplashScreen is the first screen the player will see on launch. It is responsible for map generation,
 * placing UI on screen to allow the player to select a map or load a game, and finally launching the game.
 * This should not be called until the tiles and sprites have been loaded.
 *
 */

var onresize = null;


// If the window is initially too small, try and relaunch if it gets bigger
var makeResizeListener = function(tileSet, spriteSheet) {
  return function(tileSet, spriteSheet, e) {
    $(window).off('resize');
    var s = new SplashScreen(tileSet, spriteSheet);
  }.bind(null, tileSet, spriteSheet);
};


function SplashScreen(tileSet, snowTileSet, spriteSheet) {
  // We don't launch the game if the screen is too small, however, we should retain the right to do so
  // should the situation change...
  if ($('#tooSmall').is(':visible')) {
    onresize = makeResizeListener(tileSet, spriteSheet);
    $(window).on('resize', onresize);
    return;
  }

  this.tileSet = tileSet;
  this.snowTileSet = snowTileSet;
  this.spriteSheet = spriteSheet;
  // The minimap
  this.splashCanvas = new SplashCanvas('splashContainer', tileSet);

  // The player picks a town from the list. The first on the list is shown to begin with.
  // "Try this town again" in the end report reloads the page with the town in the address (#town=mill)
  this.townId = null;
  var again = /town=([a-z0-9-]+)/.exec(window.location.hash);
  if (again !== null && Towns.list().some(function(town) { return town.id === again[1]; }))
    this.townId = again[1];

  // "Take these cards to another town" reloads the page with the cards in the address (#cards=a,b)
  var allCards = Towns.getCards();
  var carried = /cards=([a-z0-9,-]+)/.exec(window.location.hash);
  this.carriedCards = carried === null ? [] : carried[1].split(',').filter(function(id, i, ids) {
    return allCards.hasOwnProperty(id) && allCards[id].what !== undefined && ids.indexOf(id) === i;
  });
  if (this.carriedCards.length > 0)
    $('#splashIntro').text(Text.carriedCards.picker(this.carriedCards.map(function(id) { return allCards[id].name; })));
  this.map = null;
  this.listTowns();

  // The N key hides the extra towns, if the build has any, or shows them again. Nothing on screen says so.
  this.extrasKeyHandler = handleExtrasKey.bind(this);
  $(document).on('keydown', this.extrasKeyHandler);

  // Set up listeners on buttons. When play is clicked, the game is launched in this town
  $('#splashPlay').click(play.bind(this));
  $('#splashLoad').click(handleLoad.bind(this));

  // Conditionally enable load/save buttons
  $('#saveRequest').prop('disabled', !Storage.canStore);
  $('#splashLoad').prop('disabled', !(Storage.canStore && Storage.getSavedGame() !== null));

  // Let's get some bits on screen!
  $('.awaitGeneration').toggle();
  $('#splashPlay').focus();
}


// Fills the list of towns, and shows one of them: the one already picked if it is still on the list, or
// else the first
SplashScreen.prototype.listTowns = function() {
  var towns = Towns.list();
  var list = $('#splashTowns').empty();

  towns.forEach(function(town) {
    var button = $('<button type="button" class="townButton">').attr('data-town', town.id);
    $('<span class="townName">').text(town.name).appendTo(button);
    $('<span class="townArchetype">').text(town.archetype).appendTo(button);
    button.click(this.pickTown.bind(this, town.id));
    button.appendTo(list);
  }, this);

  var stillListed = towns.some(function(town) { return town.id === this.townId; }, this);
  this.pickTown(stillListed ? this.townId : towns[0].id);
};


// Shows a town on the splash screen: its name, what it is like, its zoning in a sentence, and its land
SplashScreen.prototype.pickTown = function(id) {
  var town = Towns.getTown(id);

  if (town.id !== this.townId || this.map === null) {
    this.townId = town.id;
    this.map = Towns.generateMap(this.townId);
    this.splashCanvas.paint(this.map);
  }

  $('#splashTownName').text(town.name);
  $('#splashTownRule').text(town.archetype + '. ' + (town.constraint || ''));
  $('#splashTownZoning').text(town.rule);
  $('#splashTownGoals').text(town.goals ? 'Your goals. ' + town.goals.summary : (town.sandbox || ''));

  $('.townButton').each(function() {
    var picked = $(this).attr('data-town') === town.id;
    $(this).toggleClass('picked', picked).attr('aria-pressed', picked ? 'true' : 'false');
  });
};


var handleExtrasKey = function(e) {
  if (e.keyCode !== 78 || e.ctrlKey || e.altKey || e.metaKey || !Towns.hasExtras())
    return;

  Towns.setExtrasHidden(!Towns.areExtrasHidden());
  this.listTowns();
};


// The town or cards in the address have done their work once a game starts: reloading the page then goes back
// to a plain town picker
var forgetAddress = function() {
  try {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  } catch (err) {
    // Some pages opened from a file refuse this. The address keeps its hash, which does no harm.
  }
};


// Fetches game data from the storage manager, and launches the game. We won't return from here
var handleLoad = function(e) {
  e.preventDefault();

  var savedGame = Storage.getSavedGame();

  if (savedGame === null)
    return;

  // Remove installed event listeners
  $('#splashLoad').off('click');
  $('#splashPlay').off('click');
  $(document).off('keydown', this.extrasKeyHandler);

  // Hide the splashscreen UI
  $('#splash').toggle();
  forgetAddress();

  // Launch. The saved game remembers which town it was played in
  var g = new Game(savedGame, this.tileSet, this.snowTileSet, this.spriteSheet, Simulation.LEVEL_EASY);
};


// Launches a new game in the town shown on the splash screen
var play = function(e) {
  e.preventDefault();

  // Remove the initial event listeners
  $('#splashLoad').off('click');
  $('#splashPlay').off('click');
  $(document).off('keydown', this.extrasKeyHandler);

  // Get rid of the splash screen
  $('#splash').toggle();

  forgetAddress();

  var town = Towns.getTown(this.townId);
  var g = new Game(this.map, this.tileSet, this.snowTileSet, this.spriteSheet, Simulation.LEVEL_EASY, town.name,
                   this.townId, this.carriedCards);
};


export { SplashScreen };
